const isVK = window.location.search.includes('vk_app_id');

(function loadVKBridge() {
  const s = document.createElement('script');
  const domain = 'unpkg.com';
  const pkg = '@vkontakte/vk-bridge/dist/browser.min.js';
  s.src = 'https://' + domain + '/' + pkg;
  s.onload = () => {
    if (window.vkBridge) {
      vkBridge.send('VKWebAppInit').catch(() => {});
    }
  };
  document.head.appendChild(s);
})();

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
  const text = `Я набрал ${score} очков в игре «Эволюция Монет»! Сможешь побить мой рекорд?`;
  if (isVK && window.vkBridge) {
    vkBridge.send('VKWebAppShowWallPostBox', { message: text }).catch(() => {});
  } else {
    alert('Текст для поста ВК:\n\n' + text);
  }
}
