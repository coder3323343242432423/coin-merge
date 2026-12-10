const ITEMS = [
  { r: 17, c1: '#e09f5a', c2: '#7c3f11', rim: '#f5cba7', t: '1', s: 2, sec: 2 },
  { r: 23, c1: '#e2e8f0', c2: '#475569', rim: '#f8fafc', t: '5', s: 4, sec: 2.5 },
  { r: 30, c1: '#fde047', c2: '#a16207', rim: '#fef08a', t: '10', s: 8, sec: 3 },
  { r: 37, c1: '#38bdf8', c2: '#0369a1', rim: '#bae6fd', t: '50', s: 16, sec: 4 },
  { r: 45, c1: '#34d399', c2: '#065f46', rim: '#a7f3d0', t: '100', s: 32, sec: 5 },
  { r: 54, c1: '#fb7185', c2: '#9f1239', rim: '#fecdd3', t: '500', s: 64, sec: 6 },
  { r: 64, c1: '#c084fc', c2: '#581c87', rim: '#e9d5ff', t: '1K', s: 128, sec: 7 },
  { r: 75, c1: '#fb923c', c2: '#9a3412', rim: '#fed7aa', t: '5K', s: 256, sec: 8 },
  { r: 88, c1: '#f87171', c2: '#7f1d1d', rim: '#fef08a', t: '10K', s: 512, sec: 10 }
];

const RANKS = [
  { min: 0, title: '🥉 Медный ученик' },
  { min: 500, title: '🥈 Серебряный искатель' },
  { min: 1500, title: '🥇 Золотой меняла' },
  { min: 4000, title: '💎 Алмазный магнат' },
  { min: 10000, title: '👑 Король казны' },
  { min: 25000, title: '🐉 Повелитель золота' }
];

const DIFFS = [
  { name: '🟢 Новичок', dy: 65, grav: 950, mult: 1, startSec: 150, secMult: 1.3, weights: [22, 24, 24, 18, 12] },
  { name: '🟡 Мастер', dy: 80, grav: 1150, mult: 1, startSec: 120, secMult: 1.0, weights: [30, 26, 22, 14, 8] },
  { name: '🔴 Хардкор x1.5', dy: 105, grav: 1350, mult: 1.5, startSec: 90, secMult: 0.75, weights: [40, 30, 18, 9, 3] }
];

document.getElementById('evo-bar').innerHTML = ITEMS.map((it, i) => 
  `<span class="evo-coin" style="background:${it.c1};color:#1a1c2c">${it.t}</span>${i < ITEMS.length - 1 ? '<small>›</small>' : ''}`
).join('');

const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), wrap = document.getElementById('wrap');
const W = 372, H = 461;
let diffIdx = 1, curRankIdx = 0, timeLeft = 120, lastTick = Date.now(), started = false;
let coins = new Array(), fx = new Array(), parts = new Array();
let score = 0, best = Number(localStorage.getItem('cm_best') || 0), combo = 0;
let cur = 0, nxt = 0, dropX = W / 2, canDrop = true, over = false, hammerMode = false;
let actx = null, soundOn = localStorage.getItem('cm_sound_on') !== '0', bgmTimer = null, stepIdx = 0;
let lastSpawned = -1, repeatCount = 0;
document.getElementById('bs').innerText = best;
document.getElementById('mute-btn').innerText = soundOn ? '🔊' : '🔇';

const NOTES = [261.63, 329.63, 392.00, 493.88, 392.00, 329.63, 293.66, 349.23, 440.00, 523.25, 440.00, 349.23];

function initAudio() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  if (!bgmTimer) {
    bgmTimer = setInterval(() => {
      if (!soundOn || over || document.hidden) return;
      try {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(NOTES[stepIdx % NOTES.length], actx.currentTime);
        g.gain.setValueAtTime(0.035, actx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0008, actx.currentTime + 0.42);
        o.connect(g); g.connect(actx.destination);
        o.start(); o.stop(actx.currentTime + 0.43);
        stepIdx++;
      } catch (e) {}
    }, 450);
  }
}

function toggleMusic() {
  soundOn = !soundOn;
  localStorage.setItem('cm_sound_on', soundOn ? '1' : '0');
  document.getElementById('mute-btn').innerText = soundOn ? '🔊' : '🔇';
  if (soundOn) initAudio();
}

function beep(lv, cmb = 1) {
  if (!soundOn) return;
  try {
    initAudio();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.setValueAtTime(280 + lv * 60 + cmb * 40, actx.currentTime);
    o.frequency.exponentialRampToValueAtTime(600 + lv * 75, actx.currentTime + 0.13);
    g.gain.setValueAtTime(0.14, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.14);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.14);
  } catch (e) {}
}

function rnd() {
  const weights = DIFFS[diffIdx].weights;
  let lv = 0;
  do {
    let r = Math.random() * 100, sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += weights[i];
      if (r < sum) { lv = i; break; }
    }
  } while (lv === lastSpawned && repeatCount >= 1);
  repeatCount = (lv === lastSpawned) ? repeatCount + 1 : 0;
  lastSpawned = lv;
  return lv;
}

function cycleDifficulty() {
  diffIdx = (diffIdx + 1) % DIFFS.length;
  document.getElementById('diff-btn').innerText = DIFFS[diffIdx].name;
  resetGame();
}

function updateTimerUI() {
  const sec = Math.max(0, Math.ceil(timeLeft));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  const el = document.getElementById('timer-box');
  if (el) { el.innerText = `⏱ ${m}:${s}`; el.classList.toggle('low', sec <= 15); }
}

function endGame(reasonTitle) {
  over = true;
  if (typeof submitGlobalScore === 'function') submitGlobalScore(best);
  const titleEl = document.getElementById('over-title');
  if (titleEl) titleEl.innerText = reasonTitle;
  document.getElementById('fsc').innerText = score;
  const rankEl = document.getElementById('final-rank');
  if (rankEl) rankEl.innerText = 'Ваш ранг: ' + RANKS[curRankIdx].title;
  document.getElementById('over').style.display = 'flex';
}
function checkRank() {
  let newRank = 0;
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (score >= RANKS[i].min) { newRank = i; break; }
  }
  if (newRank !== curRankIdx) {
    curRankIdx = newRank;
    if (newRank > 0) {
      fx.push({ x: W / 2, y: H / 2, r: 45, a: 1.2, t: 'НОВЫЙ РАНГ: ' + RANKS[curRankIdx].title });
      beep(8, 2);
    }
  }
  document.getElementById('rank-badge').innerText = RANKS[curRankIdx].title;
}

function updUI() {
  document.getElementById('sc').innerText = score;
  if (score > best) {
    best = score;
    localStorage.setItem('cm_best', best);
    document.getElementById('bs').innerText = best;
  }
  checkRank();
  const el = document.getElementById('next-p');
  el.style.background = `radial-gradient(circle at 30% 30%, ${ITEMS[nxt].c1}, ${ITEMS[nxt].c2})`;
  el.style.borderColor = ITEMS[nxt].rim;
  el.innerText = ITEMS[nxt].t;
}

function spawn(x, y, lv, vy = 0) {
  coins.push({ x, y, vx: (Math.random() - 0.5) * 8, vy, r: ITEMS[lv].r, lv, born: Date.now() });
}

function addSparks(x, y, col) {
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 140;
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: col, life: 1 });
  }
}

function step() {
  const now = Date.now();
  const realDt = (now - lastTick) / 1000;
  lastTick = now;
  const dCfg = DIFFS[diffIdx];

  if (started && !over) {
    timeLeft -= realDt;
    updateTimerUI();
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateTimerUI();
      endGame('Время вышло!');
      return;
    }
  }

  const dt = 1 / 360;
  for (let s = 0; s < 6; s++) {
    for (let c of coins) {
      c.vy += dCfg.grav * dt; c.vx *= 0.996; c.vy *= 0.996; c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.x - c.r < 0) { c.x = c.r; c.vx = Math.abs(c.vx) * 0.25; }
      if (c.x + c.r > W) { c.x = W - c.r; c.vx = -Math.abs(c.vx) * 0.25; }
      if (c.y + c.r > H) { c.y = H - c.r; c.vy = -Math.abs(c.vy) * 0.15; c.vx *= 0.9; }
    }
    let m = null;
    for (let i = 0; i < coins.length; i++) {
      for (let j = i + 1; j < coins.length; j++) {
        const a = coins[i], b = coins[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), md = a.r + b.r;
        if (d < md) {
          if (a.lv === b.lv && !m) { m = new Array(i, j); }
          else {
            const nx = d > 0.001 ? dx / d : 0, ny = d > 0.001 ? dy / d : -1, ov = md - d;
            const mA = a.r * a.r, mB = b.r * b.r, tm = mA + mB;
            a.x -= nx * ov * (mB / tm); a.y -= ny * ov * (mB / tm);
            b.x += nx * ov * (mA / tm); b.y += ny * ov * (mA / tm);
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (vn < 0) {
              const imp = -1.15 * vn / (1 / mA + 1 / mB);
              a.vx -= (imp / mA) * nx; a.vy -= (imp / mA) * ny;
              b.vx += (imp / mB) * nx; b.vy += (imp / mB) * ny;
            }
          }
        }
      }
    }
    if (m) {
      const a = coins[m[0]], b = coins[m[1]], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      coins.splice(m[1], 1); coins.splice(m[0], 1);
      combo++;
      const bonusSec = Math.round(ITEMS[a.lv].sec * dCfg.secMult * 10) / 10;
      timeLeft = Math.min(dCfg.startSec, timeLeft + bonusSec);
      updateTimerUI();

      if (a.lv === ITEMS.length - 1) {
        const pts = Math.round(2000 * combo * dCfg.mult);
        addSparks(mx, my, '#ffd166');
        fx.push({ x: mx, y: my, r: 85, a: 1.3, t: `ВЗРЫВ! +${pts} (+${bonusSec}с)` });
        score += pts; beep(8, combo + 2); updUI();
      } else {
        const nlv = a.lv + 1;
        const pts = Math.round(ITEMS[nlv].s * combo * dCfg.mult);
        spawn(mx, my, nlv, -60);
        addSparks(mx, my, ITEMS[nlv].c1);
        fx.push({ x: mx, y: my, r: ITEMS[nlv].r, a: 1, t: `+${pts} (+${bonusSec}с)` });
        score += pts; beep(nlv, combo); updUI();
      }
    }
  }
  for (let c of coins) {
    if (now - c.born > 1800 && c.y - c.r < dCfg.dy && Math.hypot(c.vx, c.vy) < 18) {
      endGame('Стакан переполнен!');
      break;
    }
  }
}

function drawCoin(x, y, lv) {
  const it = ITEMS[lv];
  ctx.save();
  const grd = ctx.createRadialGradient(x - it.r * 0.3, y - it.r * 0.3, it.r * 0.1, x, y, it.r);
  grd.addColorStop(0, it.c1); grd.addColorStop(1, it.c2);
  ctx.beginPath(); ctx.arc(x, y, it.r, 0, Math.PI * 2);
  ctx.fillStyle = grd; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = it.rim; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, it.r * 0.8, 0, Math.PI * 2);
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
  const fontSize = Math.floor(it.r * (it.t.length > 2 ? 0.62 : 0.78));
  ctx.font = `900 ${fontSize}px 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(it.t, x, y + 2);
  ctx.fillStyle = '#fff'; ctx.fillText(it.t, x, y);
  ctx.restore();
}

function loop() {
  const dy = DIFFS[diffIdx].dy;
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.beginPath(); ctx.moveTo(0, dy); ctx.lineTo(W, dy);
  ctx.strokeStyle = 'rgba(255,90,95,0.55)'; ctx.lineWidth = 2; ctx.setLineDash(new Array(6, 6)); ctx.stroke(); ctx.restore();
  if (!over) step(); else lastTick = Date.now();
  if (canDrop && !over && !hammerMode) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(dropX, 34); ctx.lineTo(dropX, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.setLineDash(new Array(5, 5)); ctx.stroke(); ctx.restore();
    drawCoin(dropX, 34, cur);
  }
  for (let c of coins) drawCoin(c.x, c.y, c.lv);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx / 60; p.y += p.vy / 60; p.life -= 0.04;
    ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; ctx.save(); ctx.globalAlpha = Math.min(1, f.a);
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r + (1 - Math.min(1, f.a)) * 22, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(f.t, f.x, f.y - (1 - Math.min(1, f.a)) * 35); ctx.restore();
    f.a -= 0.025; if (f.a <= 0) fx.splice(i, 1);
  }
  requestAnimationFrame(loop);
}

cv.addEventListener('mousemove', e => {
  if (over) return;
  const r = ITEMS[cur].r, rect = cv.getBoundingClientRect();
  dropX = Math.max(r + 2, Math.min(W - r - 2, e.clientX - rect.left));
});

cv.addEventListener('click', e => {
  initAudio();
  if (over) return;
  if (hammerMode) {
    const rect = cv.getBoundingClientRect(), mx = e.clientX - rect.left, my = e.clientY - rect.top;
    for (let i = coins.length - 1; i >= 0; i--) {
      if (Math.hypot(coins[i].x - mx, coins[i].y - my) <= coins[i].r) {
        addSparks(coins[i].x, coins[i].y, '#ff5a5f');
        coins.splice(i, 1); beep(0); toggleHammer(); return;
      }
    }
    return;
  }
  if (!canDrop) return;
  started = true;
  combo = 0; canDrop = false; spawn(dropX, 34, cur, 80); cur = nxt; nxt = rnd(); updUI();
  setTimeout(() => canDrop = true, 400);
});

cv.addEventListener('touchmove', e => {
  e.preventDefault();
  if (over) return;
  const r = ITEMS[cur].r, rect = cv.getBoundingClientRect();
  const touchX = e.touches.item(0).clientX - rect.left;
  dropX = Math.max(r + 2, Math.min(W - r - 2, touchX));
}, { passive: false });

cv.addEventListener('touchend', e => {
  e.preventDefault();
  initAudio();
  if (!canDrop || over || hammerMode) return;
  started = true;
  combo = 0; canDrop = false; spawn(dropX, 34, cur, 80); cur = nxt; nxt = rnd(); updUI();
  setTimeout(() => canDrop = true, 400);
});

function toggleHammer() {
  if (over) return;
  hammerMode = !hammerMode;
  wrap.classList.toggle('hammer-mode', hammerMode);
  document.getElementById('hammer').classList.toggle('active', hammerMode);
}

function shakeBox() {
  if (over) return;
  for (let c of coins) { c.vy -= 260 + Math.random() * 140; c.vx += (Math.random() - 0.5) * 240; }
}

function resetGame() {
  coins = new Array(); fx = new Array(); parts = new Array(); score = 0; curRankIdx = 0;
  timeLeft = DIFFS[diffIdx].startSec; lastTick = Date.now(); started = false;
  over = false; canDrop = true; hammerMode = false;
  wrap.classList.remove('hammer-mode'); document.getElementById('hammer').classList.remove('active');
  document.getElementById('over').style.display = 'none';
  cur = rnd(); nxt = rnd(); updUI(); updateTimerUI();
}

resetGame();
loop();
