// Public, dated prices for a short list of products. Keep the product link
// and actual retailer, including the distinction between branch formats.
const { foods } = require('../data.js');
const { parsePack } = require('../prices.js');
const roster = require('./rostov-products.json');
const codes = {
  Магнит: 'magnit',
  'Магнит Семейный': 'magnit',
  'Магнит Экспресс': 'magnit',
  Пятерочка: 'five',
  Чижик: 'chizhik',
  Самокат: 'samokat',
  'Яндекс Лавка': 'lavka',
  Лента: 'lenta',
};
const acceptable = {
  rice: /рис /,
  buck: /греч/,
  oil: /подсолнечн/,
  flour: /мука .*пшеничн/,
  egg: /яйц[ао] курин/,
  lentils: /красн/,
  beans: /красн/,
  pasta: /макарон|спагетти/,
  milk: /2[,.]5\s*%/,
  curd: /(?:^|\s)5\s*%/,
  sour: /15\s*%/,
  cheese: /полутверд/,
  bread: /батон|хлеб пшенич/,
  leg: /голень (кур|цып)/,
  oats: /овсян/,
  chicken: /филе.*груд|груд.*филе/,
  potato: /картоф/,
  banana: /банан/,
  carrot: /морков/,
  onion: /репчат/,
  cucumber: /огур/,
  tomato: /томат|помидор/,
  beet: /свекл/,
  cabbage: /белокочан/,
  apple: /яблок/,
  lemon: /лимон/,
  mushroom: /шампиньон/,
};
const no =
  /копр|маринов|консерв|майонез|отварн|копчен|жарен|квашен|варен|мягкий|перепел|молоко сух|коктейль молоч|вкусом|шоколад|завтрак|мюсли|оливков|для плова|яичн|гречнев.*лапша|смесь|соус|зеленая|сахар|ароматиз|молодая капуста|с начинкой|для детей|детское|готовое блюдо/;
const clean = (text) =>
  text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const matches = (id, name) => {
  const s = name.toLowerCase().replaceAll('ё', 'е');
  return acceptable[id].test(s) && !no.test(s);
};
function rostovRows(id, html) {
  const [path, standard] = roster[id];
  const date = html.match(/Ростова-на-Дону\s*<span class="pp-date">на (\d\d)\.(\d\d)\.(\d{4})/);
  if (!date) return [];
  const at = Date.parse(date[3] + '-' + date[2] + '-' + date[1] + 'T00:00:00+03:00');
  const out = [];
  for (const [, body] of html.matchAll(/<tr class="instock is_purchasable[^>]*>([\s\S]*?)<\/tr>/g)) {
    const parts = Array.from(body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g), (r) => clean(r[1]));
    if (parts.length !== 3) continue;
    const [label, chain, name] = parts,
      store = codes[chain.replaceAll('ё', 'е')];
    if (!store || !matches(id, name)) continue;
    let pack = standard,
      price;
    if (standard) {
      const n = body.match(/class="woocommerce-Price-amount amount">\s*(\d+(?:[.,]\d+)?)/);
      if (!n) continue;
      price = Number(n[1].replace(',', '.'));
    } else {
      const weighted = label.match(/^(\d+(?:[.,]\d+)?)\s*₽\/кг\s*на вес/);
      const exact = label.match(/кг\s*(\d+(?:[.,]\d+)?)\s*₽\s*·\s*~?(\d+(?:[.,]\d+)?)\s*(кг|г)$/);
      if (weighted) {
        // Only the explicit "на вес" price is charged proportionally.
        pack = 100;
        price = Number(weighted[1].replace(',', '.')) / 10;
      } else if (exact) {
        pack = parsePack(id, exact[2] + exact[3]);
        price = Number(exact[1].replace(',', '.'));
      } else continue;
    }
    if (pack > 0 && price > 0)
      out.push({
        id,
        store,
        chain,
        pack,
        price,
        name,
        provider: 'shopoclick',
        at,
        url: 'https://ros.shopoclick.ru' + path,
      });
  }
  return out;
}
const promoRules = {
  rice: /^рис /,
  buck: /^гречка |^крупа .*греч/,
  oil: /^масло подсолнечное/,
  egg: /^яйц[оа] курин/,
  tomato: /^(томаты|помидоры)( |$)/,
  greens: /^салат (рукола|листовой|айсберг)/,
  oats: /^хлопья овсяные/,
  flour: /^мука .*пшенич/,
  pasta: /^изделие макаронное |^макаронные изделия |^макароны |^спагетти /,
  milk: /^молоко .*2[.,]5%/,
  curd: /^творог .* 5%/,
  sour: /^сметана .*15%/,
  banana: /^бананы/,
  potato: /^картофель/,
  carrot: /^морковь/,
  apple: /^яблоки/,
  cucumber: /^огурцы /,
  onion: /^лук репчат/,
  mushroom: /^шампиньоны /,
  cheese: /^сыр .*полутверд/,
  cabbage: /^капуста белокочан/,
  chicken: /^филе .*грудки цыпленка/,
  fish: /^минтай .*филе/,
  salmon: /^лосось (стейки|филе),/,
  beet: /^свекла/,
  lemon: /^лимоны/,
  leg: /^голень (кур|цып)/,
  bread: /^(хлеб пшенич|хлеб тостовый .*пшенич|батон )/,
  lentils: /^чечевица .*красн/,
};
function identify(name) {
  const s = name.toLowerCase().replaceAll('ё', 'е');
  if (no.test(s) || /с картой|от \d|при покупке|по карте/.test(s)) return;
  return Object.keys(promoRules).find((k) => promoRules[k].test(s));
}
function promoPeriod(url) {
  const match = url.match(/-(\d\d)-(\d\d)-(\d{4})-(\d\d)-(\d\d)-(\d{4})-/);
  if (!match) return null;
  const [, d, m, y, de, me, ye] = match;
  return {
    at: Date.parse(y + '-' + m + '-' + d + 'T00:00:00+03:00'),
    until: Date.parse(ye + '-' + me + '-' + de + 'T23:59:59+03:00'),
  };
}
function promos(url, text, store) {
  const period = promoPeriod(url);
  if (!period) return [];
  const lines = text.split('\n').map((l) => l.trim());
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const cost = lines[i].match(/^(\d+(?:[.,]\d+)?) руб\.$/);
    if (!cost) continue;
    const name = lines[i - 1],
      s = name.toLowerCase().replaceAll('ё', 'е');
    const id = identify(s);
    if (!id) continue;
    const unit = s.match(/(?:,|\s)\s*(\d+(?:[.,]\d+)?)\s*(кг|г|шт|мл|л)\.?$/);
    const pack = unit && parsePack(id, unit[1] + unit[2]);
    if (!pack || !foods[id]) continue;
    out.push({
      id,
      store,
      name,
      price: Number(cost[1].replace(',', '.')),
      pack,
      url,
      provider: 'promo',
      ...period,
    });
  }
  return out;
}
module.exports = { rostovRows, promos, promoPeriod, roster, identify };
