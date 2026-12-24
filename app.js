'use strict';
const { stores, storesFor, cities, foods, excludes, recipes } = FoodData;
const { defaults, labels, goals, health, allowed, context } = Planner;
const $ = (selector) => document.querySelector(selector);
const dialog = $('#dialog');
const icon = (name, size = 20) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Icons[name]}</svg>`;
const esc = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const nf = (n) => numberFormat.format(n);
const rub = (n) => nf(n) + '\u00a0₽';
const exactRub = (n) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + '\u00a0₽';
const grams = (id, g) => (id === 'egg' ? g / 50 + ' шт.' : nf(g) + ' ' + foods[id].unit);
const link = (url, content) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${content}${icon('external-link', 13)}</a>`;
const icBtn = (act, title, image, size = 20, cls = '') =>
  `<button class="ic ${cls}" data-act="${act}" aria-label="${esc(title)}" title="${esc(title)}">${icon(image, size)}</button>`;
const button = (act, html, cls = 'primary') =>
  `<button class="btn ${cls}" data-act="${act}">${html}</button>`;
const dateKey = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
const plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const today = new Date(),
  weekday = (today.getDay() + 6) % 7;
const monday = plusDays(today, -weekday);
let day = weekday,
  offset = 0,
  tab = 'menu',
  filter = 'all',
  query = '',
  undo = null,
  toastTimer,
  draft,
  step;
let cloud = null,
  cloudId = null;
const storageKey = 'povkusu-v1';
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
};
const fresh = () => ({
  person: structuredClone(defaults),
  configured: false,
  weeks: {},
  likes: [],
  delivery: {},
});
const firstVisit = !read(storageKey, null);
let state = read(storageKey, fresh());
const locations = () =>
  [...new Set(['Ростов-на-Дону', 'Батайск', state.person.city])].filter((city) =>
    Object.hasOwn(cities, city),
  );
const place = (city = state.person.city) => Delivery.current(state, city);
const southern = (city) => ShopPrices.cities.includes(city);
function chooseCity(city) {
  const next = place(city);
  state.person.city = city;
  state.person.shops = next.shops;
}
let week, ctx, dailyMeals, cart;

function notify(message, canUndo = false) {
  clearTimeout(toastTimer);
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  if (canUndo) el.insertAdjacentHTML('beforeend', button('undo', 'Отменить', 'text-btn'));
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}
function save() {
  if (week && ctx && state.weeks[weekKey()] === week && week.mode !== 'pending')
    week.needed = ctx.totals(week.ids);
  try {
    localStorage.setItem(activeProfileKey(), JSON.stringify(state));
  } catch {
    notify('Не удалось сохранить данные в браузере');
  }
  if (cloudId) queueSync();
}
let priceVersion,
  stock = {};
const weekKey = () => dateKey(plusDays(monday, offset * 7));
function build() {
  const { city } = state.person;
  const { name, shops } = place();
  state.person.shops = shops;
  const person = { ...state.person, deliveryOnly: true };
  const feed = Delivery.feed(state);
  let oldContext;
  stock = Planner.inventory(state.weeks, weekKey(), (w) =>
    (oldContext ??= context(person, {}, feed)).totals(w.ids),
  );
  ctx = context(person, {}, feed, stock, Planner.receipts(state.weeks[weekKey()]));
  const active = shops.flatMap((k) => Object.values(feed[k] || {}).flat());
  priceVersion = JSON.stringify([
    city,
    name,
    stock,
    shops,
    active.length,
    active.reduce((latest, r) => Math.max(latest, r.at), 0),
  ]);
}
function savePlan(w, plan, mode) {
  Object.assign(w, {
    ids: plan.ids,
    mode,
    city: state.person.city,
    priceVersion,
    complete: !!plan.complete,
    seen: {},
  });
}
function planWeek(w, low) {
  const plan = low && ctx.minimumWeek(w.ids, w.accepted, state.likes);
  if (plan?.ids) savePlan(w, plan, 'low');
  else savePlan(w, { ids: ctx.generate(Math.random() * 2 ** 32, w.ids, w.accepted, state.likes) }, 'varied');
}
function ensureWeek() {
  const key = weekKey();
  week = state.weeks[key];
  if (!week) {
    week = state.weeks[key] = { ids: [], accepted: [], bought: {}, seen: {} };
    planWeek(week, state.person.economy);
    save();
    return;
  }
  const purchased = Object.values(week.bought).some(Boolean);
  if (!week.mode) {
    // Leave previously edited plans intact when migrating old browser profiles.
    const edited =
      state.configured || purchased || week.accepted.some(Boolean) || Object.keys(week.seen).length;
    if (edited) {
      week.mode = 'custom';
      week.city = state.person.city;
    } else {
      state.person.economy = true;
      planWeek(week, true);
    }
    save();
  } else if (week.city !== state.person.city || week.mode === 'pending') {
    planWeek(week, state.person.economy);
    save();
  } else if (offset >= 0 && week.mode === 'low' && week.priceVersion !== priceVersion && !purchased) {
    // A changed address or expired quote must not replace a saved menu.
    week.mode = 'custom';
    week.complete = false;
    save();
  }
}
function currentMinimum() {
  return week.mode === 'low' && week.complete && week.priceVersion === priceVersion;
}
function refresh() {
  build();
  ensureWeek();
  render();
}
function dateRange() {
  const a = plusDays(monday, offset * 7),
    b = plusDays(a, 6);
  const d = (x) => x.toLocaleDateString('ru-RU', { month: 'long', day: 'numeric' });
  const label = a.getMonth() === b.getMonth() ? a.getDate() + ' – ' + d(b) : d(a) + ' – ' + d(b);
  return `<div class="date">${icBtn('prev', 'Предыдущая неделя', 'chevron-left', 18)}<button data-act="today" title="Перейти к текущей неделе">${label}</button>${icBtn('next', 'Следующая неделя', 'chevron-right', 18)}</div>`;
}
function modal(title, content, cls = '', eyebrow = '') {
  dialog.className = cls;
  dialog.innerHTML = `<div class="modal-head"><div>${eyebrow}<h2 id="modal-heading">${title}</h2></div>${icBtn('close', 'Закрыть', 'x', 22)}</div>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function header() {
  const nav = [
    ['menu', 'calendar-days', 'Меню'],
    ['book', 'book-open', 'Рецепты'],
    ['cart', 'shopping-basket', 'Список покупок'],
  ];
  $('#top').innerHTML =
    `<button class="logo" data-act="nav:menu"><img src="assets/mark.svg" alt="" width="42" height="42">По вкусу</button>
    <nav>${nav.map(([key, img, title]) => `<button data-act="nav:${key}" ${tab === key ? 'aria-current="page"' : ''}>${icon(img)}<span>${title}</span></button>`).join('')}</nav>
    <div class="user-area"><label class="city-nav">${icon('map-pin', 17)}<span>${esc(state.person.city)}</span>${icon('chevron-down', 14)}
    <select aria-label="Город для цен" id="quick-city">${locations()
      .map((c) => `<option ${c === state.person.city ? 'selected' : ''}>${c}</option>`)
      .join('')}</select></label>
    <button class="profile" aria-label="Мой профиль" data-act="profile"><span class="avatar">${state.configured ? esc(state.person.name.slice(0, 1).toUpperCase()) : icon('user-round', 21)}</span><span class="username">${state.configured ? esc(state.person.name) : 'Мой профиль'}</span>${icon('chevron-down', 16)}</button></div>`;
}
function minimumLabel() {
  return 'Минимум по ценам доставки';
}
function basketAmount() {
  if (cart.known < cart.rows.length) {
    return cart.known || cart.paid.length ? 'от ' + exactRub(cart.total) : 'Нет цен';
  }
  return (cart.estimated ? '≈ ' : '') + exactRub(cart.total);
}
function addressButton() {
  return button(
    'delivery',
    icon('map-pin', 17) + '<span>Доставка · ' + esc(place().name) + '</span>' + icon('chevron-down', 14),
    'text-btn address-button',
  );
}
function sourceNote() {
  const status = !cart.rows.length
    ? cart.paid.length
      ? 'Всё куплено'
      : 'Всё есть дома'
    : cart.known
      ? `Есть цены на ${cart.known} из ${cart.rows.length}`
      : 'Добавить цены доставки';
  const action = cart.rows.length && !cart.known ? 'addDeliveryPrices' : 'prices';
  return `<button data-act="${action}" class="note">${icon('info', 15)} ${status}</button>`;
}
function summary(meals) {
  const sum = (key) => meals.reduce((s, m) => s + Math.round(m[key]), 0);
  const macros = [
    ['Белки', sum('p'), 4],
    ['Жиры', sum('f'), 9],
    ['Углеводы', sum('c'), 4],
  ];
  const kcal = macros.reduce((s, [, g, k]) => s + g * k, 0);
  let progress = 0;
  const arcs = macros
    .map(([, g, k], i) => {
      const part = (100 * g * k) / kcal,
        start = progress;
      progress += part;
      return `<circle cx="60" cy="60" r="52" pathLength="100" fill="none" stroke="var(--m${i})" stroke-width="10" stroke-linecap="round" stroke-dasharray="${Math.max(0.05, part - 4)} 100" stroke-dashoffset="${-start - 2}"/>`;
    })
    .join('');
  const { budget } = state.person;
  const over = cart.total > budget;
  return `<section class="summary" aria-label="Питание и расходы">
    <div class="nutrition">
      <div class="ring"><svg viewBox="0 0 120 120">${arcs}</svg><strong>${meals.some((m) => m.estimatedKcal) ? '≈ ' : ''}${nf(sum('kcal'))}</strong><span>ккал</span></div>
      <div><h2>Рацион на день ${icBtn('balance', 'Как рассчитан рацион', 'info', 16)}</h2>
      <div class="macros">${macros.map(([name, value], i) => `<div><span><i style="background:var(--m${i})"></i>${name}</span><b>${value} г</b></div>`).join('')}</div></div>
    </div>
    <div class="budget ${over ? 'over' : ''}">
      <h2>Бюджет на неделю ${icBtn('budget', 'Изменить бюджет', 'pencil-line', 17)}</h2>
      <div class="money">${cart.rows.length && !cart.known && !cart.paid.length ? `<strong>${rub(budget)}</strong> на 7 дней` : `<strong>${basketAmount()}</strong> из ${rub(budget)}`}</div>
      <div class="track"><div style="width:${Math.min(100, (100 * cart.total) / budget)}%"></div></div>
      <div class="budget-tools">${sourceNote()}<span class="adjust-budget">
        <button data-act="adjust:-250" aria-label="Уменьшить бюджет на 250 рублей" title="−250 ₽" ${budget <= 1 ? 'disabled' : ''}>−</button>
        <button data-act="adjust:250" aria-label="Увеличить бюджет на 250 рублей" title="+250 ₽" ${budget >= 1000000 ? 'disabled' : ''}>+</button>
      </span></div>
    </div>
    <img class="groceries" src="assets/groceries.webp" alt="">
  </section>${over ? `<div class="alert">${icon('triangle-alert', 18)} Корзина дороже бюджета на ${rub(Math.ceil(cart.total - budget))}. ${currentMinimum() ? button('budget', 'Изменить бюджет', 'text-btn') : button('findSavings', 'Найти дешевле', 'text-btn')}</div>` : ''}`;
}
function days() {
  return `<div class="days" role="group" aria-label="День недели">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
    .map((name, i) => {
      const d = plusDays(monday, offset * 7 + i);
      const done = [0, 1, 2].every((k) => week.accepted[i * 3 + k]);
      return `<button data-act="day:${i}" aria-label="${d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}" aria-pressed="${i === day}">${name} <b>${d.getDate()}</b>${done ? icon('check', 14) : ''}</button>`;
    })
    .join('')}</div>`;
}
function likeBtn(id) {
  const active = state.likes.includes(id);
  return icBtn(
    'like:' + id,
    active ? 'Убрать из избранного' : 'В избранное',
    'heart',
    20,
    'heart ' + (active ? 'liked' : ''),
  );
}
function packagePrice(m) {
  if (m.estimated) {
    const known = m.lines.filter((r) => r.source === 'api');
    return known.length
      ? `<b class="meal-buy"><small>Часть покупок</small>от ${exactRub(m.purchase)}</b>`
      : '<b class="meal-buy"><small>Доставка</small>Нет цены</b>';
  }
  if (!m.purchase) return `<b class="meal-buy"><small>Есть дома</small>0 ₽</b>`;
  return `<b class="meal-buy"><small>${m.lines.some((r) => r.source === 'home' || r.source === 'paid') ? 'Докупить' : 'Упаковки'}</small>${exactRub(m.purchase)}</b>`;
}
function meta(m) {
  return `<div class="meta"><span>${icon('flame', 17)}${m.estimatedKcal ? '≈ ' : ''}${nf(m.kcal)} ккал</span><em></em><span>${icon('clock', 16)}${m.time} мин</span></div>`;
}
function card(m, index) {
  const isMenu = index !== undefined,
    accepted = isMenu && week.accepted[index];
  if (!isMenu) m = ctx.dishes([m.id])[0];
  const action = 'recipe:' + m.id + (isMenu ? ':' + index : '');
  return `<article class="card">
    <button class="open-recipe" data-act="${action}" aria-label="Открыть рецепт «${m.title}»">
       <img class="food" src="assets/meals/${m.id}.webp" alt="${m.title}" ${isMenu ? '' : 'loading="lazy"'}>
       <span class="meal-type t${m.slot}">${icon(['sunrise', 'sun', 'moon'][m.slot], 17)}${labels[m.slot]}</span>
    </button>
    ${likeBtn(m.id)}
    <div class="card-body">
      <button class="meal-title" data-act="${action}">${m.title}</button>
      <div class="details">${meta(m)}${packagePrice(m)}</div>
      ${
        isMenu
          ? `<div class="actions">
        ${button('accept:' + index, icon(accepted ? 'circle-check' : 'check', 18) + (accepted ? 'Принято' : 'Принять'), accepted ? 'accepted' : 'accept')}
        ${button('replace:' + index, icon('refresh-cw', 16) + 'Заменить', 'light')}
      </div>`
          : ''
      }
    </div>
  </article>`;
}
function menu() {
  const meals = dailyMeals.slice(day * 3, day * 3 + 3);
  return `<div class="heading"><h1>Меню на неделю</h1>${dateRange()}
    ${button('settings', icon('sliders-horizontal', 19) + 'Настроить меню', 'primary setup')}</div>
    ${summary(meals)}
    <div class="week-stock">${fridgeButton()}${addressButton()}${button('nav:cart', icon('shopping-basket', 17) + (cart.rows.length ? 'Купить · ' + cart.rows.length + ' поз.' : cart.paid.length ? 'Всё куплено' : 'Всё есть дома') + icon('chevron-right', 14), 'text-btn')}</div>
    ${days()}
    <section class="cards">${meals.map((m, i) => card(m, day * 3 + i)).join('')}</section>
    <p class="portion-note">${cart.known < cart.rows.length ? 'Добавь цены доставки в списке покупок, чтобы узнать стоимость недели. В сумму входят только подтверждённые товары.' : 'На карточке — стоимость упаковок с учётом запасов. На неделю общие продукты покупаем вместе.'}</p>
    <div class="bottom week-actions"><div><strong>${button('nav:cart', icon('shopping-basket', 17) + 'Корзина на неделю', 'text-btn')}</strong>
    ${currentMinimum() ? minimumLabel() + ' · возможны повторы' : week.mode === 'low' ? 'Экономное меню · возможны повторы' : ''}</div>
    <div>${currentMinimum() ? '' : button('economize', 'Минимум расходов', 'text-btn')}
    ${button('regen', icon('shuffle', 18) + (week.mode === 'low' ? 'Больше разнообразия' : 'Обновить неделю'), 'text-btn')}</div></div>`;
}
function bookResults() {
  const matches = ctx.options
    .flat()
    .filter(
      (m) =>
        (filter === 'all' ||
          (filter === 'new' && m.isNew) ||
          filter === String(m.slot) ||
          (filter === 'likes' && state.likes.includes(m.id))) &&
        [m.title, ...Object.keys(m.ingredients).map((id) => foods[id].name)]
          .join(' ')
          .toLowerCase()
          .replaceAll('ё', 'е')
          .includes(query.toLowerCase().replaceAll('ё', 'е').trim()),
    );
  if (filter === 'new') matches.sort((a, b) => a.id - b.id);
  return matches.length
    ? matches.map((m) => card(m)).join('')
    : `<div class="empty">${icon('book-open', 32)}<h2>${filter === 'likes' && !state.likes.length ? 'Здесь будут любимые блюда' : 'Рецепты не найдены'}</h2>${button('filter:reset', 'Показать все рецепты', 'light')}</div>`;
}
function book() {
  const available = ctx.options.flat();
  const counts = { all: available.length, new: available.filter((m) => m.isNew).length };
  return `<div class="heading"><h1>Рецепты</h1><label class="search">${icon('search')}<input id="query" type="search" value="${esc(query)}" placeholder="Блюдо или ингредиент"></label></div>
  <div class="filters">${['Все', ...labels, 'Избранное', 'Новинки']
    .map((name, i) => {
      const key = ['all', '0', '1', '2', 'likes', 'new'][i];
      return button(
        'filter:' + key,
        (i === 4 ? icon('heart', 17) : '') + name + (key in counts ? ' · ' + counts[key] : ''),
        filter === key ? 'primary' : 'light',
      );
    })
    .join('')}</div>
  <section class="cards book">${bookResults()}</section>${sourceNote()}`;
}
function fridgeButton() {
  const count = Object.keys(stock).length;
  return button('fridge', icon('apple', 17) + 'Холодильник' + (count ? ' · ' + count : ''), 'text-btn');
}
function stockPanel() {
  const products = Object.keys(stock);
  const bought = Planner.purchases(week);
  const next = Planner.balanceAfter(week, stock, cart.amounts);
  const list = cart.fromHome
    .map(
      (r) => `<div class="stock-line"><div><strong>${foods[r.id].name}</strong>
 <small>Дома ${grams(r.id, r.available)} · На неделю ${grams(r.id, r.needed)}</small></div>
 <b>${cart.byId[r.id] ? 'Не хватает ' + grams(r.id, cart.byId[r.id].g) : 'Хватит на неделю'}</b></div>`,
    )
    .join('');
  return `<section class="stock-panel">
 <div class="stock-head"><div class="stock-title">${icon('apple', 22)}<h2>Холодильник</h2></div>
 ${button('fridge', icon(products.length ? 'pencil-line' : 'plus', 16) + (products.length ? 'Изменить' : 'Добавить продукты'), 'light')}</div>
 ${list || `<p>${products.length ? 'Запасы сохранены. Для этого меню нужны другие продукты.' : 'Укажи, что уже есть дома. В список попадёт только то, чего не хватает на неделю.'}</p>`}
 ${
   products.length || Object.keys(bought).length
     ? `<div class="stock-actions">
 <span>На следующую неделю · ${Object.keys(next).length} поз.</span>
 ${button('usage', 'Проверить остатки ' + icon('arrow-right', 15), 'text-btn')}</div>`
     : ''
 }
 </section>`;
}
const stockUnit = (id) => (id === 'egg' ? 'шт.' : foods[id].unit);
const stockFactor = (id) => (id === 'egg' ? 50 : 1);
function stockEditor(usage = false) {
  const purchased = Planner.purchases(week);
  const ids = Object.keys(foods).filter(
    (id) => !usage || stock[id] || purchased[id] || Object.hasOwn(week.used || {}, id),
  );
  const priority = (id) => (stock[id] ? 0 : cart.amounts[id] ? 1 : 2);
  ids.sort((a, b) => priority(a) - priority(b) || foods[a].name.localeCompare(foods[b].name, 'ru'));
  const title = usage ? 'Остатки на следующую неделю' : 'Мой холодильник';
  const msg = usage
    ? 'Считаем только отмеченные покупки. По умолчанию расход берём из меню. Если приготовила другое количество, замени расход на фактический.'
    : 'Укажи запасы на начало выбранной недели. Для круп и макарон нужен сухой вес. Покупки этой недели отметь отдельно в списке.';
  const content = ids
    .map((id) => {
      const factor = stockFactor(id),
        unit = stockUnit(id);
      const available = stock[id]?.g || 0,
        extra = purchased[id]?.g || 0;
      const planned = cart.amounts[id] || 0;
      const value = usage ? (week.used?.[id] ?? planned) : available;
      return `<div class="stock-entry" data-food="${id}">
    <label for="quantity-${id}"><b>${foods[id].name}</b>
    <small>${usage ? `Было ${grams(id, available)} · Куплено ${grams(id, extra)}` : planned ? `На неделю ${grams(id, planned)}` : 'Не входит в меню'}</small>
    <small class="stock-state"></small></label>
    <span><input id="quantity-${id}" type="number" name="${id}" inputmode="numeric" min="0" step="1" value="${value || usage ? value / factor : ''}" placeholder="0" aria-label="${usage ? 'Израсходовано' : 'Есть дома'} · ${foods[id].name}, ${unit}" ${usage ? 'required' : ''}>${unit}</span>
   </div>`;
    })
    .join('');
  const start = plusDays(monday, offset * 7);
  modal(
    title,
    `<p>${msg}</p>
   <form id="stock-form" data-mode="${usage ? 'used' : 'pantry'}">
    <label class="stock-search">${icon('search', 17)}<input type="search" autocomplete="off" placeholder="Найти продукт" aria-label="Найти продукт"></label>
    <div class="stock-caption"><span>Продукт</span><span>${usage ? 'Расход за неделю' : 'Есть дома'}</span></div>
    <div class="stock-items">${content}<p hidden>Такого продукта нет в рецептах.</p></div>
    <div class="stock-save"><small aria-live="polite"></small><button type="submit" class="btn primary">Сохранить</button></div>
   </form>`,
    'stock-editor',
    `<span class="eyebrow">${start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} – ${plusDays(start, 6).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</span>`,
  );
  stockPreview($('#stock-form'));
}
function stockPreview(form) {
  const usage = form.dataset.mode === 'used';
  const purchased = Planner.purchases(week);
  const search = (s) => s.toLowerCase().replaceAll('ё', 'е').trim();
  const query = search(form.querySelector('[type=search]').value);
  let count = 0,
    visible = 0;
  for (const row of form.querySelectorAll('[data-food]')) {
    const id = row.dataset.food;
    const input = row.querySelector('input');
    const g = Number(input.value) * stockFactor(id);
    const stockNow = (stock[id]?.g || 0) + (purchased[id]?.g || 0);
    const left = usage ? stockNow - g : g + (purchased[id]?.g || 0) - (cart.amounts[id] || 0);
    row.hidden = input.validity.valid && !search(foods[id].name).includes(query);
    if (!row.hidden) visible++;
    if (usage ? left > 0 : g > 0) count++;
    const output = row.querySelector('.stock-state');
    output.textContent = usage
      ? 'Останется ' + grams(id, Math.max(0, left))
      : !g
        ? ''
        : left < 0
          ? 'Не хватает ' + grams(id, -left)
          : left === 0
            ? 'Хватит на неделю'
            : 'Останется ' + grams(id, left);
  }
  form.querySelector('.stock-items p').hidden = !!visible;
  form.querySelector('.stock-save small').textContent =
    (usage ? 'В остатке' : 'В холодильнике') + ' · ' + count + ' поз.';
}
function saveStock(form) {
  const mode = form.dataset.mode;
  const entries = (week[mode] ??= {});
  let changed = false;
  for (const row of form.querySelectorAll('[data-food]')) {
    const id = row.dataset.food;
    const n = Number(row.querySelector('input').value) * stockFactor(id);
    const current = mode === 'used' ? (week.used?.[id] ?? cart.amounts[id] ?? 0) : stock[id]?.g || 0;
    if (n === current) continue;
    if (mode === 'used' && n === (cart.amounts[id] || 0)) delete entries[id];
    else entries[id] = n;
    changed = true;
  }
  dialog.close();
  if (!changed) return;
  if (mode === 'pantry') {
    // Editing a count must not quietly replace any of the user's chosen meals.
    week.mode = 'custom';
    week.complete = false;
  }
  save();
  refresh();
  notify(
    mode === 'used'
      ? 'Остатки на следующую неделю обновлены'
      : 'Нужно купить на ' + (cart.known < cart.rows.length ? '≈ ' : '') + exactRub(cart.due),
  );
}

function boughtKey(r) {
  return [state.person.city, r.store, r.id, r.pack, r.count].join('-');
}
function savePurchase(row) {
  const base = boughtKey(row);
  let key = base,
    serial = 1;
  while (Object.hasOwn(week.bought, key)) key = base + '-' + ++serial;
  const { id, store, count, pack, cost, edible, name, label } = row;
  week.bought[key] = {
    id,
    store,
    count,
    pack,
    cost,
    edible,
    name,
    label,
    g: count * (edible ?? pack),
    estimated: false,
  };
}
function receiptForm(id) {
  const row = cart.byId[id];
  if (!row) return;
  modal(
    foods[id].name,
    `<form id="receipt" data-id="${id}">
    <p>Осталось купить ${grams(id, row.g)}. Введи данные с чека. Сумма войдёт в расходы этой недели, но не повлияет на сравнение магазинов.</p>
    <label>В упаковке, ${id === 'egg' ? 'шт.' : foods[id].unit}<input type="number" name="pack" inputmode="numeric" min="1" max="30000" step="1" required></label>
    <label>Упаковок<input type="number" name="count" inputmode="numeric" min="1" max="500" step="1" required value="1"></label>
    <label>Сумма за все упаковки, ₽<input type="number" name="cost" inputmode="decimal" min="0" max="1000000" step="0.01" required></label>
    <button class="btn primary full" type="submit">Отметить покупку</button>
    </form>`,
    'wizard',
  );
}
function recordReceipt(form) {
  const id = form.dataset.id;
  const { pack, count, cost } = form.elements;
  savePurchase({
    id,
    store: 'receipt',
    count: Number(count.value),
    pack: Number(pack.value) * (id === 'egg' ? 50 : 1),
    cost: Number(cost.value),
  });
  freezeMenu();
  dialog.close();
  save();
  refresh();
}
function comparison() {
  const matched = ctx.compare(cart).filter((m) => m.count);
  if (!matched.length) return '';
  return `<section class="comparison">
 <div class="compare-title"><h2>Сравнение доставки · ${esc(place().name)}</h2>${currentMinimum() ? '<span>' + minimumLabel() + '</span>' : button('findSavings', 'Подобрать меню дешевле ' + icon('arrow-right', 16), 'text-btn')}</div>
 <p>Цены на ${cart.known} из ${cart.rows.length} продуктов. Лучшая сумма за них · <b>${exactRub(cart.subtotal)}</b>.</p>
 <div class="compare-grid">${matched
   .map(
     (
       m,
     ) => `<div><b>${link(shopSites[m.store], stores[m.store])}</b><span>${m.count ? `${m.count} из ${cart.rows.length} · ${exactRub(m.subtotal)}` : 'Нет цен на эти продукты'}</span>
 ${m.count ? `<small>${m.difference > 0 ? `Экономия в сборной корзине · ${exactRub(m.difference)}` : 'Лучшая сумма по этим товарам'}</small>` : ''}</div>`,
   )
   .join('')}</div>
 <small>Для каждого магазина сравниваем только найденные товары. Цены зависят от адреса и условий акций. Доставка и минимальный заказ не учтены.</small>
 </section>`;
}
function shopping() {
  const rows = cart.lines;
  const done = cart.paid.length;
  const purchased = done
    ? `<section class="store"><h2><span>Уже куплено · ${done}</span>${cart.paid.some((r) => r.estimated) ? '≈ ' : ''}${exactRub(cart.spent)}</h2>
  ${cart.paid
    .map(
      (r) => `<div class="line"><label><input type="checkbox" checked data-paid="${esc(r.key)}">
  <span><b>${foods[r.id].name}</b><small>${r.count} × ${grams(r.id, r.pack)} · ${r.estimated ? 'Примерная цена' : esc(stores[r.store] || 'По чеку')}</small></span></label>
  <div><b>${r.estimated ? '≈ ' : ''}${exactRub(r.cost)}</b></div></div>`,
    )
    .join('')}</section>`
    : '';
  return `<div class="heading"><h1>Список покупок</h1>${dateRange()}${button('copy', icon('copy', 18) + 'Скопировать', 'light setup')}</div>
    <section class="shopping-intro">
      <div><h2>${cart.known || !rows.length || done ? basketAmount() + ' на неделю' : 'Нужны цены доставки'}</h2><p>${done || rows.length ? `Куплено ${done} из ${rows.length + done} · ` : ''}${esc(state.person.city)}${done && cart.known ? ` · К оплате за известные позиции ${exactRub(cart.due)}` : ''}</p></div>
      <div class="cart-controls">${addressButton()}${button('prices', icon('info', 17) + 'О ценах', 'light')}</div>
    </section>
    ${stockPanel()}
    ${extensionPanel()}
    ${rows.length ? '' : `<section class="stock-empty">${icon('circle-check', 24)}<div><h2>${done ? 'Всё куплено' : 'Всё есть дома'}</h2>На эту неделю ничего докупать не нужно.</div></section>`}
    ${southern(state.person.city) && place().shops.length ? `<details class="personal-prices"><summary>Перенести цены</summary>${shopPanel()}</details>` : ''}
    ${rows.length ? `<div class="bottom"><span>Отметь купленные упаковки. Если цены нет, введи сумму с чека. Остатки перейдут на следующую неделю.</span>${sourceNote()}</div>` : ''}
    ${[...Object.keys(stores), 'estimate']
      .map((store) => {
        const list = rows.filter((r) => (r.source === 'demo' ? 'estimate' : r.store) === store);
        if (!list.length) return '';
        if (store === 'estimate')
          return `<section class="store"><h2><span>Без цены доставки</span>${list.length}</h2>
          ${list
            .map(
              (
                r,
              ) => `<div class="line missing-line"><label><input type="checkbox" data-receipt="${r.id}"><span><b>${foods[r.id].name}</b><small>${r.fromHome ? 'Не хватает' : 'Нужно'} ${grams(r.id, r.g)}</small></span></label>
          <div>${button('price:' + r.id, 'Указать цену', 'text-btn')}</div></div>`,
            )
            .join('')}</section>`;
        return `<section class="store"><h2><span>${link(shopSites[store], stores[store] + ' · доставка')}</span>${exactRub(list.reduce((s, r) => s + r.cost, 0))}</h2>
        ${list
          .map(
            (
              r,
            ) => `<div class="line"><label><input type="checkbox" data-bought="${boughtKey(r)}" data-index="${rows.indexOf(r)}">
        <span><b>${foods[r.id].name}</b><small>${r.fromHome ? `Не хватает ${grams(r.id, r.g)}` : `${r.mixed ? 'Всего нужно' : 'Нужно'} ${grams(r.id, r.g)}`} · Купить ${r.count} × ${grams(r.id, r.pack)}</small>${r.edible ? `<small>Из упаковки ≈ ${grams(r.id, r.edible)} мякоти без костей</small>` : ''}${r.name ? `<small>${esc(r.name)}${r.chain ? ' · ' + esc(r.chain) : ''}</small>` : ''}<small>${exactRub(r.price)} за ${grams(r.id, r.pack)} · ${r.label?.kcal ? decimal(r.label.kcal) + ' ккал на 100 ' + (r.label.unit === 'мл' ? 'мл' : 'г') : 'ккал справочно'}</small></span></label>
        <div><button data-act="price:${r.id}"><b>${exactRub(r.cost)}</b><small>${priceDate(r)}</small></button></div></div>`,
          )
          .join('')}</section>`;
      })
      .join(
        '',
      )}${purchased}${rows.length ? comparison() : ''}<p class="hint">Вода, соль, специи и зелень для подачи в стоимость не входят.</p>`;
}
function priceDate(r) {
  return (
    (r.provider === 'personal' ? 'Цена от ' : r.until ? 'Акция до ' : '') +
    new Date(r.until || r.at).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' })
  );
}
function render() {
  cart = ctx.basket(week.ids);
  dailyMeals = ctx.dishes(week.ids, cart);
  header();
  if (tab === 'cart' && document.visibilityState === 'visible') rememberShoppingWeek();
  $('#main').innerHTML = { menu, book, cart: shopping }[tab]();
}
function commit() {
  save();
  render();
}
function navigate(next) {
  tab = next;
  render();
  window.scrollTo(0, 0);
}
const decimal = (n) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
function energySource(line) {
  if (!line.info.known) return 'справочно';
  if (line.source === 'home' || line.source === 'paid') return 'по данным покупки';
  if (line.provider === 'personal' || line.source === 'manual') return 'введено вручную';
  return 'по данным магазина';
}
function ingredientLine(line) {
  const { id, used, info } = line;
  const store =
    line.source === 'home'
      ? 'Из холодильника'
      : line.source === 'paid'
        ? 'Уже куплено'
        : line.source === 'demo'
          ? 'Без цены доставки'
          : line.chain || stores[line.store];
  const unit = info.unit === 'мл' ? 'мл' : 'г';
  const weight = used * info.density * (id === 'leg' ? 0.74 : 1);
  const product = line.name || foods[id].name;
  const dry = ['rice', 'buck', 'pasta', 'lentils', 'chickpeas', 'beans', 'oats'].includes(id);
  return `<div class="ingredient purchase-item">
   <div><strong>${foods[id].name}</strong><b>${grams(id, used)}${dry ? ' до варки' : ''}</b></div>
   <div class="product-ref">${line.source === 'api' ? link(shopSites[line.store], esc(store) + ' · доставка') : esc(store)} · ${esc(product)}</div>
   ${line.source === 'demo' ? '' : `<div><span>${line.source === 'home' || line.source === 'paid' ? 'Покупать не нужно' : `${line.count} × ${grams(id, line.pack)} по ${exactRub(line.price)}`}</span><b>${exactRub(line.cost)}</b></div>`}
   <small>${decimal(info.per100)} ккал на 100 ${unit} · ${energySource(line)}</small>
   <small>${id === 'egg' || id === 'leg' || info.density !== 1 ? '≈ ' : ''}${decimal(weight)} ${unit} в порции · ${decimal(line.energy)} ккал</small>
   </div>`;
}
function showCooked(root) {
  const final = Number(root.querySelector('[name=ready]').value);
  const portion = root.querySelector('[name=eaten]').value;
  const value = Planner.cookedEnergy(
    Number(root.dataset.energy),
    final,
    portion === '' ? final : Number(portion),
  );
  root.querySelector('output').textContent = value
    ? `≈ ${decimal(value.per100)} ккал на 100 г · ${decimal(value.portion)} ккал в порции`
    : final
      ? 'Укажи порцию от 1 г до веса всего блюда.'
      : 'Взвесь готовое блюдо без посуды.';
}
function recipe(id, index) {
  const m = index === undefined ? ctx.dishes([id])[0] : dailyMeals[index];
  const known = m.lines.filter((l) => l.info.known).length;
  modal(
    m.title,
    `<div class="recipe-image"><img src="assets/meals/${id}.webp" alt="">${likeBtn(id)}</div>
    <div class="details">${meta(m)}${packagePrice(m)}</div>
    <p>Белки ${nf(m.p)} г &nbsp; · &nbsp; Жиры ${nf(m.f)} г &nbsp; · &nbsp; Углеводы ${nf(m.c)} г</p>
    ${m.ingredients.chickpeas || m.ingredients.beans ? `<p class="import-summary">Замочи ${m.ingredients.chickpeas ? 'нут' : 'фасоль'} накануне вечером. Время на карточке указано без замачивания.</p>` : ''}
    <h3>На одну порцию до готовки</h3>
    <small>${esc(state.person.city)} · Калорийность по товарам — ${known} из ${m.lines.length}. ${known < m.lines.length ? 'Для остальных продуктов взяты справочные значения.' : ''} ${m.lines.some((l) => l.info.partial) ? 'Часть БЖУ рассчитана по справочнику.' : ''}</small>
    ${m.lines.map(ingredientLine).join('')}
    <small class="portion-note">Сумма за упаковки с учётом запасов. В списке на неделю остатки используются в других блюдах. ${m.lines.some((l) => l.id === 'egg') ? 'Яйцо без скорлупы ≈ 50 г.' : ''} ${m.lines.some((l) => l.id === 'leg') ? 'В голени считаем ≈ 74% мякоти.' : ''} ${m.lines.some((l) => l.info.density !== 1) ? 'Для пересчёта из мл берём около 1,03 г/мл для молока и 0,92 г/мл для масла.' : ''}</small>
    <h3>Как приготовить</h3><ol>${m.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    <section class="cooked" data-energy="${m.kcal}">
      <h3>Калории после готовки</h3>
      <p>Вода меняет вес блюда и калорийность на 100 г. Во всём блюде остаётся около ${nf(m.kcal)} ккал, если все ингредиенты и масло остались в нём.</p>
      <div><label>Готовое блюдо, г<input type="number" name="ready" min="1" inputmode="decimal" placeholder="Вес без посуды"></label><label>Твоя порция, г<input type="number" name="eaten" min="1" inputmode="decimal" placeholder="Всё блюдо"></label></div>
      <output aria-live="polite">Взвесь готовое блюдо без посуды.</output>
    </section>
    <p class="hint">Соль и специи добавляй по вкусу. Проверь состав продуктов на упаковке.</p>
    ${tab === 'book' ? button('choose:' + m.id, 'Добавить в меню', 'primary full') : button('toCart', 'К списку покупок', 'primary full')}`,
    'recipe',
  );
}
function balance() {
  const h = health(state.person);
  modal(
    'Расчёт на день',
    `<p>${state.configured ? 'Твоя цель' : 'Пример для знакомства с меню'} · ${goals[state.person.goal]}</p>
    <div class="readout"><strong>${nf(h.kcal)} ккал</strong><span>ИМТ ${h.bmi.toFixed(1).replace('.', ',')}</span></div>
    <p>Ориентир рассчитан по формуле Миффлина — Сан Жеора с учётом активности. Для снижения и набора веса применяем поправку в 10%. Калорийность порций зависит от веса и выбранных упаковок.</p>
    <p>Кольцо показывает доли энергии из белков, жиров и углеводов в выбранных блюдах. ИМТ — отношение веса в килограммах к квадрату роста в метрах. Знак ≈ означает, что часть значений взята из справочника или вес пересчитан приблизительно.</p>
    <p class="hint">Расчёты приблизительные, для взрослых. При беременности, кормлении грудью, расстройствах пищевого поведения или лечебной диете обсуди питание со специалистом.</p>
    ${button('settings', 'Указать свои параметры', 'primary full')}`,
  );
}

const activities = [
  [1.2, 'Сидячий образ жизни'],
  [1.375, 'Лёгкая · 1–3 тренировки в неделю'],
  [1.55, 'Средняя · 3–5 тренировок в неделю'],
  [1.725, 'Высокая · 6–7 тренировок в неделю'],
];
function numeric(id, label, min, max, unit = '', incr = 1) {
  return `<label>${label}<span class="field"><input type="number" name="${id}" required value="${draft[id]}" min="${min}" max="${max}" step="${incr}" inputmode="decimal">${unit}</span></label>`;
}
function toggleCheck(group, key, name) {
  return `<label class="choice"><input type="checkbox" name="${group}" value="${key}" ${draft[group]?.includes(key) ? 'checked' : ''}><span>${name}</span></label>`;
}
let quickSettings = false;
function storeChoices() {
  return storesFor(draft.city)
    .map((k) => toggleCheck('shops', k, stores[k]))
    .join('');
}
function settings(start = 0) {
  quickSettings = start === 3;
  draft = structuredClone(state.person);
  step = start;
  wizard();
}
function wizard() {
  const titles = [
    'Расскажи о себе',
    'Какая у тебя цель?',
    'Твои предпочтения',
    quickSettings ? 'Бюджет и магазины' : 'Где покупаешь продукты?',
  ];
  let body;
  if (step === 0) {
    body = `<p>${state.configured ? 'Измени параметры, чтобы пересчитать порции.' : cloudId ? 'Заполни профиль для расчёта меню.' : 'Создай профиль в этом браузере. Данные сохранятся на устройстве.'}</p>
      <label>Имя<input name="name" autocomplete="given-name" required maxlength="28" value="${esc(draft.name)}" placeholder="Как тебя зовут?"></label>
      ${numeric('budget', 'Бюджет на неделю', 1, 1000000, '₽')}
      <fieldset><legend>Пол для расчёта</legend><div class="choices">${['Женский', 'Мужской'].map((s, i) => `<label class="choice"><input type="radio" name="sex" value="${i ? 'm' : 'f'}" ${draft.sex === (i ? 'm' : 'f') ? 'checked' : ''}><span>${s}</span></label>`).join('')}</div></fieldset>
      <div class="fields">${numeric('age', 'Возраст', 18, 100, 'лет')}${numeric('height', 'Рост', 120, 230, 'см')}${numeric('weight', 'Вес', 35, 300, 'кг', 0.1)}</div>
      <label>Активность<select name="activity">${activities.map(([n, s]) => `<option value="${n}" ${draft.activity === n ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <small>Для взрослых от 18 лет. При беременности, кормлении грудью и лечебной диете подбери рацион со специалистом.</small>`;
  } else if (step === 1) {
    const h = health(draft);
    if (!h.targets[draft.goal]) draft.goal = 1;
    body = `<div class="readout"><strong>ИМТ ${h.bmi.toFixed(1).replace('.', ',')}</strong><span>${draft.height} см · ${draft.weight} кг</span></div>
      <p>Примерная потребность в энергии на день</p>
      <div class="options">${goals.map((name, i) => `<label class="choice"><input type="radio" name="goal" value="${i}" ${draft.goal === i ? 'checked' : ''} ${!h.targets[i] ? 'disabled' : ''}><span>${name}<b>${h.targets[i] ? nf(h.targets[i]) + ' ккал' : 'Недоступно'}</b></span></label>`).join('')}</div>
      <small>${!h.targets[0] ? 'При низком ИМТ или низкой расчётной калорийности снижение веса недоступно. ' : ''}Расчёт по формуле Миффлина — Сан Жеора с учётом активности. Для изменения веса используем ориентир ±10%. Это приблизительная оценка.</small>`;
  } else if (step === 2) {
    body = `<p>Выбери, что любишь и что исключить. Ограничения важнее предпочтений.</p>
      <fieldset><legend>Хочу чаще</legend><div class="choices multi">${Object.keys(Planner.favoritesByType)
        .map((k) => toggleCheck('prefer', k, k))
        .join('')}</div></fieldset>
      <fieldset><legend>Не добавлять в меню</legend>
      <div class="choices multi">${Object.keys(excludes)
        .map((k) => toggleCheck('avoid', k, k))
        .join('')}</div></fieldset>
      <details><summary>Исключить отдельные продукты</summary><div class="choices multi detail">${Object.entries(
        foods,
      )
        .sort((a, b) => a[1].name.localeCompare(b[1].name, 'ru'))
        .map(([id, f]) => toggleCheck('banned', id, f.name))
        .join('')}</div></details>
      <small>Фильтр проверяет ингредиенты рецепта. При аллергии всегда сверяй состав и возможные следы аллергенов на упаковке.</small>`;
  } else {
    body = `${quickSettings ? numeric('budget', 'Бюджет на 7 дней', 1, 1000000, '₽') : `<div class="readout"><strong>${rub(draft.budget)}</strong><span>на неделю<br>${nf(health(draft).kcal)} ккал в день</span></div>`}
      <label>Твой город<select name="city">${locations()
        .map((c) => `<option ${draft.city === c ? 'selected' : ''}>${c}</option>`)
        .join('')}</select></label>
      <fieldset><legend>Магазины доставки · <span id="wizard-place">${esc(place(draft.city).name)}</span></legend><div class="choices multi" id="city-shops">${storeChoices()}</div></fieldset>
      <label class="economy"><input type="checkbox" name="economy" ${draft.economy ? 'checked' : ''}>Минимум расходов, блюда могут повторяться</label>
      <small>Выбери магазины, которые доставляют по твоему адресу. Цены для каждого адреса добавляются в списке покупок. ${state.configured ? 'При изменении настроек обновятся все недели.' : ''}</small>`;
  }
  modal(
    titles[step],
    `<form id="wizard">${body}
    <div role="alert" class="error"></div><div class="form-actions">${step !== 0 && !quickSettings ? '<button class="btn light" type="button" data-act="back">Назад</button>' : ''}
    <button class="btn primary" type="submit">${step < 3 ? 'Продолжить ' + icon('arrow-right', 18) : 'Собрать меню ' + icon('sparkles', 18)}</button></div></form>`,
    'wizard',
    quickSettings ? '' : `<span class="eyebrow">Шаг ${step + 1} из 4</span>`,
  );
}
function formError(message) {
  dialog.querySelector('.error').textContent = message;
}
function readStep(form) {
  const values = new FormData(form);
  if (step === 0) {
    draft.budget = Number(values.get('budget'));
    draft.name = values.get('name').trim();
    if (!draft.name) {
      formError('Введи имя');
      return false;
    }
    draft.sex = values.get('sex');
    for (const k of ['age', 'height', 'weight', 'activity']) draft[k] = Number(values.get(k));
    if (health(draft).targets[1] < 1000) {
      formError(
        'Проверь параметры. При столь низкой калорийности нужен индивидуальный расчёт у специалиста.',
      );
      return false;
    }
  }
  if (step === 1) draft.goal = Number(values.get('goal'));
  if (step === 2) {
    draft.prefer = values.getAll('prefer');
    draft.avoid = values.getAll('avoid');
    draft.banned = values.getAll('banned');
    const matches = allowed(draft);
    const missing = ['завтрака', 'обеда', 'ужина'].filter((_, i) => !matches.some((m) => m.slot === i));
    if (missing.length) {
      formError('Нет подходящих блюд для ' + missing.join(', ') + '. Проверь выбранные ограничения.');
      return false;
    }
  }
  if (step === 3) {
    if (quickSettings) draft.budget = Number(values.get('budget'));
    draft.shops = values.getAll('shops');
    draft.city = values.get('city');
    draft.economy = values.has('economy');
  }
  return true;
}
function applyPerson() {
  const prior = state.person;
  const changed = Object.keys(draft).filter(
    (k) => k !== 'name' && JSON.stringify(draft[k]) !== JSON.stringify(prior[k]),
  );
  place(draft.city).shops = draft.shops;
  state.person = draft;
  if (changed.length || (!state.configured && draft.name)) {
    build();
    const pool = new Set(ctx.options.flat().map((m) => m.id));
    for (const [k, w] of Object.entries(state.weeks)) {
      if (k !== weekKey() && new Date(...k.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) < monday)
        continue;
      w.accepted = w.ids.map((n, i) => !!w.accepted[i] && pool.has(n));
      w.mode = 'pending';
      w.seen = {};
    }
  }
  state.configured = Boolean(draft.name);
  dialog.close();
  undo = null;
  tab = 'menu';
  save();
  refresh();
  window.scrollTo(0, 0);
  notify('Меню готово · ' + nf(ctx.kcal) + ' ккал в день');
}
function profile() {
  const p = state.person;
  modal(
    state.configured ? esc(p.name) : 'Мой профиль',
    `${
      state.configured
        ? `<p>${goals[p.goal]} · ${p.age} лет · ${p.height} см · ${p.weight} кг</p>
      <div class="readout"><strong>${nf(ctx.kcal)} ккал</strong><span>ИМТ ${health(p).bmi.toFixed(1).replace('.', ',')}</span></div>
      <p>${esc(p.city)} · Бюджет ${rub(p.budget)} в неделю</p>`
        : '<p>Укажи параметры, любимые магазины и бюджет. Рассчитаем порции и подберём меню на 7 дней.</p>'
    }
      <div class="options">${button('settings', state.configured ? 'Изменить профиль' : cloudId ? 'Заполнить анкету' : 'Создать профиль на устройстве', cloud && !state.configured && !cloudId ? 'light' : 'primary')}
      ${button('favorites', icon('heart', 18) + 'Избранные рецепты', 'light')}
      ${cloud ? button(cloudId ? 'logout' : 'auth', cloudId ? 'Выйти из аккаунта' : 'Вход и регистрация', state.configured || cloudId ? 'light' : 'primary') : ''}
      ${cloudId && cloud.authEmail.startsWith('@') ? button('auth:password', 'Изменить пароль', 'text-btn') : ''}
      ${state.configured && !cloudId ? button('delete', 'Удалить локальный профиль', 'text-btn') : ''}</div>
      <p class="hint">${cloudId ? 'Синхронизация включена · ' + esc(cloud.authEmail) : 'Профиль хранится в этом браузере на устройстве. После очистки данных браузера он исчезнет.'}</p>`,
  );
}
function changeMeal(index, id) {
  const old = week.ids[index];
  if (old === id) {
    dialog.close();
    return;
  }
  undo = { index, old, accepted: week.accepted[index] };
  week.mode = 'custom';
  week.ids[index] = id;
  week.accepted[index] = false;
  week.seen[index] = [...(week.seen[index] || []), old].slice(-recipes.length);
  dialog.close();
  tab = 'menu';
  commit();
  notify('В меню добавлено блюдо «' + recipes[id].title + '»', true);
}
function replace(index) {
  const options = ctx.options[index % 3].filter((m) => m.id !== week.ids[index]);
  if (!options.length) {
    notify('Других рецептов с этими ограничениями нет');
    return;
  }
  const list = options
    .map((m) => {
      const ids = week.ids.slice();
      ids[index] = m.id;
      const basket = ctx.basket(ids);
      return { m, total: basket.total, missing: basket.rows.length - basket.known };
    })
    .sort((a, b) => a.missing - b.missing || a.total - b.total);
  const recent = week.seen[index] || [];
  const best = list.find((o) => !recent.includes(o.m.id)) || list[0];
  if (recent.length >= list.length) week.seen[index] = [];
  changeMeal(index, best.m.id);
}
function choose(id) {
  const m = recipes[id];
  modal(
    'На какой день?',
    `<p>${m.title} · ${labels[m.slot]}</p><div class="options">${Array.from({ length: 7 }, (_, d) => {
      const i = d * 3 + m.slot;
      return button(
        'put:' + i + ':' + id,
        plusDays(monday, offset * 7 + d).toLocaleDateString('ru-RU', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }) +
          ' · ' +
          recipes[week.ids[i]].title +
          (week.accepted[i] ? ' ✓' : ''),
        'light',
      );
    }).join('')}</div>`,
  );
}
function regenerate(economy = false) {
  const varied = economy
    ? null
    : context(
        { ...state.person, economy: false, deliveryOnly: true },
        {},
        Delivery.feed(state),
        stock,
        cart.paid,
      );
  const plan = economy
    ? ctx.minimumWeek(week.ids, week.accepted, state.likes)
    : { ids: varied.generate(Math.random() * 2 ** 32, week.ids, week.accepted, state.likes) };
  if (!plan.ids) return needPrices();
  if (!economy && plan.ids.every((id, i) => id === week.ids[i])) {
    notify('Нет другого варианта. Проверь принятые блюда и ограничения.');
    return;
  }
  savePlan(week, plan, economy ? 'low' : 'varied');
  undo = null;
  commit();
  notify('Меню обновлено. Принятые блюда сохранены.');
}

let lowerCostPlan;
function findSavings() {
  const plan = ctx.minimumWeek(week.ids, week.accepted, state.likes);
  if (!plan.ids) return needPrices();
  if (cart.known < cart.rows.length) {
    lowerCostPlan = { ...plan, basket: ctx.basket(plan.ids) };
    return modal(
      'Меню с ценами доставки',
      `<p>Для нового меню известны все цены. За неделю выйдет ${exactRub(plan.total)} без стоимости доставки. Для текущего меню пока не хватает цен, поэтому экономию посчитать нельзя.</p>${button('applySavings', 'Выбрать это меню', 'primary full')}`,
    );
  }
  const best = plan.total;
  lowerCostPlan = best < cart.total ? { ...plan, basket: ctx.basket(plan.ids) } : null;
  if (!lowerCostPlan) {
    modal(
      'Дешевле пока не нашли',
      `<p>Среди проверенных вариантов нет более дешёвого. Можно добавить магазины или разрешить замену закреплённых блюд.</p>${button('close', 'Закрыть', 'primary full')}`,
    );
    return;
  }
  const { ids, basket } = lowerCostPlan;
  const changes = ids.flatMap((id, i) =>
    id === week.ids[i]
      ? []
      : [
          `<li><strong>${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][Math.floor(i / 3)]} · ${labels[i % 3]}</strong><br>${recipes[week.ids[i]].title} → ${recipes[id].title}</li>`,
        ],
  );
  const estimated = basket.estimated || cart.estimated;
  modal(
    'Можно сэкономить ' + (estimated ? '≈ ' : '') + exactRub(cart.total - best),
    `<div class="readout"><span>Было ${basketAmount()}</span><strong>${basket.estimated ? '≈ ' : ''}${exactRub(best)}</strong></div>
    <p>Принятые блюда останутся на месте. Остальные могут чаще повторяться. Для нового меню есть цены на ${basket.known} из ${basket.rows.length} продуктов. ${estimated ? 'Экономия приблизительная.' : ''}</p>
    <details><summary>Посмотреть замены · ${changes.length}</summary><ol>${changes.join('')}</ol></details>
    <div class="options">${button('applySavings', 'Выбрать это меню')}${button('close', 'Оставить текущее', 'light')}</div>`,
  );
}
function applySavings() {
  if (!lowerCostPlan) return;
  const next = ctx.basket(lowerCostPlan.ids);
  if (
    next.total !== lowerCostPlan.basket.total ||
    next.known < next.rows.length ||
    (cart.known === cart.rows.length && next.total >= cart.total)
  ) {
    findSavings();
    return;
  }
  savePlan(week, lowerCostPlan, 'low');
  undo = null;
  lowerCostPlan = null;
  dialog.close();
  commit();
  notify('Меню и список покупок обновлены');
}

function needPrices() {
  modal(
    'Не хватает цен доставки',
    `<p>Пока не получается собрать целую неделю из продуктов с подтверждёнными ценами и запасов дома. Добавь цены для «${esc(place().name)}» или проверь закреплённые блюда.</p>${button('toCart', 'К списку покупок', 'primary full')}`,
  );
}
function priceInfo() {
  modal(
    'Цены доставки',
    `<p>${esc(state.person.city)} · ${esc(place().name)}</p>
    <p>Открой доставку магазина из списка покупок и выбери точный адрес. Перенеси цены через расширение, текстом, со скриншота или введи их вручную.</p>
    <p>В сравнении участвуют только цены, которые ты подтвердила для этого адреса за последние 24 часа. Сумма «от» включает только известные цены. Для подбора блюд без цен используем справочный ориентир.</p>
    <small>Перед заказом проверь наличие, минимальную сумму и стоимость доставки в каждом магазине. Сервисные сборы в бюджет не входят.</small>
    <div class="options">${button('toCart', 'К списку покупок')}${addressButton()}</div>`,
  );
}
function priceEditor(id) {
  const row = cart.byId[id];
  if (!row) return;
  if (!place().shops.length) return deliverySettings();
  const feed = Delivery.feed(state);
  modal(
    foods[id].name,
    `<p>Нужно ${grams(id, row.g)} на неделю. Проверь фасовку и цену целой упаковки в доставке. Очисти цену, чтобы убрать товар из сравнения.</p>
    <form id="price-form" data-id="${id}" data-place="${esc(placeKey())}"><small>Ккал на 100 ${foods[id].unit} можно взять с этикетки. Поле необязательное.</small>
    <div class="pack-field"><small>Магазин</small><small>Фасовка, ${id === 'egg' ? 'шт.' : foods[id].unit}</small><small>Цена, ₽</small><small>Ккал</small></div>
    ${place()
      .shops.map((k) => {
        const options = feed[k]?.[id] || [null];
        return options
          .map((entry, i) => {
            const field = i ? k + '_' + i : k;
            const pack = entry?.pack || foods[id].pack;
            return `<div class="pack-field" data-shop="${k}" data-field="${field}">
          <span>${link(shopSites[k], stores[k])}</span>
          <input aria-label="Размер упаковки · ${stores[k]}" name="pack_${field}" inputmode="numeric" type="number" step="1" min="${id === 'egg' ? 1 : 10}" max="${id === 'egg' ? 60 : 30000}" value="${id === 'egg' ? pack / 50 : pack}" required>
          <input aria-label="Цена · ${stores[k]}" name="${field}" inputmode="decimal" type="number" step="0.01" min="1" max="9999" value="${entry?.price || ''}" placeholder="—">
          <input aria-label="Ккал на 100 ${foods[id].unit} · ${stores[k]}" name="energy_${field}" inputmode="decimal" type="number" step="0.01" min="0.01" max="950" value="${entry?.label?.kcal || ''}" placeholder="—"></div>`;
          })
          .join('');
      })
      .join('')}
    ${deliveryCheck()}<div role="alert" class="error"></div><button type="submit" class="btn primary full">Сохранить цены</button></form>`,
  );
}
function savePrice(form) {
  if (!validPlace(form)) return;
  const { id } = form.dataset;
  const offers = place().offers;
  const values = new FormData(form);
  const changes = [];
  for (const el of form.querySelectorAll('[data-shop]')) {
    const { shop: k, field } = el.dataset;
    const inputs = [...el.querySelectorAll('input')];
    if (!inputs.some((input) => input.value !== input.defaultValue)) continue;
    const price = Number(values.get(field)),
      kcal = Number(values.get('energy_' + field));
    const pack = Number(values.get('pack_' + field)) * (id === 'egg' ? 50 : 1);
    const item = { id, pack, price, ...(kcal ? { kcal } : {}) };
    if (price && !ShopPrices.valid(item)) return formError('Проверь цену и фасовку.');
    changes.push({ k, item, previous: Number(inputs[0].defaultValue) * (id === 'egg' ? 50 : 1) });
  }
  for (const { k, previous } of changes)
    offers[k] = (offers[k] || []).filter((r) => r.id !== id || r.pack !== previous);
  for (const { k, item } of changes) if (item.price) offers[k] = ShopPrices.merge(offers[k], [item]);
  if (changes.length) freezeMenu();
  dialog.close();
  save();
  refresh();
  notify('Корзина пересчитана');
}
async function copyList() {
  const lines = cart.lines.map((r) =>
    r.source === 'demo'
      ? `Без цены · ${foods[r.id].name} — ${grams(r.id, r.g)}`
      : `${stores[r.store]} · ${foods[r.id].name} — ${r.count} × ${grams(r.id, r.pack)} (${exactRub(r.cost)})`,
  );
  const sum = cart.due;
  const text = [
    'По вкусу · Список покупок · ' + $('.date button[data-act=today]').textContent,
    state.person.city + ' · Доставка · ' + place().name,
    ...(lines.length ? lines.sort() : ['Ничего докупать не нужно']),
    cart.known ? 'Сумма за товары с ценами · ' + exactRub(sum) : '',
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    notify('Список скопирован');
  } catch {
    modal('Список покупок', `<textarea readonly rows="12">${esc(text)}</textarea>`);
    dialog.querySelector('textarea').select();
  }
}
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'receipt') return recordReceipt(form);
  if (form.id === 'stock-form') return saveStock(form);
  if (form.id === 'wizard' && readStep(form)) {
    if (step === 3) applyPerson();
    else {
      step++;
      wizard();
    }
  }
  if (form.id === 'delivery-form') saveDelivery(form);
  if (form.id === 'price-form') savePrice(form);
  if (form.id === 'auth') authenticate(form);
  if (form.id === 'member') memberAccess(form);
  if (form.id === 'shop-import' && !form.dataset.busy) parseShopText(form);
  if (form.id === 'review-prices') acceptPrices(form);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'delivery-index') deliveryFields(e.target.form);
  if (e.target.id === 'shop-pictures') readScreens(e.target.form, Array.from(e.target.files));
  if (e.target.closest('.review-row') && e.target.type === 'checkbox') {
    for (const field of e.target.closest('.review-row').querySelectorAll('input[type=number]'))
      field.disabled = !e.target.checked;
  }
  if (e.target.matches('#wizard select[name=city]')) {
    draft.city = e.target.value;
    draft.shops = place(draft.city).shops;
    $('#wizard-place').textContent = place(draft.city).name;
    $('#city-shops').innerHTML = storeChoices();
    return;
  }
  if (e.target.id !== 'quick-city' || !Object.hasOwn(cities, e.target.value)) return;
  chooseCity(e.target.value);
  state.person.economy = true;
  week.mode = 'pending';
  undo = null;
  refresh();
  notify(`${state.person.city} · ${basketAmount()}`);
});
document.addEventListener('input', (e) => {
  if (e.target.form?.id === 'stock-form') stockPreview(e.target.form);
  if (e.target.id === 'query') {
    query = e.target.value;
    $('.book').innerHTML = bookResults();
  }
  if (e.target.closest('.cooked')) showCooked(e.target.closest('.cooked'));
  if (e.target.dataset.receipt) {
    e.target.checked = false;
    return receiptForm(e.target.dataset.receipt);
  }
  if (e.target.dataset.paid || e.target.dataset.bought) {
    if (e.target.dataset.paid) delete week.bought[e.target.dataset.paid];
    else {
      const r = cart.lines[e.target.dataset.index];
      if (!r || boughtKey(r) !== e.target.dataset.bought) return;
      savePurchase(r);
    }
    week.complete = false;
    save();
    refresh();
  }
});
document.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (
      e.clientX < bounds.left ||
      e.clientX > bounds.right ||
      e.clientY < bounds.top ||
      e.clientY > bounds.bottom
    )
      dialog.close();
  }
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const [act, arg, value] = btn.dataset.act.split(':'),
    n = Number(arg);
  switch (act) {
    case 'nav':
      navigate(arg);
      break;
    case 'close':
      dialog.close();
      break;
    case 'profile':
      profile();
      break;
    case 'settings':
      settings();
      break;
    case 'adjust': {
      state.person.budget = Math.max(1, Math.min(1000000, state.person.budget + n));
      if (!week.mode || week.mode === 'varied') {
        planWeek(week, false);
        if (ctx.basket(week.ids).total > state.person.budget) planWeek(week, true);
      } else if (cart.total > state.person.budget && !currentMinimum()) planWeek(week, true);
      undo = null;
      commit();
      notify(
        'На неделю · ' +
          rub(state.person.budget) +
          (cart.total > state.person.budget
            ? ' · не хватает ' + exactRub(cart.total - state.person.budget)
            : ''),
      );
      break;
    }
    case 'fridge':
      stockEditor();
      break;
    case 'usage':
      stockEditor(true);
      break;
    case 'budget':
      settings(3);
      break;
    case 'balance':
      balance();
      break;
    case 'back':
      readStep($('#wizard'));
      step--;
      wizard();
      break;
    case 'day':
      day = n;
      render();
      break;
    case 'prev':
    case 'next':
    case 'today':
      offset = act === 'today' ? 0 : offset + (act === 'prev' ? -1 : 1);
      day = offset ? 0 : weekday;
      undo = null;
      refresh();
      break;
    case 'recipe':
      recipe(n, value === undefined ? undefined : Number(value));
      break;
    case 'choose':
      choose(n);
      break;
    case 'put':
      day = Math.floor(n / 3);
      changeMeal(n, Number(value));
      navigate('menu');
      break;
    case 'like':
      if (state.likes.includes(n)) state.likes = state.likes.filter((id) => id !== n);
      else state.likes.push(n);
      commit();
      if (dialog.open) btn.outerHTML = likeBtn(n);
      break;
    case 'filter':
      filter = arg;
      if (arg === 'reset') {
        query = '';
        filter = 'all';
      }
      render();
      break;
    case 'favorites':
      dialog.close();
      query = '';
      filter = 'likes';
      navigate('book');
      break;
    case 'accept':
      week.accepted[n] = !week.accepted[n];
      if (!week.accepted[n]) week.complete = false;
      commit();
      notify(week.accepted[n] ? 'Сохраним блюдо при обновлении недели' : 'Блюдо можно обновить');
      break;
    case 'replace':
      replace(n);
      break;
    case 'regen':
      regenerate();
      break;
    case 'findSavings':
      findSavings();
      break;
    case 'applySavings':
      applySavings();
      break;
    case 'economize':
      regenerate(true);
      break;
    case 'undo':
      if (undo) {
        week.ids[undo.index] = undo.old;
        week.accepted[undo.index] = undo.accepted;
        undo = null;
        commit();
        notify('Предыдущее блюдо возвращено');
      }
      break;
    case 'extension':
      extensionHelp();
      break;
    case 'shop':
      shopForm(arg);
      break;
    case 'stored':
      showSaved(arg);
      break;
    case 'forget':
      askClear(arg);
      break;
    case 'clearShop':
      clearShop(arg);
      break;
    case 'addDeliveryPrices': {
      if (tab !== 'cart') navigate('cart');
      if (!place().shops.length) return deliverySettings();
      const panel = $('.personal-prices');
      if (panel) panel.open = true;
      ($('.extension-panel') || panel)?.scrollIntoView({ block: 'center' });
      break;
    }
    case 'prices':
      priceInfo();
      break;
    case 'price':
      priceEditor(arg);
      break;
    case 'delivery':
      deliverySettings();
      break;
    case 'toCart':
      dialog.close();
      navigate('cart');
      break;
    case 'copy':
      copyList();
      break;
    case 'delete':
      modal(
        'Удалить профиль?',
        `<p>Из этого браузера исчезнут анкета, меню, избранное и свои цены.</p>${button('confirmDelete', 'Удалить профиль', 'primary full')}`,
      );
      break;
    case 'confirmDelete':
      state = fresh();
      tab = 'menu';
      day = weekday;
      offset = 0;
      undo = null;
      dialog.close();
      save();
      refresh();
      break;
    case 'auth':
      authForm(arg);
      break;
    case 'email':
      if (AppConfig.emailAuth) emailForm();
      break;
    case 'logout':
      logout();
      break;
  }
});
function start() {
  refresh();
  if (AppConfig.supabaseUrl && AppConfig.supabasePublishableKey) setupAuth();
  else openTransfer();
  function checkExpiry() {
    if (document.hidden || dialog.open) return;
    const previous = priceVersion;
    build();
    if (previous !== priceVersion) {
      ensureWeek();
      render();
    }
  }
  document.addEventListener('visibilitychange', checkExpiry);
  setInterval(checkExpiry, 60000);
}

// Supabase authentication. A new account starts with a separate
// questionnaire so data from another browser user cannot be copied to it.
let syncQueue = Promise.resolve();
function queueSync() {
  const user_id = cloudId,
    plan = structuredClone(state);
  syncQueue = syncQueue
    .then(async () => {
      if (user_id !== cloudId) return;
      const { error } = await cloud.from('meal_plans').upsert({ user_id, plan });
      if (error) throw error;
    })
    .catch(() => notify('Не удалось синхронизировать изменения. Копия осталась на устройстве.'));
}
function authForm(mode = 'login') {
  const register = mode === 'signup',
    change = mode === 'password';
  const title = change ? 'Изменить пароль' : register ? 'Создать аккаунт' : 'Войти в аккаунт';
  const freshPassword = register || change;
  modal(
    title,
    `<form id="member" data-mode="${mode}">
 ${
   change
     ? ''
     : `<label>Логин<input type="text" name="login" required autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Твой логин"></label>
 <small>Подойдёт любой свободный логин, в том числе на русском, с цифрами и пробелами.</small>`
 }
 <label>${change ? 'Новый пароль' : 'Пароль'}<input type="password" name="password" autocomplete="${freshPassword ? 'new-password' : 'current-password'}" minlength="6" required placeholder="От 6 символов"></label>
 ${freshPassword ? `<label>Повтори пароль<input type="password" name="confirm" required autocomplete="new-password" minlength="6"></label><small>Сохрани логин и пароль. Восстановление по почте недоступно.</small>` : ''}
 ${register ? '<small>Параметры, меню, запасы и список покупок будут храниться в твоём аккаунте Supabase. Гостевой профиль останется на устройстве отдельно.</small>' : ''}
 <div role="alert" class="error"></div><button class="btn primary" type="submit">${change ? 'Сохранить пароль' : register ? 'Зарегистрироваться' : 'Войти'}</button>
 </form>
 ${
   change
     ? ''
     : `<div class="options">${button(register ? 'auth' : 'auth:signup', register ? 'Уже есть аккаунт · Войти' : 'Создать аккаунт', 'light')}
 ${register ? button('close', 'Посмотреть меню без входа', 'text-btn') : ''}
 ${!register && AppConfig.emailAuth ? button('email', 'Войти по ссылке из письма', 'text-btn') : ''}</div>`
 }`,
  );
}
async function memberAccess(form) {
  const mode = form.dataset.mode,
    login = form.elements.login?.value.trim(),
    password = form.elements.password.value;
  if (mode !== 'password' && !login) return formError('Введи логин.');
  if (mode !== 'login' && form.elements.confirm.value !== password) return formError('Пароли не совпадают.');
  if (Array.from(password).length < 6) return formError('Пароль должен содержать минимум 6 символов.');
  const submit = form.querySelector('button');
  submit.disabled = true;
  const fail = (msg) => {
    if (form.isConnected) formError(msg);
  };
  let created = false;
  try {
    const { accountEmail, authPassword } = await import('./supabase/functions/signup/identity.js');
    const email = mode === 'password' ? cloud.accountEmail : await accountEmail(login);
    const credential = await authPassword(password, email);
    if (mode === 'password') {
      const { error } = await cloud.auth.updateUser({ password: credential });
      if (error) return fail('Не удалось изменить пароль. Войди в аккаунт заново или выбери другой пароль.');
      dialog.close();
      notify('Пароль изменён');
      return;
    }
    if (mode === 'signup') {
      const res = await fetch(AppConfig.supabaseUrl + '/functions/v1/signup', {
        method: 'POST',
        headers: { apikey: AppConfig.supabasePublishableKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.status === 409) return fail('Логин занят. Выбери другой или войди в аккаунт.');
      if (res.status === 429) return fail('Слишком много попыток. Попробуй через час.');
      if (!res.ok)
        return fail(
          location.hostname !== 'anastasiya6789.github.io'
            ? 'Регистрация доступна на опубликованном сайте.'
            : 'Регистрация не удалась. Проверь данные и попробуй позже.',
        );
      created = true;
    }
    const { data, error } = await cloud.auth.signInWithPassword({
      email,
      password: credential,
    });
    if (error)
      return fail(
        created
          ? 'Аккаунт создан. Попробуй войти по логину.'
          : 'Не удалось войти. Проверь логин и пароль или попробуй позже.',
      );
    await openAccount(data.session);
  } catch {
    fail(created ? 'Аккаунт создан. Попробуй войти по логину.' : 'Проверь подключение и повтори попытку.');
  } finally {
    submit.disabled = false;
  }
}
function emailForm() {
  modal(
    'Вход и регистрация',
    `<form id="auth"><p>Пришлём одноразовую ссылку. При первом входе создадим аккаунт и предложим заполнить анкету.</p>
    <label>Электронная почта<input type="email" name="email" autocomplete="email" required placeholder="name@example.com"></label>
    <small>После входа параметры, меню и список покупок будут храниться в твоём аккаунте Supabase. Локальный профиль останется на устройстве отдельно.</small>
    <div role="alert" class="error"></div><button class="btn primary">Получить ссылку</button></form>`,
  );
}
async function authenticate(form) {
  const email = form.elements.email.value.trim();
  form.querySelector('button').disabled = true;
  try {
    const { error } = await cloud.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true },
    });
    if (error) throw error;
    if (form.isConnected)
      modal(
        'Проверь почту',
        `<p>Открой письмо на ${esc(email)} и перейди по одноразовой ссылке.</p>${button('close', 'Готово', 'primary full')}`,
      );
  } catch {
    if (form.isConnected) {
      formError('Не удалось отправить ссылку. Проверь адрес и повтори позже.');
      form.querySelector('button').disabled = false;
    }
  }
}
function returnLocal() {
  if (!cloudId) return;
  try {
    localStorage.removeItem(storageKey + '-' + cloudId);
  } catch {}
  cloudId = null;
  state = read(storageKey, fresh());
  offset = 0;
  day = weekday;
  tab = 'menu';
  undo = null;
  dialog.close();
  refresh();
}
async function logout() {
  await syncQueue;
  const { error } = await cloud.auth.signOut({ scope: 'local' });
  if (error) {
    dialog.close();
    notify('Выход не выполнен. Проверь подключение.');
    return;
  }
  returnLocal();
}
async function loadCloud() {
  cloud = window.supabase.createClient(AppConfig.supabaseUrl, AppConfig.supabasePublishableKey);
  cloud.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') returnLocal();
  });
  const {
    data: { session },
  } = await cloud.auth.getSession();
  if (session) await openAccount(session);
}
async function openAccount(session) {
  const { data, error } = await cloud
    .from('meal_plans')
    .select('plan')
    .eq('user_id', session.user.id)
    .maybeSingle();
  if (error) {
    notify('Не удалось открыть аккаунт. Доступен локальный профиль.');
    return;
  }
  cloudId = session.user.id;
  const email = session.user.email;
  cloud.accountEmail = email;
  const display = session.user.user_metadata?.display_login;
  cloud.authEmail = email.endsWith('@members.povkusu.invalid')
    ? '@' + (typeof display === 'string' && display ? display : email.split('@')[0])
    : email;
  offset = 0;
  day = weekday;
  state = data?.plan || fresh();
  tab = 'menu';
  undo = null;
  dialog.close();
  refresh();
  if (!state.configured && !pricePacket) settings();
}
function setupAuth() {
  const script = document.createElement('script');
  script.src = 'assets/vendor/supabase.js';
  script.onload = () =>
    loadCloud()
      .then(() => {
        if (firstVisit && !pricePacket && !cloudId && !dialog.open && tab === 'menu' && !state.configured)
          authForm('signup');
        if (dialog.open && dialog.querySelector('[data-act=favorites]')) profile();
      })
      .catch(() => notify('Аккаунт временно недоступен'))
      .finally(openTransfer);
  script.onerror = openTransfer;
  document.head.append(script);
}

start();
