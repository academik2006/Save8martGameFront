// Настройки игры «Спастись 8 марта» (бренд «Суши Мастер»).
// Версия для другого бренда: заменить картинки в pic/, звуки в music/,
// шрифты в fonts/ и тексты в index.html и phrases.js.
const CONFIG = {
  // ---------- Что уходит боту ----------
  // Формат результата — как в Core/save8mart_core/save8mart.py (сервер
  // LoyaltyBotsServerTelegram): JSON-строка {"game":"save8mart","result":"win"}.
  // Старые "1" / "0" сервер намеренно не принимает: строка из одних цифр — это
  // ещё и номер карточки адвент-календаря.
  GAME_ID: 'save8mart',
  RESULT_WIN: 'win',

  // ---------- Отправка результата боту в MAX ----------
  // В Telegram строка результата уходит через Telegram.WebApp.sendData — настроек
  // не нужно. В MAX Bridge метода sendData нет (https://dev.max.ru/docs/webapps/bridge),
  // поэтому результат доставляется одним из двух способов:
  //   MAX_RESULT_URL — адрес приёмника на сервере MAX-бота: фронт шлёт туда
  //     POST с JSON { initData, game, result }, сервер проверяет подпись initData
  //     (HMAC-SHA256('WebAppData', токен бота), см. https://dev.max.ru/docs/webapps/validation/)
  //     и сам присылает промокод в чат. Способ основной: подпись защищает от подмены.
  //   MAX_BOT_URL — ссылка на бота MAX (https://max.ru/<бот>): если MAX_RESULT_URL
  //     пуст, открывается чат с ботом с параметром ?start=save8mart_win, бот получает
  //     его в start-payload. Работает без сервера, но payload не защищён от подмены.
  // Пустые строки — в MAX кнопка «Забрать промокод» ничего не отправляет и не
  // закрывает окно (как в обычном браузере).
  MAX_RESULT_URL: '',
  MAX_BOT_URL: '',
};

// Для автотестов в Node.js (в браузере module не определён)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
