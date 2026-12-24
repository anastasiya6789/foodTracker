'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { recipes, stores, foods } = require('../data.js');
const { defaults, context } = require('../engine.js');
const { current, select, feed, sites } = require('../delivery.js');
const shop = require('../extension/parse.js');
const profile = () => ({ person: structuredClone(defaults) });
const now = 1780000000000;
const rice = (price) => ({ id: 'rice', pack: 900, price, kcal: 340, at: now });
const planner = (state, at = now) => context({ ...state.person, deliveryOnly: true }, {}, feed(state, at));

test('An upgrade ignores regional and manual retail prices and old city-wide imports', () => {
  const state = profile();
  state.imported = { [defaults.city]: { magnit: [rice(2)] } };
  state.manual = { [defaults.city]: { magnit: { rice: 1 } } };
  assert.equal(planner(state).basket([26]).known, 0);
  const ctx = context({ ...defaults, deliveryOnly: true }, state.manual[defaults.city], {
    magnit: { rice: [{ ...rice(5), provider: 'magnit' }] },
  });
  const cart = ctx.basket([26]);
  assert.equal(cart.total, 0);
  assert.equal(cart.byId.rice.store, null);
  assert.equal(cart.byId.rice.g, ctx.items[26].amounts.rice);
  assert.ok(ctx.dishes([26])[0].kcal > 0);
  assert.ok(ctx.compare(cart).every((o) => !o.count));
  assert.equal(ctx.minimumWeek().ids, undefined);
  assert.equal(ctx.generate(7).length, 21);
});
test('Home and work do not share delivery prices. Only selected stores participate', () => {
  const state = profile();
  current(state).offers = { magnit: [rice(92)], samokat: [rice(86)] };
  assert.equal(planner(state).basket([26]).total, 86);
  assert.equal(select(state, -1, '   Дом  ', ['five']), false);
  assert.equal(select(state, -1, 'Работа', ['five']), true);
  assert.equal(planner(state).basket([26]).known, 0);
  current(state).offers = { magnit: [rice(50)], five: [rice(100)] };
  assert.equal(planner(state).basket([26]).total, 100);
  select(state, 0, '', ['magnit']);
  assert.equal(planner(state).basket([26]).total, 92);
  select(state, 0, '', []);
  assert.equal(planner(state).basket([26]).known, 0);
  assert.deepEqual(planner(state).compare(planner(state).basket([26])), []);
});
test('No price crosses the city boundary or survives past 24 hours', () => {
  const state = profile();
  current(state).offers = { magnit: [rice(70)] };
  state.person.city = 'Батайск';
  select(state, 0, '', Object.keys(stores));
  assert.deepEqual(state.person.shops, ['magnit', 'five']);
  current(state).offers = { samokat: [rice(20)], five: [rice(90)] };
  assert.equal(planner(state).basket([26]).total, 90);
  assert.equal(planner(state, now + 86400000).basket([26]).known, 0);
  assert.equal(planner(state, now - 1).basket([26]).known, 0);
});
test('A partial cart charges only whole verified packages and uses label energy', () => {
  const state = profile();
  current(state).offers = { five: [rice(115)], magnit: [rice(95)] };
  const ctx = planner(state);
  const cart = ctx.basket([26, 26]);
  assert.equal(cart.total, 95);
  assert.equal(cart.known, 1);
  assert.equal(cart.estimated, true);
  assert.equal(cart.byId.rice.count, 1);
  assert.equal(cart.byId.rice.store, 'magnit');
  assert.equal(cart.byId.egg.cost, 0);
  const line = ctx.dishes([26, 26], cart)[0].lines.find((r) => r.id === 'rice');
  assert.ok(Math.abs(line.energy - line.used * 3.4) < 0.001);
});
test('A minimum is returned only if a fully priced week exists', () => {
  const state = profile();
  const ids = [30, 31, 44];
  const required = new Set(ids.flatMap((i) => Object.keys(recipes[i].ingredients)));
  current(state).offers.five = [...required].map((id) => ({ id, pack: foods[id].pack, price: 80, at: now }));
  const ctx = planner(state);
  const result = ctx.minimumWeek();
  const cart = ctx.basket(result.ids);
  assert.equal(cart.known, cart.rows.length);
  assert.equal(cart.total, result.total);
  assert.ok(result.total > 0);
});
test('Reject pickup and in-store only products in extension and pasted offers', () => {
  const product = 'Рис 900 г 89 ₽';
  assert.ok(shop.card(product));
  assert.ok(shop.card(product + ' Доставка доступна'));
  for (const text of [
    'Только самовывоз',
    'Только в магазине',
    'Доставка недоступна',
    'Нет в наличии',
    'Только в рознице',
  ]) {
    assert.equal(shop.card(product + '\n' + text), null);
    assert.deepEqual(shop.parse(product + ' ' + text), []);
    assert.deepEqual(shop.parse(product + '\n' + text), []);
  }
});
test('All six delivery destinations are present, retail scripts are not loaded', () => {
  assert.deepEqual(Object.keys(sites).sort(), Object.keys(stores).sort());
  assert.deepEqual(
    Object.values(sites)
      .map((v) => new URL(v).hostname)
      .sort(),
    ['5ka.ru', 'lavka.yandex.ru', 'lenta.com', 'magnit.ru', 'play.google.com', 'samokat.ru'],
  );
  const source = ['index.html', 'app.js', 'store-import.js']
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
  assert.doesNotMatch(
    source,
    /shopoclick|skidkaonline|chizhikmagazin|feeds\/region|assets\/moscow|src="prices\.js/,
  );
});
test('All 55 additions are usable for their meal type and have ingredients, energy and instructions', () => {
  const ctx = planner(profile());
  const additions = recipes.filter((r) => r.isNew);
  assert.deepEqual(
    additions.map((r) => r.id),
    Array.from({ length: 55 }, (_, i) => i + 45),
  );
  assert.equal(new Set(recipes.map((r) => r.title)).size, 100);
  assert.deepEqual(
    ctx.options.map((group) => group.length),
    [34, 33, 33],
  );
  assert.deepEqual(
    ctx.options.map((group) => group.filter((m) => m.isNew).length),
    [19, 18, 18],
  );
  for (const r of additions) {
    assert.ok(r.time > 0 && r.steps.every((s) => s.trim().length > 0));
    for (const [id, g] of Object.entries(r.ingredients)) {
      assert.ok(foods[id] && Number.isInteger(g) && g > 0);
      if (id === 'egg') assert.equal(g % 50, 0);
    }
    assert.equal(r.steps.length, 3);
    const dish = ctx.dishes([r.id])[0];
    assert.ok(Number.isFinite(dish.kcal) && dish.kcal > 0);
    assert.equal(dish.lines.length, Object.keys(r.ingredients).length);
  }
});

test('A week made entirely of new recipes uses pantry stock and whole delivery packs once per ingredient', () => {
  const state = profile();
  current(state).offers.five = Object.entries(foods).map(([id, f]) => ({
    id,
    pack: f.pack,
    price: 100,
    at: now,
  }));
  const ctx = context({ ...state.person, deliveryOnly: true }, {}, feed(state, now), { rice: { g: 600 } });
  const ids = Array.from({ length: 21 }, (_, i) => 45 + i);
  const plan = ctx.minimumWeek(
    ids,
    ids.map(() => true),
  );
  assert.deepEqual(plan.ids, ids);
  const cart = ctx.basket(ids);
  assert.equal(cart.known, cart.rows.length);
  assert.ok(cart.fromHome.some((line) => line.id === 'rice'));
  assert.ok(!cart.byId.rice);
  const total = Object.entries(cart.amounts).reduce(
    (sum, [id, g]) => sum + 100 * Math.ceil(Math.max(0, g - (id === 'rice' ? 600 : 0)) / foods[id].pack),
    0,
  );
  assert.equal(cart.total, total);
  assert.equal(plan.total, total);
  const portions = ctx.dishes(ids, cart);
  assert.equal(portions.length, 21);
  assert.ok(portions.every((m) => !m.estimated && m.isNew && m.kcal > 0));
});
