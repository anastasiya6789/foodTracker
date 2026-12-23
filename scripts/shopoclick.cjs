// Optional, offline conversion of an authorized Shopoclick JSON or JSON.GZ
// export to the small public price feed consumed by app.js.
'use strict';
const fs = require('node:fs');
const { gunzipSync } = require('node:zlib');
const api = require('../prices.js');

function chainId(name) {
  const title = name.toLowerCase().replaceAll('ё', 'е');
  if (title.includes('магнит') && !title.includes('косметик')) return 'magnit';
  if (title.includes('пятерочк')) return 'five';
  if (title.includes('яндекс') && title.includes('лавк')) return 'lavka';
  if (title.includes('самокат')) return 'samokat';
  if (title.includes('чижик')) return 'chizhik';
  if (title.includes('лента')) return 'lenta';
}
function convert(data) {
  if (data.currency !== 'RUB' || !data.city) throw Error('Нужны город и цены в рублях');
  const stores = new Map(data.stores.map((s) => [s.id, chainId(s.chain)]));
  const products = new Map();
  for (const item of data.products) {
    if (!/^https:\/\/([a-z0-9-]+\.)?shopoclick\.ru\//i.test(item.url)) continue;
    const match = Object.keys(api.searches).filter((k) => api.matches(k, item.name));
    if (match.length !== 1) continue;
    const id = match[0],
      pack = api.parsePack(id, item.pack_value + item.pack_unit);
    if (pack > 0) products.set(item.id, { id, pack, name: item.name, url: item.url });
  }
  const selected = new Map();
  for (const row of data.prices) {
    const store = stores.get(row.store_id),
      item = products.get(row.product_id);
    if (!store || !item || !(row.price > 0) || !Number.isFinite(Date.parse(row.date))) continue;
    const key = [store, item.id, item.pack].join('/');
    const prior = selected.get(key);
    if (!prior || prior.date < row.date || (prior.date === row.date && prior.price > row.price)) {
      selected.set(key, { ...item, store, price: row.price, date: row.date, provider: 'shopoclick' });
    }
  }
  return { city: data.city, offers: [...selected.values()] };
}
if (require.main === module) {
  const [src, dest] = process.argv.slice(2);
  if (!src || !dest) throw Error('node scripts/shopoclick.cjs input.json.gz output.json');
  const buf = fs.readFileSync(src);
  const json = JSON.parse(buf[0] === 31 && buf[1] === 139 ? gunzipSync(buf) : buf);
  const result = convert(json);
  if (!result.offers.length) throw Error('Нет предложений с подходящими фасовками');
  fs.writeFileSync(dest, JSON.stringify(result, null, 2) + '\n');
  console.log(result.city, result.offers.length);
}
module.exports = { convert, chainId };
