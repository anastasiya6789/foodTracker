'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { context, defaults, composition, nutrients, cookedEnergy } = require('../engine.js');
const { storesFor } = require('../data.js');
const { cityOffers } = require('../prices.js');
const { labelFor, magnitInfo, createLabels } = require('../scripts/labels.cjs');
const parser = require('../extension/parse.js');

test('Meals and imports use the selected city even with old profile data', () => {
  const offer = {
    store: 'lenta',
    id: 'rice',
    pack: 900,
    price: 1,
    at: Date.now(),
    url: 'https://lenta.com/product/x-1/',
  };
  assert.deepEqual(storesFor('Батайск'), ['magnit', 'five']);
  assert.equal(storesFor('Ростов-на-Дону').length, 6);
  assert.deepEqual(cityOffers('Батайск', { Батайск: [offer] }), {});
  const ctx = context(
    { ...defaults, city: 'Батайск' },
    { samokat: { rice: 1 }, five: { rice: 40 } },
    { lenta: { rice: [offer] } },
  );
  const b = ctx.basket([18]);
  assert.equal(b.byId.rice.store, 'five');
  assert.equal(ctx.compare(b).length, 2);
  for (const k of parser.stores) assert.equal(parser.inCity(k, 'Батайск'), ['magnit', 'five'].includes(k));
});
test('200 g dry rice at 340 kcal per 100 g uses 680 kcal, cooking water only affects the weight basis', () => {
  const table = { rice: composition('rice', { kcal: 340, unit: 'г' }) };
  const energy = nutrients({ rice: 200 }, table).kcal;
  assert.equal(energy, 680);
  const ready = cookedEnergy(energy, 600, 150);
  assert.equal(ready.portion, 170);
  assert.equal(ready.per100, 680 / 6);
  assert.equal(cookedEnergy(energy, 600).portion, 680);
  assert.equal(cookedEnergy(680, 0), null);
  assert.equal(cookedEnergy(680, 600, 700), null);
});
test('One 900 g bag is bought once, and label energy is charged only on recipe grams', () => {
  const ctx = context(defaults, {
    magnit: { rice: { pack: 900, price: 92.47, label: { kcal: 340, unit: 'г' } } },
  });
  const ids = [18, 18, 18];
  const cart = ctx.basket(ids),
    meals = ctx.dishes(ids, cart);
  assert.equal(cart.byId.rice.count, 1);
  assert.equal(cart.byId.rice.cost, 92.47);
  for (const meal of meals) {
    const row = meal.lines.find((r) => r.id === 'rice');
    assert.equal(row.cost, 92.47);
    assert.ok(Math.abs(row.energy - row.used * 3.4) < 0.0001);
    assert.equal(
      meal.kcal,
      meal.lines.reduce((a, r) => a + r.energy, 0),
    );
  }
  assert.equal(
    meals
      .flatMap((m) => m.lines)
      .filter((r) => r.id === 'rice')
      .reduce((n, r) => n + r.used, 0),
    cart.byId.rice.g,
  );
});
test('A mixed basket uses the correct label as each package runs out', () => {
  const ctx = context(
    defaults,
    {},
    {
      magnit: { rice: [{ pack: 100, stock: 1, price: 1, label: { kcal: 320, unit: 'г' } }] },
      five: { rice: [{ pack: 100, price: 6, label: { kcal: 370, unit: 'г' } }] },
    },
  );
  const lines = ctx.dishes([18, 18, 18]).flatMap((d) => d.lines.filter((r) => r.id === 'rice'));
  assert.equal(
    lines.filter((l) => l.store === 'magnit').reduce((s, l) => s + l.used, 0),
    100,
  );
  assert.ok(lines.some((l) => l.store === 'five'));
  for (const l of lines) assert.ok(Math.abs(l.energy - l.used * (l.store === 'five' ? 3.7 : 3.2)) < 0.0001);
});
test('Only same-product labels with energy and a consistent basis are imported', async () => {
  const milk = {
    id: 'milk',
    provider: 'magnit',
    name: 'Молоко 2.5% 875мл',
    url: 'https://magnit.ru/product/42',
    pack: 875,
  };
  const item = magnitInfo(
    '<h1>Молоко 2.5% 875мл</h1><p>Пищевая ценность в 100 граммах</p><p>Ккал 53 Белки 3 Жиры 2,5 Углеводы 4.7</p>',
  );
  assert.deepEqual(labelFor(milk, item), { unit: 'г', kcal: 53, p: 3, f: 2.5, c: 4.7 });
  assert.equal(labelFor(milk, { ...item, title: 'Молоко другого сорта' }), undefined);
  assert.equal(labelFor(milk, { ...item, nutrition: 'В пачке Ккал 435' }), undefined);
  const row = { provider: 'lenta', id: 'lentils', name: 'Чечевица 450г', pack: 450 };
  const data = {
    name: row.name,
    pack: '450г',
    nutrition: 'Белки – 26г, жиры – 2г, углеводы – 57г, 350 кКал/1480 кДж',
  };
  assert.deepEqual(labelFor(row, data), { unit: 'г', kcal: 350, p: 26, f: 2, c: 57 });
  assert.equal(labelFor(row, { ...data, pack: '500г' }), undefined);
  const attach = createLabels([]);
  let reads = 0;
  const attached = await attach(
    [{ ...milk }, { ...milk }],
    async () => {
      reads++;
      return item;
    },
    0,
  );
  assert.equal(reads, 1);
  assert.equal(attached[1].label.kcal, 53);
  assert.equal(composition('milk', attached[1].label).density, 1.03);
});
test('Personal price transfer keeps kcal through merging and discards invalid quantities', () => {
  const rows = parser.parse('Рис 900 г 89,99 ₽ 340 ккал на 100 г');
  assert.deepEqual(rows, [{ id: 'rice', pack: 900, price: 89.99, kcal: 340 }]);
  const first = parser.merge([], rows);
  const saved = parser.merge(first, [{ id: 'egg', price: 99, pack: 500 }]);
  assert.equal(parser.active(saved).rice[0].label.kcal, 340);
  assert.equal(parser.valid({ ...rows[0], kcal: 1300 }), false);
  assert.deepEqual(parser.parse('Рис 800 г 90 ₽ 320 ккал на 100 мл'), []);
});
