const DEV_VK_ID = 437213734;
const DEV_NAME = 'Марсель Емельянов';
const isVK = window.location.search.includes('vk_app_id') || window.parent !== window;
const DEFAULT_AVA = 'https://vk.com' + '/images/camera_100.png';

let playerProfile = {
  id: localStorage.getItem('cm_player_id') || 'u_' + Date.now() + Math.floor(Math.random() * 999),
  vkId: Number(localStorage.getItem('cm_vk_id') || 0),
  name: localStorage.getItem('cm_player_name') || (isVK ? 'Игрок ВК' : DEV_NAME),
  photo: localStorage.getItem('cm_player_photo') || DEFAULT_AVA,
  sex: Number(localStorage.getItem('cm_player_sex') || 2),
  bdate: localStorage.getItem('cm_player_bdate') || ''
};
localStorage.setItem('cm_player_id', playerProfile.id);

const BLOB_BASE = 'https://jsonblob.com' + '/api/jsonBlob/01a25efe-63d0-7667-b0fe-c5f61f5e6140';
const LB_URL = BLOB_BASE + '#lb';
const CHAT_URL = BLOB_BASE + '#chat';
const MOD_URL = BLOB_BASE + '#mod';
const BANK_URL = BLOB_BASE + '#bank';
const DJ_URL = BLOB_BASE + '#dj';

const CrystalVault = (function() {
  let _bal = 0;
  const _salt = 'CM_9948_SECRET_KEY_' + DEV_VK_ID;
  function _sign(uid, val) {
    let h = 2166136261;
    const str = uid + ':' + val + ':' + _salt;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }
  function _refreshUI() {
    const u1 = document.getElementById('crystal-ui'), u2 = document.getElementById('shop-bal');
    if (u1) u1.innerText = _bal.toLocaleString('ru-RU');
    if (u2) u2.innerText = _bal.toLocaleString('ru-RU');
  }
  return {
    get: () => _bal,
    loadLocal: () => {
      try {
        const raw = JSON.parse(localStorage.getItem('cm_vault_' + playerProfile.id));
        if (raw && _sign(playerProfile.id, raw.v) === raw.s && raw.v >= 0) _bal = raw.v;
      } catch (e) {}
      _refreshUI();
    },
    setVerified: (val) => {
      _bal = Math.max(0, Math.floor(Number(val) || 0));
      localStorage.setItem('cm_vault_' + playerProfile.id, JSON.stringify({ v: _bal, s: _sign(playerProfile.id, _bal) }));
      _refreshUI();
    },
    signForCloud: (uid, val) => _sign(uid, val)
  };
})();
CrystalVault.loadLocal();
let fullLeaderboard = new Array();
try { const s = JSON.parse(localStorage.getItem('cm_cached_lb')); if (Array.isArray(s)) fullLeaderboard = s; } catch (e) {}
let chatHistory = new Array();
try { const s = JSON.parse(localStorage.getItem('cm_cached_chat')); if (Array.isArray(s)) chatHistory = s; } catch (e) {}
let modData = { mods: new Array(), bans: {}, promo: { title: '', pct: 0 } };
try { const s = JSON.parse(localStorage.getItem('cm_cached_mod')); if (s && Array.isArray(s.mods)) modData = { mods: s.mods, bans: s.bans || {}, promo: s.promo || { title: '', pct: 0 } }; } catch (e) {}

let lastMsgTime = 0, chatCooldownTimer = null, chatPollTimer = null, punishTarget = null;
let djMuted = localStorage.getItem('cm_dj_muted') === '1', djAudio = null, currentDjId = '', djCutoffTimer = null;

function formatBigNumber(num) {
  if (!isFinite(num)) return '∞';
  if (num < 100000) return Math.floor(num).toLocaleString('ru-RU');
  const units = new Array('K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc');
  let unitIdx = -1, val = num;
  while (val >= 1000 && unitIdx < units.length - 1) { val /= 1000; unitIdx++; }
  if (val >= 1000) return num.toExponential(2).replace('+', '');
  return (val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)).replace(/\.0+$/, '') + units[unitIdx];
}

function isDeveloper(vkId, name) {
  if (DEV_VK_ID && Number(vkId) === Number(DEV_VK_ID)) return true;
  if (name && name.toLowerCase().includes('марсель емельянов')) return true;
  return false;
}
function isModerator(vkId) { return vkId ? modData.mods.some(m => Number(m.vkId) === Number(vkId)) : false; }

function getTopRank(id, vkId, name) {
  if (!Array.isArray(fullLeaderboard)) return 0;
  const top3 = fullLeaderboard.slice(0, 3);
  for (let i = 0; i < top3.length; i++) {
    if ((id && top3[i].id === id) || (vkId && Number(top3[i].vkId) === Number(vkId)) || (name && top3[i].name === name)) return i + 1;
  }
  return 0;
}

function containsProfanity(text) {
  const raw = text.toLowerCase();
  if (/(https?:\/\/|www\.|vk\.com|t\.me|\.ru|\.com|\.net|@)/i.test(raw)) return true;
  const map = { 'a':'а', 'e':'е', 'o':'о', 'p':'р', 'c':'с', 'y':'у', 'x':'х', 'k':'к', 'm':'м', 't':'т', 'b':'б', '3':'з', '4':'ч', '6':'б', '0':'о' };
  const norm = raw.replace(/[^a-zа-яё0-9]/g, '').split('').map(ch => map[ch] || ch).join('');
  const badRoots = new Array(
    'хуй', 'хуе', 'хуя', 'хуи', 'хул', 'пизд', 'бля', 'еба', 'ебл', 'ебн', 'ёб', 'ебу',
    'сука', 'суки', 'сучк', 'муда', 'мудл', 'гандон', 'гондон', 'пидор', 'пидар', 'педик',
    'шлюх', 'шалав', 'залуп', 'дроч', 'член', 'сперм', 'жоп', 'говн', 'дерьм', 'срать',
    'выбляд', 'уеб', 'уёб', 'долбоеб', 'долбоёб', 'fuck', 'shit', 'bitch', 'dick', 'pussy', 'cunt', 'whore'
  );
  return badRoots.some(root => norm.includes(root));
}

function escapeHTML(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const NTFY_TOPIC = '/coin_merge_vk_54955710_live_v2';

async function cloudGet(url) {
  const key = (url.split('#')[1]) || 'all';
  try {
    const r = await fetch('https://ntfy.sh' + NTFY_TOPIC + '_' + key + '/json?poll=1&since=24h&t=' + Date.now());
    if (!r.ok) return null;
    const txt = await r.text();
    const lines = txt.trim().split('\n').filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const obj = JSON.parse(lines[i]);
        if (obj && obj.message) return JSON.parse(obj.message);
      } catch (e) {}
    }
  } catch (e) {}
  return null;
}

async function cloudSave(url, data) {
  const key = (url.split('#')[1]) || 'all';
  try {
    await fetch('https://ntfy.sh' + NTFY_TOPIC + '_' + key, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  } catch (e) {}
}

async function fetchVKUser() {
  if (!window.vkBridge) return;
  try {
    await vkBridge.send('VKWebAppInit').catch(() => {});
    const user = await vkBridge.send('VKWebAppGetUserInfo');
    if (user && user.first_name) {
      playerProfile.vkId = user.id; playerProfile.id = 'vk_' + user.id;
      playerProfile.name = user.first_name + (user.last_name ? ' ' + user.last_name : '');
      playerProfile.photo = user.photo_100 || user.photo_200 || DEFAULT_AVA;
      if (user.sex) playerProfile.sex = Number(user.sex);
      if (user.bdate) playerProfile.bdate = String(user.bdate);
      localStorage.setItem('cm_player_id', playerProfile.id); localStorage.setItem('cm_vk_id', String(playerProfile.vkId));
      localStorage.setItem('cm_player_name', playerProfile.name); localStorage.setItem('cm_player_photo', playerProfile.photo);
      localStorage.setItem('cm_player_sex', String(playerProfile.sex)); localStorage.setItem('cm_player_bdate', playerProfile.bdate);
      CrystalVault.loadLocal();
      if (CrystalVault.get() > 0) addCrystalsToUser(playerProfile.id, 0);
      const st = await vkBridge.send('VKWebAppStorageGet', { keys: ['cm_crystals'] }).catch(() => null);
      if (st && st.keys && st.keys[0]) {
        const vkVal = Number(st.keys[0].value) || 0;
        if (vkVal > CrystalVault.get()) CrystalVault.setVerified(vkVal);
        else if (CrystalVault.get() > vkVal) {
          vkBridge.send('VKWebAppStorageSet', { key: 'cm_crystals', value: String(CrystalVault.get()) }).catch(() => {});
        }
      }
    }
  } catch (e) {}
}

(function loadVKBridge() {
  const s = document.createElement('script');
  s.src = 'https://unpkg.com' + '/@vkontakte/vk-bridge/dist/browser.min.js';
  s.onload = async () => {
    await fetchVKUser();
    await syncModData();
    await syncCloudBank();
    await syncDJRadio();
    if (typeof best !== 'undefined' && best > 0) await submitGlobalScore(best);
    await refreshLeaderboardData();
  };
  document.head.appendChild(s);
})();
const SHOP_TARIFFS = [
  { id: 'crystals_100', amt: 100, votes: 7, desc: 'Хватит на 2 трека', hit: false },
  { id: 'crystals_350', amt: 350, votes: 20, desc: 'Хит! 7 треков', hit: true },
  { id: 'crystals_900', amt: 900, votes: 45, desc: '18 треков + статус', hit: false },
  { id: 'crystals_5000', amt: 5000, votes: 200, desc: '100 треков • Максимум', hit: false }
];

function isBirthdayToday() {
  if (!playerProfile.bdate) return false;
  const parts = playerProfile.bdate.split('.');
  if (parts.length < 2) return false;
  const now = new Date();
  return Number(parts[0]) === now.getDate() && Number(parts[1]) === (now.getMonth() + 1);
}

function getActiveDiscount() {
  const bday = isBirthdayToday();
  const promoPct = (modData.promo && Number(modData.promo.pct) > 0) ? Number(modData.promo.pct) : 0;
  if (bday && 30 >= promoPct) return { pct: 30, label: '🎂 С Днём рождения! Скидка -30% сегодня!' };
  if (promoPct > 0) return { pct: promoPct, label: '🎉 Акция «' + escapeHTML(modData.promo.title || 'Праздник') + '»: -' + promoPct + '%!' };
  return { pct: 0, label: '' };
}

async function syncCloudBank() {
  const bank = await cloudGet(BANK_URL);
  if (bank && bank[playerProfile.id]) {
    const rec = bank[playerProfile.id];
    if (CrystalVault.signForCloud(playerProfile.id, rec.v) === rec.s && rec.v > CrystalVault.get()) {
      CrystalVault.setVerified(rec.v);
    }
  }
}

async function addCrystalsToUser(targetUid, delta) {
  let nextVal = 0;
  if (targetUid === playerProfile.id) {
    nextVal = Math.max(0, CrystalVault.get() + Math.floor(delta));
    CrystalVault.setVerified(nextVal);
    if (window.vkBridge) {
      vkBridge.send('VKWebAppStorageSet', { key: 'cm_crystals', value: String(nextVal) }).catch(() => {});
    }
  }
  let bank = (await cloudGet(BANK_URL)) || {};
  const cloudPrev = (bank[targetUid] && CrystalVault.signForCloud(targetUid, bank[targetUid].v) === bank[targetUid].s) ? bank[targetUid].v : 0;
  const finalVal = targetUid === playerProfile.id ? nextVal : Math.max(0, cloudPrev + Math.floor(delta));
  bank[targetUid] = { v: finalVal, s: CrystalVault.signForCloud(targetUid, finalVal) };
  await cloudSave(BANK_URL, bank);
  return finalVal;
}

function openShop() {
  document.getElementById('shop-modal').style.display = 'flex';
  document.getElementById('shop-bal').innerText = CrystalVault.get().toLocaleString('ru-RU');
  const disc = getActiveDiscount(), banner = document.getElementById('promo-banner');
  if (disc.pct > 0) { banner.style.display = 'block'; banner.innerText = disc.label; } else { banner.style.display = 'none'; }
  document.getElementById('shop-grid').innerHTML = SHOP_TARIFFS.map(t => {
    const finalVotes = disc.pct > 0 ? Math.max(1, Math.round(t.votes * (100 - disc.pct) / 100)) : t.votes;
    const priceHtml = disc.pct > 0 ? '<span class="old-price">' + t.votes + ' гол.</span>' + finalVotes + ' гол.' : t.votes + ' голосов';
    const tagHtml = t.hit ? '<div class="shop-tag">🔥 ХИТ</div>' : (disc.pct > 0 ? '<div class="shop-tag">-' + disc.pct + '%</div>' : '');
    return '<div class="shop-item' + (t.hit ? ' hit' : '') + '">' + tagHtml + '<div class="shop-amt">💎 ' + t.amt.toLocaleString('ru-RU') + '</div><div class="shop-desc">' + t.desc + '</div><button class="shop-buy" onclick="buyCrystalPack(\'' + t.id + '\', ' + t.amt + ')">' + priceHtml + '</button></div>';
  }).join('');
}

let isBuyingPack = false;
async function buyCrystalPack(itemId, amount) {
  if (isBuyingPack) return;
  if (!isVK || !window.vkBridge) {
    if (isDeveloper(playerProfile.vkId, playerProfile.name)) {
      await addCrystalsToUser(playerProfile.id, amount);
      alert('[Тест Разработчика] Начислено ' + amount + ' 💎!');
    } else alert('Покупка голосами доступна внутри ВКонтакте.');
    return;
  }
  isBuyingPack = true;
  vkBridge.send('VKWebAppShowOrderBox', { type: 'item', item: itemId })
    .then(async function(d) {
      if (d && (d.success === false || d.status === 'cancel' || d.status === 'fail')) return;
      await addCrystalsToUser(playerProfile.id, amount);
      alert('Успешно! Начислено ' + amount + ' 💎!');
    })
    .catch(function() { alert('Оплата отменена или окно ВК ещё закрывается — попробуйте через пару секунд.'); })
    .finally(function() {
      setTimeout(function() { isBuyingPack = false; }, 1200);
    });
}
function getLocalDateStrings() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return { todayStr: y + '-' + m + '-' + d, monthKey: y + '-' + m };
}

function buildMonthlyRewards(monthKey) {
  let seed = 0;
  for (let i = 0; i < monthKey.length; i++) seed = (seed * 31 + monthKey.charCodeAt(i)) >>> 0;
  function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }

  const pool = new Array();
  const gemValues = new Array(5, 10, 15, 20, 25);
  gemValues.forEach(g => pool.push({ type: 'gem', val: g, label: '💎 ' + g }));
  for (let i = 0; i < 24; i++) {
    if (i % 3 === 0) pool.push({ type: 'coins', val: 500, label: '🪙 +500' });
    else if (i % 3 === 1) pool.push({ type: 'hammer', val: 1, label: '🔨 Молот' });
    else pool.push({ type: 'shake', val: 1, label: '⚡ Тряска' });
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
  }
  pool.push({ type: 'gem', val: 50, label: '💎 50' });
  return pool;
}

function getDailyState() {
  const { todayStr, monthKey } = getLocalDateStrings();
  let st = { month: monthKey, claimedCount: 0, lastClaim: '' };
  try {
    const raw = JSON.parse(localStorage.getItem('cm_daily_v2_' + playerProfile.id));
    if (raw && raw.month === monthKey && typeof raw.claimedCount === 'number') st = raw;
  } catch (e) {}
  const claimedToday = st.lastClaim === todayStr;
  const activeDay = claimedToday ? st.claimedCount : Math.min(30, st.claimedCount + 1);
  return { ...st, todayStr, monthKey, claimedToday, activeDay, rewards: buildMonthlyRewards(monthKey) };
}

function openDaily() {
  const st = getDailyState(), grid = document.getElementById('daily-grid'), btn = document.getElementById('claim-daily-btn');
  document.getElementById('daily-modal').style.display = 'flex';
  let html = '';
  for (let d = 1; d <= 30; d++) {
    const rw = st.rewards[d - 1];
    const isGem = rw.type === 'gem';
    const isDone = d <= st.claimedCount;
    const isToday = d === st.activeDay && !st.claimedToday;
    html += '<div class="day-cell' + (isGem ? ' gem' : '') + (isDone ? ' done' : '') + (isToday ? ' today' : '') + '"><span style="color:#a0a8c0;">День ' + d + '</span><b style="color:' + (isGem ? '#7dd3fc' : '#ffd166') + ';">' + (isDone ? '✅' : rw.label) + '</b></div>';
  }
  grid.innerHTML = html;
  if (st.claimedToday) { btn.disabled = true; btn.style.opacity = '0.5'; btn.innerText = 'Сегодня награда получена ✅'; }
  else { btn.disabled = false; btn.style.opacity = '1'; btn.innerText = 'Забрать награду за День ' + st.activeDay + '!'; }
}

async function claimDailyReward() {
  const st = getDailyState();
  if (st.claimedToday) return;
  const dayNum = st.activeDay;
  const rw = st.rewards[dayNum - 1];
  const nextCount = dayNum >= 30 ? 0 : dayNum;
  localStorage.setItem('cm_daily_v2_' + playerProfile.id, JSON.stringify({ month: st.monthKey, claimedCount: nextCount, lastClaim: st.todayStr }));
  if (rw.type === 'gem') {
    await addCrystalsToUser(playerProfile.id, rw.val);
    alert('Поздравляем! Вы получили ' + rw.val + ' 💎 за День ' + dayNum + '!');
  } else if (rw.type === 'hammer') {
    if (typeof toggleHammer === 'function') toggleHammer();
    alert('Подарок за День ' + dayNum + ': Бесплатный молоток активирован!');
  } else if (rw.type === 'shake') {
    if (typeof shakeBox === 'function') shakeBox();
    alert('Подарок за День ' + dayNum + ': Бесплатная встряска активирована!');
  } else {
    if (typeof score !== 'undefined') { score += rw.val; updUI(); }
    alert('Подарок за День ' + dayNum + ': +' + rw.val + ' бонусных монет в игру!');
  }
  openDaily();
}

const AUDIUS_HOST = 'https://discoveryprovider.' + 'audius.co';
let currentSearchTracks = new Array();
let djRadioState = { current: null, queue: new Array() };
let djLocalLockUntil = 0;

function getTrackLimitSec(queueLen) {
  return queueLen > 0 ? 240 : 420;
}

function stopDJAudio() {
  if (djCutoffTimer) { clearTimeout(djCutoffTimer); djCutoffTimer = null; }
  if (window.djLoopGuard) { clearInterval(window.djLoopGuard); window.djLoopGuard = null; }
  if (djAudio) { try { djAudio.pause(); djAudio.src = ''; } catch (e) {} djAudio = null; }
  currentDjId = '';
  const bar = document.getElementById('dj-bar');
  if (bar) bar.style.display = 'none';
}

function toggleDJMute() {
  djMuted = !djMuted;
  localStorage.setItem('cm_dj_muted', djMuted ? '1' : '0');
  const btn = document.getElementById('dj-mute-btn'), eq = document.getElementById('dj-eq');
  if (btn) btn.innerText = djMuted ? '🔇' : '🔊';
  if (eq) eq.classList.toggle('paused', djMuted);
  if (djAudio) {
    if (djMuted) djAudio.pause();
    else djAudio.play().catch(function() {});
  }
}

function renderDJQueueUI() {
  const qBox = document.getElementById('dj-queue-box');
  if (!qBox) return;
  const q = djRadioState.queue || new Array();
  const cur = djRadioState.current;
  if (!cur && q.length === 0) {
    qBox.innerHTML = '⏳ <b>Очередь пуста</b> — ваш полный трек заиграет сразу!';
    return;
  }
  let html = '';
  if (cur) html += '<div>▶️ <b>Сейчас играет:</b> ' + escapeHTML(cur.djName) + ' — ' + escapeHTML(cur.title) + '</div>';
  html += '<div style="margin-top:3px;color:#7dd3fc;">👥 <b>Людей в очереди: ' + q.length + '</b>' + (q.length > 0 ? ' (лимит 4 мин)' : '') + '</div>';
  if (q.length > 0) {
    html += '<div style="margin-top:4px;max-height:54px;overflow-y:auto;font-size:10.5px;color:#cbd5e1;">' +
      q.map(function(item, i) { return (i + 1) + '. ' + escapeHTML(item.djName) + ' — ' + escapeHTML(item.title); }).join('<br>') +
      '</div>';
  }
  qBox.innerHTML = html;
}

function playRealAudioUrl(url, remainSec) {
  if (djAudio) { try { djAudio.pause(); djAudio.src = ''; } catch (e) {} }
  djAudio = new Audio(url);
  djAudio.volume = 0.65;
  djAudio.loop = false;

  djAudio.addEventListener('ended', function() {
    advanceDJQueue();
  });

  if (!djMuted) djAudio.play().catch(function() {});
  if (djCutoffTimer) clearTimeout(djCutoffTimer);
  djCutoffTimer = setTimeout(advanceDJQueue, Math.max(1000, remainSec * 1000));
}

async function advanceDJQueue() {
  const q = djRadioState.queue || new Array();
  if (q.length > 0) {
    const nextTrack = q.shift();
    nextTrack.startedAt = Date.now();
    djRadioState = { current: nextTrack, queue: q };
    djLocalLockUntil = Date.now() + 60000;
    applyDJStateToScreen();
    await cloudSave(DJ_URL, djRadioState);
  } else {
    djRadioState = { current: null, queue: new Array() };
    stopDJAudio();
    renderDJQueueUI();
    await cloudSave(DJ_URL, { stopped: true, queue: new Array() });
  }
}

async function forceStopDJTrack() {
  await advanceDJQueue();
  alert('Текущий трек пропущен! Если в очереди были люди — запущен следующий.');
}

function applyDJStateToScreen() {
  renderDJQueueUI();
  const cur = djRadioState.current;
  const q = djRadioState.queue || new Array();
  if (!cur || !cur.trackUrl || !cur.startedAt) { stopDJAudio(); return; }

  const limitSec = getTrackLimitSec(q.length);
  const elapsedSec = (Date.now() - cur.startedAt) / 1000;
  if (elapsedSec >= limitSec || elapsedSec < 0) {
    advanceDJQueue();
    return;
  }

  const bar = document.getElementById('dj-bar'), info = document.getElementById('dj-info');
  const btn = document.getElementById('dj-mute-btn'), eq = document.getElementById('dj-eq');
  const stopBtn = document.getElementById('dj-stop-btn');
  const amIStaff = isDeveloper(playerProfile.vkId, playerProfile.name) || isModerator(playerProfile.vkId);

  bar.style.display = 'flex';
  btn.innerText = djMuted ? '🔇' : '🔊';
  eq.classList.toggle('paused', djMuted);
  if (stopBtn) stopBtn.style.display = amIStaff ? 'inline-block' : 'none';

  const shoutTxt = cur.shout ? ' — «' + escapeHTML(cur.shout) + '»' : '';
  const queueTag = q.length > 0 ? ' <span style="color:#7dd3fc;">[Очередь: ' + q.length + ']</span>' : '';
  info.innerHTML = '🎧 <b>' + escapeHTML(cur.djName) + '</b>: ' + escapeHTML(cur.title) + shoutTxt + queueTag;

  if (currentDjId !== cur.playId) {
    currentDjId = cur.playId;
    playRealAudioUrl(cur.trackUrl, limitSec - elapsedSec);
  }
}

async function syncDJRadio() {
  if (Date.now() < djLocalLockUntil) return;
  const raw = await cloudGet(DJ_URL);
  if (!raw) return;
  if (raw.stopped && (!raw.queue || raw.queue.length === 0) && !djRadioState.current) {
    djRadioState = { current: null, queue: new Array() };
    stopDJAudio();
    renderDJQueueUI();
    return;
  }
  if (raw.current || Array.isArray(raw.queue)) {
    djRadioState = { current: raw.current || null, queue: Array.isArray(raw.queue) ? raw.queue : new Array() };
  } else if (raw.trackUrl) {
    djRadioState = { current: raw, queue: new Array() };
  }
  applyDJStateToScreen();
}

function renderDJTracksList() {
  const listEl = document.getElementById('dj-list');
  if (!currentSearchTracks.length) {
    listEl.innerHTML = '<div style="color:#a0a8c0;text-align:center;padding:12px;font-size:12px;">Ничего не найдено. Попробуйте другой запрос!</div>';
    return;
  }
  const isBusy = Boolean(djRadioState.current);
  const btnText = isBusy ? 'В очередь 50 💎' : '50 💎';
  listEl.innerHTML = currentSearchTracks.map(function(tr, idx) {
    const imgHtml = tr.cover ? '<img src="' + tr.cover + '" style="width:32px;height:32px;border-radius:6px;object-fit:cover;flex-shrink:0;">' : '';
    return '<div class="dj-track" style="gap:8px;">' + imgHtml + '<div style="flex:1;min-width:0;"><div style="font-size:12px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escapeHTML(tr.title) + '</div><div style="font-size:10px;color:#34d399;">Полный трек • ' + tr.dur + '</div></div><button onclick="orderDJTrack(' + idx + ')" style="flex:none;padding:6px 10px;background:#c084fc;color:#1a1c2c;font-size:11px;border-radius:8px;">' + btnText + '</button></div>';
  }).join('');
}

let activeAudiusNode = '';

async function getAudiusNode() {
  if (activeAudiusNode) return activeAudiusNode;
  try {
    const r = await fetch('https://api.' + 'audius.co');
    const j = await r.json();
    if (j && Array.isArray(j.data) && j.data.length > 0) {
      activeAudiusNode = j.data[Math.floor(Math.random() * Math.min(5, j.data.length))];
      return activeAudiusNode;
    }
  } catch (e) {}
  return 'https://discoveryprovider.' + 'audius.co';
}

function fallbackItunesSearch(q) {
  const cbName = 'itunesCb_' + Date.now();
  const script = document.createElement('script');
  window[cbName] = function(data) {
    delete window[cbName];
    if (script.parentNode) script.parentNode.removeChild(script);
    currentSearchTracks = (data && data.results ? data.results : []).filter(function(x) { return x.previewUrl; }).map(function(x) {
      return { id: String(x.trackId), title: x.artistName + ' — ' + x.trackName, dur: '00:30 (фрагмент)', url: x.previewUrl, cover: x.artworkUrl60 || '' };
    });
    renderDJTracksList();
  };
  script.onerror = function() {
    delete window[cbName];
    if (script.parentNode) script.parentNode.removeChild(script);
    currentSearchTracks = new Array();
    renderDJTracksList();
  };
  script.src = 'https://itunes.' + 'apple' + '.com/search?term=' + encodeURIComponent(q) + '&country=RU&media=music&entity=song&limit=15&callback=' + cbName;
  document.body.appendChild(script);
}

async function searchRealTracks(customQuery) {
  const inp = document.getElementById('dj-search-inp');
  const q = (customQuery || (inp && inp.value.trim()) || 'Phonk');
  const listEl = document.getElementById('dj-list');
  listEl.innerHTML = '<div style="color:#7dd3fc;text-align:center;padding:15px;font-size:12px;">🔍 Ищем полные треки...</div>';

  try {
    const node = await getAudiusNode();
    const ctrl = new AbortController();
    const tid = setTimeout(function() { ctrl.abort(); }, 4500);
    const res = await fetch(node + '/v1/tracks/search?query=' + encodeURIComponent(q) + '&app_name=CoinMergeVK&limit=15', { signal: ctrl.signal });
    clearTimeout(tid);
    const json = await res.json();
    const rawList = (json && Array.isArray(json.data) ? json.data : []).filter(function(x) { return x && x.id && x.duration > 35; });
    if (rawList.length > 0) {
      currentSearchTracks = rawList.map(function(x) {
        const sec = Math.round(x.duration || 180);
        const durStr = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
        const artist = (x.user && x.user.name) ? x.user.name : 'Artist';
        const cover = (x.artwork && (x.artwork['150x150'] || x.artwork['480x480'])) ? (x.artwork['150x150'] || x.artwork['480x480']) : '';
        return {
          id: String(x.id),
          title: artist + ' — ' + x.title,
          dur: durStr,
          url: node + '/v1/tracks/' + encodeURIComponent(x.id) + '/stream?app_name=CoinMergeVK',
          cover: cover
        };
      });
      renderDJTracksList();
      return;
    }
  } catch (e) { activeAudiusNode = ''; }

  fallbackItunesSearch(q);
}

function openDJ() {
  document.getElementById('dj-modal').style.display = 'flex';
  renderDJQueueUI();
  searchRealTracks('Phonk');
}

async function orderDJTrack(idx) {
  const tr = currentSearchTracks[idx];
  if (!tr || !tr.url) return;
  if (CrystalVault.get() < 50) {
    document.getElementById('dj-modal').style.display = 'none';
    openShop();
    alert('Недостаточно кристаллов! Для заказа трека нужно 50 💎.');
    return;
  }
  const rawShout = document.getElementById('dj-shout').value.trim();
  if (rawShout && containsProfanity(rawShout)) { alert('Текст послания заблокирован цензурой!'); return; }

  await addCrystalsToUser(playerProfile.id, -50);
  const newItem = { playId: 'dj_' + Date.now() + '_' + Math.floor(Math.random() * 999), djName: playerProfile.name, title: tr.title, trackUrl: tr.url, shout: rawShout, startedAt: 0 };
  document.getElementById('dj-shout').value = '';

  const fresh = await cloudGet(DJ_URL);
  if (fresh && (fresh.current || Array.isArray(fresh.queue))) {
    djRadioState = { current: fresh.current || null, queue: Array.isArray(fresh.queue) ? fresh.queue : new Array() };
  }

  djLocalLockUntil = Date.now() + 60000;
  if (!djRadioState.current) {
    newItem.startedAt = Date.now();
    djRadioState.current = newItem;
    document.getElementById('dj-modal').style.display = 'none';
    applyDJStateToScreen();
  } else {
    djRadioState.queue.push(newItem);
    applyDJStateToScreen();
    renderDJTracksList();
    alert('Сейчас играет другой трек! Ваша полная песня добавлена в очередь на #' + djRadioState.queue.length + ' место.');
  }
  await cloudSave(DJ_URL, djRadioState);
}

function mergeLocalPlayer(list) {
  const myScore = typeof best !== 'undefined' ? best : 0;
  if (myScore > 0) {
    const me = list.find(x => x.id === playerProfile.id);
    if (!me) list.push({ id: playerProfile.id, vkId: playerProfile.vkId, name: playerProfile.name, photo: playerProfile.photo, score: myScore });
    else if (myScore >= me.score) { me.score = myScore; me.name = playerProfile.name; me.photo = playerProfile.photo; me.vkId = playerProfile.vkId; }
  }
  list.sort((a, b) => b.score - a.score);
  return list.slice(0, 5000);
}

async function submitGlobalScore(newScore) {
  if (newScore <= 0) return;
  fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  localStorage.setItem('cm_cached_lb', JSON.stringify(fullLeaderboard));
  const data = await cloudGet(LB_URL);
  let list = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : new Array());
  list = mergeLocalPlayer(list);
  fullLeaderboard = list;
  localStorage.setItem('cm_cached_lb', JSON.stringify(list));
  await cloudSave(LB_URL, { items: list });
}

function updateMyPositionBanner(list) {
  const myBox = document.getElementById('my-pos-box'); if (!myBox) return;
  const myScore = typeof best !== 'undefined' ? best : 0;
  if (myScore <= 0) { myBox.style.display = 'flex'; myBox.innerHTML = '<span style="color:#a0a8c0;width:100%;text-align:center;">Сыграйте партию, чтобы попасть в рейтинг!</span>'; return; }
  const idx = list.findIndex(item => item.id === playerProfile.id);
  const rankNum = idx !== -1 ? idx + 1 : list.filter(x => x.score > myScore).length + 1;
  if (rankNum <= 100) { myBox.style.display = 'none'; return; }
  myBox.style.display = 'flex';
  myBox.innerHTML = '<div style="display:flex;align-items:center;gap:8px;"><img src="' + (playerProfile.photo || DEFAULT_AVA) + '" style="width:26px;height:26px;border-radius:50%;border:1.5px solid #38bdf8;"><div style="text-align:left;"><div style="font-size:10px;color:#7dd3fc;">Ваша позиция:</div><div style="font-weight:900;color:#fff;font-size:13px;">#' + rankNum.toLocaleString('ru-RU') + ' место</div></div></div><div style="color:#ffd166;font-weight:900;font-size:14px;">' + formatBigNumber(myScore) + '</div>';
}

function renderLeaderboardList(list) {
  const box = document.getElementById('lb-list'); if (!box) return;
  updateMyPositionBanner(list);
  if (!list || list.length === 0) { box.innerHTML = '<div style="color:#a0a8c0;padding:12px;">Пока нет рекордов!</div>'; return; }
  const top100 = list.slice(0, 100), medals = new Array('🥇', '🥈', '🥉');
  let html = '<div class="lb-divider">👑 Элита Топ-3</div>';
  top100.forEach((item, idx) => {
    if (idx === 3) html += '<div class="lb-divider" style="margin-top:8px;">📋 Общий рейтинг (4 – 100)</div>';
    const isDev = isDeveloper(item.vkId, item.name), isMod = !isDev && isModerator(item.vkId);
    const targetId = item.vkId || (isDev && DEV_VK_ID ? DEV_VK_ID : 0);
    const vkHref = 'https://vk.com' + '/id' + targetId;
    const clickAttr = targetId ? 'href="' + vkHref + '" target="_blank" rel="noopener noreferrer"' : 'href="javascript:void(0)"';
    const subText = (idx < 3 || isDev || isMod) ? '' : (targetId ? '<span class="lb-sub">Профиль ВК ›</span>' : '<span class="lb-sub">Гость</span>');
    let rowClass = 'lb-row' + (idx === 0 ? ' elite-1' : idx === 1 ? ' elite-2' : idx === 2 ? ' elite-3' : '') + (isDev ? ' dev-row' : '');
    const rankDisplay = idx < 3 ? '<span style="font-size:17px;">' + medals[idx] + '</span>' : '#' + (idx + 1);
    const eliteBadge = idx < 3 ? '<span class="elite-badge">Элита</span>' : '';
    const devBadge = isDev ? '<span class="dev-badge">Разработчик</span>' : (isMod ? '<span class="mod-badge">Модератор</span>' : '');
    html += '<a class="' + rowClass + '" ' + clickAttr + '><div class="lb-rank-num">' + rankDisplay + '</div><div class="lb-user"><img class="lb-ava" src="' + (item.photo || DEFAULT_AVA) + '" onerror="this.src=\'' + DEFAULT_AVA + '\'"><div class="lb-info"><div class="lb-name">' + escapeHTML(item.name) + '</div><div class="lb-badges-row">' + eliteBadge + devBadge + subText + '</div></div></div><div class="lb-score">' + formatBigNumber(item.score) + '</div></a>';
  });
  box.innerHTML = html;
}

async function refreshLeaderboardData() {
  const updEl = document.getElementById('lb-updated'); fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  const data = await cloudGet(LB_URL);
  const list = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : null);
  if (list) { fullLeaderboard = mergeLocalPlayer(list); localStorage.setItem('cm_cached_lb', JSON.stringify(fullLeaderboard)); }
  const now = new Date();
  if (updEl) updEl.innerText = 'Обновлено в ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  if (document.getElementById('lb-modal').style.display === 'flex') renderLeaderboardList(fullLeaderboard);
}

async function openLeaderboard() { closeChat(); document.getElementById('shop-modal').style.display = 'none'; document.getElementById('lb-modal').style.display = 'flex'; fullLeaderboard = mergeLocalPlayer(fullLeaderboard); renderLeaderboardList(fullLeaderboard); await refreshLeaderboardData(); }

setInterval(() => { syncDJRadio(); refreshLeaderboardData(); if (document.getElementById('chat-modal').style.display === 'flex') refreshChat(); }, 15000);
const EMOJI_LIST = new Array('😀','😂','🤣','😎','😍','🥳','🤯','😱','😭','😡','🤔','🫡','🤝','👍','👎','👏','🔥','👑','💰','💎','🏆','🚀','⚡','💣','❤️','💔','💯','🎉','🍀','🐉','🥇','💩');
document.getElementById('emoji-picker').innerHTML = EMOJI_LIST.map(em => '<button class="emoji-btn" onclick="addEmoji(\'' + em + '\')">' + em + '</button>').join('');
function toggleEmojiPicker() { const g = document.getElementById('emoji-picker'); g.style.display = g.style.display === 'grid' ? 'none' : 'grid'; }
function addEmoji(em) { const i = document.getElementById('chat-input'); if (i && i.value.length < 118) { i.value += em; i.focus(); } }

async function syncModData() {
  const data = await cloudGet(MOD_URL);
  if (data && Array.isArray(data.mods)) { modData = { mods: data.mods, bans: data.bans || {}, promo: data.promo || { title: '', pct: 0 } }; localStorage.setItem('cm_cached_mod', JSON.stringify(modData)); }
  checkMyMuteState();
}
async function saveModData() { localStorage.setItem('cm_cached_mod', JSON.stringify(modData)); await cloudSave(MOD_URL, modData); }

function checkMyMuteState() {
  const adminBtn = document.getElementById('admin-panel-btn'), amIDev = isDeveloper(playerProfile.vkId, playerProfile.name);
  if (adminBtn) adminBtn.style.display = amIDev ? 'inline-block' : 'none';
  const banner = document.getElementById('mute-banner'), controls = document.getElementById('chat-controls');
  if (!banner || !controls) return;
  if (amIDev) { banner.style.display = 'none'; controls.style.display = 'flex'; return; }
  const banInfo = modData.bans[playerProfile.id] || (playerProfile.vkId ? modData.bans['vk_' + playerProfile.vkId] : null);
  if (banInfo && banInfo.until > Date.now()) {
    const leftMin = Math.ceil((banInfo.until - Date.now()) / 60000);
    banner.style.display = 'block'; banner.innerText = '🚫 Чат недоступен. Осталось: ' + (leftMin > 60 ? Math.ceil(leftMin / 60) + ' ч.' : leftMin + ' мин.'); controls.style.display = 'none';
  } else { banner.style.display = 'none'; controls.style.display = 'flex'; }
}

function renderChatMessages(msgs) {
  const box = document.getElementById('chat-messages'); if (!box) return; checkMyMuteState();
  const amIDev = isDeveloper(playerProfile.vkId, playerProfile.name), amIMod = amIDev || isModerator(playerProfile.vkId);
  if (!msgs || msgs.length === 0) { box.innerHTML = '<div style="color:#a0a8c0;text-align:center;margin:auto;font-size:12px;">Чат пока пуст! 👋</div>'; return; }
  box.innerHTML = msgs.map((m, idx) => {
    const isDev = isDeveloper(m.vkId, m.name), isMod = !isDev && isModerator(m.vkId), topPos = getTopRank(m.id, m.vkId, m.name);
    const genderClass = Number(m.sex) === 1 ? 'female' : 'male', topMsgClass = topPos ? ' top-' + topPos : '', topNameClass = topPos ? ' top-' + topPos + '-name' : '', topAvaClass = topPos ? ' top-' + topPos + '-ava' : '';
    const targetId = m.vkId || (isDev && DEV_VK_ID ? DEV_VK_ID : 0), vkHref = 'https://vk.com' + '/id' + targetId;
    const clickAttr = targetId ? 'href="' + vkHref + '" target="_blank"' : 'href="javascript:void(0)"';
    const topBadge = topPos ? '<span class="elite-badge">👑 ТОП-' + topPos + '</span>' : '', roleBadge = isDev ? '<span class="dev-badge">Разработчик</span>' : (isMod ? '<span class="mod-badge">Модератор</span>' : '');
    let modControls = '';
    if (amIMod) {
      const canPunish = amIDev ? !isDev : (!isDev && !isMod);
      modControls += '<button class="mod-mini-btn del" onclick="deleteChatMsg(' + idx + ')">🗑️</button>';
      if (canPunish) modControls += '<button class="mod-mini-btn" onclick="openPunishModal(\'' + escapeHTML(m.id || ('vk_' + m.vkId)) + '\', ' + Number(m.vkId || 0) + ', \'' + escapeHTML(m.name).replace(/'/g, '') + '\')">🔨</button>';
    }
    return '<div class="chat-msg' + topMsgClass + (isMod ? ' mod-msg' : '') + (isDev ? ' dev-msg' : '') + '"><img class="chat-ava ' + genderClass + topAvaClass + '" src="' + (m.photo || DEFAULT_AVA) + '"><div class="chat-body"><div class="chat-head"><a class="chat-author ' + genderClass + topNameClass + '" ' + clickAttr + '>' + escapeHTML(m.name) + '</a>' + topBadge + roleBadge + '<span class="chat-time">' + (m.time || '') + '</span>' + modControls + '</div><div class="chat-text">' + escapeHTML(m.text) + '</div></div></div>';
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function deleteChatMsg(idx) { chatHistory.splice(idx, 1); localStorage.setItem('cm_cached_chat', JSON.stringify(chatHistory)); renderChatMessages(chatHistory); await cloudSave(CHAT_URL, { items: chatHistory }); }
function openPunishModal(id, vkId, name) { punishTarget = { id, vkId, name }; document.getElementById('punish-target-name').innerText = name; document.getElementById('make-mod-btn').style.display = (isDeveloper(playerProfile.vkId, playerProfile.name) && vkId) ? 'block' : 'none'; document.getElementById('punish-modal').style.display = 'flex'; }
async function applyMute(min) { if (!punishTarget) return; const until = Date.now() + min * 60000; modData.bans[punishTarget.id] = { name: punishTarget.name, vkId: punishTarget.vkId, until }; if (punishTarget.vkId) modData.bans['vk_' + punishTarget.vkId] = { name: punishTarget.name, vkId: punishTarget.vkId, until }; document.getElementById('punish-modal').style.display = 'none'; await saveModData(); alert('Заблокирован!'); }
async function promoteToMod() { if (!punishTarget || !punishTarget.vkId) return; if (!modData.mods.some(m => Number(m.vkId) === Number(punishTarget.vkId))) modData.mods.push({ vkId: Number(punishTarget.vkId), name: punishTarget.name }); document.getElementById('punish-modal').style.display = 'none'; await saveModData(); renderChatMessages(chatHistory); }

function openAdminPanel() { document.getElementById('promo-title-inp').value = (modData.promo && modData.promo.title) || ''; document.getElementById('promo-pct-inp').value = String((modData.promo && modData.promo.pct) || 0); renderAdminLists(); document.getElementById('mod-modal').style.display = 'flex'; }
async function saveGlobalPromo() { modData.promo = { title: document.getElementById('promo-title-inp').value.trim(), pct: Number(document.getElementById('promo-pct-inp').value) }; await saveModData(); alert('Акция обновлена!'); }
async function adminGiveCrystals() { const vkId = Number(document.getElementById('gift-vk-id').value.trim()), amt = Number(document.getElementById('gift-amt').value.trim()); if (!vkId || !amt) return; await addCrystalsToUser('vk_' + vkId, amt); document.getElementById('gift-vk-id').value = ''; document.getElementById('gift-amt').value = ''; alert('Начислено ' + amt + ' 💎!'); }
function renderAdminLists() {
  const mBox = document.getElementById('mod-list-box'), bBox = document.getElementById('ban-list-box');
  mBox.innerHTML = modData.mods.length === 0 ? '<div style="color:#6c7596;font-size:10px;">Нет модераторов</div>' : modData.mods.map((m, i) => '<div class="mod-item"><span>🛡️ ' + escapeHTML(m.name) + ' (id' + m.vkId + ')</span><button onclick="removeMod(' + i + ')" style="flex:none;padding:2px 6px;background:#e63946;color:#fff;font-size:10px;border-radius:5px;">Снять</button></div>').join('');
  const activeBans = Object.entries(modData.bans).filter(([k, v]) => v && v.until > Date.now());
  bBox.innerHTML = activeBans.length === 0 ? '<div style="color:#6c7596;font-size:10px;">Банов нет</div>' : activeBans.map(([key, b]) => '<div class="mod-item"><span>🚫 ' + escapeHTML(b.name) + '</span><button onclick="unbanUser(\'' + key + '\')" style="flex:none;padding:2px 6px;background:#34d399;color:#1a1c2c;font-size:10px;border-radius:5px;">Разбан</button></div>').join('');
}
async function addModById() { const inp = document.getElementById('new-mod-id'), idVal = Number(inp.value.trim()); if (!idVal) return; if (!modData.mods.some(m => Number(m.vkId) === idVal)) modData.mods.push({ vkId: idVal, name: 'Модератор #' + idVal }); inp.value = ''; await saveModData(); renderAdminLists(); }
async function removeMod(idx) { modData.mods.splice(idx, 1); await saveModData(); renderAdminLists(); renderChatMessages(chatHistory); }
async function unbanUser(key) { delete modData.bans[key]; await saveModData(); renderAdminLists(); }

async function refreshChat() {
  await syncModData();
  const data = await cloudGet(CHAT_URL);
  const list = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : null);
  if (list) { chatHistory = list.slice(-50); localStorage.setItem('cm_cached_chat', JSON.stringify(chatHistory)); }
  renderChatMessages(chatHistory);
}
async function openChat() { document.getElementById('lb-modal').style.display = 'none'; document.getElementById('shop-modal').style.display = 'none'; document.getElementById('chat-modal').style.display = 'flex'; fullLeaderboard = mergeLocalPlayer(fullLeaderboard); renderChatMessages(chatHistory); await refreshChat(); if (!chatPollTimer) chatPollTimer = setInterval(refreshChat, 8000); }
function closeChat() { document.getElementById('chat-modal').style.display = 'none'; document.getElementById('emoji-picker').style.display = 'none'; if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; } }

async function sendChatMessage() {
  const inp = document.getElementById('chat-input'), btn = document.getElementById('chat-send'), text = inp.value.trim();
  if (!text) return;
  const amIStaff = isDeveloper(playerProfile.vkId, playerProfile.name) || isModerator(playerProfile.vkId);
  if (!amIStaff && (10000 - (Date.now() - lastMsgTime)) > 0) { alert('Подождите 10 сек.!'); return; }
  if (!amIStaff && containsProfanity(text)) { alert('Заблокировано цензурой!'); inp.value = ''; return; }
  lastMsgTime = Date.now(); inp.value = ''; document.getElementById('emoji-picker').style.display = 'none';
  if (!amIStaff && btn) {
    let sec = 10; btn.disabled = true; btn.style.opacity = '0.5'; btn.innerText = sec;
    if (chatCooldownTimer) clearInterval(chatCooldownTimer);
    chatCooldownTimer = setInterval(function() {
      sec--;
      if (sec <= 0) { clearInterval(chatCooldownTimer); btn.disabled = false; btn.style.opacity = '1'; btn.innerText = 'OK'; }
      else btn.innerText = sec;
    }, 1000);
  }
  const now = new Date(), timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const msgObj = { id: playerProfile.id, vkId: playerProfile.vkId, name: playerProfile.name, photo: playerProfile.photo, sex: playerProfile.sex, text: text, time: timeStr };
  chatHistory.push(msgObj); chatHistory = chatHistory.slice(-50); localStorage.setItem('cm_cached_chat', JSON.stringify(chatHistory)); renderChatMessages(chatHistory);
  const data = await cloudGet(CHAT_URL);
  let rem = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : new Array());
  rem.push(msgObj);
  await cloudSave(CHAT_URL, { items: rem.slice(-50) });
}

function runWithAd(cb) { if (!isVK || !window.vkBridge) { cb(); return; } vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' }).then(function(d) { if (d.result) cb(); }).catch(function() { alert('Реклама недоступна.'); }); }
function shareScore() {
  const r = (typeof RANKS !== 'undefined' && RANKS[curRankIdx]) ? ' (' + RANKS[curRankIdx].title + ')' : '', s = formatBigNumber(Math.max(score, best)), url = 'https://vk.com' + '/app54955710';
  const txt = 'Мой рекорд в игре «Эволюция Монет» — ' + s + ' очков' + r + '! Сможешь обогнать меня?';
  const shareHref = 'https://vk.com' + '/share.php?url=' + encodeURIComponent(url) + '&title=' + encodeURIComponent(txt);
  if (isVK && window.vkBridge) vkBridge.send('VKWebAppShowWallPostBox', { message: txt, attachments: url }).catch(function() { window.open(shareHref, '_blank'); });
  else window.open(shareHref, '_blank');
}

