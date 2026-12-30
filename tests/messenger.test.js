/*
 * Автотесты фронта «Спастись 8 марта»: связь с ботом в Telegram и MAX
 * (messenger.js), настройки (config.js) и разметка index.html.
 * Запуск: node tests/messenger.test.js
 *
 * SDK мессенджеров и window в Node.js подменяются заглушками — без браузера,
 * без npm и без зависимостей. Имена проверок русские (как в остальных фронтах);
 * в консоли Windows они могут печататься кракозябрами из-за кодовой страницы,
 * на результат это не влияет.
 */
const fs = require('fs');
const path = require('path');

const FRONT = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(FRONT, name), 'utf8');

const baseConfig = require(path.join(FRONT, 'config.js'));
// messenger.js читает CONFIG из глобальной области (в браузере его задаёт config.js)
global.CONFIG = Object.assign({}, baseConfig);
const messenger = require(path.join(FRONT, 'messenger.js'));

let failed = 0;
const check = (name, cond, extra) => {
  if (cond) console.log('OK   ' + name);
  else {
    failed += 1;
    console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
  }
};
const section = (title) => console.log('\n== ' + title + ' ==');

/*
 * Заглушка window с SDK мессенджеров и счётчиками вызовов.
 *   makeEnv({ telegram: true })            — Telegram с полным набором методов
 *   makeEnv({ telegram: { sendData: false } }) — Telegram без части методов
 *   makeEnv({ max: true })                 — MAX с полным набором методов
 *   makeEnv({})                            — обычный браузер (SDK подключены, initData пуст)
 */
function makeEnv(opts) {
  const o = opts || {};
  const calls = {
    sendData: [], close: 0, windowClose: 0, openMaxLink: [], fetch: [],
    alert: [], ready: [], expand: 0, swipes: 0,
  };
  const win = {
    alert(text) { calls.alert.push(text); },
    close() { calls.windowClose += 1; },
    fetch(url, init) { calls.fetch.push({ url: url, init: init }); return { catch() {} }; },
  };

  /*
   * telegram-web-app.js подключён всегда: вне Telegram initData пуст, а platform
   * равен 'unknown'. Заполненный initData/platform — только если Telegram задан явно
   * (makeEnv({ telegram: true }) или makeEnv({ telegram: {...} })).
   */
  const tgExplicit = o.telegram === true || typeof o.telegram === 'object';
  const tgOpt = o.telegram === true ? {} : (o.telegram || {});
  const tg = {
    initData: tgOpt.initData !== undefined ? tgOpt.initData : (tgExplicit ? 'query_id=tg' : ''),
    platform: tgOpt.platform !== undefined ? tgOpt.platform : (tgExplicit ? 'android' : 'unknown'),
  };
  if (tgOpt.sendData !== false) tg.sendData = (data) => calls.sendData.push(data);
  if (tgOpt.close !== false) tg.close = () => { calls.close += 1; };
  if (tgOpt.ready !== false) tg.ready = () => calls.ready.push('tg');
  if (tgOpt.expand !== false) tg.expand = () => { calls.expand += 1; };
  if (tgOpt.swipes !== false) tg.disableVerticalSwipes = () => { calls.swipes += 1; };
  win.Telegram = { WebApp: tg };

  if (o.max) {
    const maxOpt = o.max === true ? {} : o.max;
    const max = { initData: maxOpt.initData !== undefined ? maxOpt.initData : 'max_init_data' };
    if (maxOpt.close !== false) max.close = () => { calls.close += 1; };
    if (maxOpt.ready !== false) max.ready = () => calls.ready.push('max');
    if (maxOpt.swipes !== false) max.disableVerticalSwipes = () => { calls.swipes += 1; };
    if (maxOpt.openMaxLink !== false) max.openMaxLink = (link) => calls.openMaxLink.push(link);
    win.WebApp = max;
  }

  return { win: win, calls: calls };
}

/* Сброс окружения перед каждой проверкой */
function reset(env, configOverrides) {
  delete global.window;
  messenger.resetMessengerState();
  global.CONFIG = Object.assign({}, baseConfig, configOverrides || {});
  if (env) global.window = env.win;
  return env;
}

/* Обычный браузер: оба SDK подключены, но initData пуст, platform 'unknown' */
function browserEnv() {
  const env = makeEnv({ telegram: { initData: '', platform: 'unknown' }, max: { initData: '' } });
  return env;
}

const WIN_PAYLOAD = '{"game":"save8mart","result":"win"}';

/* ============================ config.js ============================ */

section('config.js');
check('GAME_ID = save8mart', baseConfig.GAME_ID === 'save8mart', baseConfig.GAME_ID);
check('RESULT_WIN = win', baseConfig.RESULT_WIN === 'win', baseConfig.RESULT_WIN);
check('MAX_RESULT_URL по умолчанию пуст', baseConfig.MAX_RESULT_URL === '', baseConfig.MAX_RESULT_URL);
check('MAX_BOT_URL по умолчанию пуст', baseConfig.MAX_BOT_URL === '', baseConfig.MAX_BOT_URL);

/* ============================ payload ============================ */

section('payload');
reset(null);
check('buildPayload(win) — JSON как ждёт сервер', messenger.buildPayload('win') === WIN_PAYLOAD,
  messenger.buildPayload('win'));
check('buildPayload(lose)', messenger.buildPayload('lose') === '{"game":"save8mart","result":"lose"}',
  messenger.buildPayload('lose'));
const maxPayload = messenger.buildMaxPayload('win', 'init=1');
check('buildMaxPayload: initData + game + result',
  maxPayload.initData === 'init=1' && maxPayload.game === 'save8mart' && maxPayload.result === 'win', maxPayload);
const maxPayloadEmpty = messenger.buildMaxPayload('win', null);
check('buildMaxPayload без initData — пустая строка', maxPayloadEmpty.initData === '', maxPayloadEmpty);

/* ============================ getMessenger ============================ */

section('getMessenger');
reset(null);
check('без window — обычный браузер', messenger.getMessenger() === '', messenger.getMessenger());

reset(makeEnv({ telegram: true }));
check('Telegram: initData заполнен', messenger.getMessenger() === 'telegram', messenger.getMessenger());

reset(makeEnv({ telegram: { initData: '', platform: 'android' } }));
check('Telegram: пустой initData, но platform заполнен', messenger.getMessenger() === 'telegram',
  messenger.getMessenger());

reset(makeEnv({ telegram: { initData: '', platform: 'unknown' } }));
check('Telegram: пустой initData и platform unknown — не Telegram', messenger.getMessenger() === '',
  messenger.getMessenger());

reset(makeEnv({ telegram: { initData: '', platform: 'unknown' }, max: true }));
check('MAX: initData заполнен', messenger.getMessenger() === 'max', messenger.getMessenger());

reset(makeEnv({ telegram: true, max: true }));
check('оба SDK заполнены — приоритет у Telegram', messenger.getMessenger() === 'telegram',
  messenger.getMessenger());

reset(browserEnv());
check('браузер: ни Telegram, ни MAX', messenger.getMessenger() === '', messenger.getMessenger());
check('getWebApp(): в браузере null', messenger.getWebApp() === null);

reset(makeEnv({ max: true }));
check('getWebApp(): в MAX — window.WebApp', messenger.getWebApp() === global.window.WebApp);

/* ============================ Telegram ============================ */

section('Telegram: отправка результата');
let env = reset(makeEnv({ telegram: true }));
messenger.sendWinResult();
check('sendData вызван один раз', env.calls.sendData.length === 1, env.calls.sendData.length);
check('sendData получил JSON {"game":"save8mart","result":"win"}',
  env.calls.sendData[0] === WIN_PAYLOAD, env.calls.sendData[0]);
check('после отправки WebApp закрыт', env.calls.close === 1, env.calls.close);
messenger.sendWinResult();
check('повторный клик ничего не отправляет', env.calls.sendData.length === 1, env.calls.sendData.length);

env = reset(makeEnv({ telegram: { sendData: false } }));
messenger.sendWinResult();
check('без sendData — подсказка игроку (alert)', env.calls.alert.length === 1, env.calls.alert.length);
check('без sendData окно не закрывается', env.calls.close === 0 && env.calls.windowClose === 0);

env = reset(makeEnv({ telegram: { initData: '', platform: 'unknown' } }));
messenger.sendWinResult();
check('обычный браузер: alert вместо отправки', env.calls.alert.length === 1, env.calls.alert.length);
check('обычный браузер: ничего не отправлено', env.calls.sendData.length === 0 && env.calls.fetch.length === 0);
check('обычный браузер: окно не закрывается', env.calls.close === 0 && env.calls.windowClose === 0);

/* ============================ MAX ============================ */

section('MAX: отправка результата');
const RESULT_URL = 'https://max-bot.example.test/save8mart/result';
const BOT_URL = 'https://max.ru/sushi_master_bot';

env = reset(makeEnv({ max: true }), { MAX_RESULT_URL: RESULT_URL });
messenger.sendWinResult();
check('MAX_RESULT_URL: один POST', env.calls.fetch.length === 1, env.calls.fetch.length);
const post = env.calls.fetch[0] || { url: '', init: {} };
check('MAX_RESULT_URL: адрес из конфига', post.url === RESULT_URL, post.url);
check('MAX_RESULT_URL: метод POST', post.init.method === 'POST', post.init.method);
check('MAX_RESULT_URL: Content-Type application/json',
  post.init.headers && post.init.headers['Content-Type'] === 'application/json', post.init.headers);
check('MAX_RESULT_URL: keepalive (запрос уходит при закрытии окна)', post.init.keepalive === true,
  post.init.keepalive);
let body = {};
try { body = JSON.parse(post.init.body); } catch (e) { body = {}; }
check('MAX_RESULT_URL: тело { initData, game, result }',
  body.initData === 'max_init_data' && body.game === 'save8mart' && body.result === 'win', body);
check('MAX_RESULT_URL: после отправки WebApp закрыт', env.calls.close === 1, env.calls.close);
messenger.sendWinResult();
check('MAX_RESULT_URL: повторный клик ничего не отправляет', env.calls.fetch.length === 1,
  env.calls.fetch.length);

env = reset(makeEnv({ max: true }), { MAX_BOT_URL: BOT_URL });
messenger.sendWinResult();
check('MAX_BOT_URL: открыт чат бота со start=save8mart_win',
  env.calls.openMaxLink.length === 1 && env.calls.openMaxLink[0] === BOT_URL + '?start=save8mart_win',
  env.calls.openMaxLink);
check('MAX_BOT_URL: POST не отправляется', env.calls.fetch.length === 0, env.calls.fetch.length);
check('MAX_BOT_URL: после отправки WebApp закрыт', env.calls.close === 1, env.calls.close);

env = reset(makeEnv({ max: true }), { MAX_BOT_URL: BOT_URL + '?utm=game' });
messenger.sendWinResult();
check('MAX_BOT_URL со своими параметрами — добавляется &start=',
  env.calls.openMaxLink[0] === BOT_URL + '?utm=game&start=save8mart_win', env.calls.openMaxLink);

env = reset(makeEnv({ max: true }), { MAX_RESULT_URL: RESULT_URL, MAX_BOT_URL: BOT_URL });
messenger.sendWinResult();
check('MAX: при обоих адресах используется MAX_RESULT_URL',
  env.calls.fetch.length === 1 && env.calls.openMaxLink.length === 0);

env = reset(makeEnv({ max: true }));
messenger.sendWinResult();
check('MAX без настроек: ничего не отправлено и окно не закрыто',
  env.calls.fetch.length === 0 && env.calls.openMaxLink.length === 0
  && env.calls.close === 0 && env.calls.windowClose === 0 && env.calls.alert.length === 0);
messenger.sendWinResult();
check('MAX без настроек: повторный клик тоже молчит', env.calls.fetch.length === 0);

/* ============================ exitGame / init ============================ */

section('exitGame и initMessengerWebApp');
env = reset(makeEnv({ telegram: true }));
messenger.exitGame();
check('exitGame: Telegram — Telegram.WebApp.close()', env.calls.close === 1 && env.calls.windowClose === 0);

env = reset(makeEnv({ max: true }));
messenger.exitGame();
check('exitGame: MAX — window.WebApp.close()', env.calls.close === 1 && env.calls.windowClose === 0);

env = reset(browserEnv());
messenger.exitGame();
check('exitGame: браузер — window.close()', env.calls.windowClose === 1 && env.calls.close === 0);

env = reset(makeEnv({ telegram: true }));
messenger.initMessengerWebApp();
check('initMessengerWebApp: Telegram — ready/expand/disableVerticalSwipes',
  env.calls.ready.indexOf('tg') !== -1 && env.calls.expand === 1 && env.calls.swipes === 1,
  { ready: env.calls.ready, expand: env.calls.expand, swipes: env.calls.swipes });

env = reset(makeEnv({ max: true }));
messenger.initMessengerWebApp();
check('initMessengerWebApp: MAX — ready/disableVerticalSwipes, без expand',
  env.calls.ready.indexOf('max') !== -1 && env.calls.swipes === 1 && env.calls.expand === 0,
  { ready: env.calls.ready, expand: env.calls.expand, swipes: env.calls.swipes });

env = reset(browserEnv());
messenger.initMessengerWebApp();
check('initMessengerWebApp: в браузере SDK не дёргаются',
  env.calls.ready.length === 0 && env.calls.expand === 0 && env.calls.swipes === 0,
  { ready: env.calls.ready, expand: env.calls.expand, swipes: env.calls.swipes });

env = reset(makeEnv({
  telegram: { ready: false, expand: false, swipes: false },
  max: { ready: false, swipes: false },
}));
let initThrew = false;
try { messenger.initMessengerWebApp(); } catch (e) { initThrew = true; }
check('initMessengerWebApp: без методов SDK не падает', initThrew === false);

env = reset(null);
initThrew = false;
try { messenger.initMessengerWebApp(); } catch (e) { initThrew = true; }
check('initMessengerWebApp: без window не падает', initThrew === false);

/* ============================ index.html ============================ */

section('index.html и ассеты');
const html = read('index.html');
check('подключён telegram-web-app.js', html.indexOf('telegram.org/js/telegram-web-app.js') !== -1);
check('подключён MAX Bridge', html.indexOf('https://st.max.ru/js/max-web-app.js') !== -1);
check('подключён config.js', /<script src="config\.js"><\/script>/.test(html));
check('подключён messenger.js', /<script src="messenger\.js"><\/script>/.test(html));
check('старый sendData("1") убран', html.indexOf('sendData(') === -1);
check('кнопка победы отправляет результат через sendWinResult',
  /getElementById\('exit-game-win'\)\.addEventListener\('click',\s*sendWinResult\)/.test(html));
check('WebApp инициализируется через initMessengerWebApp', /initMessengerWebApp\(\);/.test(html));
check('экраны победы и поражения на месте',
  html.indexOf('id="exit-game-win"') !== -1 && html.indexOf('id="restart-game-lose"') !== -1);
check('config.js и messenger.js подключены в <head>, до инлайновых скриптов',
  html.indexOf('src="config.js"') !== -1
  && html.indexOf('src="messenger.js"') !== -1
  && html.indexOf('src="config.js"') < html.indexOf('start-screen-id')
  && html.indexOf('src="messenger.js"') < html.indexOf('start-screen-id'));

const localRefs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((u) => !/^https?:/.test(u));
const missingRefs = localRefs.filter((rel) => !fs.existsSync(path.join(FRONT, rel)));
check('все локальные ассеты из index.html на месте', missingRefs.length === 0, missingRefs);

const css = read('main.css');
const cssRefs = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
const missingCss = cssRefs.filter((rel) => !fs.existsSync(path.join(FRONT, rel)));
check('все ассеты из main.css на месте', missingCss.length === 0, missingCss);

/* ============================ Итог ============================ */

console.log('');
if (failed > 0) {
  console.log('FAILED: ' + failed);
  process.exit(1);
}
console.log('ALL OK');
