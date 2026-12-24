const test = require('node:test');
const assert = require('node:assert/strict');
const chat = require('../chat-prices.js');
const { foods, stores } = require('../data.js');
const { context, defaults } = require('../engine.js');
const prices = require('../extension/parse.js');
const city = 'Ростов-на-Дону';
const now = Date.parse('2026-12-23T22:30:00Z');
const ids = Object.keys(foods);
const all = ids.map((id) => ({ id, g: 100 }));
const parse = (text, store = 'samokat', rows = all) => chat.parse(store, city, rows, text, now);

test('Only Rostov delivery shops with outstanding items have chat requests', () => {
  for (const [k, name] of Object.entries(stores)) {
    const request = chat.request(k, city, all, now);
    assert.equal(!!request, ['samokat', 'lavka'].includes(k));
    assert.equal(chat.request(k, 'Батайск', all, now), '');
    assert.equal(chat.request(k, city, [], now), '');
    if (request) {
      assert.ok(request.includes(name + ' | Ростов-на-Дону | 24.12.2026'));
      assert.match(request, /Только просмотр/);
      assert.match(request, /не оформляй заказ/);
      assert.match(request, /Яйца куриные — 2 шт\./);
      assert.match(request, /Молоко 2,5% — 100 мл/);
      assert.match(request, /Рис — 100 г/);
    }
  }
  assert.ok(chat.parse('lavka', 'Батайск', all, 'Рис | 900 г | 88 ₽', now).error);
});
test('Prompt contains only missing quantities after stock and purchases, no personal or pricing fields', () => {
  const ctx = context({ ...defaults, name: 'Private profile' }, {}, {}, { rice: 35, apple: 500 }, [
    { id: 'milk', g: 1000, pack: 1000, count: 1, cost: 137 },
  ]);
  const cart = ctx.basket([18]);
  assert.deepEqual(
    cart.rows.map((x) => x.id),
    ['rice'],
  );
  const prompt = chat.request(
    'lavka',
    city,
    [{ ...cart.rows[0], name: 'Private brand', url: 'https://example.com/', price: 234.76 }],
    now,
  );
  assert.ok(prompt.includes('Рис — ' + (cart.amounts.rice - 35) + ' г'));
  assert.doesNotMatch(prompt, /Молоко 2,5%|Яблоки|Private|234\.76|example\.com/);
});
test('The requested reply format is recognized for all ingredients and both stores', () => {
  for (const store of ['samokat', 'lavka']) {
    const reply = all.map(({ id }) => {
      const f = foods[id],
        unit = id === 'egg' ? 'шт.' : f.unit;
      return `${f.name} | ${id === 'egg' ? 10 : f.pack} ${unit} | 79,95 ₽ | ${f.kcal} ккал/100 ${f.unit}`;
    });
    const result = parse([stores[store] + ' | ' + city + ' | 24.12.2026', ...reply].join('\n'), store);
    assert.equal(result.header, true);
    assert.deepEqual(result.missing, []);
    assert.deepEqual(
      result.rows,
      ids.map((id) => ({
        id,
        pack: id === 'egg' ? 500 : foods[id].pack,
        price: 79.95,
        kcal: foods[id].kcal,
      })),
    );
  }
});
test('Markdown, fractions, packs, missing energy and partial replies stay distinct', () => {
  const result = parse(
    '**Самокат | Ростов-на-Дону | 24.12.2026**\n| **Рис** | 0,9 кг | 89.99 ₽ | 340 ккал на 100 г |\n- Рис 500 г 65 руб.\n- Рис 500 г 65 руб.\nМолоко 2.5% | 0,95 л | 133 ₽ | 52 ккал/100 г\nЯйца куриные | 10 шт. | 110 ₽ | —\nЛосось для запекания | 600 г | 1 540 ₽ | —\nТелефон +7 900 000 00 00',
  );
  assert.deepEqual(result.rows, [
    { id: 'rice', pack: 900, price: 89.99, kcal: 340 },
    { id: 'rice', pack: 500, price: 65 },
    { id: 'milk', pack: 950, price: 133 },
    { id: 'egg', pack: 500, price: 110 },
    { id: 'salmon', pack: 600, price: 1540 },
  ]);
  assert.ok(result.missing.includes('apple'));
  assert.equal(parse('Рис | 900 г | 90 ₽').header, false);
});
test('Reject incorrect store, city, stale day, unsolicited or ambiguous items and conditional pricing', () => {
  const rice = 'Рис | 900 г | 90 ₽';
  for (const header of [
    'Самокат | Батайск',
    'Магнит | Ростов-на-Дону',
    'Яндекс Лавка | Ростов-на-Дону',
    'Самокат | Ростов-на-Дону | 23.12.2026',
  ]) {
    assert.ok(parse(header + '\n' + rice).error);
  }
  assert.ok(parse(rice, 'samokat', [{ id: 'egg' }]).error);
  for (const line of [
    'Нет доступа',
    'Яйца куриные | 500 г | 90 ₽',
    'Молоко 2,5% | 800 г | 90 ₽',
    'Рис | 2*450 г | 99 ₽',
    'Рис | 1 кг | 99 ₽/кг',
    'Рис | 900 г | 99 ₽ по карте',
    'Рис | 900 г | 80 ₽ 89 ₽',
    'Рис | -900 г | -99 ₽',
    'Рис | 99999 г | 78 ₽',
    'Рис | 900 г | 99 ₽ | 1100 ккал/100 г',
    'Рис | 900 г\n99 ₽',
    'Рис с мясом | 300 г | 79 ₽',
    'Рис | 900 г | 0 ₽',
    'Рис | 900 г | 99 ₽ | <img src=x>',
  ])
    assert.ok(parse(line).error, line);
});
test('Personal offers are compared by whole-pack cost and expire after a day', () => {
  const a = prices.merge([], parse('Рис | 400 г | 55 ₽').rows, now);
  const b = prices.merge([], parse('Рис | 900 г | 90 ₽', 'lavka').rows, now);
  const weekly = (t) =>
    context(defaults, {}, { samokat: prices.active(a, t), lavka: prices.active(b, t) }).basket(
      Array(7).fill(18),
    ).byId.rice;
  assert.equal(weekly(now).store, 'lavka');
  assert.equal(weekly(now).cost, 90);
  assert.equal(weekly(now + 86400000).source, 'demo');
});
