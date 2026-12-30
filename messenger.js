/*
 * Связь игры «Спастись 8 марта» с ботом: Telegram и MAX.
 *
 * Сайт один и тот же для обоих мессенджеров: в index.html подключены оба SDK —
 * Telegram (https://telegram.org/js/telegram-web-app.js) и MAX Bridge
 * (https://st.max.ru/js/max-web-app.js). Внутри своего клиента заполнен только
 * один initData, по нему getMessenger() и определяет мессенджер (подробности —
 * в README, раздел «Telegram и MAX»).
 *
 * Результат партии — та же строка, что ждёт бот (Core/save8mart_core/save8mart.py):
 *   {"game":"save8mart","result":"win"}
 * В Telegram она уходит через Telegram.WebApp.sendData, в MAX — через
 * sendMaxResult() (sendData в MAX Bridge нет).
 *
 * Функции отправки экспортируются через module.exports для автотестов в Node.js:
 * SDK мессенджеров берутся из окружения только если они там есть, поэтому файл
 * грузится без браузера.
 */

/* ======================= Telegram / MAX ======================= */

function getWindow() {
  return typeof window !== 'undefined' ? window : null;
}

/* Telegram WebApp (https://telegram.org/js/telegram-web-app.js) */
function getTg() {
  const w = getWindow();
  if (!w || !w.Telegram || !w.Telegram.WebApp) return null;
  return w.Telegram.WebApp;
}

/* MAX Bridge (https://st.max.ru/js/max-web-app.js): глобальный window.WebApp */
function getMax() {
  const w = getWindow();
  if (!w || !w.WebApp) return null;
  return w.WebApp;
}

/*
 * Признак Telegram помимо initData: SDK telegram-web-app.js заполняет platform
 * ('android', 'ios', 'tdesktop', 'weba' и т.п.) только внутри клиента Telegram,
 * а в обычном браузере и внутри MAX там 'unknown'. Нужен на случай, когда
 * initData пуст (например, страницу открыли по прямой ссылке) — иначе игра
 * считала бы, что она вне мессенджера, и молча ничего не отправляла.
 */
function isTelegramPlatform(tg) {
  const platform = tg && tg.platform;
  return typeof platform === 'string' && platform !== '' && platform !== 'unknown';
}

/*
 * В каком мессенджере открыта игра: 'telegram', 'max' или '' (обычный браузер).
 * Оба SDK подключены в index.html всегда, но initData заполнен только у того
 * WebApp, в чьём клиенте открыт сайт, — по непустой строке initData платформа
 * и определяется (вне мессенджеров она пустая у обоих).
 */
function getMessenger() {
  const tg = getTg();
  if (tg && (tg.initData || isTelegramPlatform(tg))) return 'telegram';
  const max = getMax();
  if (max && max.initData) return 'max';
  return '';
}

/* WebApp активного мессенджера */
function getWebApp() {
  const kind = getMessenger();
  if (kind === 'telegram') return getTg();
  if (kind === 'max') return getMax();
  return null;
}

/*
 * Инициализация WebApp того мессенджера, из которого открыта игра.
 * Вызывается один раз при загрузке страницы (последний <script> в index.html).
 * Методы дёргаются только у SDK активного мессенджера: в браузере (и у чужого
 * SDK) это были бы пустые заглушки.
 */
function initMessengerWebApp() {
  const kind = getMessenger();

  /* Telegram: разворачиваем окно на весь экран */
  if (kind === 'telegram') {
    const tg = getTg();
    try { if (typeof tg.ready === 'function') tg.ready(); } catch (e) { /* ... */ }
    try { if (typeof tg.expand === 'function') tg.expand(); } catch (e) { /* ... */ }
    try {
      if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
    } catch (e) { /* ... */ }
    return;
  }

  /* MAX: expand и viewportChanged в MAX Bridge нет, есть ready() и блокировка свайпов */
  if (kind === 'max') {
    const max = getMax();
    try { if (typeof max.ready === 'function') max.ready(); } catch (e) { /* ... */ }
    try {
      if (typeof max.disableVerticalSwipes === 'function') max.disableVerticalSwipes();
    } catch (e) { /* ... */ }
  }
}

/* ======================= Отправка результата ======================= */

/*
 * Строка результата для Telegram: JSON, который разбирает сервер
 * (detect_save8mart_result в Core/save8mart_core/save8mart.py).
 */
function buildPayload(result) {
  return JSON.stringify({ game: CONFIG.GAME_ID, result: result });
}

/* Тело POST-запроса для приёмника на сервере MAX-бота (CONFIG.MAX_RESULT_URL) */
function buildMaxPayload(result, initData) {
  return { initData: initData || '', game: CONFIG.GAME_ID, result: result };
}

/* Результат уже ушёл боту — повторный клик по кнопке ничего не отправляет */
let resultSent = false;

/* Победа: единственный результат, который отправляет эта версия фронта.
   Проигрыш остаётся в игре — на экране поражения «Попробовать снова». */
function sendWinResult() {
  sendResult(CONFIG.RESULT_WIN);
}

/*
 * Отправка результата боту. После передачи данных игру закрываем (exitGame):
 * игрок возвращается в чат с ботом, где его уже ждёт промокод.
 *
 * Telegram — строка уходит через Telegram.WebApp.sendData. В MAX Bridge такого
 * метода нет, поэтому в MAX результат отправляется через sendMaxResult().
 * В обычном браузере отправлять некуда — показываем подсказку.
 */
function sendResult(result) {
  if (resultSent) return;

  const kind = getMessenger();
  if (kind === 'telegram') {
    const tg = getTg();
    if (tg && typeof tg.sendData === 'function') {
      tg.sendData(buildPayload(result));
      resultSent = true;
      exitGame();
      return;
    }
    /* Клиент Telegram, но SDK не загрузился — sendData вызвать нечем */
    showSendError('Не удалось передать результат: не загрузился telegram-web-app.js. '
      + 'Обнови страницу и попробуй ещё раз.');
    return;
  }
  if (kind === 'max') { sendMaxResult(result); return; }

  /* Ни Telegram, ни MAX: отправлять некуда — молчать нельзя, игрок не поймёт,
     почему промокод не пришёл (обычно это открытие игры по прямой ссылке или
     незагрузившийся telegram-web-app.js). */
  showSendError('Результат не передан: игра открыта не в Telegram и не в MAX. '
    + 'Открой игру кнопкой в чате с ботом и попробуй ещё раз.');
}

/*
 * Показать игроку, что результат не ушёл боту. alert в WebView мессенджеров
 * работает; если его нет — пишем в консоль, чтобы причина не потерялась.
 */
function showSendError(text) {
  const w = getWindow();
  if (w && typeof w.alert === 'function') {
    try { w.alert(text); return; } catch (e) { /* ... */ }
  }
  if (typeof console !== 'undefined' && console.warn) console.warn(text);
}

/*
 * MAX: результат на сервер MAX-бота (CONFIG.MAX_RESULT_URL) либо, если он не
 * задан, открытие чата бота со start-параметром (CONFIG.MAX_BOT_URL) — см.
 * пояснения к этим настройкам в config.js. Окно после отправки закрываем.
 * Если не задано ни то, ни другое — ничего не отправляем (как в браузере).
 */
function sendMaxResult(result) {
  const w = getWindow();
  const max = getMax();
  const resultUrl = CONFIG.MAX_RESULT_URL ? String(CONFIG.MAX_RESULT_URL) : '';

  if (resultUrl) {
    if (w && typeof w.fetch === 'function') {
      try {
        /* keepalive: запрос уходит, даже если WebApp закроется сразу после клика */
        const request = w.fetch(resultUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildMaxPayload(result, max && max.initData ? max.initData : '')),
          keepalive: true,
        });
        if (request && typeof request.catch === 'function') request.catch(() => {});
      } catch (e) { /* сеть не критична: игру всё равно закрываем */ }
    }
    resultSent = true;
    exitGame();
    return;
  }

  const botUrl = CONFIG.MAX_BOT_URL ? String(CONFIG.MAX_BOT_URL) : '';
  if (botUrl) {
    const start = CONFIG.GAME_ID + '_' + result;
    const link = botUrl + (botUrl.indexOf('?') === -1 ? '?' : '&')
      + 'start=' + encodeURIComponent(start);
    try {
      if (max && typeof max.openMaxLink === 'function') max.openMaxLink(link);
    } catch (e) { /* ... */ }
    resultSent = true;
    exitGame();
  }
}

/* Закрыть WebApp: в Telegram и MAX — своим методом, в браузере — окно */
function exitGame() {
  const kind = getMessenger();
  if (kind === 'telegram') {
    const tg = getTg();
    if (tg && typeof tg.close === 'function') {
      tg.close();
      return;
    }
  }
  if (kind === 'max') {
    const max = getMax();
    if (max && typeof max.close === 'function') {
      max.close();
      return;
    }
  }
  const w = getWindow();
  if (w && typeof w.close === 'function') w.close();
}

/* Экспорт для автотестов в Node.js (в браузере module не определён) */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getMessenger: getMessenger,
    getWebApp: getWebApp,
    initMessengerWebApp: initMessengerWebApp,
    buildPayload: buildPayload,
    buildMaxPayload: buildMaxPayload,
    sendResult: sendResult,
    sendWinResult: sendWinResult,
    sendMaxResult: sendMaxResult,
    exitGame: exitGame,
    resetMessengerState: function () { resultSent = false; },
  };
}
