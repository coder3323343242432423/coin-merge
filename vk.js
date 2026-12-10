const DEV_VK_ID = 0; // Впишите сюда свой числовой ID страницы ВК (например: 123456789)
const DEV_NAME = 'Марсель Емельянов';
const isVK = window.location.search.includes('vk_app_id') || window.parent !== window;
const DEFAULT_AVA = 'https://vk.com' + '/images/camera_100.png';

let playerProfile = {
  id: localStorage.getItem('cm_player_id') || 'u_' + Date.now() + Math.floor(Math.random() * 999),
  vkId: Number(localStorage.getItem('cm_vk_id') || 0),
  name: localStorage.getItem('cm_player_name') || (isVK ? 'Игрок ВК' : DEV_NAME),
  photo: localStorage.getItem('cm_player_photo') || DEFAULT_AVA
};
localStorage.setItem('cm_player_id', playerProfile.id);

const LB_URL = 'https://kvdb.io' + '/A8k9Lm2Pq7Xr4Zt6Vn1Bw5/coin_merge_top100_v1';
let fullLeaderboard = JSON.parse(localStorage.getItem('cm_cached_lb') || '[]');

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
      localStorage.setItem('cm_player_id', playerProfile.id);
      localStorage.setItem('cm_vk_id', String(playerProfile.vkId));
      localStorage.setItem('cm_player_name', playerProfile.name);
      localStorage.setItem('cm_player_photo', playerProfile.photo);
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
      list.push({
        id: playerProfile.id,
        vkId: playerProfile.vkId,
        name: playerProfile.name,
        photo: playerProfile.photo,
        score: myScore
      });
    } else if (myScore >= me.score) {
      me.score = myScore;
      me.name = playerProfile.name;
      me.photo = playerProfile.photo;
      me.vkId = playerProfile.vkId;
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

  if (rankNum <= 100) {
    myBox.style.display = 'none';
    return;
  }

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
    if (idx === 3) {
      html += '<div class="lb-divider" style="margin-top:8px;">📋 Общий рейтинг (4 – 100)</div>';
    }
    const isDev = isDeveloper(item.vkId, item.name);
    const targetId = item.vkId || (isDev && DEV_VK_ID ? DEV_VK_ID : 0);
    const vkLink = targetId ? ('https://vk.com' + '/id' + targetId) : '#';
    const clickAttr = targetId ? `href="${vkLink}" target="_blank" rel="noopener noreferrer"` : 'href="javascript:void(0)"';
    const subText = targetId ? 'Открыть страницу ВК ›' : (isDev ? 'Автор игры' : 'Гость');

    let rowClass = 'lb-row';
    if (idx === 0) rowClass += ' elite-1';
    else if (idx === 1) rowClass += ' elite-2';
    else if (idx === 2) rowClass += ' elite-3';
    if (isDev) rowClass += ' dev-row';

    const rankDisplay = idx < 3 ? `<span style="font-size:17px;">${medals[idx]}</span>` : `#${idx + 1}`;
    const eliteBadge = idx < 3 ? '<span class="elite-badge">Элита</span>' : '';
    const devBadge = isDev ? '<span class="dev-badge">Разработчик</span>' : '';
    const formattedScore = formatBigNumber(item.score);

    html += `
      <a class="${rowClass}" ${clickAttr} title="${item.name} — ${item.score}">
        <div class="lb-rank-num">${rankDisplay}</div>
        <div class="lb-user">
          <img class="lb-ava" src="${item.photo || DEFAULT_AVA}" onerror="this.src='${DEFAULT_AVA}'">
          <div class="lb-info">
            <div class="lb-name">${item.name}</div>
            <div class="lb-badges-row">
              ${eliteBadge}
              ${devBadge}
              <span class="lb-sub">${subText}</span>
            </div>
          </div>
        </div>
        <div class="lb-score">${formattedScore}</div>
      </a>
    `;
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
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  if (updEl) updEl.innerText = `Обновлено в ${hh}:${mm} (автообновление каждые 5 мин)`;

  if (document.getElementById('lb-modal').style.display === 'flex') {
    renderLeaderboardList(fullLeaderboard);
  }
}

async function openLeaderboard() {
  document.getElementById('lb-modal').style.display = 'flex';
  fullLeaderboard = mergeLocalPlayer(fullLeaderboard);
  renderLeaderboardList(fullLeaderboard);
  if (!playerProfile.vkId && window.vkBridge) {
    await fetchVKUser();
  }
  await refreshLeaderboardData();
}

setInterval(() => {
  refreshLeaderboardData();
}, 300000);

function runWithAd(rewardCallback) {
  if (!isVK || !window.vkBridge) {
    rewardCallback();
    return;
  }
  vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' })
    .then(data => {
      if (data.result) rewardCallback();
    })
    .catch(() => {
      alert('Реклама сейчас недоступна, попробуйте через минуту.');
    });
}

function shareScore() {
  const rankText = (typeof RANKS !== 'undefined' && RANKS[curRankIdx]) ? ` (${RANKS[curRankIdx].title})` : '';
  const topScore = formatBigNumber(Math.max(score, best));
  const appLink = 'https://vk.com' + '/app54955710';
  const text = `Мой рекорд в игре «Эволюция Монет» — ${topScore} очков${rankText}! Сможешь обогнать меня?`;

  if (isVK && window.vkBridge) {
    vkBridge.send('VKWebAppShowWallPostBox', {
      message: text,
      attachments: appLink
    }).catch(() => {
      openFallbackShare(text, appLink);
    });
  } else {
    openFallbackShare(text, appLink);
  }
}

function openFallbackShare(text, appLink) {
  const shareUrl = 'https://vk.com' + '/share.php?url=' + encodeURIComponent(appLink) + '&title=' + encodeURIComponent(text);
  window.open(shareUrl, '_blank');
}
