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
