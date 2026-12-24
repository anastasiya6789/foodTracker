'use strict';
const shopSites = {
  magnit: 'https://magnit.ru/',
  five: 'https://5ka.ru/',
  lenta: 'https://lenta.com/',
  samokat: 'https://samokat.ru/',
  lavka: 'https://lavka.yandex.ru/',
  chizhik: 'https://chizhikmagazin.ru/',
};
const pricePacket = location.hash.startsWith('#offers=') ? location.hash : null;
if (pricePacket) history.replaceState(null, '', location.pathname + location.search);
let reviewOwner = null;
function shopPanel() {
  const city = state.person.city;
  if (!ShopPrices.cities.includes(city)) return '';
  return `<section class="shop-panel">
 <div><h2>Цены по адресу</h2><p>Перенеси цены со страницы магазина, со скриншота или из текста.</p></div>
 <div class="shop-choices">${storesFor(city)
   .map((k) => {
     const count = Object.keys(ShopPrices.active(state.imported?.[city]?.[k])).length;
     return button(
       'shop:' + k,
       `<i class="shop-dot ${k}"></i><span>${stores[k]}<small>${count ? 'Товаров · ' + count : 'Перенести цены'}</small></span>${icon('chevron-right', 16)}`,
       'light',
     );
   })
   .join('')}</div>
 </section>`;
}
function shopForm(k) {
  if (!ShopPrices.inCity(k, state.person.city)) return;
  const city = state.person.city;
  const active = ShopPrices.active(state.imported?.[city]?.[k]);
  const count = Object.keys(active).length;
  modal(
    stores[k],
    `<p>Открой магазин и выбери адрес в городе <b>${esc(city)}</b>. Проверь, что на товарах видны цена и фасовка. Если знаешь калорийность с упаковки, добавь её при проверке.</p>
 <a class="btn light full" href="${shopSites[k]}" target="_blank" rel="noopener noreferrer">Открыть ${stores[k]} ${icon('external-link', 17)}</a>
 ${k === 'chizhik' ? `<small>Для доставки можно использовать приложение «Чижик» из ${link('https://play.google.com/store/apps/details?id=club.chizhik', 'Google Play')} или ${link('https://apps.apple.com/ru/app/id1604205783', 'App Store')}.</small>` : ''}
 <form id="shop-import" data-store="${k}" class="shop-import">
 <h3>Перенести цены</h3>
 <label class="upload">${icon('cloud-download', 21)} Выбрать скриншоты
 <input id="shop-pictures" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="Выбрать скриншоты товаров"></label>
 <small>До пяти изображений. Лучше всего читается список в один столбец. Обрежь личные данные. Фото обрабатываются на устройстве.</small>
 <label>Или вставь список товаров<textarea name="lines" rows="3" maxlength="45000" autocomplete="off" placeholder="Рис 900 г 89,99 ₽ 340 ккал на 100 г&#10;Яйца куриные 10 шт. 104 ₽"></textarea></label>
 <small id="image-status" aria-live="polite"></small>
 <div class="error" role="alert"></div>
 <button class="btn primary full" type="submit">Проверить цены</button></form>
 <details class="extension-help"><summary>Как перенести с сайта в Chrome</summary>
 <p>На компьютере ${link('po-vkusu-import.zip', 'скачай дополнение')} и распакуй архив. На странице <code>chrome://extensions</code> включи режим разработчика, нажми «Загрузить распакованное расширение» и выбери папку с manifest.json.</p>
 <p>Открой товары в магазине, нажми на значок «По вкусу» и выбери город. Дополнение по твоему нажатию ищет цену и фасовку на видимых карточках. Если магазин показывает цены только в приложении, используй скриншот.</p></details>
 ${count ? `<hr><p>Перенесено товаров · ${count}. При смене адреса в этом городе очисти старые цены.</p><div class="options">${button('stored:' + k, 'Посмотреть цены', 'light')}${button('forget:' + k, 'Очистить цены магазина', 'text-btn')}</div>` : ''}`,
    'price-import',
  );
}
function showSaved(k) {
  const list = ShopPrices.active(state.imported?.[state.person.city]?.[k]);
  const details = Object.entries(list)
    .map(([id, entries]) =>
      entries
        .map(
          (r) =>
            `<div class="alternative"><b>${foods[id].name} · ${grams(id, r.pack)}</b><small>${exactRub(r.price)}${r.label ? ` · ${r.label.kcal} ккал / 100 ${r.label.unit}` : ''} · до ${new Date(r.at + 86400000).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}</small></div>`,
        )
        .join(''),
    )
    .join('');
  modal(
    stores[k],
    `<p>${esc(state.person.city)} · Цены на 24 часа</p>${details}${button('shop:' + k, 'Назад', 'primary full')}`,
  );
}
function clearShop(k) {
  if (!ShopPrices.stores.includes(k)) return;
  if (state.imported?.[state.person.city]) delete state.imported[state.person.city][k];
  dialog.close();
  save();
  refresh();
  notify('Перенесённые цены удалены');
}
function askClear(k) {
  modal(
    'Очистить цены?',
    `<p>Удалим перенесённые цены магазина «${stores[k]}» в городе ${esc(state.person.city)}. Ручные цены и остальные магазины останутся.</p><div class="options">${button('clearShop:' + k, 'Очистить')}${button('shop:' + k, 'Отмена', 'light')}</div>`,
  );
}
function reviewPrices(k, city, rows) {
  if (!ShopPrices.inCity(k, city)) return;
  const sameCity = state.person.city === city;
  const packField = (r) => (r.id === 'egg' ? r.pack / 50 : r.pack);
  reviewOwner = state;
  modal(
    'Проверь цены',
    `<p><b>${stores[k]} · ${esc(city)}</b></p>
 <p>Сверь цену за одну упаковку и убери лишние строки. Эти цены заменят твои прежние цены для выбранных товаров на сутки. ${sameCity ? '' : 'После сохранения переключим город на ' + esc(city) + '. '}${state.person.shops.includes(k) ? '' : 'Включим магазин в сравнение.'}</p>
 <form id="review-prices" data-city="${esc(city)}" data-store="${k}">
 <small>Калорийность необязательна. Укажи ккал на 100 г, для молока и масла — на 100 мл.</small>
 <div class="review-head"><span>Товар</span><span>Фасовка</span><span>Цена, ₽</span></div>
 ${rows
   .map(
     (r, i) => `<div class="review-row" data-id="${r.id}">
 <label><input type="checkbox" checked name="use${i}">${foods[r.id].name}</label>
 <label><input aria-label="Фасовка · ${foods[r.id].name}" name="pack${i}" type="number" step="1" inputmode="numeric" min="${r.id === 'egg' ? 1 : 10}" max="${r.id === 'egg' ? 60 : 30000}" value="${packField(r)}" required>${r.id === 'egg' ? 'шт.' : foods[r.id].unit}</label>
 <input aria-label="Цена · ${foods[r.id].name}" name="price${i}" type="number" step="0.01" inputmode="decimal" min="1" max="9999" value="${r.price}" required>
 <label class="energy-entry">Ккал на 100 ${foods[r.id].unit}<input aria-label="Калорийность · ${foods[r.id].name}" name="energy${i}" inputmode="decimal" type="number" step="0.01" min="0.01" max="950" value="${r.kcal || ''}" placeholder="Справочно"></label>
 </div>`,
   )
   .join('')}
 <small>${cloudId ? 'Цены сохранятся в твоём профиле и будут доступны на других устройствах.' : 'Цены сохранятся в этом браузере.'} Снимки и текст не сохраняются.</small>
 <div role="alert" class="error"></div><button class="btn primary full" type="submit">Добавить в сравнение</button></form>`,
    'price-import',
  );
}
function acceptPrices(form) {
  const { store: k, city } = form.dataset;
  if (state !== reviewOwner || !ShopPrices.inCity(k, city)) return;
  const rows = [];
  form.querySelectorAll('.review-row').forEach((el, i) => {
    if (!form.elements['use' + i].checked) return;
    const id = el.dataset.id,
      pack = Number(form.elements['pack' + i].value) * (id === 'egg' ? 50 : 1);
    const kcal = Number(form.elements['energy' + i].value);
    rows.push({ id, pack, price: Number(form.elements['price' + i].value), ...(kcal ? { kcal } : {}) });
  });
  if (!rows.length || !rows.every(ShopPrices.valid))
    return formError('Оставь хотя бы один товар и проверь фасовку и цену.');
  const saved = ((state.imported ??= {})[city] ??= {});
  saved[k] = ShopPrices.merge(saved[k], rows);

  chooseCity(city);
  if (!state.person.shops.includes(k)) state.person.shops.push(k);
  undo = null;
  reviewOwner = null;
  dialog.close();
  tab = 'cart';
  save();
  refresh();
  window.scrollTo(0, 0);
  notify('Корзина пересчитана · ' + stores[k] + ' · ' + city);
}
function openTransfer() {
  if (!pricePacket) return;
  const packet = ShopPrices.transfer(pricePacket);
  if (!packet) {
    notify('Не удалось открыть список. Перенеси цены заново.');
    return;
  }
  tab = 'cart';
  render();
  reviewPrices(packet.store, packet.city, packet.rows);
}
function parseShopText(form) {
  const rows = ShopPrices.parse(form.elements.lines.value);
  if (!rows.length)
    return formError(
      'Не нашлось подходящих товаров из рецептов. Укажи название, вес и цену за упаковку в одной строке.',
    );
  reviewPrices(form.dataset.store, state.person.city, rows);
}
let ocrScript = null;
async function readScreens(form, files) {
  if (!files.length) return;
  if (
    files.length > 5 ||
    files.some(
      (f) => !['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 12 * 1024 * 1024,
    )
  )
    return formError('Выбери до пяти PNG, JPEG или WebP размером до 12 МБ каждый.');
  if (form.dataset.busy) return;
  form.dataset.busy = '1';
  const status = form.querySelector('#image-status');
  const submit = form.querySelector('button');
  const input = form.querySelector('#shop-pictures');
  submit.disabled = input.disabled = true;
  status.textContent = 'Загружаем распознавание русского текста…';
  formError('');
  let worker;
  const stop = () => worker?.terminate().catch(() => {});
  dialog.addEventListener('close', stop, { once: true });
  try {
    const path = new URL('assets/ocr/', location.href).href;
    if (!window.Tesseract) {
      ocrScript ??= new Promise((resolve, reject) => {
        const lib = document.createElement('script');
        lib.src = path + 'tesseract.min.js';
        lib.onload = resolve;
        lib.onerror = () => {
          ocrScript = null;
          reject(Error());
        };
        document.head.append(lib);
      });
      await ocrScript;
    }
    if (!form.isConnected || !dialog.open) return;
    worker = await Tesseract.createWorker('rus', 1, {
      workerPath: path + 'worker.min.js',
      corePath: path + 'tesseract-core-lstm.wasm.js',
      langPath: path,
      gzip: false,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: () => {},
    });
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    for (let i = 0; i < files.length; i++) {
      if (!form.isConnected || !dialog.open) return;
      status.textContent = 'Распознаём на устройстве · ' + (i + 1) + ' из ' + files.length;
      const file = files[i];
      const image = await createImageBitmap(file);
      const ratio = Math.min(2, 1500 / image.width, 4200 / image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * ratio);
      canvas.height = Math.round(image.height * ratio);
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const result = await worker.recognize(canvas);
      canvas.width = canvas.height = 0;
      if (!form.isConnected || !dialog.open) return;
      form.elements.lines.value += (form.elements.lines.value ? '\n' : '') + result.data.text.trim();
    }
    const count = ShopPrices.parse(form.elements.lines.value).length;
    status.textContent = count
      ? 'Найдено предложений · ' + count + '. Проверь распознанный текст.'
      : 'Проверь текст. Нужны название, вес и цена с ₽ для каждого товара.';
  } catch {
    if (form.isConnected && dialog.open)
      formError('Не удалось прочитать изображение. Вставь текст корзины или выбери другой снимок.');
    status.textContent = '';
  } finally {
    dialog.removeEventListener('close', stop);
    stop();
    submit.disabled = input.disabled = false;
    input.value = '';
    delete form.dataset.busy;
  }
}
