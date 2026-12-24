'use strict';
const { setTimeout: pause } = require('node:timers/promises');
const { parsePack } = require('../prices.js');
const textOf = (html) =>
  html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const normal = (s) =>
  s
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[\s,.-]/g, '');
function magnitInfo(html) {
  const title = textOf(html.match(/<h1[^>]*>[\s\S]*?<\/h1>/i)?.[0] || '');
  const nutrition = textOf(html).match(/(?:на |пищевая ценность в )100\s*(?:г|мл).{0,125}/i)?.[0];
  return { title, nutrition };
}
function labelFor(row, item) {
  if (!item || !item.nutrition) return;
  let raw = item.nutrition.replace(/\s+/g, ' ').trim();
  const label = { unit: 'г' };
  if (row.provider === 'magnit') {
    if (!item.title || !normal(item.title).startsWith(normal(row.name))) return;
    const basis = raw.match(/^(?:на |пищевая ценность в )100\s*(г|мл)/i);
    if (!basis) return;
    label.unit = basis[1].toLowerCase();
    raw = raw.split(/Подробнее|Похожие|Состав/i)[0];
  } else if (row.provider === 'lenta') {
    if (
      item.name !== row.name ||
      parsePack(row.id, item.pack) !== row.pack ||
      /порци|готового блюда|в упаковке/i.test(raw)
    )
      return;
    if (/100\s*мл/i.test(raw)) label.unit = 'мл';
  } else return;
  if (label.unit === 'мл' && !['milk', 'oil'].includes(row.id)) return;
  const value = (match) => Number(match?.[1]?.replace(',', '.'));
  const kcal = value(
    row.provider === 'magnit'
      ? raw.match(/ккал\s*[:–—-]?\s*(\d+(?:[.,]\d+)?)/i)
      : raw.match(/(\d+(?:[.,]\d+)?)\s*ккал/i),
  );
  if (!(kcal > 0 && kcal <= 950)) return;
  label.kcal = kcal;
  for (const [key, re] of [
    ['p', /белки\s*[–—:-]?\s*(\d+(?:[.,]\d+)?)/i],
    ['f', /жиры\s*[–—:-]?\s*(\d+(?:[.,]\d+)?)/i],
    ['c', /углеводы\s*[–—:-]?\s*(\d+(?:[.,]\d+)?)/i],
  ]) {
    const n = value(raw.match(re));
    if (n >= 0 && n <= 100) label[key] = n;
  }
  return label;
}
async function lentaInfo(row) {
  const id = Number(row.url.match(/-(\d+)\/?$/)?.[1]);
  if (!id) return;
  const r = await fetch('https://mcp.lenta.com/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'storefront_product_details', arguments: { storeId: row.shop, id } },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Object.assign(Error('Карточка недоступна'), { status: r.status });
  const j = await r.json(),
    data = JSON.parse(j.result.content[0].text).data;
  if (data?.storeId !== row.shop || data.item?.id !== id || data.item.url !== row.url) return;
  return { ...data.item, pack: data.item.package };
}
function createLabels(previous) {
  const saved = new Map();
  for (const row of previous)
    if (row.label && row.labelAt > Date.now() - 30 * 86400000) saved.set(row.url, row);
  return async function attach(rows, read, delay = 1400, max = 60) {
    const tried = new Set();
    let failures = 0;
    for (const row of rows) {
      const known = saved.get(row.url);
      if (known && known.id === row.id && known.name === row.name) {
        row.label = known.label;
        row.labelAt = known.labelAt;
        continue;
      }
      if (failures >= 3 || tried.size >= max || tried.has(row.url)) continue;
      tried.add(row.url);
      try {
        const info = await read(row);
        const label = labelFor(row, info);
        if (label) {
          row.label = label;
          row.labelAt = Date.now();
          saved.set(row.url, row);
        }
        failures = 0;
      } catch (e) {
        failures = [401, 403, 429].includes(e.status) ? 3 : failures + 1;
      }
      await pause(delay);
    }
    return rows;
  };
}
module.exports = { magnitInfo, labelFor, createLabels, lentaInfo };
