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
};
const hosts = {
  'magnit.ru': 'magnit',
  '5ka.ru': 'five',
  'lenta.com': 'lenta',
  'samokat.ru': 'samokat',
  'www.samokat.ru': 'samokat',
  'lavka.yandex.ru': 'lavka',
};
const labels = {
  curd: 'Творог 5%',
  flour: 'Мука пшеничная',
  egg: 'Яйца куриные',
  sour: 'Сметана 15%',
  berries: 'Ягоды замороженные',
  oil: 'Масло подсолнечное',
  chicken: 'Филе куриной грудки',
  buck: 'Гречка',
  tomato: 'Помидоры',
  cucumber: 'Огурцы',
  greens: 'Салат листовой',
  salmon: 'Лосось для запекания',
  broccoli: 'Брокколи замороженная',
  potato: 'Картофель',
  lemon: 'Лимон',
  oats: 'Овсяные хлопья',
  banana: 'Бананы',
  nuts: 'Грецкие орехи',
  honey: 'Мёд',
  milk: 'Молоко 2,5%',
  pasta: 'Макароны',
  cheese: 'Сыр полутвёрдый',
  feta: 'Фета',
  chickpeas: 'Нут сухой',
  bread: 'Хлеб пшеничный',
  beef: 'Фарш говяжий',
  rice: 'Рис',
  carrot: 'Морковь',
  peas: 'Горошек замороженный',
  apple: 'Яблоки',
  onion: 'Лук репчатый',
  lentils: 'Чечевица красная',
  fish: 'Филе минтая',
  mushroom: 'Шампиньоны',
  leg: 'Голень куриная',
  beet: 'Свёкла',
  cabbage: 'Капуста белокочанная',
  peanut: 'Арахисовая паста',
  beans: 'Фасоль красная сухая',
  seeds: 'Семечки подсолнечника',
};
const get = (id) => document.getElementById(id);
const app = 'https://anastasiya6789.github.io/foodTracker/';
const rub = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const key = (store, town) => 'pv-delivery:' + store + ':' + town;
function readPacket(store, town) {
  const k = key(store, town);
  const raw = localStorage.getItem(k);
  if (!raw) return null;
  const draft = ShopPrices.transfer(raw);
  if (draft?.city === town && draft.store === store && Date.now() - draft.at < 600000) return draft;
  localStorage.removeItem(k);
  return null;
}
async function start() {
  // Sweep expired drafts on each use. Never persist URLs, address or raw text.
  for (const k of ShopPrices.stores) for (const town of ShopPrices.cities) readPacket(k, town);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = new URL(tab?.url || 'about:blank'),
    store = hosts[url.hostname];
  if (url.protocol !== 'https:' || !Object.hasOwn(hosts, url.hostname)) {
    shop.textContent = 'Открой сайт магазина';
    get('intro').hidden = false;
    return;
  }
  shop.textContent = names[store];
  if (!ShopPrices.inCity(store, 'Батайск')) {
    city.querySelector('option:last-child').remove();
    city.value = 'Ростов-на-Дону';
  } else {
    const drafts = ShopPrices.cities.filter((town) => readPacket(store, town));
    if (drafts.length === 1) city.value = drafts[0];
  }
  form.hidden = false;
  let timeout;
  function show(message = '') {
    clearTimeout(timeout);
    const packet = readPacket(store, city.value);
    note.textContent = message;
    get('draft').hidden = !packet;
    get('scan').textContent = packet ? 'Добавить с этого экрана' : 'Собрать цены';
    get('list').replaceChildren();
    if (!packet) return;
    const end = packet.at + 600000;
    timeout = setTimeout(
      () => show('Прошло 10 минут. Собери актуальные цены заново.'),
      Math.max(1, end - Date.now() + 2),
    );
    get('expiry').textContent =
      'До ' +
      new Date(end).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) +
      ' можно добавить товары с других экранов этого магазина.';
    get('count').textContent = 'Предложений · ' + packet.rows.length;
    for (const [i, row] of packet.rows.entries()) {
      const item = document.createElement('div'),
        name = document.createElement('span'),
        price = document.createElement('strong'),
        remove = document.createElement('button');
      item.className = 'item';
      const size =
        row.id === 'egg'
          ? row.pack / 50 + ' шт.'
          : row.pack + (['milk', 'oil'].includes(row.id) ? ' мл' : ' г');
      name.textContent = labels[row.id] + ' · ' + size;
      price.textContent = rub.format(row.price) + ' ₽';
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Убрать ' + name.textContent);
      remove.onclick = () => {
        packet.rows.splice(i, 1);
        saveDraft(packet.rows.length ? packet : null);
      };
      item.append(name, price, remove);
      get('list').append(item);
    }
  }
  function saveDraft(packet, message) {
    const k = key(store, city.value);
    if (packet) localStorage.setItem(k, '#offers=' + encodeURIComponent(JSON.stringify(packet)));
    else localStorage.removeItem(k);
    show(message);
  }
  show();
  const delivery = get('delivery');
  city.onchange = () => {
    delivery.checked = false;
    show();
  };
  get('clear').onclick = () => {
    delivery.checked = false;
    saveDraft(null, 'Список расширения очищен.');
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const town = city.value;
    if (!delivery.checked || !ShopPrices.inCity(store, town)) return;
    city.disabled = get('scan').disabled = review.disabled = true;
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['parse.js', 'collect.js'],
      });
      if (!result || result.host !== url.hostname) {
        show('Открой каталог магазина. Во время входа или оплаты сбор отключён.');
        return;
      }
      if (!result.rows.length) {
        show('Нет подходящих товаров. Покажи карточки с ценой за одну пачку и её весом.');
        return;
      }
      const old = readPacket(store, town);
      const packet = ShopPrices.batch(old, store, town, result.rows);
      const diff = packet.rows.length - (old?.rows.length || 0);
      saveDraft(
        packet,
        packet.rows.length === 60
          ? 'Собрано 60 предложений. Перенеси их в планировщик.'
          : diff
            ? 'Добавлено · ' + diff
            : 'Эти цены уже в списке.',
      );
    } catch {
      show('Не получилось прочитать товары. Открой каталог и попробуй снова.');
    } finally {
      city.disabled = get('scan').disabled = review.disabled = false;
    }
  };
  review.onclick = async () => {
    if (!delivery.reportValidity()) return;
    const packet = readPacket(store, city.value);
    if (!packet) return show('Список устарел. Собери цены заново.');
    review.disabled = true;
    try {
      await chrome.tabs.create({ url: app + '#offers=' + encodeURIComponent(JSON.stringify(packet)) });
    } catch {
      note.textContent = 'Не удалось открыть планировщик. Попробуй ещё раз.';
    } finally {
      review.disabled = false;
    }
  };
}
start().catch(() => {
  shop.textContent = 'Открой страницу магазина и повтори.';
});
