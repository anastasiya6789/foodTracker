const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { recipes, foods, stores, excludes } = require('../data.js');
const { health, context, defaults, allowed } = require('../engine.js');
const { offers, parsePack } = require('../prices.js');
const { convert, chainId } = require('../scripts/shopoclick.cjs');

test('Every recipe has instructions, a photo, and prices in all stores', () => {
  assert.equal(recipes.length, 100);
  for (const r of recipes) {
    assert.ok(fs.existsSync('assets/meals/' + r.id + '.webp'));
    assert.ok(r.steps.length >= 2);
    for (const id in r.ingredients) {
      assert.equal(foods[id].prices.length, 6);
      assert.ok(foods[id].prices.every((p) => p > 0));
    }
  }
});
test('BMI, energy and low weight guard', () => {
  assert.deepEqual(health(defaults).targets, [1659, 1843, 2027]);
  const m = health({ ...defaults, sex: 'm', height: 180, weight: 80, age: 40, activity: 1.55 });
  assert.equal(m.bmi.toFixed(2), '24.69');
  assert.equal(m.kcal, 2682);
  assert.equal(health({ ...defaults, height: 185, weight: 55, activity: 1.55 }).targets[0], null);
});
test('Every plan has 21 meals in order, portions follow the goal, whole eggs only', () => {
  for (const goal of [0, 1, 2]) {
    const ctx = context({ ...defaults, goal });
    const ids = ctx.generate(123);
    assert.equal(ids.length, 21);
    ids.forEach((id, i) => assert.equal(recipes[id].slot, i % 3));
    for (const m of ctx.items) {
      assert.ok(Math.abs(m.kcal - ctx.kcal * [0.285, 0.38, 0.335][m.slot]) < 12);
      if (m.amounts.egg) assert.equal(m.amounts.egg % 50, 0);
    }
    const b = ctx.basket(ids);
    for (const r of b.rows) {
      assert.ok(r.pack * r.count >= r.g && r.pack * (r.count - 1) < r.g);
      assert.equal(
        r.g,
        ids.reduce((g, n) => g + (ctx.items[n].amounts[r.id] || 0), 0),
      );
      assert.equal(r.cost, r.count * Math.min(...foods[r.id].prices));
    }
  }
});
test('Budget, store selection, exclusions and accepted meals survive regeneration', () => {
  const ctx = context({
    ...defaults,
    avoid: ['Рыба', 'Мясо'],
    banned: ['milk'],
    shops: ['five'],
    budget: 2000,
  });
  const ids = ctx.generate(1234);
  const fixed = ids.map((n, i) => i % 4 === 0);
  const next = ctx.generate(5678, ids, fixed);
  const cart = ctx.basket(next);
  assert.ok(cart.total <= 2000);
  assert.ok(
    cart.rows.every(
      (r) => r.store === 'five' && !['milk', ...excludes['Мясо'], ...excludes['Рыба']].includes(r.id),
    ),
  );
  next.forEach((n, i) => {
    if (fixed[i]) assert.equal(n, ids[i]);
  });
  assert.equal(allowed({ ...defaults, banned: Object.keys(foods) }).length, 0);
});
test('Budget cannot be met by reducing portions', () => {
  const ctx = context({ ...defaults, budget: 10 });
  const ids = ctx.generate(43);
  assert.ok(ctx.basket(ids).total > 10);
  assert.equal(ids.length, 21);
});
test('Verified offers use pack totals and stock, edits override the same chain', () => {
  const feed = {
    lenta: {
      curd: [
        { pack: 100, price: 61, stock: 5 },
        { pack: 200, price: 109, stock: 1 },
        { pack: 200, price: 70, stock: 0 },
      ],
    },
  };
  assert.equal(context(defaults, {}, feed).basket([0]).byId.curd.cost, 109);
  assert.equal(context(defaults, { lenta: { curd: 99 } }, feed).basket([0]).byId.curd.source, 'manual');
  assert.equal(context({ ...defaults, shops: ['five'] }, {}, feed).basket([0]).byId.curd.store, 'five');
});
test('Reject uncertain pack sizes and card-only discounts', () => {
  const row = {
    name: 'Крупа гречневая ЛЕНТА',
    price: 39,
    priceRegular: 59,
    priceType: 'card',
    stock: 10,
    package: '900г',
    url: 'https://lenta.com/product/1',
  };
  assert.equal(offers('buck', [row])[0].price, 59);
  assert.equal(offers('buck', [{ ...row, package: '' }]).length, 0);
  assert.equal(offers('buck', [{ ...row, url: 'javascript:alert(0)' }]).length, 0);
  assert.equal(parsePack('egg', '10шт'), 500);
  assert.equal(parsePack('milk', '0,9 л'), 900);
  assert.equal(parsePack('curd', '180 ml'), 0);
});
test('Partner import maps all store names, prices, dates and URLs', () => {
  assert.deepEqual(Object.values(stores).map(chainId), Object.keys(stores));
  const res = convert({
    city: 'Москва',
    currency: 'RUB',
    stores: [{ id: 1, chain: 'Магнит Экспресс' }],
    products: [
      {
        name: 'Яйцо куриное С1',
        id: 111,
        pack_value: 10,
        pack_unit: 'pcs',
        url: 'https://msk.shopoclick.ru/items/test',
      },
    ],
    prices: [{ product_id: 111, store_id: 1, price: 100, date: '2026-12-19' }],
  });
  assert.equal(res.offers[0].store, 'magnit');
  assert.equal(res.offers[0].pack, 500);
});
test('Positive preferences never override exclusions, even after re-planning', () => {
  const ctx = context({ ...defaults, prefer: ['Рыба', 'Бобовые'], avoid: ['Рыба', 'Бобовые'] });
  const ids = ctx.generate(87, [], [], [2, 14]);
  assert.ok(ctx.basket(ids).rows.every((r) => ![...excludes['Рыба'], ...excludes['Бобовые']].includes(r.id)));
});
test('Initial catalog contains dated pack offers with direct product links', () => {
  const snapshot = require('node:vm').runInNewContext(
    fs.readFileSync('assets/moscow.js', 'utf8') + ';initialPrices',
  );
  const catalog = snapshot['Москва'].lenta;
  for (const [key, rows] of Object.entries(catalog)) {
    assert.ok(foods[key]);
    assert.ok(
      rows.every(
        (r) => r.pack > 0 && r.at > 0 && r.price > 0 && r.url.startsWith('https://lenta.com/product/'),
      ),
    );
  }
  assert.equal(Object.keys(catalog).length, 26);
});

test('Lowest-cost search matches an exhaustive check with pinned dishes and limited stocks', () => {
  const feed = {
    five: Object.fromEntries(Object.entries(foods).map(([id, f]) => [id, [{ price: 51, pack: f.pack }]])),
  };
  feed.five.rice = [{ price: 25, pack: 200, stock: 1 }];
  const ctx = context({ ...defaults, banned: ['banana'] }, {}, feed);
  const old = Array.from({ length: 21 }, (_, i) => [0, 1, 11][i % 3]);
  const fixed = old.map((_, i) => i < 18);
  const best = ctx.minimumWeek(old, fixed);
  assert.equal(best.complete, true);
  let min = Infinity;
  for (const a of ctx.options[0])
    for (const b of ctx.options[1])
      for (const c of ctx.options[2]) {
        const cart = ctx.basket([...old.slice(0, 18), a.id, b.id, c.id]);
        if (cart.known === cart.rows.length) min = Math.min(min, cart.total);
      }
  assert.equal(best.total, min);
  assert.equal(ctx.basket(best.ids).total, min);
  assert.deepEqual(best.ids.slice(0, 18), old.slice(0, 18));
  assert.ok(!ctx.basket(best.ids).byId.banana);
  assert.deepEqual(
    ctx.minimumWeek(
      old,
      old.map(() => true),
    ).ids,
    old,
  );
});

test('Automatic weeks prefer priced baskets to estimates and respect pinned items when no full basket exists', () => {
  const ids = [18, 13, 11];
  const supplied = new Set(ids.flatMap((i) => Object.keys(recipes[i].ingredients)));
  const manual = { magnit: Object.fromEntries([...supplied].map((id) => [id, 1500])) };
  const ctx = context({ ...defaults, budget: 100 }, manual);
  const plan = ctx.minimumWeek();
  const b = ctx.basket(plan.ids);
  assert.equal(plan.ids.length, 21);
  assert.equal(b.known, b.rows.length);
  assert.ok(b.total > 100);
  assert.equal(plan.total, b.total);
  assert.equal(plan.complete, true);
  const fixed = plan.ids.map((_, i) => i !== 20);
  const pinned = plan.ids.slice();
  pinned[0] = 0;
  const next = ctx.minimumWeek(pinned, fixed);
  assert.equal(next.ids[0], 0);
  assert.equal(next.total, ctx.basket(next.ids).total);
  assert.equal(ctx.basket(next.ids).byId.curd.source, 'demo');
  assert.equal(ctx.minimumWeek([], [], [], 1).complete, false);
});
