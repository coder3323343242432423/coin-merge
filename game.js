const ITEMS = [
  { r: 17, c1: '#e09f5a', c2: '#8c4a14', e: '🪙', s: 2, img: '' },
  { r: 23, c1: '#e2e8f0', c2: '#64748b', e: '🥈', s: 4, img: '' },
  { r: 30, c1: '#fde047', c2: '#b45309', e: '🥇', s: 8, img: '' },
  { r: 37, c1: '#7dd3fc', c2: '#0369a1', e: '💠', s: 16, img: '' },
  { r: 45, c1: '#6ee7b7', c2: '#047857', e: '💵', s: 32, img: '' },
  { r: 54, c1: '#fda4af', c2: '#be123c', e: '💎', s: 64, img: '' },
  { r: 64, c1: '#d8b4fe', c2: '#6b21a8', e: '👑', s: 128, img: '' },
  { r: 75, c1: '#fdba74', c2: '#c2410c', e: '🏆', s: 256, img: '' },
  { r: 88, c1: '#fca5a5', c2: '#991b1b', e: '💰', s: 512, img: '' }
];

const imgs = new Array();
ITEMS.forEach((it, i) => { if (it.img) { const im = new Image(); im.src = it.img; imgs[i] = im; } });
document.getElementById('evo-bar').innerHTML = ITEMS.map((it, i) => `<span>${it.e}</span>${i < ITEMS.length - 1 ? '<small>›</small>' : ''}`).join('');

const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), wrap = document.getElementById('wrap');
const W = 372, H = 496, DY = 80;
let coins = new Array(), fx = new Array(), parts = new Array();
let score = 0, best = Number(localStorage.getItem('cm_best') || 0), combo = 0;
let cur = 0, nxt = 0, dropX = W / 2, canDrop = true, over = false, hammerMode = false, actx = null;
document.getElementById('bs').innerText = best;

function beep(lv, cmb = 1) {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.setValueAtTime(280 + lv * 60 + cmb * 40, actx.currentTime);
    o.frequency.exponentialRampToValueAtTime(600 + lv * 75, actx.currentTime + 0.13);
    g.gain.setValueAtTime(0.14, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.14);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.14);
  } catch (e) {}
}

const rnd = () => Math.floor(Math.random() * 4);
function updUI() {
  document.getElementById('sc').innerText = score;
  if (score > best) { best = score; localStorage.setItem('cm_best', best); document.getElementById('bs').innerText = best; }
  const el = document.getElementById('next-p');
  el.style.background = `radial-gradient(circle at 30% 30%, ${ITEMS[nxt].c1}, ${ITEMS[nxt].c2})`;
  el.innerText = ITEMS[nxt].e;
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
  const dt = 1 / 360;
  for (let s = 0; s < 6; s++) {
    for (let c of coins) {
      c.vy += 1150 * dt; c.vx *= 0.996; c.vy *= 0.996; c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.x - c.r < 0) { c.x = c.r; c.vx = Math.abs(c.vx) * 0.25; }
      if (c.x + c.r > W) { c.x = W - c.r; c.vx = -Math.abs(c.vx) * 0.25; }
      if (c.y + c.r > H) { c.y = H - c.r; c.vy = -Math.abs(c.vy) * 0.15; c.vx *= 0.9; }
    }
    let m = null;
    for (let i = 0; i < coins.length; i++) {
      for (let j = i + 1; j < coins.length; j++) {
        const a = coins[i], b = coins[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), md = a.r + b.r;
        if (d < md) {
          if (a.lv === b.lv && a.lv < ITEMS.length - 1 && !m) { m = new Array(i, j); }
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
      const a = coins[m[0]], b = coins[m[1]], nlv = a.lv + 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      coins.splice(m[1], 1); coins.splice(m[0], 1);
      combo++;
      const pts = ITEMS[nlv].s * combo;
      spawn(mx, my, nlv, -60);
      addSparks(mx, my, ITEMS[nlv].c1);
      fx.push({ x: mx, y: my, r: ITEMS[nlv].r, a: 1, t: combo > 1 ? `+${pts} (x${combo})` : `+${pts}` });
      score += pts; beep(nlv, combo); updUI();
    }
  }
  const now = Date.now();
  for (let c of coins) {
    if (now - c.born > 1800 && c.y - c.r < DY && Math.hypot(c.vx, c.vy) < 18) {
      over = true; document.getElementById('fsc').innerText = score; document.getElementById('over').style.display = 'flex'; break;
    }
  }
}

function drawCoin(x, y, lv) {
  const it = ITEMS[lv];
  ctx.save();
  if (imgs[lv] && imgs[lv].complete) {
    ctx.drawImage(imgs[lv], x - it.r, y - it.r, it.r * 2, it.r * 2);
  } else {
    const grd = ctx.createRadialGradient(x - it.r * 0.3, y - it.r * 0.3, it.r * 0.1, x, y, it.r);
    grd.addColorStop(0, it.c1); grd.addColorStop(1, it.c2);
    ctx.beginPath(); ctx.arc(x, y, it.r, 0, Math.PI * 2); ctx.fillStyle = grd; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x - it.r * 0.3, y - it.r * 0.35, it.r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
    ctx.font = Math.floor(it.r * 1.0) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(it.e, x, y + 2);
  }
  ctx.restore();
}

function loop() {
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.beginPath(); ctx.moveTo(0, DY); ctx.lineTo(W, DY);
  ctx.strokeStyle = 'rgba(255,90,95,0.55)'; ctx.lineWidth = 2; ctx.setLineDash(new Array(6, 6)); ctx.stroke(); ctx.restore();
  if (!over) step();
  if (canDrop && !over && !hammerMode) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(dropX, 36); ctx.lineTo(dropX, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.setLineDash(new Array(5, 5)); ctx.stroke(); ctx.restore();
    drawCoin(dropX, 36, cur);
  }
  for (let c of coins) drawCoin(c.x, c.y, c.lv);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx / 60; p.y += p.vy / 60; p.life -= 0.04;
    ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; ctx.save(); ctx.globalAlpha = f.a;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r + (1 - f.a) * 22, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(f.t, f.x, f.y - (1 - f.a) * 35); ctx.restore();
    f.a -= 0.03; if (f.a <= 0) fx.splice(i, 1);
  }
  requestAnimationFrame(loop);
}

cv.addEventListener('mousemove', e => {
  if (over) return;
  const r = ITEMS[cur].r, rect = cv.getBoundingClientRect();
  dropX = Math.max(r + 2, Math.min(W - r - 2, e.clientX - rect.left));
});

cv.addEventListener('click', e => {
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
  combo = 0; canDrop = false; spawn(dropX, 36, cur, 80); cur = nxt; nxt = rnd(); updUI();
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
  coins = new Array(); fx = new Array(); parts = new Array(); score = 0; over = false; canDrop = true; hammerMode = false;
  wrap.classList.remove('hammer-mode'); document.getElementById('hammer').classList.remove('active');
  document.getElementById('over').style.display = 'none'; cur = rnd(); nxt = rnd(); updUI();
}

cur = rnd(); nxt = rnd(); updUI(); loop();
cv.addEventListener('touchmove', e => {
  e.preventDefault();
  if (over) return;
  const r = ITEMS[cur].r, rect = cv.getBoundingClientRect();
  const touchX = e.touches[0].clientX - rect.left;
  dropX = Math.max(r + 2, Math.min(W - r - 2, touchX));
}, { passive: false });

cv.addEventListener('touchend', e => {
  e.preventDefault();
  if (!canDrop || over || hammerMode) return;
  combo = 0; canDrop = false; spawn(dropX, 36, cur, 80); cur = nxt; nxt = rnd(); updUI();
  setTimeout(() => canDrop = true, 400);
});
