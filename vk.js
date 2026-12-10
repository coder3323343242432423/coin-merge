const DEV_VK_ID = 0; // Впишите сюда свой числовой ID страницы ВК (например: 123456789)
const DEV_NAME = 'Марсель Емельянов';
const isVK = window.location.search.includes('vk_app_id') || window.parent !== window;
const DEFAULT_AVA = 'https://vk.com' + '/images/camera_100.png';

let playerProfile = {
  id: localStorage.getItem('cm_player_id') || 'u_' + Date.now() + Math.floor(Math.random() * 999),
  vkId: Number(localStorage.getItem('cm_vk_id') || 0),
  name: localStorage.getItem('cm_player_name') || (isVK ? 'Игрок ВК' : DEV_NAME),
  photo: localStorage.getItem('cm_player_photo') || DEFAULT_AVA,
  sex: Number(localStorage.getItem('cm_player_sex') || 2)
};
localStorage.setItem('cm_player_id', playerProfile.id);

const LB_URL = 'https://kvdb.io' + '/A8k9Lm2Pq7Xr4Zt6Vn1Bw5/coin_merge_top100_v1';
const CHAT_URL = 'https://kvdb.io' + '/A8k9Lm2Pq7Xr4Zt6Vn1Bw5/coin_merge_global_chat_v1';

let fullLeaderboard = new Array();
try {
  const savedLb = JSON.parse(localStorage.getItem('cm_cached_lb'));
  if (Array.isArray(savedLb)) fullLeaderboard = savedLb;
} catch (e) {}

let chatHistory = new Array();
try {
  const savedChat = JSON.parse(localStorage.getItem('cm_cached_chat'));
  if (Array.isArray(savedChat)) chatHistory = savedChat;
} catch (e) {}

let lastMsgTime = 0;
let chatCooldownTimer = null;

function formatBigNumber(num) {
  if (!isFinite(num)) return '∞';
  if (num < 100000) return Math.floor(num).toLocaleString('ru-RU');
  const units = new Array('K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc');
  let unitIdx = -1;
  let val = num;
  while (val >= 1000 && unitIdx < units.length - 1) {
    val /= 1000;
    unitIdx++;
  }
  if (val >= 1000) return num.toExponential(2).replace('+', '');
  return (val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)).replace(/\.0+$/, '') + units[unitIdx];
}

function isDeveloper(vkId, name) {
  if (DEV_VK_ID && Number(vkId) === Number(DEV_VK_ID)) return true;
  if (name && name.toLowerCase().includes('марсель емельянов')) return true;
  if (name && name.toLowerCase().includes('вадим андрюков')) return true;
  return false;
}

function getTopRank(id, vkId, name) {
  if (!Array.isArray(fullLeaderboard)) return 0;
  const top3 = fullLeaderboard.slice(0, 3);
  for (let i = 0; i < top3.length; i++) {
    if (id && top3[i].id === id) return i + 1;
    if (vkId && Number(top3[i].vkId) === Number(vkId)) return i + 1;
    if (name && top3[i].name === name) return i + 1;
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
  return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

async function fetchWithTimeout(url, options = {}, timeout = 2000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

async function fetchVKUser() {
  if (!window.vkBridge) return;
  try {
    await vkBridge.send('VKWebAppInit').catch(() => {});
    const user = await vkBridge.send('VKWebAppGetUserInfo');
    if (user && user.first_name) {
      playerProfile.vkId = user.id;
      playerProfile.id = 'vk_' + user.id;
      playerProfile.name = `${user.first_name} ${user.last_name || ''}`.trim();
      playerProfile.photo = user.photo_100 || user.photo_200 || DEFAULT_AVA;
      if (user.sex) playerProfile.sex = Number(user.sex);
      localStorage.setItem('cm_player_id', playerProfile.id);
      localStorage.setItem('cm_vk_id', String(playerProfile.vkId));
      localStorage.setItem('cm_player_name', playerProfile.name);
      localStorage.setItem('cm_player_photo', playerProfile.photo);
      localStorage.setItem('cm_player_sex', String(playerProfile.sex));
    }
  } catch (e) {}
}

(function loadVKBridge() {
  const s = document.createElement('script');
  const domain = 'unpkg.com';
  const pkg = '@vkontakte/vk-bridge/dist/browser.min.js';
  s.src = 'https://' + domain + '/' + pkg;
  s.onload = async () => {
    await fetchVKUser();
    if (typeof best !== 'undefined' && best > 0) await submitGlobalScore(best);
    await refreshLeaderboardData();
  };
  document.head.appendChild(s);
})();
function mergeLocalPlayer(list) {
  const myScore = typeof best !== 'undefined' ? best : 0;
  if (myScore > 0) {
    const me = list.find(x => x.id === playerProfile.id);
    if (!me) {
      list.push({ id: playerProfile.id, vkId: playerProfile.vkId, name: playerProfile.name, photo: playerProfile.photo, score: myScore });
    } else if (myScore >= me.score) {
      me.score = myScore; me.name = playerProfile.name; me.photo = playerProfile.photo; me.vkId = playerProfile.vkId;
    }
  }
  list.sort((a, b) => b.score - a.score);
  return list.slice(0, 5000);
}

async function submitGlobalScore(newScore) {
  if (newScore <= 0) return;
  fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  localStorage.setItem('cm_cached_lb', JSON.stringify(fullLeaderboard));
  try {
    let list = new Array();
    const res = await fetchWithTimeout(LB_URL, {}, 2000);
    if (res.ok) list = await res.json();
    if (!Array.isArray(list)) list = new Array();
    list = mergeLocalPlayer(list);
    fullLeaderboard = list;
    localStorage.setItem('cm_cached_lb', JSON.stringify(list));
    await fetchWithTimeout(LB_URL, { method: 'POST', body: JSON.stringify(list) }, 2000);
  } catch (e) {}
}

function updateMyPositionBanner(list) {
  const myBox = document.getElementById('my-pos-box');
  if (!myBox) return;
  const myScore = typeof best !== 'undefined' ? best : 0;
  if (myScore <= 0) {
    myBox.style.display = 'flex';
    myBox.innerHTML = `<span style="color:#a0a8c0;width:100%;text-align:center;">Сыграйте партию, чтобы попасть в рейтинг!</span>`;
    return;
  }
  const idx = list.findIndex(item => item.id === playerProfile.id);
  const rankNum = idx !== -1 ? idx + 1 : list.filter(x => x.score > myScore).length + 1;
  if (rankNum <= 100) { myBox.style.display = 'none'; return; }
  myBox.style.display = 'flex';
  myBox.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
      <img src="${playerProfile.photo || DEFAULT_AVA}" onerror="this.src='${DEFAULT_AVA}'" style="width:26px;height:26px;border-radius:50%;border:1.5px solid #38bdf8;flex-shrink:0;">
      <div style="text-align:left;min-width:0;">
        <div style="font-size:10px;color:#7dd3fc;">Ваша позиция в мире:</div>
        <div style="font-weight:900;color:#fff;font-size:13px;">#${rankNum.toLocaleString('ru-RU')} место</div>
      </div>
    </div>
    <div style="color:#ffd166;font-weight:900;font-size:14px;flex-shrink:0;">${formatBigNumber(myScore)}</div>
  `;
}

function renderLeaderboardList(list) {
  const box = document.getElementById('lb-list');
  if (!box) return;
  updateMyPositionBanner(list);
  if (!list || list.length === 0) {
    box.innerHTML = '<div style="color:#a0a8c0;padding:12px;">Пока нет рекордов. Стань первым!</div>';
    return;
  }
  const top100 = list.slice(0, 100);
  const medals = new Array('🥇', '🥈', '🥉');
  let html = '<div class="lb-divider">👑 Элита Топ-3</div>';
  top100.forEach((item, idx) => {
    if (idx === 3) html += '<div class="lb-divider" style="margin-top:8px;">📋 Общий рейтинг (4 – 100)</div>';
    const isDev = isDeveloper(item.vkId, item.name);
    const targetId = item.vkId || (isDev && DEV_VK_ID ? DEV_VK_ID : 0);
    const vkLink = targetId ? ('https://vk.com' + '/id' + targetId) : '#';
    const clickAttr = targetId ? `href="${vkLink}" target="_blank" rel="noopener noreferrer"` : 'href="javascript:void(0)"';
    const subText = (idx < 3 || isDev) ? '' : (targetId ? '<span class="lb-sub">Профиль ВК ›</span>' : '<span class="lb-sub">Гость</span>');
    let rowClass = 'lb-row' + (idx === 0 ? ' elite-1' : idx === 1 ? ' elite-2' : idx === 2 ? ' elite-3' : '') + (isDev ? ' dev-row' : '');
    const rankDisplay = idx < 3 ? `<span style="font-size:17px;">${medals[idx]}</span>` : `#${idx + 1}`;
    const eliteBadge = idx < 3 ? '<span class="elite-badge">Элита</span>' : '';
    const devBadge = isDev ? '<span class="dev-badge">Разработчик</span>' : '';
    html += `
      <a class="${rowClass}" ${clickAttr} title="${item.name} — ${item.score}">
        <div class="lb-rank-num">${rankDisplay}</div>
        <div class="lb-user">
          <img class="lb-ava" src="${item.photo || DEFAULT_AVA}" onerror="this.src='${DEFAULT_AVA}'">
          <div class="lb-info">
            <div class="lb-name">${item.name}</div>
            <div class="lb-badges-row">${eliteBadge}${devBadge}${subText}</div>
          </div>
        </div>
        <div class="lb-score">${formatBigNumber(item.score)}</div>
      </a>`;
  });
  box.innerHTML = html;
}
async function refreshLeaderboardData() {
  const updEl = document.getElementById('lb-updated');
  fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  try {
    let list = new Array();
    const res = await fetchWithTimeout(LB_URL, {}, 2000);
    if (res.ok) list = await res.json();
    if (Array.isArray(list)) {
      fullLeaderboard = mergeLocalPlayer(list);
      localStorage.setItem('cm_cached_lb', JSON.stringify(fullLeaderboard));
    }
  } catch (e) {}
  const now = new Date();
  if (updEl) updEl.innerText = `Обновлено в ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} (автообновление каждые 5 мин)`;
  if (document.getElementById('lb-modal').style.display === 'flex') renderLeaderboardList(fullLeaderboard);
}

async function openLeaderboard() {
  document.getElementById('chat-modal').style.display = 'none';
  document.getElementById('lb-modal').style.display = 'flex';
  fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  renderLeaderboardList(fullLeaderboard);
  if (!playerProfile.vkId && window.vkBridge) await fetchVKUser();
  await refreshLeaderboardData();
}

setInterval(() => {
  refreshLeaderboardData();
  if (document.getElementById('chat-modal').style.display === 'flex') refreshChat();
}, 300000);

const EMOJI_LIST = new Array(
  '😀','😂','🤣','😎','😍','🥳','🤯','😱',
  '😭','😡','🤔','🫡','🤝','👍','👎','👏',
  '🔥','👑','💰','💎','🏆','🚀','⚡','💣',
  '❤️','💔','💯','🎉','🍀','🐉','🥇','💩'
);

(function initEmojiGrid() {
  const grid = document.getElementById('emoji-picker');
  if (!grid) return;
  grid.innerHTML = EMOJI_LIST.map(em => `<button class="emoji-btn" onclick="addEmoji('${em}')">${em}</button>`).join('');
})();

function toggleEmojiPicker() {
  const grid = document.getElementById('emoji-picker');
  if (!grid) return;
  grid.style.display = grid.style.display === 'grid' ? 'none' : 'grid';
}

function addEmoji(em) {
  const inp = document.getElementById('chat-input');
  if (inp && inp.value.length < 118) {
    inp.value += em;
    inp.focus();
  }
}

function renderChatMessages(msgs) {
  const box = document.getElementById('chat-messages');
  if (!box) return;
  if (!msgs || msgs.length === 0) {
    box.innerHTML = '<div style="color:#a0a8c0;text-align:center;margin:auto;font-size:12px;">Чат пока пуст. Напишите первое сообщение! 👋</div>';
    return;
  }
  box.innerHTML = msgs.map(m => {
    const isDev = isDeveloper(m.vkId, m.name);
    const topPos = getTopRank(m.id, m.vkId, m.name);
    const isFemale = Number(m.sex) === 1;
    const genderClass = isFemale ? 'female' : 'male';
    const topMsgClass = topPos === 1 ? ' top-1' : topPos === 2 ? ' top-2' : topPos === 3 ? ' top-3' : '';
    const topNameClass = topPos ? ` top-${topPos}-name` : '';
    const topAvaClass = topPos ? ` top-${topPos}-ava` : '';

    const targetId = m.vkId || (isDev && DEV_VK_ID ? DEV_VK_ID : 0);
    const vkLink = targetId ? ('https://vk.com' + '/id' + targetId) : 'javascript:void(0)';
    const targetAttr = targetId ? 'target="_blank" rel="noopener noreferrer"' : '';

    const topBadge = topPos ? `<span class="elite-badge">👑 ТОП-${topPos}</span>` : '';
    const devBadge = isDev ? '<span class="dev-badge">Разработчик</span>' : '';

    return `
      <div class="chat-msg${topMsgClass}${isDev ? ' dev-msg' : ''}">
        <img class="chat-ava ${genderClass}${topAvaClass}" src="${m.photo || DEFAULT_AVA}" onerror="this.src='${DEFAULT_AVA}'">
        <div class="chat-body">
          <div class="chat-head">
            <a class="chat-author ${genderClass}${topNameClass}" href="${vkLink}" ${targetAttr}>${escapeHTML(m.name)}</a>
            ${topBadge}
            ${devBadge}
            <span class="chat-time">${m.time || ''}</span>
          </div>
          <div class="chat-text">${escapeHTML(m.text)}</div>
        </div>
      </div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function refreshChat() {
  try {
    const res = await fetchWithTimeout(CHAT_URL, {}, 2000);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        chatHistory = data.slice(-50);
        localStorage.setItem('cm_cached_chat', JSON.stringify(chatHistory));
      }
    }
  } catch (e) {}
  renderChatMessages(chatHistory);
}

let chatPollTimer = null;
async function openChat() {
  document.getElementById('lb-modal').style.display = 'none';
  document.getElementById('chat-modal').style.display = 'flex';
  fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  renderChatMessages(chatHistory);
  if (!playerProfile.vkId && window.vkBridge) await fetchVKUser();
  await refreshChat();
  if (!chatPollTimer) chatPollTimer = setInterval(refreshChat, 8000);
}

function closeChat() {
  document.getElementById('chat-modal').style.display = 'none';
  const grid = document.getElementById('emoji-picker');
  if (grid) grid.style.display = 'none';
  if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; }
}

async function sendChatMessage() {
  const inp = document.getElementById('chat-input');
  const btn = document.getElementById('chat-send');
  if (!inp) return;
  const text = inp.value.trim();
  if (!text) return;

  const isDev = isDeveloper(playerProfile.vkId, playerProfile.name);
  const waitMs = 10000 - (Date.now() - lastMsgTime);

  if (!isDev && waitMs > 0) {
    alert(`Подождите ещё ${Math.ceil(waitMs / 1000)} сек. перед следующим сообщением!`);
    return;
  }
  if (containsProfanity(text)) {
    alert('Сообщение заблокировано фильтром цензуры! Запрещены мат, оскорбления и ссылки.');
    inp.value = '';
    return;
  }

  lastMsgTime = Date.now();
  inp.value = '';
  const grid = document.getElementById('emoji-picker');
  if (grid) grid.style.display = 'none';

  if (!isDev && btn) {
    let secLeft = 10;
    btn.disabled = true;
    btn.style.opacity = '0.5';
    btn.innerText = secLeft;
    if (chatCooldownTimer) clearInterval(chatCooldownTimer);
    chatCooldownTimer = setInterval(() => {
      secLeft--;
      if (secLeft <= 0) {
        clearInterval(chatCooldownTimer);
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.innerText = '➤';
      } else {
        btn.innerText = secLeft;
      }
    }, 1000);
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const msgObj = {
    id: playerProfile.id,
    vkId: playerProfile.vkId,
    name: playerProfile.name,
    photo: playerProfile.photo,
    sex: playerProfile.sex,
    text: text,
    time: timeStr
  };

  chatHistory.push(msgObj);
  chatHistory = chatHistory.slice(-50);
  localStorage.setItem('cm_cached_chat', JSON.stringify(chatHistory));
  renderChatMessages(chatHistory);

  try {
    let remote = new Array();
    const res = await fetchWithTimeout(CHAT_URL, {}, 2000);
    if (res.ok) remote = await res.json();
    if (!Array.isArray(remote)) remote = new Array();
    remote.push(msgObj);
    remote = remote.slice(-50);
    await fetchWithTimeout(CHAT_URL, { method: 'POST', body: JSON.stringify(remote) }, 2000);
  } catch (e) {}
}

function runWithAd(rewardCallback) {
  if (!isVK || !window.vkBridge) { rewardCallback(); return; }
  vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' })
    .then(data => { if (data.result) rewardCallback(); })
    .catch(() => { alert('Реклама сейчас недоступна, попробуйте через минуту.'); });
}

function shareScore() {
  const rankText = (typeof RANKS !== 'undefined' && RANKS[curRankIdx]) ? ` (${RANKS[curRankIdx].title})` : '';
  const topScore = formatBigNumber(Math.max(score, best));
  const appLink = 'https://vk.com' + '/app54955710';
  const text = `Мой рекорд в игре «Эволюция Монет» — ${topScore} очков${rankText}! Сможешь обогнать меня?`;
  if (isVK && window.vkBridge) {
    vkBridge.send('VKWebAppShowWallPostBox', { message: text, attachments: appLink }).catch(() => openFallbackShare(text, appLink));
  } else {
    openFallbackShare(text, appLink);
  }
}

function openFallbackShare(text, appLink) {
  const shareUrl = 'https://vk.com' + '/share.php?url=' + encodeURIComponent(appLink) + '&title=' + encodeURIComponent(text);
  window.open(shareUrl, '_blank');
}
