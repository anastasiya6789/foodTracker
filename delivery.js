'use strict';
// A place is a personal label. City-wide imports and retail feeds are never read.
const Delivery = (() => {
  const { storesFor } = typeof module === 'undefined' ? FoodData : require('./data.js');
  const prices = typeof module === 'undefined' ? ShopPrices : require('./extension/parse.js');
  const sites = {
    magnit: 'https://magnit.ru/',
    five: 'https://5ka.ru/',
    lenta: 'https://lenta.com/',
    samokat: 'https://samokat.ru/',
    lavka: 'https://lavka.yandex.ru/',
    chizhik: 'https://play.google.com/store/apps/details?id=club.chizhik&hl=ru',
  };
  function group(state, city = state.person.city) {
    const allowed = storesFor(city);
    const previous = city === state.person.city ? state.person.shops : state.cityShops?.[city];
    const shops = allowed.filter((k) => previous?.includes(k));
    return ((state.delivery ??= {})[city] ??= {
      active: 0,
      places: [{ name: 'Дом', shops: shops.length ? shops : allowed, offers: {} }],
    });
  }
  function current(state, city = state.person.city) {
    const g = group(state, city);
    return g.places[g.active];
  }
  function select(state, index, label, shops) {
    const g = group(state);
    const available = storesFor(state.person.city).filter((k) => shops.includes(k));
    if (index === -1) {
      const name = label.trim().replace(/\s+/g, ' ');
      if (!name || name.length > 32 || g.places.some((p) => p.name.toLowerCase() === name.toLowerCase()))
        return false;
      index = g.places.push({ name, offers: {} }) - 1;
    }
    if (!Number.isInteger(index) || !g.places[index]) return false;
    g.active = index;
    g.places[index].shops = available;
    state.person.shops = available;
    return true;
  }
  function feed(state, now = Date.now()) {
    const p = current(state);
    const feed = {};
    for (const k of storesFor(state.person.city)) {
      if (p.shops.includes(k)) feed[k] = prices.active(p.offers[k], now);
    }
    return feed;
  }
  return { sites, group, current, select, feed };
})();
if (typeof module !== 'undefined') module.exports = Delivery;
