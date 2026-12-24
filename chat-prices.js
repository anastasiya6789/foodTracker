'use strict';

// The assistant runs in the shopper's own chat. No account data, delivery
// address, recipe names, other store offers or user profile enter a request.
const ChatPrices = (() => {
  const { foods, stores } = typeof module === 'undefined' ? FoodData : require('./data.js');
  const parser = typeof module === 'undefined' ? ShopPrices : require('./extension/parse.js');
  const available = (store, city) => city === 'Ростов-на-Дону' && ['samokat', 'lavka'].includes(store);
  const localDay = (now) => new Date(now).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' });
  function request(store, city, rows, now = Date.now()) {
    if (!available(store, city) || !rows.length) return '';
    const shopping = rows.map(({ id, g }) => {
      const qty = id === 'egg' ? `${g / 50} шт.` : `${g} ${foods[id].unit}`;
      return `${foods[id].name} — ${qty}`;
    });
    const source = store === 'samokat' ? 'подключённый MCP Самоката' : 'агента Яндекс Лавки в Алисе AI';
    return `Проверь через ${source} цены для моего адреса в городе ${city}. Только просмотр. Если нужно, уточни адрес в чате. Не меняй адрес и корзину, не оформляй заказ. Не пиши в ответе адрес, телефон или данные аккаунта.
Если нет доступа к актуальной витрине этого магазина по нужному адресу, сообщи об этом без цен. Не придумывай данные, не используй интернет-поиск и другие магазины.

Список покупок с общим количеством каждого продукта
${shopping.join('\n')}

Для каждого продукта найди в наличии наиболее выгодные целые упаковки на нужное количество. Можно дать до двух разных фасовок, каждую отдельной строкой. Бери цену одной упаковки без подписки, промокода и условий по количеству. Пропусти недоступные товары, аналоги, готовые блюда и товары с неизвестной ценой за упаковку.
Начни ответ с этой строки
${stores[store]} | ${city} | ${localDay(now)}
Дальше используй такой формат для каждого товара
Название из списка | масса или объём упаковки | цена за одну упаковку в ₽ | ккал на 100 г или 100 мл
Повтори названия из списка точно. Для яиц пиши шт., для молока и масла мл, для остального г. Калорийность бери только из карточки и пиши с единицей «ккал/100 г» или «ккал/100 мл». Если её нет, поставь прочерк. Не пиши сумму за несколько упаковок.`;
  }
  const clean = (text) =>
    text
      .toLowerCase()
      .replaceAll('ё', 'е')
      .replace(/[*`]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/(\d)\.(\d)/g, '$1,$2')
      .replace(/\s+%/g, '%')
      .trim();
  const names = Object.fromEntries(Object.entries(foods).map(([id, f]) => [id, clean(f.name)]));
  const sources = new Map(Object.entries(stores).map(([id, name]) => [clean(name), id]));
  sources.set('лавка', 'lavka');
  const number = (s) => Number(s.replace(',', '.'));
  // Anchor every line to a requested ingredient and to explicit units.
  // Never combine price, weight or calories across lines of a chat reply.
  function readRow(text, requested) {
    if (/\d\s*[*×хx]\s*\d|-\d|\d+\s*(?:₽|руб\.?)\s*\/|\d{6}/i.test(text)) return null;
    const line = clean(text)
      .replace(/^(?:[-–—•]|\d+[.)])\s*/, '')
      .replace(/^\|\s*|\s*\|$/g, '');
    const id = requested.find(
      (id) => line.startsWith(names[id]) && /^[\s|;:–—-]/.test(line.slice(names[id].length)),
    );
    if (!id) return null;
    const rest = line.slice(names[id].length).replace(/^[ |;:–—-]+/, '');
    const values = rest.match(
      /^(\d{1,5}(?:,\d{1,3})?)\s*(кг|г|гр|мл|л|шт\.?)[ |;–—-]+((?:\d \d{3}|\d{1,4})(?:,\d{1,2})?)\s*(₽|руб\.?|р\.?)?(?:[ |;]+(.+))?$/,
    );
    if (!values) return null;
    const [, weight, unit, price, currency, energy] = values;
    if (!currency && !/[|;]/.test(rest)) return null;
    if (
      id === 'egg'
        ? !unit.startsWith('шт')
        : foods[id].unit === 'мл'
          ? !['мл', 'л'].includes(unit)
          : !['г', 'гр', 'кг'].includes(unit)
    )
      return null;
    if (id === 'egg' && number(weight) % 1) return null;
    const factor = id === 'egg' ? 50 : ['кг', 'л'].includes(unit) ? 1000 : 1;
    const pack = number(weight) * factor;
    if (Math.abs(Math.round(pack) - pack) > 1e-6) return null;
    const row = { id, pack: Math.round(pack), price: number(price.replace(' ', '')) };
    if (energy && !/^([-–—]|нет данных|н\/д)$/.test(energy)) {
      const bareKcal = /^[0-9]{1,3}(?:,[0-9]{1,2})?$/.test(energy) && rest.split(/[|;]/).length === 3;
      const nutrition = (bareKcal ? energy + ' ккал' : energy).match(
        /^(\d{1,3}(?:,\d{1,2})?)\s*ккал(?:\s*(?:на|\/)\s*100\s*(г|мл))?\.?$/,
      );
      if (!nutrition) return null;
      // Do not convert a label per 100 g into one per 100 ml.
      if (!nutrition[2] || nutrition[2] === foods[id].unit) row.kcal = number(nutrition[1]);
    }
    return parser.valid(row) ? row : null;
  }
  function parse(store, city, needed, answer, now = Date.now()) {
    if (!available(store, city) || !needed.length) return { error: 'Для этого списка запрос недоступен.' };
    const requested = needed.map((r) => r.id);
    const matches = [];
    let header = false;
    for (const raw of String(answer).slice(0, 45000).split(/\r?\n/)) {
      if (raw.length > 220) continue;
      const title = raw
        .replace(/[*`#]/g, '')
        .trim()
        .replace(/^\||\|$/g, '')
        .trim();
      const parts = title.split(/\s*[|;]\s*/);
      const source = sources.get(clean(parts[0]));
      if (source && parts.length >= 2) {
        if (source !== store || clean(parts[1]) !== clean(city))
          return {
            error:
              'В ответе другой магазин или город. Нужен свежий ответ для «' +
              stores[store] +
              '» в Ростове-на-Дону.',
          };
        if (parts[2] && parts[2] !== localDay(now))
          return { error: 'Дата в ответе отличается от сегодняшней. Запроси цены заново.' };
        header = !!parts[2];
        continue;
      }
      const row = readRow(raw, requested);
      if (row) matches.push(row);
    }
    const rows = parser.unique(matches);
    if (!rows.length)
      return {
        error:
          'Не нашлось цен для этого списка. Вставь ответ с названием из запроса, фасовкой и ценой за пачку. Например, «Рис | 900 г | 89 ₽».',
      };
    const missing = requested.filter((id) => !rows.some((r) => r.id === id));
    return { rows, missing, header };
  }
  return { available, request, parse };
})();
if (typeof module !== 'undefined') module.exports = ChatPrices;
