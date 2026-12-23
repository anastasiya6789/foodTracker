const test = require('node:test');
const assert = require('node:assert/strict');
const { context, defaults } = require('../engine.js');
const { cityOffers, validOffer } = require('../prices.js');
const { merge } = require('../scripts/refresh.cjs');
const { promos } = require('../scripts/regional.cjs');
const snapshot = require('../feeds/region.json');
test('A mixed basket uses different pack sizes and respects stock, price and the selected stores', () => {
  const feed = {
    five: { curd: [{ pack: 120, price: 45.98, stock: 2 }] },
    magnit: { curd: [{ pack: 60, price: 25.04, stock: 4 }] },
  };
  const ctx = context(defaults, {}, feed);
  const b = ctx.basket([0]);
  assert.equal(b.byId.curd.g, 168);
  assert.equal(b.subtotal, 71.02);
  assert.equal(b.known, 1);
  assert.deepEqual(
    b.lines
      .filter((r) => r.id === 'curd')
      .map((r) => r.pack)
      .sort((a, b) => a - b),
    [60, 120],
  );
  assert.deepEqual(
    ctx
      .compare(b)
      .filter((x) => x.count)
      .map((x) => [x.store, x.difference]),
    [
      ['magnit', 4.1],
      ['five', 20.94],
    ],
  );
  assert.equal(context({ ...defaults, shops: ['five'] }, {}, feed).basket([0]).subtotal, 91.96);
  feed.magnit.curd[0].stock = 0;
  assert.equal(context(defaults, {}, feed).basket([0]).subtotal, 91.96);
});
test('City and validity are mandatory and duplicate sources cannot increase stock', () => {
  const now = Date.now();
  const item = {
    id: 'rice',
    store: 'five',
    pack: 500,
    price: 45.99,
    at: now,
    stock: 1,
    url: 'https://example.com/product/1',
  };
  const source = { Батайск: [item, { ...item, price: 99, at: now - 1 }] };
  assert.deepEqual(cityOffers('Ростов-на-Дону', source, {}, now), {});
  assert.equal(cityOffers('Батайск', source, {}, now).five.rice.length, 1);
  assert.equal(cityOffers('Батайск', source, {}, now).five.rice[0].price, 45.99);
  for (const edit of [
    { until: now - 1 },
    { at: now + 1 },
    { at: now - 7 * 86400000 },
    { url: 'javascript:void(0)' },
    { pack: 0 },
    { price: -1 },
  ])
    assert.equal(validOffer({ ...item, ...edit }, now), false);
  assert.equal(merge([item], []).length, 1);
  assert.equal(merge([item], [{ ...item, price: 50 }])[0].price, 50);
});
test('Promos require dates, a single price and matching units', () => {
  const url = 'https://skidkaonline.ru/batajjsk/discounts/catalog-22-12-2026-28-12-2026-pyaterochka/';
  const rows = promos(
    url,
    'Рис длиннозерный, 500 г\n45.99 руб.\nРис от 3 упаковок, 500 г\n42 руб.\nРис, 1 л\n35 руб.',
    'five',
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].until, Date.parse('2026-12-28T23:59:59+03:00'));
  assert.equal(rows[0].pack, 500);
});
test('Regional feed has verified city sources, no cross-city prices or broken basket totals', () => {
  for (const [city, code] of [
    ['Ростов-на-Дону', 'rostov-na-donu'],
    ['Батайск', 'batajjsk'],
  ]) {
    for (const r of snapshot[city]) {
      assert.ok(validOffer(r, snapshot.updated));
      const u = new URL(r.url);
      if (u.hostname === 'skidkaonline.ru') assert.ok(u.pathname.startsWith('/' + code + '/discounts/'));
      else if (u.hostname === 'magnit.ru') {
        assert.equal(r.provider, 'magnit');
        assert.equal(r.store, 'magnit');
        assert.ok(u.pathname.startsWith('/product/'));
        assert.ok(r.chain.includes(city));
      } else {
        assert.equal(city, 'Ростов-на-Дону');
        assert.ok(['lenta.com', 'ros.shopoclick.ru'].includes(u.hostname));
      }
    }
    const ctx = context({ ...defaults, city }, {}, cityOffers(city, snapshot, {}, snapshot.updated));
    const b = ctx.basket(ctx.generate(99));
    assert.equal(
      Math.round(b.total * 100),
      b.lines.reduce((a, l) => a + Math.round(l.cost * 100), 0),
    );
    for (const row of b.rows)
      assert.ok(b.lines.filter((l) => l.id === row.id).reduce((n, l) => n + l.count * l.pack, 0) >= row.g);
    assert.ok(ctx.compare(b).every((m) => m.difference >= 0));
  }
});

test('Custom package size works for delivery and is isolated from other stores', () => {
  const custom = {
    samokat: { curd: { pack: 90, price: 38.39 } },
    lavka: { curd: { pack: 150, price: 54.99 } },
  };
  const ctx = context(defaults, custom);
  const cart = ctx.basket([0]);
  assert.equal(cart.byId.curd.store, 'samokat');
  assert.equal(cart.byId.curd.cost, 76.78);
  assert.equal(cart.byId.curd.quantity, 180);
  assert.equal(ctx.compare(cart).find((x) => x.store === 'lavka').subtotal, 109.98);
});
test('Steaks have a displayed gross weight and use trimmed weight for portions', () => {
  const price = {
    store: 'magnit',
    id: 'salmon',
    name: 'Лосось стейки, 500 г',
    pack: 500,
    price: 999.99,
    url: 'https://example.com/p',
    at: Date.now(),
  };
  const feed = cityOffers('Батайск', { Батайск: [price] });
  const b = context(defaults, {}, feed).basket([2, 2, 2]);
  assert.equal(b.byId.salmon.pack, 500);
  assert.equal(b.byId.salmon.edible, 375);
  assert.equal(b.byId.salmon.count, 2);
});

test('Magnit card parsing verifies the actual branch, public price and quantity', () => {
  const { magnitRows } = require('../scripts/magnit.cjs');
  const area = 'Магнит\nРостовская обл, г Батайск, ул Крупской, д 1';
  const card = {
    link: '/product/123-abr',
    title: 'Рис круглый 800г',
    price: '25,99 ₽',
    text: '25,99 ₽\nРис круглый 800г',
  };
  const read = (edits = {}) => magnitRows('Батайск', area, [{ ...card, ...edits }]);
  const [rice] = read();
  assert.equal(rice.price, 25.99);
  assert.equal(rice.pack, 800);
  assert.equal(rice.store, 'magnit');
  assert.equal(read({ title: 'Яблоки красные', unit: '1.20кг' })[0].pack, 1200);
  assert.equal(read({ title: 'Яйцо куриное С1 10шт' })[0].pack, 500);
  assert.deepEqual(magnitRows('Ростов-на-Дону', area, [card]), []);
  assert.deepEqual(magnitRows('Батайск', area + '0', [card]), []);
  for (const edits of [
    { text: 'По карте\n25,99 ₽' },
    { text: 'При покупке от 2 шт' },
    { title: 'Картофель по-деревенски 700г' },
    { title: 'Рис в пакетиках 5пак*80г' },
    { title: 'Молоко 2.5% 800г' },
    { title: 'Яблоки' },
    { title: 'Сыр Чечил Спагетти 45% 100г' },
    { unit: '1кг' },
    { price: 'от 45 ₽' },
    { link: '//example.com/p' },
  ])
    assert.deepEqual(read(edits), [], JSON.stringify(edits));
});

test('Unconditional, dated prices for wheat flour, white toast and pasta are eligible', () => {
  const url = 'https://skidkaonline.ru/batajjsk/discounts/catalog-22-12-2026-28-12-2026-pyaterochka/';
  const found = promos(
    url,
    'Мука Селяночка пшеничная высшего сорта, 2 кг\n65 руб.\nХлеб тостовый М пшеничный нарезка, 470 г\n34.99 руб.\nИзделие макаронное Pipe Rigate, 450 г\n58 руб.',
    'five',
  );
  assert.deepEqual(
    found.map((r) => [r.id, r.pack]),
    [
      ['flour', 2000],
      ['bread', 470],
      ['pasta', 450],
    ],
  );
});
