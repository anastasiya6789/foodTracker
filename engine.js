'use strict';

const Planner = (() => {
  const { stores, storesFor, foods, excludes, recipes } =
    typeof module === 'undefined' ? FoodData : require('./data.js');
  const defaults = {
    name: '',
    sex: 'f',
    age: 30,
    height: 165,
    weight: 62,
    activity: 1.375,
    goal: 1,
    avoid: [],
    banned: [],
    prefer: [],
    budget: 3500,
    shops: Object.keys(stores),
    city: 'Ростов-на-Дону',
    economy: true,
  };
  const favoritesByType = {
    Рыба: ['fish', 'salmon'],
    'Мясо и птица': ['beef', 'chicken', 'leg'],
    Крупы: ['oats', 'buck', 'rice'],
    Овощи: ['broccoli', 'cabbage', 'cucumber', 'tomato', 'beet'],
    Бобовые: ['lentils', 'beans', 'chickpeas'],
    'Фрукты и ягоды': ['berries', 'apple', 'banana'],
  };
  const labels = ['Завтрак', 'Обед', 'Ужин'];
  const goals = ['Снизить вес', 'Поддерживать вес', 'Набрать вес'];
  const roundMoney = (x) => Math.round(x * 100) / 100;
  function health(person) {
    const { weight, height, age, sex, activity, goal } = person;
    const bmi = weight / (height / 100) ** 2;
    const base = 10 * weight + 6.25 * height - 5 * age + (sex === 'f' ? -161 : 5);
    const maintenance = base * activity;
    const targets = [0.9, 1, 1.1].map((n) => Math.round(maintenance * n));
    if (bmi < 18.5 || targets[0] < (sex === 'f' ? 1200 : 1500)) targets[0] = null;
    return { bmi, targets, kcal: targets[goal] };
  }
  function allowed(person) {
    const blocked = new Set([...person.banned, ...person.avoid.flatMap((group) => excludes[group])]);
    return recipes.filter((r) => !Object.keys(r.ingredients).some((id) => blocked.has(id)));
  }
  // The label belongs to one SKU. A missing field falls back independently
  // so an absent macro never overwrites a reported energy value.
  function composition(id, label) {
    const known = Number.isFinite(label?.kcal) && label.kcal > 0 && label.kcal <= 950;
    const density = known && label.unit === 'г' && foods[id].unit === 'мл' ? (id === 'oil' ? 0.92 : 1.03) : 1;
    const result = {
      known,
      density,
      per100: known ? label.kcal : foods[id].kcal,
      unit: known ? label.unit || foods[id].unit : foods[id].unit,
    };
    for (const key of ['kcal', 'p', 'f', 'c']) {
      const n = label?.[key];
      const valid = known && Number.isFinite(n) && n >= 0 && (key === 'kcal' || n <= 100);
      result[key] = valid ? n * density : foods[id][key];
      if (!valid) result.partial = true;
    }
    return result;
  }
  function cookedEnergy(kcal, finalGrams, eaten = finalGrams) {
    if (
      ![kcal, finalGrams, eaten].every(Number.isFinite) ||
      kcal <= 0 ||
      finalGrams <= 0 ||
      eaten <= 0 ||
      eaten > finalGrams
    )
      return null;
    return { per100: (kcal * 100) / finalGrams, portion: (kcal * eaten) / finalGrams };
  }
  function nutrients(amounts, table = foods) {
    const total = { kcal: 0, p: 0, f: 0, c: 0 };
    for (const [id, g] of Object.entries(amounts)) {
      const portion = (g / 100) * (id === 'leg' ? 0.74 : 1);
      for (const field in total) total[field] += table[id][field] * portion;
    }
    return total;
  }
  function portion(r, kcal, table = foods) {
    const target = kcal * [0.285, 0.38, 0.335][r.slot];
    const original = nutrients(r.ingredients, table).kcal;
    let factor = target / original;
    // Keep eggs whole, adjusting the rest of the portion to compensate.
    const amounts = {};
    if (r.ingredients.egg) {
      amounts.egg = Math.max(1, Math.round((r.ingredients.egg * factor) / 50)) * 50;
      factor =
        (target - (amounts.egg * table.egg.kcal) / 100) /
        (original - (r.ingredients.egg * table.egg.kcal) / 100);
    }
    for (const [id, g] of Object.entries(r.ingredients)) {
      if (id !== 'egg') amounts[id] = Math.max(1, Math.round(g * factor));
    }
    return { ...r, amounts, ...nutrients(amounts, table) };
  }
  function makeCatalog(person, manual = {}, feed = {}) {
    const selected = {};
    for (const [id, food] of Object.entries(foods)) {
      const list = [];
      for (const store of person.shops) {
        const custom = manual[store]?.[id];
        const price = typeof custom === 'number' ? custom : custom?.price;
        const pack = custom?.pack ?? food.pack;
        const fromFeed = feed[store]?.[id];
        if (person.deliveryOnly) {
          for (const item of fromFeed || []) {
            if (item.provider === 'personal') list.push({ ...item, store, source: 'api' });
          }
          continue;
        }
        if (
          fromFeed?.[0]?.provider !== 'personal' &&
          Number.isFinite(price) &&
          price > 0 &&
          Number.isInteger(pack) &&
          pack > 0
        )
          list.push({ store, price, pack, source: 'manual', label: custom?.label });
        else if (fromFeed?.length) for (const item of fromFeed) list.push({ ...item, store, source: 'api' });
        else
          list.push({
            store,
            price: food.prices[Object.keys(stores).indexOf(store)],
            pack: food.pack,
            source: 'demo',
          });
      }
      selected[id] = list;
    }
    return selected;
  }
  // Minimum payable price in kopecks, with bounded stock. Each state
  // represents the quantity already bought (capped at the amount needed).
  function packs(list, amount) {
    const offers = list.filter(
      (x) => x.source !== 'demo' && x.price > 0 && x.pack > 0 && (x.stock == null || x.stock > 0),
    );
    let states = new Map([[0, { cents: 0, parts: [], quantity: 0 }]]);
    for (const offer of offers) {
      const next = new Map(states);
      for (const [g, prev] of states) {
        const useful = offer.edible ?? offer.pack;
        const limit = Math.min(Math.ceil((amount - g) / useful), offer.stock ?? Infinity);
        for (let count = 1; count <= limit; count++) {
          const quantity = g + useful * count;
          const key = Math.min(amount, quantity);
          const cents = prev.cents + count * Math.round(offer.price * 100);
          const current = next.get(key);
          if (current && (current.cents < cents || (current.cents === cents && current.quantity <= quantity)))
            continue;
          next.set(key, {
            cents,
            quantity,
            parts: [...prev.parts, { ...offer, count, cost: (count * Math.round(offer.price * 100)) / 100 }],
          });
        }
      }
      // More grams at the same or lower price dominate smaller partial orders.
      let min = Infinity;
      states = new Map();
      for (const g of [...next.keys()].sort((a, b) => b - a)) {
        const option = next.get(g);
        if (option.cents < min) {
          min = option.cents;
          states.set(g, option);
        }
      }
    }
    const result = states.get(amount);
    if (!result) return null;
    return { ...result.parts[0], parts: result.parts, quantity: result.quantity, cost: result.cents / 100 };
  }
  function cheapest(list, amount) {
    const confirmed = packs(list, amount);
    if (confirmed) return confirmed;
    const food = foods[list[0].foodId];
    const count = Math.ceil(amount / food.pack);
    const store = list
      .map((entry) => entry.store)
      .sort(
        (a, b) => food.prices[Object.keys(stores).indexOf(a)] - food.prices[Object.keys(stores).indexOf(b)],
      )[0];
    const price = food.prices[Object.keys(stores).indexOf(store)];
    return {
      store,
      source: 'demo',
      cost: count * price,
      count,
      pack: food.pack,
      price,
      quantity: count * food.pack,
    };
  }
  function add(total, portion, sign = 1) {
    for (const id in portion.amounts) total[id] = (total[id] || 0) + sign * portion.amounts[id];
  }
  // The list of checked purchases is a dated record, independent of price
  // refreshes. Older profiles only stored true under a city-store-id-size-count key.
  function receipts(w) {
    const entries = [];
    for (const [key, value] of Object.entries(w?.bought || {})) {
      if (!value) continue;
      const [oldStore, oldId, size, qty] = key.split('-').slice(-4);
      const id = value.id || oldId,
        store = value.store || oldStore;
      const pack = value.pack ?? Number(size),
        count = value.count ?? Number(qty);
      const g = value.g ?? pack * count;
      if (!Object.hasOwn(foods, id) || !Number.isSafeInteger(g) || g <= 0) continue;
      // Old checkmarks recorded the package, but no price. Keep the amount
      // and mark its reference cost as an estimate.
      const cost = value.cost ?? (foods[id].prices[Object.keys(stores).indexOf(store)] || 0) * count;
      entries.push({
        ...value,
        key,
        id,
        store,
        pack,
        count,
        g,
        cost,
        estimated: value.estimated ?? value.cost == null,
      });
    }
    return entries;
  }
  function purchases(w) {
    const products = {};
    for (const { id, g, label } of receipts(w)) {
      const prev = products[id];
      products[id] = {
        g: g + (prev?.g || 0),
        label: !prev || JSON.stringify(prev.label) === JSON.stringify(label) ? label : undefined,
      };
    }
    return products;
  }
  function balanceAfter(w, opening, needs = w.needed || {}) {
    const bought = purchases(w),
      next = {};
    for (const id of Object.keys(foods)) {
      const initial = opening[id]?.g || 0,
        extra = bought[id]?.g || 0;
      const used = w.used?.[id] ?? needs[id] ?? 0;
      const g = initial + extra - used;
      if (g > 0) {
        const label = !extra ? opening[id]?.label : used >= initial ? bought[id]?.label : undefined;
        next[id] = label ? { g, label } : { g };
      }
    }
    return next;
  }
  // Compute a balance from the ledger instead of decrementing it on render.
  // Manual counts replace that one ingredient on the selected Monday.
  function inventory(weeks, key, legacyNeeds = () => ({})) {
    const order = (s) => s.split('-').reduce((n, v) => n * 100 + Number(v), 0);
    const start = order(key);
    let balances = {};
    for (const k of Object.keys(weeks)
      .filter((k) => order(k) <= start)
      .sort((a, b) => order(a) - order(b))) {
      const w = weeks[k];
      for (const [id, g] of Object.entries(w.pantry || {})) {
        if (!Object.hasOwn(foods, id) || !Number.isSafeInteger(g) || g < 0) continue;
        if (g === 0) delete balances[id];
        else balances[id] = { g };
      }
      if (k === key) break;
      balances = balanceAfter(w, balances, w.needed || legacyNeeds(w));
    }
    return balances;
  }
  function context(person, manual = {}, feed = {}, inventory = {}, paid = []) {
    const home = {};
    for (const id in foods) {
      const g = inventory[id]?.g ?? inventory[id];
      home[id] = Number.isSafeInteger(g) && g > 0 && (id !== 'egg' || g % 50 === 0) ? g : 0;
    }

    const opening = { ...home };
    const spent = roundMoney(paid.reduce((sum, r) => sum + r.cost, 0));
    for (const r of paid) home[r.id] += r.g;
    const allowedShops = storesFor(person.city);
    const selected = person.shops.filter((k) => allowedShops.includes(k));
    person = { ...person, shops: person.deliveryOnly || selected.length ? selected : allowedShops };
    const kcal = health(person).kcal;
    const catalog = makeCatalog(person, manual, feed);
    // Size portions using a representative purchase before the weekly
    // quantities are known. Recalculate using the actual basket below.
    const table = {};
    for (const id in catalog) {
      const choice = packs(catalog[id], foods[id].pack);
      table[id] = composition(id, choice?.label);
    }
    const items = recipes.map((r) => portion(r, kcal, table));
    const pool = allowed(person).map((r) => items[r.id]);
    const options = labels.map((_, slot) => pool.filter((m) => m.slot === slot));
    const preferred = new Set((person.prefer || []).flatMap((name) => favoritesByType[name]));
    const liked = items.map((m) => Object.keys(m.amounts).some((id) => preferred.has(id)));
    const cache = {};
    for (const id in catalog) {
      cache[id] = new Map();
      for (const offer of catalog[id]) offer.foodId = id;
    }
    // Keep unquoted ingredients for nutrition without assigning a shop.
    function deliveryOffer(id, missing) {
      return (
        packs(catalog[id], missing) ?? {
          source: 'demo',
          store: null,
          pack: missing,
          quantity: missing,
          count: 1,
          price: 0,
          cost: 0,
        }
      );
    }
    function offer(id, g) {
      if (!cache[id].has(g)) {
        const missing = Math.max(0, g - home[id]);
        cache[id].set(
          g,
          missing
            ? person.deliveryOnly
              ? deliveryOffer(id, missing)
              : cheapest(catalog[id], missing)
            : { source: 'home', cost: 0, quantity: g, price: 0, pack: g, count: 0 },
        );
      }
      return cache[id].get(g);
    }
    function totals(ids) {
      const amounts = {};
      for (const n of ids) add(amounts, items[n]);
      return amounts;
    }
    function basket(ids) {
      const amounts = totals(ids);
      const rows = [],
        fromHome = [];
      for (const [id, needed] of Object.entries(amounts)) {
        const used = Math.min(opening[id], needed);
        if (used)
          fromHome.push({
            id,
            g: used,
            needed,
            available: opening[id],
            pack: used,
            count: 1,
            cost: 0,
            price: 0,
            source: 'home',
            label: inventory[id]?.label,
          });
        if (needed > home[id])
          rows.push({ id, g: needed - home[id], needed, fromHome: home[id], ...offer(id, needed) });
      }
      const due = roundMoney(rows.reduce((sum, row) => sum + row.cost, 0));
      const verified = rows.filter((r) => r.source !== 'demo');
      const subtotal = roundMoney(verified.reduce((s, r) => s + r.cost, 0));
      const lines = rows.flatMap((row) =>
        row.parts
          ? row.parts.map((part) => ({
              ...part,
              id: row.id,
              g: row.g,
              needed: row.needed,
              fromHome: row.fromHome,
              mixed: row.parts.length > 1,
            }))
          : [row],
      );
      return {
        total: roundMoney(spent + due),
        due,
        spent,
        paid,
        estimated: paid.some((r) => r.estimated) || verified.length < rows.length,
        amounts,
        fromHome,
        rows,
        lines,
        subtotal,
        known: verified.length,
        byId: Object.fromEntries(rows.map((row) => [row.id, row])),
      };
    }
    // Consume purchased packages in order. A second SKU can be used
    // halfway through a recipe, even when both were bought in one store.
    function dishes(ids, cart = basket(ids)) {
      const purchased = cart.paid.map((r) => ({ ...r, source: 'paid', price: 0, cost: 0 }));
      const remaining = [...cart.fromHome, ...purchased, ...cart.lines].map((line) => ({
        line,
        left: line.source === 'paid' ? line.g : line.count * (line.edible ?? line.pack),
      }));
      return ids.map((n) => {
        const meal = items[n],
          lines = [],
          total = { kcal: 0, p: 0, f: 0, c: 0 };
        for (const [id, g] of Object.entries(meal.amounts)) {
          let needed = g;
          for (const slot of remaining) {
            const r = slot.line;
            if (r.id !== id || !slot.left) continue;
            const used = Math.min(needed, slot.left);
            const info = composition(id, r.label);
            const values = nutrients({ [id]: used }, { [id]: info });
            for (const k in total) total[k] += values[k];
            const count = Math.ceil(used / (r.edible ?? r.pack));
            lines.push({ ...r, used, info, energy: values.kcal, count, cost: roundMoney(count * r.price) });
            slot.left -= used;
            needed -= used;
            if (!needed) break;
          }
          if (needed) throw Error('Недостаточно продукта для рецепта');
        }
        return {
          ...meal,
          ...total,
          lines,
          estimated: lines.some((l) => l.source === 'demo'),
          estimatedKcal: lines.some(
            (l) => !l.info.known || l.info.density !== 1 || ['leg', 'egg'].includes(l.id),
          ),
          purchase: roundMoney(lines.reduce((sum, l) => sum + l.cost, 0)),
        };
      });
    }
    function compare(cart) {
      return person.shops
        .map((store) => {
          const lines = cart.rows
            .map((row) => ({
              id: row.id,
              offer: packs(
                catalog[row.id].filter((o) => o.store === store),
                row.g,
              ),
              best: row.cost,
            }))
            .filter((row) => row.offer);
          return {
            store,
            lines,
            count: lines.length,
            subtotal: roundMoney(lines.reduce((s, row) => s + row.offer.cost, 0)),
            difference: roundMoney(lines.reduce((s, row) => s + row.offer.cost - row.best, 0)),
          };
        })
        .sort((a, b) => b.count - a.count || a.subtotal - b.subtotal);
    }
    // Reference costs help plan an unfinished menu within the budget.
    // They never appear in delivery offers, comparisons or basket totals.
    function planningCost(id, line) {
      if (!person.deliveryOnly || line.source !== 'demo') return line.cost;
      const { prices, pack } = foods[id];
      return (Math.ceil(line.quantity / pack) * prices.reduce((s, n) => s + n, 0)) / prices.length;
    }
    function plateCost(meal, cart) {
      let cost = 0;
      for (const [id, g] of Object.entries(meal.amounts)) {
        const line = cart?.byId[id] || offer(id, g);
        if (line.quantity)
          cost += (Math.max(0, g - Math.min(g, home[id])) * planningCost(id, line)) / line.quantity;
      }
      return Math.round(cost);
    }
    function cost(amounts) {
      let sum = spent;
      for (const id in amounts) if (amounts[id] > 0) sum += planningCost(id, offer(id, amounts[id]));
      return roundMoney(sum);
    }
    // Search from several different weekly menus. Each pass considers
    // replacements using marginal *basket* cost, including unused stock.
    function generate(seed, old = [], fixed = [], favorites = []) {
      if (options.some((group) => !group.length)) throw Error('Нет подходящих блюд');
      const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      let winner,
        best = Infinity;
      const budget = person.budget;
      const ordered = options.map((group) => {
        const priced = group.filter((m) =>
          Object.entries(m.amounts).every(([id, g]) => offer(id, g).source !== 'demo'),
        );
        return (priced.length ? priced : group.slice()).sort((a, b) => plateCost(a) - plateCost(b));
      });
      for (let trial = 0; trial < 14; trial++) {
        const ids = Array.from({ length: 21 }, (_, i) => {
          if (fixed[i]) return old[i];
          const choices = ordered[i % 3];
          const n =
            trial === 0
              ? 0
              : trial === 1
                ? Math.floor(i / 3) % choices.length
                : Math.floor(rand() * choices.length);
          return choices[n].id;
        });
        const amounts = totals(ids);
        const counts = Array(items.length).fill(0);
        ids.forEach((n) => counts[n]++);
        function score() {
          const total = cost(amounts);
          let penalty = 0;
          for (const n of counts) if (n > 1) penalty += (n - 1) ** 2 * (person.economy ? 9 : 38);
          for (let i = 0; i < ids.length; i++) {
            if (ids[i] === ids[i - 3]) penalty += person.economy ? 12 : 45;
            if (!fixed[i] && old[i] === ids[i]) penalty += 32;
            if (favorites.includes(ids[i])) penalty -= 70;
            if (liked[ids[i]]) penalty -= person.economy ? 20 : 70;
          }
          // Avoid offering e.g. two potato dishes at lunch and dinner.
          for (let i = 0; i < 21; i += 3) {
            for (const staple of ['potato', 'rice', 'pasta', 'buck', 'chicken', 'beans']) {
              const meals =
                Number(staple in items[ids[i]].amounts) +
                Number(staple in items[ids[i + 1]].amounts) +
                Number(staple in items[ids[i + 2]].amounts);
              if (meals > 1) penalty += person.economy ? 14 : 55;
            }
          }
          return total + penalty + Math.max(0, total - budget) * 2000;
        }
        let current = score();
        for (let pass = 0; pass < 4; pass++) {
          let changed = false;
          const start = Math.floor(rand() * 21);
          for (let j = 0; j < 21; j++) {
            const i = (j + start) % 21;
            if (fixed[i]) continue;
            const prev = ids[i];
            let choice = prev;
            add(amounts, items[prev], -1);
            counts[prev]--;
            for (const candidate of ordered[i % 3]) {
              const n = candidate.id;
              if (n === prev) continue;
              add(amounts, candidate);
              counts[n]++;
              ids[i] = n;
              const s = score();
              if (s < current) {
                choice = n;
                current = s;
              }
              add(amounts, candidate, -1);
              counts[n]--;
            }
            counts[choice]++;
            add(amounts, items[choice]);
            ids[i] = choice;
            changed ||= choice !== prev;
          }
          if (!changed) break;
        }
        if (current < best) {
          best = current;
          winner = ids.slice();
        }
      }
      return winner;
    }
    // Try plans with priced ingredients first. Request estimates only when a
    // slot, a pinned dish or the available stock prevents a full basket.
    function minimumWeek(old = [], fixed = [], favorites = [], limit = 1400000) {
      const priced = searchWeek(old, fixed, favorites, limit, true);
      if (priced.ids || person.deliveryOnly) return priced;
      const fallback = searchWeek(old, fixed, favorites, Math.max(0, limit - priced.checks), false);
      return {
        ...fallback,
        checks: fallback.checks + priced.checks,
        complete: priced.complete && fallback.complete,
      };
    }
    // Only the number of portions of each recipe affects the price.
    // Enumerate non-decreasing recipe indices within a slot to skip permutations.
    function searchWeek(old, fixed, favorites, limit, priced) {
      const ids = Array(21).fill(null),
        slots = [[], [], []],
        used = Array(items.length).fill(0);
      const keys = Object.keys(catalog);
      const grams = new Int32Array(keys.length);
      const money = keys.map(() => [0]);
      const capacity = keys.map((id) =>
        catalog[id].reduce(
          (s, r) => (r.source === 'demo' ? s : s + (r.edible ?? r.pack) * (r.stock ?? Infinity)),
          home[id],
        ),
      );
      const cut = keys.map((id, k) => {
        const max = capacity[k];
        // Beyond finite stock an estimate can be cheaper. Use its cost as
        // a lower bound while a partial order can still exceed capacity.
        if (priced || !max || !Number.isFinite(max)) return Infinity;
        const possible =
          7 * options.reduce((n, group) => n + Math.max(0, ...group.map((m) => m.amounts[id] || 0)), 0);
        return max < possible ? Math.round(offer(id, max + 1).cost * 100) : Infinity;
      });
      const entries = items.map((m) => Object.entries(m.amounts).map(([id, g]) => [keys.indexOf(id), g]));
      const rank = items.map((m) => Number(liked[m.id]) + Number(favorites.includes(m.id)) * 2);
      const choices = options.map((group) =>
        group
          .map((r) => r.id)
          .filter((n) => !priced || entries[n].every(([k, g]) => g <= capacity[k]))
          .sort((a, b) => plateCost(items[a]) - plateCost(items[b]) || rank[b] - rank[a]),
      );
      if (choices.some((g) => !g.length)) {
        if (priced) return { checks: 0, complete: true };
        throw Error('Нет подходящих блюд');
      }
      let amount = Math.round(spent * 100),
        bound = amount,
        unavailable = 0;

      function change(n, sign) {
        for (const [k, g] of entries[n]) {
          const prev = grams[k],
            next = prev + sign * g,
            t = money[k];
          if (t[next] === undefined) t[next] = Math.round(offer(keys[k], next).cost * 100);
          amount += t[next] - t[prev];
          bound += Math.min(t[next], cut[k]) - Math.min(t[prev], cut[k]);
          if (priced) unavailable += Number(next > capacity[k]) - Number(prev > capacity[k]);
          grams[k] = next;
        }
        used[n] += sign;
      }
      for (let i = 0; i < 21; i++) {
        if (fixed[i] && options[i % 3].some((m) => m.id === old[i])) {
          ids[i] = old[i];
          change(ids[i], 1);
        } else slots[i % 3].push(i);
      }
      if (unavailable) return { checks: 0, complete: true };
      const open = slots.flat();
      const seed =
        open.every((i) => choices[i % 3].includes(old[i])) && old.length === 21
          ? ids.map((n, i) => n ?? old[i])
          : null;
      let best = Infinity,
        solution,
        quality = -Infinity;
      function consider() {
        if (unavailable || amount > best) return;
        let score = 0;
        for (let i = 0; i < used.length; i++)
          if (used[i]) score += rank[i] * used[i] * 10 - (used[i] - 1) ** 2;
        if (amount < best || score > quality) {
          solution = ids.slice();
          best = amount;
          quality = score;
        }
      }
      // Seed the upper bound with the current plan and all one-recipe-per-slot menus.
      function initial(meals) {
        for (const i of open) {
          ids[i] = meals[i];
          change(ids[i], 1);
        }
        consider();
        for (const i of open) change(ids[i], -1);
      }
      if (seed) initial(seed);
      for (const a of slots[0].length ? choices[0] : [0])
        for (const b of slots[1].length ? choices[1] : [0])
          for (const c of slots[2].length ? choices[2] : [0])
            initial(Array.from({ length: 21 }, (_, i) => [a, b, c][i % 3]));
      let checks = 0;
      function visit(level, start) {
        if (level === open.length) {
          consider();
          return;
        }
        const pos = open[level],
          options = choices[pos % 3];
        for (let j = start; j < options.length && checks < limit; j++) {
          const n = options[j];
          checks++;
          ids[pos] = n;
          change(n, 1);
          if (!unavailable && bound <= best) visit(level + 1, open[level + 1] % 3 === pos % 3 ? j : 0);
          change(n, -1);
        }
      }
      visit(0, 0);
      if (!solution) return { checks, complete: checks < limit };
      // Spread repeated dishes over the week while preserving the chosen counts.
      for (const positions of slots) {
        const counts = new Map();
        for (const i of positions) counts.set(solution[i], (counts.get(solution[i]) || 0) + 1);
        for (const i of positions) {
          const pick = [...counts.keys()]
            .filter((k) => counts.get(k) > 0)
            .sort((a, b) => {
              const weight = (k) =>
                counts.get(k) -
                10 * Number(solution[i - 3] === k) -
                10 * Number(fixed[i + 3] && solution[i + 3] === k);
              return weight(b) - weight(a);
            })[0];
          solution[i] = pick;
          counts.set(pick, counts.get(pick) - 1);
        }
      }
      return { ids: solution, total: best / 100, complete: checks < limit, checks };
    }
    return { items, options, basket, dishes, compare, plateCost, generate, minimumWeek, kcal, totals };
  }
  return {
    defaults,
    labels,
    goals,
    health,
    composition,
    cookedEnergy,
    inventory,
    purchases,
    receipts,
    balanceAfter,
    allowed,
    nutrients,
    context,
    portion,
    favoritesByType,
  };
})();
if (typeof module !== 'undefined') module.exports = Planner;
