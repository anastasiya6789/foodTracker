'use strict';
const { parsePack, validOffer } = require('../prices.js');
const { identify } = require('./regional.cjs');
const { magnitInfo } = require('./labels.cjs');
const sections = require('./magnit-sections.json');
const branches = {
  'Ростов-на-Дону': { query: 'Кировский', address: 'пр-кт Кировский, д 79/236' },
  Батайск: { query: 'Крупской, 1', address: 'ул Крупской, д 1' },
};
function correctStore(city, area) {
  return (
    Object.hasOwn(branches, city) &&
    area
      .replace(/\s+/g, ' ')
      .trim()
      .endsWith('Ростовская обл, г ' + city + ', ' + branches[city].address)
  );
}
function magnitRows(city, area, cards, at = Date.now()) {
  if (!correctStore(city, area)) return [];
  const out = [];
  for (const { link, title, unit, price, text } of cards) {
    if (!title || !text || !/^\/product\/[0-9]+[-_a-z0-9]*$/i.test(link)) continue;
    if (
      /по карте|с картой|от \d|при покупке|по купону|от \d+ шт|\d+\s*[+хx×*]\s*\d+|за \d+ шт|с подпиской|клубная цена/i.test(
        text,
      )
    )
      continue;
    const cost = price
      ?.split('\n')[0]
      .trim()
      .match(/^(\d+(?:[,.]\d{1,2})?)\s*₽$/);
    const s = title.toLowerCase().replaceAll('ё', 'е');
    if (
      !cost ||
      /стрипсы|по-деревенски|картофельн|с экстрактом|со специями|панир|фри |солен|в масле|филе бедра|сушен|запечен|индейк|пюре|сироп|гриль|по-корейски|дольк|фасоль|фарш|заменител|сухар|крем|десерт|томаты в |вялен|лапша быстр|пак\s*\*/.test(
        s,
      )
    )
      continue;
    const id =
      identify(s) ||
      (/^яйца .*с[012о] /i.test(s) ? 'egg' : /^филе цыпленка-бройлера$/.test(s) ? 'chicken' : null);
    if (!id) continue;
    const sizes = s.match(/\d+(?:[.,]\d+)?\s*(кг|г|шт|мл|л)(?![а-яa-z])/gi) || [];
    if (sizes.length > 1 || (id === 'egg' && !/шт/i.test(unit || sizes[0]))) continue;
    const pack = parsePack(id, unit || sizes[0]);
    if (!pack || (unit && sizes.length && pack !== parsePack(id, sizes[0]))) continue;
    const row = {
      id,
      store: 'magnit',
      provider: 'magnit',
      chain: 'Магнит · ' + city + ', ' + branches[city].address,
      name: title,
      pack,
      price: Number(cost[1].replace(',', '.')),
      url: 'https://magnit.ru' + link,
      at,
    };
    if (validOffer(row, at)) out.push(row);
  }
  return out;
}
async function selectBranch(p, city) {
  const branch = branches[city];
  await p.goto('https://magnit.ru/', { waitUntil: 'domcontentloaded', timeout: 28000 });
  const visible = (s) => p.getByText(s, { exact: true }).filter({ visible: true });
  try {
    await visible('Выбрать').first().click({ timeout: 8000 });
  } catch {
    await p.locator('header .pl-shop-select-bar').click({ timeout: 6000 });
  }
  const pos = await visible('В магазине').first().boundingBox({ timeout: 8500 });
  if (!pos) throw Error('Нет выбора магазина');
  await p.mouse.click(pos.x + pos.width / 2, pos.y + pos.height / 2);
  await visible('Покажем актуальный каталог и цены в этом магазине').first().waitFor();
  const choose = p.getByRole('button', { name: 'Выберите магазин', exact: true }).last();
  if (await choose.isVisible()) await choose.click();
  else await visible('Выберите магазин').last().click();
  await p.getByPlaceholder('Адрес магазина').fill(city + ', ' + branch.query, { timeout: 8500 });
  await p
    .getByText(new RegExp('г ' + city + ','))
    .first()
    .waitFor({ timeout: 9000 });
  await visible('Выбрать').first().click();
  await p.locator('header .pl-shop-select-bar').filter({ hasText: branch.address }).waitFor();
}
async function collectMagnit(browser, city, attach) {
  const p = await browser.newPage({ viewport: { width: 1250, height: 910 }, locale: 'ru-RU' });
  p.setDefaultTimeout(7500);
  const out = [];
  try {
    await selectBranch(p, city);
    let failures = 0;
    for (const [name, path] of sections) {
      await p.waitForTimeout(1700);
      try {
        const response = await p.goto('https://magnit.ru' + path, {
          waitUntil: 'domcontentloaded',
          timeout: 22000,
        });
        if (
          !response ||
          [401, 403, 429].includes(response.status()) ||
          !p.url().startsWith('https://magnit.ru/catalog/')
        )
          break;
        const links = p.locator('a[href^="/product/"]');
        await links.first().waitFor({ timeout: 11000 });
        await p.waitForTimeout(1400);
        const area = await p.locator('header .pl-shop-select-bar').innerText({ timeout: 3000 });
        if (!correctStore(city, area)) break;
        const cards = await links.evaluateAll((list) =>
          list
            .filter((a) => a.parentElement.innerText.includes('В корзину'))
            .map((a) => ({
              link: a.getAttribute('href').split('?')[0],
              title: a.querySelector('.unit-catalog-product-preview-title')?.innerText,
              unit: a.querySelector('.unit-catalog-product-preview-unit-value')?.innerText,
              price: a.querySelector('.unit-catalog-product-preview-prices')?.innerText,
              text: a.innerText,
            })),
        );
        out.push(...magnitRows(city, area, cards));
        failures = 0;
      } catch {
        console.warn('Пропущен раздел', city, name);
        if (++failures >= 2) break;
      }
    }
    if (attach) {
      // Read the same public SKU in the selected store session. No account is used.
      await attach(
        out,
        async (row) => {
          const response = await p.request.get(row.url, { timeout: 14000 });
          try {
            if ([401, 403, 429].includes(response.status()))
              throw Object.assign(Error(), { status: response.status() });
            if (!response.ok() || response.url() !== row.url) return;
            return magnitInfo(await response.text());
          } finally {
            await response.dispose();
          }
        },
        1500,
        35,
      );
    }
  } finally {
    await p.close();
  }
  if (!out.length) throw Error('Не удалось подтвердить цены магазина');
  return out;
}
module.exports = { magnitRows, collectMagnit };
