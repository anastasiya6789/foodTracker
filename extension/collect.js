'use strict';
// Runs only on a user click, in Chrome's isolated world. Do not read form
// controls, links, page scripts, hidden metadata or anything from storage.
(() => {
  const host = location.hostname;
  if (
    location.protocol !== 'https:' ||
    ![
      'magnit.ru',
      '5ka.ru',
      'lenta.com',
      'samokat.ru',
      'www.samokat.ru',
      'lavka.yandex.ru',
      'chizhikmagazin.ru',
      'www.chizhikmagazin.ru',
    ].includes(host) ||
    /login|passport|auth|profile|account|payment|checkout|captcha/i.test(location.pathname) ||
    document.querySelector('input[type=password],input[autocomplete=one-time-code]')
  )
    return null;
  const rows = [];
  const candidates = document.querySelectorAll(
    'article,li,[class*="product" i],[class*="card" i],[data-testid*="product" i],[data-testid*="card" i],[data-testid*="item" i],[data-test*="product" i],[data-qa*="product" i],[class*="sku" i],a[href*="/good/"],a[href*="/products/"],a[href*="/product/"],[itemtype*="Product"]',
  );
  for (const node of candidates) {
    if (
      node.closest('form,[contenteditable=true],[hidden],[aria-hidden=true]') ||
      node.querySelector('input,textarea,form,[contenteditable=true]')
    )
      continue;
    const rect = node.getBoundingClientRect();
    if (
      rect.width < 40 ||
      rect.height < 12 ||
      rect.top >= innerHeight ||
      rect.bottom <= 0 ||
      rect.left >= innerWidth ||
      rect.right <= 0 ||
      rect.height > innerHeight * 1.1
    )
      continue;
    if (!node.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) && node.checkVisibility)
      continue;
    // Check purchase restrictions on the whole tile, even for nested links.
    const container = node.closest('article,li,[data-testid="product-card"],[data-testid="productCard"]');
    if (
      container &&
      container !== node &&
      container.innerText.length <= 520 &&
      !ShopPrices.card(container.innerText)
    )
      continue;
    const label = node.innerText || '';
    if (!label) continue;
    const item = ShopPrices.card(label);
    if (item) rows.push(item);
  }
  return { host, rows: ShopPrices.unique(rows) };
})();
