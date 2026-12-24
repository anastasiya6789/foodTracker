const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const parser = require('../extension/parse.js');
const { foods, stores } = require('../data.js');
const { context, defaults } = require('../engine.js');

test('Recognize Russian screenshots, wrapped names, OCR ruble symbols and comma prices', () => {
  const rows = parser.parse(
    'Гречка 800 г 39,90 Р\nЯйца куриные С1 10 шт. 69 Р\nМолоко 2,5% 0,9 л 49,50 ₽\nКартофель\n1 кг\n22 руб.\n69 ₽\nОвсяные хлопья 400 г',
  );
  assert.deepEqual(rows, [
    { id: 'buck', pack: 800, price: 39.9 },
    { id: 'egg', pack: 500, price: 69 },
    { id: 'milk', pack: 900, price: 49.5 },
    { id: 'potato', pack: 1000, price: 22 },
    { id: 'oats', pack: 400, price: 69 },
  ]);
  assert.equal(parser.parse('Сметана 15% 180 г 57 ₽\nСметана 15% 180 г 57 ₽').length, 1);
});
test('Reject mixed products, conditional prices, unrelated text and incompatible units', () => {
  for (const line of [
    'Гречка 900 г 77 ₽ 99 ₽',
    'Сметана 20% 180 г 57 ₽',
    'Гречка 300 мл 78 ₽',
    'Яйца куриные 500 г 88 ₽',
    'Гречка 1 кг по карте 38 ₽',
    'Морковь 600 г 30 ₽/кг',
    'Огурцы маринованные 500 г 39 ₽',
    'Молоко 2,5% 1 л 500 мл 80 ₽',
    'Гречка 83 ₽',
    'Код входа 123456',
    'Доставка 200 ₽',
    'Картофель и морковь 1 кг 75 ₽',
  ])
    assert.deepEqual(parser.parse(line), [], line);
});
test('Transfers contain only valid product, pack and price, expire and reject unknown stores', () => {
  const now = Date.now();
  const row = { id: 'curd', price: 68, pack: 200 };
  const encode = (change) =>
    '#offers=' +
    encodeURIComponent(
      JSON.stringify({
        store: 'samokat',
        city: 'Ростов-на-Дону',
        at: now,
        rows: [{ ...row, raw: 'extra', url: 'https://example.com/' }],
        ...change,
      }),
    );
  assert.deepEqual(parser.transfer(encode({}), now).rows, [row]);
  for (const edit of [
    { city: 'Батайск' },
    { city: 'Москва' },
    { at: now - 600001 },
    { at: now + 1 },
    { store: 'test' },
    { rows: [{ ...row, id: '__proto__' }] },
    { rows: [{ ...row, pack: -1 }] },
    { rows: [{ ...row, price: 123456 }] },
  ])
    assert.equal(parser.transfer(encode(edit), now), null);
  assert.equal(parser.transfer('#offers=%??'), null);
  for (const id of parser.stores) assert.ok(Object.hasOwn(stores, id));
});
test('Address prices supersede older manual prices for 24 hours, then manual prices return', () => {
  const now = Date.now(),
    offer = { id: 'curd', pack: 200, price: 59 };
  const active = parser.merge([], [offer, { ...offer, price: 79 }, { ...offer, pack: 110, price: 35 }], now);
  assert.equal(active.length, 2);
  const original = JSON.stringify(active);
  const personal = { samokat: { curd: 99 } };
  const basket = (t) => context(defaults, personal, { samokat: parser.active(active, t) }).basket([0]);
  assert.equal(basket(now).byId.curd.cost, 59);
  assert.equal(basket(now + 86400000).byId.curd.cost, 99);
  assert.equal(JSON.stringify(active), original);
  const later = parser.merge(active, [{ ...offer, price: 62 }], now + 1000);
  assert.equal(parser.active(later, now + 86400000).curd[0].price, 62);
  assert.ok(Object.hasOwn(foods, offer.id));
});
test('Chrome extension requests only the active tab and script invocation on click', () => {
  const manifest = JSON.parse(fs.readFileSync('extension/manifest.json', 'utf8'));
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting']);
  for (const key of ['content_scripts', 'host_permissions', 'background', 'externally_connectable'])
    assert.equal(manifest[key], undefined);
});

test('Entire store cards keep units and nutrition without depending on line order or soft hyphens', () => {
  assert.deepEqual(
    parser.card(
      'Мака\u00adро\u00adны Penne Rigate №73\n450 г\n139 ₽\nВ корзину\nНа 100 г\nккал\n359\nбелки 14',
    ),
    { id: 'pasta', pack: 450, price: 139, kcal: 359 },
  );
  assert.deepEqual(parser.card('88 ₽\nЯйца куриные С1\n10 шт.'), { id: 'egg', pack: 500, price: 88 });
  assert.deepEqual(parser.card('Молоко 2,5%\n0,9 л\n89,99 ₽\n52 ккал на 100 мл'), {
    id: 'milk',
    pack: 900,
    price: 89.99,
    kcal: 52,
  });
  assert.deepEqual(parser.card('Творог 5% 180 г 85 ₽'), { id: 'curd', pack: 180, price: 85 });
});
test('Reject special conditions anywhere on a card, multiple prices and mismatched units', () => {
  for (const sample of [
    'Рис 900 г 55 ₽\nСкидка на первый заказ',
    'Молоко 2,5% 1 л 40 ₽\nПо подписке',
    'Рис 900 г 45₽120₽',
    'Рис 900 г 55 ₽\nот 2 шт.',
    'Рис 500 г 50 ₽ при покупке трёх пачек',
    'Морковь 700 г 30 ₽ / кг',
    'Рис 1 кг 33 ₽\nНет в наличии',
    'Бананы 1000 г 33 ₽ за 100 г',
    'Ирис 500 г 120 ₽',
    'Молоко 2,5% 900 г 80 ₽',
    'Рис 900 г 55 ₽\nЯблоки 1 кг 45 ₽',
    'Рис 900 г 55 ₽\nТелефон +7 900 000 00 00',
  ])
    assert.equal(parser.card(sample), null, sample);
});
test('Popup drafts survive closing, deduplicate scans and never mix stores or cities', () => {
  const now = 1730000000000;
  const city = 'Ростов-на-Дону';
  const rice = { id: 'rice', pack: 900, price: 79.99, kcal: 345 };
  const egg = { id: 'egg', pack: 500, price: 100 };
  const first = parser.batch(
    null,
    'magnit',
    city,
    [{ ...rice, description: 'extra', address: 'private' }],
    now,
  );
  const old = parser.transfer('#offers=' + encodeURIComponent(JSON.stringify(first)), now + 501);
  assert.deepEqual(old, { store: 'magnit', city, at: now, rows: [rice] });
  const next = parser.batch(old, 'magnit', city, [rice, egg], now + 1000);
  assert.deepEqual(next.rows, [rice, egg]);
  assert.equal(next.at, now);
  assert.deepEqual(parser.batch(next, 'magnit', 'Батайск', [egg], now + 2000).rows, [egg]);
  assert.deepEqual(parser.batch(next, 'lavka', city, [egg], now + 3000).rows, [egg]);
  assert.equal(parser.batch(next, 'samokat', 'Батайск', [egg], now + 4000), null);
  assert.deepEqual(parser.batch(next, 'magnit', city, [egg], now + 600000).rows, [egg]);
});
test('Full draft fits a single validated transfer and is capped at 60 offers', () => {
  const rows = Array.from({ length: 80 }, (_, i) => ({
    id: 'mushroom',
    pack: 10000 + i,
    price: 9999,
    kcal: 123.45,
  }));
  const full = parser.batch(null, 'samokat', 'Ростов-на-Дону', rows);
  const fragment = '#offers=' + encodeURIComponent(JSON.stringify(full));
  assert.equal(parser.transfer(fragment).rows.length, 60);
});

test('Later scans of the same pack keep label data when only the price is visible', () => {
  const full = parser.card('Рис 900 г 89 ₽ 340 ккал/100 г');
  const short = parser.card('Рис 900 г 89 ₽');
  assert.deepEqual(full, { id: 'rice', pack: 900, price: 89, kcal: 340 });
  assert.deepEqual(parser.unique([full, short]), [full]);
});
