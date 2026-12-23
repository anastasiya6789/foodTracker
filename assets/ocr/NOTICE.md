# Распознавание скриншотов

Библиотека загружается по запросу только при выборе изображений. Хостинг всех файлов локальный. Для воспроизведения сборки использованы следующие версии.

- [Tesseract.js 6.0.1](https://www.npmjs.com/package/tesseract.js/v/6.0.1) — `dist/tesseract.min.js`, `dist/worker.min.js` и уведомления о лицензиях. См. [Apache 2.0](tesseract-LICENSE.md).
- [Tesseract.js Core 6.1.2](https://www.npmjs.com/package/tesseract.js-core/v/6.1.2) — `tesseract-core-lstm.wasm.js`. См. [Apache 2.0](core-LICENSE).
- [Русская языковая модель Tesseract](https://github.com/tesseract-ocr/tessdata_fast) из [@tesseract.js-data/rus 1.0.0](https://www.npmjs.com/package/@tesseract.js-data/rus/v/1.0.0), `4.0.0_best_int/rus.traineddata.gz`. Включена в распакованном виде. Лицензия модели [Apache 2.0](core-LICENSE).
