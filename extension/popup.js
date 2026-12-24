'use strict';
const form = document.querySelector('form'),
  shop = document.querySelector('#shop'),
  city = document.querySelector('#city'),
  review = document.querySelector('#review'),
  note = document.querySelector('#note');
const names = {
  magnit: 'Магнит',
  five: 'Пятёрочка',
  lenta: 'Лента',
  samokat: 'Самокат',
  lavka: 'Яндекс Лавка',
  chizhik: 'Чижик',
};
const hosts = {
  'magnit.ru': 'magnit',
  '5ka.ru': 'five',
  'lenta.com': 'lenta',
  'samokat.ru': 'samokat',
  'www.samokat.ru': 'samokat',
  'lavka.yandex.ru': 'lavka',
  'chizhikmagazin.ru': 'chizhik',
  'www.chizhikmagazin.ru': 'chizhik',
};
async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = new URL(tab?.url || 'about:blank'),
    store = hosts[url.hostname];
  if (url.protocol !== 'https:' || !store) {
    shop.textContent =
      'Открой корзину или товары на сайте одной из шести сетей. Затем нажми на значок дополнения.';
    return;
  }
  shop.textContent = names[store] + ' · ' + url.hostname;
  if (!['magnit', 'five'].includes(store)) {
    city.querySelector('option:last-child').remove();
    city.value = 'Ростов-на-Дону';
  }
  form.hidden = false;
  let packet;
  city.onchange = () => {
    packet = null;
    review.hidden = true;
    note.textContent = '';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    review.hidden = true;
    packet = null;
    button.disabled = true;
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['parse.js', 'collect.js'],
      });
      if (result?.host !== url.hostname || !result.rows.length) {
        note.textContent =
          'Нет подходящих карточек. Покажи цену и вес на странице или загрузи скриншот в планировщике.';
        return;
      }
      packet = { city: city.value, store, rows: result.rows, at: Date.now() };
      note.textContent = 'Найдено предложений · ' + packet.rows.length;
      review.hidden = false;
    } catch {
      note.textContent = 'Не удалось прочитать товары. Открой каталог магазина и повтори.';
    } finally {
      button.disabled = false;
    }
  };
  review.onclick = () => {
    if (!packet) return;
    chrome.tabs.create({
      url:
        'https://anastasiya6789.github.io/foodTracker/#offers=' + encodeURIComponent(JSON.stringify(packet)),
    });
  };
}
start().catch(() => {
  shop.textContent = 'Открой страницу магазина и повтори.';
});
