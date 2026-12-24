'use strict';
// A single parser is shared by the app and the optional, user-invoked extension.
// Only an ingredient, pack size, price and optional energy can leave this module.
var ShopPrices = (() => {
  const cities = ['Ростов-на-Дону', 'Батайск'];
  const stores = ['magnit', 'five', 'samokat', 'lavka', 'chizhik', 'lenta'];
  const inCity = (store, city) =>
    cities.includes(city) &&
    stores.includes(store) &&
    (city !== 'Батайск' || ['magnit', 'five'].includes(store));
  const names = {
    curd: /творог(?:\s|,).*?\b5\s*%/,
    flour: /мука.*пшенич/,
    egg: /яйц[ао](?:\s|,)/,
    sour: /сметана.*15\s*%/,
    berries: /ягоды замороженн|ягодн.*смесь|смесь ягод|(?:малин|клубник|черник).*заморож/,
    oil: /масло.*подсолнеч/,
    chicken: /филе.*(?:груд|куриц|курин|цыплен)|грудк.*филе/,
    buck: /гречк|гречнев.*(?:крупа|ядриц)|крупа.*гречнев/,
    tomato: /(?:томат[ыа]?|помидор[ыа]?)(?:\s|,|$)/,
    cucumber: /огурц|огурец/,
    greens: /салат.*(?:листов|айсберг|рукол|руккол)|руккола|рукола/,
    salmon: /лосось для запекания|филе.*(?:лосос|семг)|(?:лосос|семг).*филе/,
    broccoli: /брокколи/,
    potato: /картофел/,
    lemon: /лимон[ы]?(?:\s|,|$)/,
    oats: /овсян.*хлопь|хлопь.*овсян|геркулес/,
    banana: /банан[ы]?(?:\s|,|$)/,
    nuts: /орех.*грецк|грецк.*орех/,
    honey: /мед(?:\s|,)/,
    milk: /молоко.*2[.,]5\s*%/,
    pasta: /макарон|спагетти|пенне|фузилли/,
    cheese: /сыр .*?(?:российск|полутверд|гауда|голландск)/,
    feta: /фета(?:кс|[\s,])/,
    chickpeas: /нут[\s,]/,
    bread: /батон[\s,]|хлеб.*пшенич/,
    beef: /фарш.*говяж|говяж.*фарш|фарш.*говядин/,
    rice: /(?:^|[^а-я])рис(?:\s|,|$)/,
    carrot: /морков/,
    peas: /горошек.*заморож|заморож.*горошек/,
    apple: /яблок[ои]/,
    onion: /лук.*репчат/,
    lentils: /чечевиц.*красн|красн.*чечевиц/,
    fish: /филе.*минта|минта.*филе/,
    mushroom: /шампиньон/,
    leg: /голень.*(?:цыпл|кур)/,
    beet: /свекл/,
    cabbage: /капуст.*белокочан/,
    peanut: /арахисов.*паста|паста.*арахис/,
    beans: /фасол.*красн|красн.*фасол/,
    seeds: /семечк.*подсолнеч|семечк.*очищ|семена подсолнеч/,
  };
  const unavailable =
    /самовывоз|только (?:в |из )?(?:магазин|розниц)|не привез[её]м|недоступ|нет в наличии|нет доставки|без доставки|не достав|нет в продаже|не доступ|нет в доставке|доставка приостановлена/;
  const reject =
    /консерв|маринов|перепел|готовое блюдо|соус|со вкусом|с сахаром|в масле|пюре|йогурт|салат из|жарен|квашен|чипсы|плавлен|желе |копчен|отварн|слабосол|лапша|запекан|пельмен|свинин|варен|пюре|вялен|по карте|по подписке|нет в наличии|распродано|итого|стоимость доставк|за доставк|при покупке|от \d+ шт|скидка от|ул\.|улица|телефон|код входа|пароль/;
  const number = (s) => Number(s.replace(',', '.'));
  const normalized = (s) =>
    s
      .toLowerCase()
      .replaceAll('ё', 'е')
      .replace(/[\u00ad\u200b\u200c\u200d]/g, '')
      .replace(/[\u00a0\u202f\t]/g, ' ')
      .replace(/ +/g, ' ')
      .trim();
  const weight = /(\d{1,5}(?:[.,]\d{1,3})?)\s*(кг|мл|шт|гр|г|л|kg|ml|g|l)(?![а-яa-z])/giu;
  const cost = /(?:^|[^\d.,])(\d{1,4}(?:[,.]\d{1,2})?)\s*(?:₽|руб\.?|р\.?|p\.?)(?![а-яa-z])/giu;
  function valid(r) {
    return (
      !!r &&
      (r.kcal == null || (Number.isFinite(r.kcal) && r.kcal > 0 && r.kcal <= 950)) &&
      Object.hasOwn(names, r.id) &&
      Number.isSafeInteger(r.pack) &&
      r.pack >= 10 &&
      r.pack <= 30000 &&
      (r.id !== 'egg' || (r.pack % 50 === 0 && r.pack <= 3000)) &&
      Number.isFinite(r.price) &&
      r.price >= 1 &&
      r.price <= 9999 &&
      Math.abs(Math.round(r.price * 100) - r.price * 100) < 0.00001
    );
  }
  function product(s) {
    if (unavailable.test(s) || reject.test(s)) return null;
    const energy = s.match(/(\d+(?:[.,]\d+)?)\s*ккал(?:\s*(?:на|\/)\s*100\s*(мл|г))?\s*$/i);
    if (energy) s = s.slice(0, energy.index).trim();
    const found = Object.keys(names).filter((k) => names[k].test(s));
    if (found.length !== 1) return null;
    const id = found[0];
    const packs = [...s.matchAll(weight)];
    if (packs.length !== 1) return null;
    const [whole, n, unit] = packs[0];
    if (
      (id === 'egg') !== (unit === 'шт') ||
      ['milk', 'oil'].includes(id) !== ['мл', 'л', 'ml', 'l'].includes(unit)
    )
      return null;
    const pack = number(n) * (unit === 'шт' ? 50 : ['кг', 'л', 'kg', 'l'].includes(unit) ? 1000 : 1);
    const prices = [...s.matchAll(cost)];
    if (prices.length > 1) return null;
    const fallback = s
      .slice(s.indexOf(whole) + whole.length)
      .match(/^[\s.:;|—–-]*(\d{1,4}(?:[,.]\d{1,2})?)\s*$/);
    const amount = prices[0]?.[1] || fallback?.[1];
    if (!amount || /за кг|\/кг|\/100|[хx×]\s*\d/.test(s)) return null;
    const row = { id, pack, price: number(amount) };
    if (energy) {
      if (energy[2] && energy[2] !== (['milk', 'oil'].includes(id) ? 'мл' : 'г')) return null;
      row.kcal = number(energy[1]);
    }
    return valid(row) ? row : null;
  }
  // A product card is one offer. Never pair a price with the next card or
  // accept the first line before seeing the conditions under the button.
  function card(value) {
    if (typeof value !== 'string' || value.length > 520) return null;
    if (unavailable.test(normalized(value))) return null;
    let s = normalized(value.replace(/[\n\r]+/g, ' ')).replace(/ккал\s*\/\s*100/g, 'ккал на 100');
    if (
      /на перв(?:ый|ом|ые)|перв(?:ый|ого|ые) заказ|новым (?:клиент|покупател)|от \d+ (?:шт|уп)|при заказе|промокод|(?:с|по) (?:карт|подписк|плюс)|кешбэк|недоступ|закончился|нет в продаже|за (?:1 )?(кг|100\s*г)|\/\s*(?:кг|100\s*г)|весов(?:ой|ая|ые)|заказ от|товар закончился|временно нет|от \d+\s*₽|@|\d{6}/.test(
        s,
      )
    )
      return null;
    if ((s.match(/₽|руб(?:\.|лей)?(?![а-я])/g) || []).length !== 1) return null;
    s = s.replace(/(\d) (\d{3}(?:[.,]\d{1,2})?\s*(?:₽|руб))/g, '$1$2');
    // Product details sometimes show the kcal label before the number.
    const nutrition = s.match(
      /на 100\s*(г|мл)\s*[:·]?\s*(?:ккал\s*[:·]?\s*(\d{1,3}(?:[.,]\d+)?)|(\d{1,3}(?:[.,]\d+)?)\s*ккал)/,
    );
    if (nutrition) {
      const amount = nutrition[2] || nutrition[3];
      s = s.slice(0, nutrition.index) + ` ${amount} ккал на 100 ${nutrition[1]}`;
    } else if (/ккал/.test(s) && !/\d+\s*ккал\s*(?:на|\/)\s*100\s*(г|мл)$/.test(s)) {
      s = s.replace(/\d+(?:[.,]\d+)?\s*ккал/g, '');
    }
    return product(s);
  }

  // The draft stays in the extension's own popup storage. A separate key is
  // used per shop/city. Reopening the popup cannot extend its lifetime.
  function batch(previous, store, city, rows, now = Date.now()) {
    if (!inCity(store, city)) return null;
    const validPrevious =
      previous?.store === store &&
      previous.city === city &&
      Number.isSafeInteger(previous.at) &&
      previous.at <= now &&
      now - previous.at < 600000 &&
      Array.isArray(previous.rows);
    const combined = unique([...(validPrevious ? previous.rows : []), ...rows]);
    if (!combined.length) return null;
    return { store, city, rows: combined, at: validPrevious ? previous.at : now };
  }

  function unique(rows) {
    const found = new Map();
    for (const r of rows)
      if (valid(r)) {
        const { id, pack, price } = r;
        const key = [id, pack, price].join('-');
        const kcal = r.kcal ?? found.get(key)?.kcal;
        found.set(key, { id, pack, price, ...(kcal ? { kcal } : {}) });
      }
    return [...found.values()].slice(0, 60);
  }
  function parse(value) {
    const lines = String(value).slice(0, 45000).split(/\r?\n/).map(normalized).filter(Boolean);
    const rows = [];
    for (let i = 0; i < lines.length; i++) {
      let merged = '';
      for (let n = i; n < Math.min(lines.length, i + 4); n++) {
        const line = lines[n];
        if (line.length > 200 || reject.test(line) || line.includes('@') || /\d{6}/.test(line)) break;
        if (n > i && product(line)) break;
        if (n > i && /[а-я]{4}/.test(line) && [...merged.matchAll(weight)].length) break;
        merged = (merged + ' ' + line).trim();
        if (merged.length > 260) break;
        const row = product(merged);
        if (row) {
          const next = lines[n + 1] || '';
          if (!unavailable.test(next) || [...next.matchAll(weight)].length) rows.push(row);
          i = n;
          break;
        }
      }
    }
    return unique(rows);
  }
  function active(saved, now = Date.now()) {
    const out = {};
    if (!Array.isArray(saved)) return out;
    for (const r of saved) {
      if (!valid(r) || !Number.isSafeInteger(r.at) || r.at > now || now - r.at >= 86400000) continue;
      (out[r.id] ??= []).push({
        pack: r.pack,
        price: r.price,
        at: r.at,
        provider: 'personal',
        ...(r.kcal ? { label: { kcal: r.kcal, unit: ['milk', 'oil'].includes(r.id) ? 'мл' : 'г' } } : {}),
      });
    }
    return out;
  }
  function merge(saved, rows, now = Date.now()) {
    const map = new Map();
    for (const [id, entries] of Object.entries(active(saved, now)))
      for (const { pack, price, at, label } of entries)
        map.set(id + '-' + pack, { id, pack, price, at, ...(label ? { kcal: label.kcal } : {}) });
    for (const r of unique(rows).sort((a, b) => b.price - a.price))
      map.set(r.id + '-' + r.pack, { ...r, at: now });
    return [...map.values()].slice(-160);
  }
  function transfer(fragment, now = Date.now()) {
    try {
      if (!fragment.startsWith('#offers=') || fragment.length > 12000) return null;
      const packet = JSON.parse(decodeURIComponent(fragment.slice(8)));
      if (
        !inCity(packet.store, packet.city) ||
        !cities.includes(packet.city) ||
        !Number.isSafeInteger(packet.at) ||
        packet.at > now ||
        now - packet.at > 600000 ||
        !Array.isArray(packet.rows)
      )
        return null;
      const rows = unique(packet.rows);
      return rows.length ? { city: packet.city, store: packet.store, rows, at: packet.at } : null;
    } catch {
      return null;
    }
  }
  return { inCity, parse, card, batch, unique, valid, active, merge, cities, stores, transfer };
})();
if (typeof module !== 'undefined') module.exports = ShopPrices;
