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
    berries: /ягодн.*смесь|смесь ягод|(?:малин|клубник|черник).*заморож/,
    oil: /масло.*подсолнеч/,
    chicken: /филе.*(?:груд|куриц|курин|цыплен)|грудк.*филе/,
    buck: /гречк|гречнев.*(?:крупа|ядриц)|крупа.*гречнев/,
    tomato: /(?:томат[ыа]?|помидор[ыа]?)(?:\s|,|$)/,
    cucumber: /огурц|огурец/,
    greens: /салат.*(?:листов|айсберг|рукол|руккол)|руккола|рукола/,
    salmon: /филе.*(?:лосос|семг)|(?:лосос|семг).*филе/,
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
    rice: /рис(?:\s|,|$)/,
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
    seeds: /семечк.*очищ|семена подсолнеч/,
  };
  const reject =
    /консерв|маринов|перепел|готовое блюдо|соус|со вкусом|с сахаром|в масле|пюре|йогурт|салат из|жарен|квашен|чипсы|плавлен|желе |копчен|отварн|слабосол|лапша|запекан|пельмен|свинин|варен|пюре|вялен|по карте|по подписке|нет в наличии|распродано|итого|доставк|при покупке|от \d+ шт|скидка от|ул\.|улица|телефон|код входа|пароль/;
  const number = (s) => Number(s.replace(',', '.'));
  const normalized = (s) =>
    s
      .toLowerCase()
      .replaceAll('ё', 'е')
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
    if (reject.test(s)) return null;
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
  function unique(rows) {
    const found = new Map();
    for (const r of rows)
      if (valid(r)) {
        const { id, pack, price } = r;
        found.set([id, pack, price].join('-'), { id, pack, price, ...(r.kcal ? { kcal: r.kcal } : {}) });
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
          rows.push(row);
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
      return rows.length ? { city: packet.city, store: packet.store, rows } : null;
    } catch {
      return null;
    }
  }
  return { inCity, parse, unique, valid, active, merge, cities, stores, transfer };
})();
if (typeof module !== 'undefined') module.exports = ShopPrices;
