const test = require('node:test');
const assert = require('node:assert/strict');
const { context, defaults, inventory, purchases, receipts, balanceAfter } = require('../engine.js');
const { foods } = require('../data.js');
const label = { kcal: 340, unit: 'г' };
const manual = { magnit: { rice: { pack: 900, price: 89.99, label } } };
const purchase = { id: 'rice', store: 'magnit', count: 1, pack: 900, g: 900, cost: 89.99, label };
const plan = (amount = 0, paid = []) => context(defaults, manual, {}, { rice: { g: amount, label } }, paid);
const porridge = (n) => Array(n).fill(18);

test('Only checked purchases roll forward, using actual consumption and chronological week keys', () => {
  const weeks = {
    '2026-10-12': { needed: { rice: 200 }, pantry: { milk: 500 } },
    '2026-10-5': { needed: { rice: 150 } },
    '2026-9-28': {
      needed: { rice: 630, milk: 400 },
      used: { rice: 300 },
      bought: { one: purchase, unpaid: false },
    },
  };
  const snapshot = structuredClone(weeks);
  const next = () => inventory(weeks, '2026-10-5');
  assert.deepEqual(next(), { rice: { g: 600, label } });
  assert.deepEqual(inventory(weeks, '2026-10-12'), { rice: { g: 450, label }, milk: { g: 500 } });
  assert.deepEqual(next(), { rice: { g: 600, label } });
  assert.deepEqual(weeks, snapshot);
  weeks['2026-9-28'].used.rice = 0;
  assert.equal(next().rice.g, 900);
  weeks['2026-10-5'].pantry = { rice: 0 };
  assert.deepEqual(next(), {});
  assert.deepEqual(inventory(weeks, '2026-10-19'), { milk: { g: 500 } });
});
test('Legacy checks, actual portions and partial consumption are supported', () => {
  const w = { bought: { 'Ростов-на-Дону-magnit-rice-900-1': true, 'Батайск-five-egg-500-2': true } };
  const next = inventory({ '2026-12-28': w }, '2027-1-4', () => ({ rice: 300, egg: 250 }));
  assert.equal(next.rice.g, 600);
  assert.equal(next.egg.g, 750);
  assert.equal(receipts(w)[0].estimated, true);
  assert.equal(balanceAfter({ needed: { rice: 301 } }, { rice: { g: 300 } }).rice, undefined);
  assert.equal(purchases({ bought: { a: purchase, b: purchase } }).rice.g, 1800);
});
test('Deduct stock once per week. Keep calories and buy only whole packages for the shortfall', () => {
  const ctx = plan(600);
  const six = ctx.basket(porridge(6));
  assert.ok(six.amounts.rice > 0 && six.amounts.rice <= 600);
  assert.ok(!six.byId.rice);
  assert.ok(ctx.compare(six).every((s) => s.lines.every((r) => r.id !== 'rice')));
  const ids = porridge(7);
  const seven = ctx.basket(ids);
  assert.equal(seven.byId.rice.g, seven.amounts.rice - 600);
  assert.equal(seven.byId.rice.count, 1);
  assert.equal(seven.byId.rice.cost, 89.99);
  const dishes = ctx.dishes(ids, seven);
  const normal = plan().dishes(ids);
  dishes.forEach((dish, i) => assert.ok(Math.abs(dish.kcal - normal[i].kcal) < 1e-8));
  assert.equal(dishes.at(-1).lines.filter((l) => l.id === 'rice').length, 2);
  assert.equal(plan(seven.amounts.rice).basket(ids).byId.rice, undefined);
});
test('A receipt covers replacement recipes and stays in the week budget even when no longer needed', () => {
  const paid = receipts({ bought: { one: purchase } });
  const ctx = plan(0, paid);
  const short = ctx.basket(porridge(7));
  assert.equal(short.byId.rice, undefined);
  assert.equal(short.spent, 89.99);
  assert.equal(short.total, plan().basket(porridge(7)).total);
  assert.equal(ctx.dishes([18])[0].lines.find((r) => r.id === 'rice').source, 'paid');
  const long = ctx.basket(porridge(11));
  assert.equal(long.byId.rice.count, 1);
  assert.equal(long.byId.rice.g, long.amounts.rice - 900);
  assert.equal(ctx.basket([]).total, 89.99);
  assert.equal(ctx.basket([]).due, 0);
  const selected = ctx.minimumWeek([], [], [], 50000);
  assert.equal(ctx.basket(selected.ids).total, selected.total);
});
test('A fully stocked kitchen supports a zero-cost menu and nonzero meal energy', () => {
  const stocked = Object.fromEntries(Object.keys(foods).map((id) => [id, 50000]));
  const ctx = context(defaults, {}, {}, stocked);
  const best = ctx.minimumWeek([], [], [], 3000);
  assert.equal(best.total, 0);
  assert.equal(best.ids.length, 21);
  const cart = ctx.basket(best.ids);
  assert.deepEqual(cart.lines, []);
  assert.equal(cart.total, 0);
  for (const meal of ctx.dishes(best.ids, cart)) assert.ok(meal.kcal > 0 && meal.purchase === 0);
});
