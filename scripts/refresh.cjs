'use strict';
const fs = require('node:fs');
const { setTimeout: pause } = require('node:timers/promises');
const api = require('../prices.js');
const { rostovRows, promos, promoPeriod, roster } = require('./regional.cjs');
const { collectMagnit } = require('./magnit.cjs');
const file = require.resolve('../feeds/region.json');
const current = require(file);
const south = { 'Ростов-на-Дону': 'rostov-na-donu', Батайск: 'batajjsk' };
const rostov = Object.keys(south)[0];
const additions = Object.fromEntries(Object.keys(south).map((c) => [c, []]));
const { createLabels, lentaInfo } = require('./labels.cjs');
const { storesFor } = require('../data.js');
const attach = createLabels(Object.keys(south).flatMap((city) => current[city]));
const problems = [];
async function attempt(label, run) {
  try {
    await run();
  } catch (error) {
    problems.push(label);
    console.warn(label, error.name);
  }
}
async function localListings() {
  for (const [id, [path]] of Object.entries(roster)) {
    await attempt('Шопоклик ' + id, async () => {
      const r = await fetch('https://ros.shopoclick.ru' + path, { signal: AbortSignal.timeout(18000) });
      if (!r.ok || new URL(r.url).hostname !== 'ros.shopoclick.ru') throw Error();
      additions[rostov].push(...rostovRows(id, await r.text()));
    });
    await pause(1500);
  }
}
async function lenta() {
  for (const id of Object.keys(api.searches)) {
    await attempt('Лента ' + id, async () => {
      const data = await api.search(rostov, id, 299);
      if (Number(data.storeId) !== 299) throw Error();
      for (const item of api.offers(id, data.items)) {
        additions[rostov].push({ ...item, id, store: 'lenta', provider: 'lenta', at: Date.now(), shop: 299 });
      }
    });
    await pause(2500);
  }
  const available = merge(
    [],
    additions[rostov].filter((r) => r.provider === 'lenta'),
  );
  await attach(available, lentaInfo, 4250, 30);
  additions[rostov] = additions[rostov].filter((r) => r.provider !== 'lenta').concat(available);
}
async function catalogs() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 940 } });
    const visit = (url) => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    for (const [city, code] of Object.entries(south)) {
      await attempt('Магнит ' + city, async () => {
        const offers = await collectMagnit(browser, city, attach);
        console.log('Магнит', city, offers.length, 'предложений');
        additions[city].push(...offers);
      });
      const base = 'https://skidkaonline.ru/' + code + '/';
      for (const [slug, store] of Object.entries({
        pyaterochka: 'five',
        magnit: 'magnit',
        'magnit-ehkstra': 'magnit',
        chizhik: 'chizhik',
      })) {
        if (!storesFor(city).includes(store)) continue;
        await attempt(city + ' ' + slug, async () => {
          await visit(base + 'shops/' + slug + '/');
          const links = await page
            .locator('a[href*="/discounts/"]')
            .evaluateAll((list) => Array.from(new Set(list.map((a) => a.href))));
          const active = links.filter((url) => {
            const range = promoPeriod(url);
            return (
              url.startsWith(base + 'discounts/') &&
              url.endsWith('-' + slug + '/') &&
              range &&
              range.at <= Date.now() &&
              range.until >= Date.now()
            );
          });
          for (const url of active.slice(0, 2)) {
            await visit(url);
            await page.waitForTimeout(2400);
            if (!page.url().startsWith(base + 'discounts/')) continue;
            let height = 0,
              same = 0;
            for (let n = 0; n < 50; n++) {
              await page.mouse.wheel(0, 1300);
              await page.waitForTimeout(600);
              const y = await page.evaluate(() => window.scrollY);
              same = y === height ? same + 1 : 0;
              height = y;
              if (same >= 5) break;
            }
            const text = await page.locator('body').innerText();
            const found = promos(url, text, store);
            for (const row of found) if (slug === 'magnit-ehkstra') row.chain = 'Магнит Экстра';
            additions[city].push(...found);
          }
        });
        await pause(1500);
      }
    }
  } finally {
    await browser.close();
  }
}
function merge(previous, fetched) {
  const live = fetched.filter((r) => api.validOffer(r));
  const group = (r) => [r.provider, r.store, r.id].join('|');
  const updated = new Set(live.map(group));
  const remaining = previous.filter((r) => api.validOffer(r) && !updated.has(group(r)));
  const out = new Map();
  for (const r of [...remaining, ...live]) {
    const key = [group(r), r.pack, r.until || 0].join('|');
    const row = { ...r, price: Math.round(r.price * 100) / 100 };
    if (!out.has(key) || row.price < out.get(key).price) out.set(key, row);
  }
  return [...out.values()];
}
async function main() {
  await Promise.all([localListings(), lenta(), attempt('Каталоги', catalogs)]);
  const result = {};
  for (const city of Object.keys(south)) {
    result[city] = merge(current[city], additions[city]).filter((r) => storesFor(city).includes(r.store));
    console.log(city, additions[city].length, 'получено,', result[city].length, 'актуальных предложений');
  }
  if (
    !Object.values(additions)
      .flat()
      .some((r) => api.validOffer(r))
  )
    throw Error('Нет свежих цен. Предыдущий файл сохранён.');
  if (problems.length) console.warn('Число пропущенных запросов', problems.length);
  result.updated = Date.now();
  fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { merge };
