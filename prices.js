'use strict';

const PriceAPI = (() => {
  const { stores, foods, cities } = typeof module === 'undefined' ? FoodData : require('./data.js');
  const searches = {
    curd: ['творог 5%', /творог .*(?:\s|^)5([%, ]|$)/],
    flour: ['мука пшеничная', /мука пшенич/],
    egg: ['яйцо куриное 10шт', /яйц[оа] курин/],
    sour: ['сметана 15%', /сметана .*15[% ]/],
    berries: ['ягодная смесь замороженная', /смесь .*ягод|ягодн.*смесь|малина .*зам|черника .*зам/],
    oil: ['масло подсолнечное рафинированное', /масло подсолнеч/],
    chicken: ['филе грудки куриное охлажденное', /филе .*груд|грудк.*филе|филе .*курин/],
    buck: ['гречка ядрица', /гречневая|гречка/],
    tomato: ['томаты черри', /^томат[ы ]/],
    cucumber: ['огурцы свежие', /^огур[ец]/],
    greens: ['салат листовой', /^салат .*лист|^салат .*айсберг/],
    salmon: ['лосось филе', /филе.*(лосос|семг)|(лосос|семг).*филе/],
    broccoli: ['брокколи замороженная', /брокколи/],
    potato: ['картофель свежий', /^картофель /],
    lemon: ['лимон', /^лимон[ ы]/],
    oats: ['хлопья овсяные', /хлопья .*овсян|овсяные хлопья|геркулес/],
    banana: ['бананы', /^банан[ы ]/],
    nuts: ['грецкий орех очищенный', /грецк/],
    honey: ['мед цветочный', /^мед /],
    milk: ['молоко 2,5%', /^молоко .*2[.,]5/],
    pasta: ['макароны пенне', /пенне|перья/],
    cheese: ['сыр российский', /^сыр .*российск/],
    feta: ['сыр фета', /^сыр .*фета/],
    chickpeas: ['нут сухой', /^нут |горох нут/],
    bread: ['хлеб пшеничный', /хлеб .*пшенич|батон/],
    beef: ['фарш говяжий', /фарш .*говя/],
    rice: ['рис длиннозерный', /^рис .*длиннозерн/],
    carrot: ['морковь свежая', /^морковь /],
    peas: ['зеленый горошек замороженный', /горо[хш].*зам|зам.*горо[хш]/],
    apple: ['яблоки', /^яблок[ои] /],
    onion: ['лук репчатый', /^лук репч/],
    lentils: ['чечевица красная', /чечевица .*красн/],
    fish: ['филе минтая замороженное', /минта.*филе|филе .*минта/],
    mushroom: ['шампиньоны свежие', /^шампиньоны/],
    leg: ['голень куриная', /голень .*кур|голень .*цып/],
    beet: ['свекла', /^свекла /],
    cabbage: ['капуста белокочанная', /^капуста белокочан/],
    peanut: ['паста арахисовая', /арахисов.*паста|паста .*арахис/],
    beans: ['фасоль красная сухая', /^фасоль .*красн/],
    seeds: ['семечки очищенные', /семеч.*очищ|семена подсолнеч/],
  };
  function parsePack(id, value) {
    const m = String(value)
      .toLowerCase()
      .trim()
      .match(/^(\d+(?:[.,]\d+)?)\s*(г|кг|л|мл|шт|g|kg|l|ml|pcs)\.?$/);
    if (!m) return 0;
    const amount = Number(m[1].replace(',', '.')),
      unit = m[2];
    if (['шт', 'pcs'].includes(unit)) return id === 'egg' ? 50 * amount : 0;
    if ((foods[id].unit === 'мл') !== ['л', 'мл', 'ml', 'l'].includes(unit)) return 0;
    return amount * (['кг', 'л', 'kg', 'l'].includes(unit) ? 1000 : 1);
  }
  function matches(id, name) {
    const n = name.toLowerCase().replaceAll('ё', 'е');
    return (
      searches[id][1].test(n) &&
      !/слабосол|копчен|маринов|консерв|в масле|варен|солены|пресерв|крем|тушен|фри |в соусе|панир|вялен|сушен|чипсы|шоколад|свинин|мягкий|зерненый|детское|малина 5%|клубни[кч].*5%|смесь овощ|с беконом|плавлен|бедра|фарш курин|кондитерск|соев|нарезк|индейк|морская капуста|с сахаром|со вкусом|для жарки в|шашлык/.test(
        n,
      )
    );
  }
  function offers(id, items) {
    return items.flatMap((item) => {
      if (!matches(id, item.name) || !(item.stock > 0)) return [];
      const pack = parsePack(id, item.package);
      const price = item.priceType === 'card' ? item.priceRegular : item.price;
      if (!(pack > 0 && price > 0) || !/^https:\/\/lenta\.com\//.test(item.url)) return [];
      return [{ pack, price, name: item.name, url: item.url, stock: Math.floor(item.stock) }];
    });
  }
  async function search(city, id, storeId, signal) {
    const [latitude, longitude] = cities[city];
    const args = { query: searches[id][0], ...(storeId ? { storeId } : { latitude, longitude }) };
    const response = await fetch('https://mcp.lenta.com/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'storefront_products_search', arguments: args },
      }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const body = await response.json();
    const result = JSON.parse(body.result.content[0].text);
    if (!result.ok || !result.data?.storeId) throw Error('Нет подходящего магазина');
    return result.data;
  }
  return { search, offers, parsePack, matches, searches };
})();
if (typeof module !== 'undefined') module.exports = PriceAPI;
