import { normalize, expandQuery, wordSpans, hasWordAt, hasModelAt } from './normalize.js?v=32add6a5efbb';
import { buildTermTable, translateName, TERM_LANGS } from './translate.js?v=32add6a5efbb';

export const OTHER_MAKER = 'その他';

export const CATEGORY_IDS = ['cdigi', 'cfilm', 'dslr', 'ml', 'fslr', 'rf', 'mf', 'lens', 'other'];
const OTHER_CATEGORY = 'other';

export const PRICE_BANDS = [
  ['all', null, null],
  ['b1', null, 10000],
  ['b2', 10000, 30000],
  ['b3', 30000, 50000],
  ['b4', 50000, 100000],
  ['b5', 100000, 300000],
  ['b6', 300000, 1000000],
  ['b7', 1000000, null],
];

export const SORTS = ['new', 'priceAsc', 'priceDesc', 'rank', 'name'];

export const RANK_ORDER = ['N', 'S', 'A1', 'A2', 'B1', 'B2', 'C'];

export function taxFreePrice(price) {
  return Number.isInteger(price) && price > 0 ? price - Math.floor(price / 11) : null;
}

export function prepareItems(payload) {
  const fields = payload.fields;
  const at = (name) => fields.indexOf(name);
  const idx = {
    maker: at('maker'), name: at('name'), serial: at('serial'), price: at('price'), rank: at('rank'),
    category: at('category'), description: at('description'), accessories: at('accessories'), image: at('image'),
  };
  const text = (row, i) => (i >= 0 && typeof row[i] === 'string' ? row[i] : '');
  const terms = buildTermTable(payload.terms);
  return payload.items.map((row, order) => {
    const price = idx.price >= 0 && Number.isInteger(row[idx.price]) ? row[idx.price] : null;
    const item = {
      order,
      maker: text(row, idx.maker) || OTHER_MAKER,
      name: text(row, idx.name),
      serial: text(row, idx.serial),
      price,
      taxFree: taxFreePrice(price),
      rank: text(row, idx.rank),
      category: idx.category < 0 ? '' : (CATEGORY_IDS.includes(text(row, idx.category)) ? text(row, idx.category) : OTHER_CATEGORY),
      description: text(row, idx.description),
      accessories: text(row, idx.accessories),
      image: idx.image >= 0 ? text(row, idx.image) : null, // null：写真の項目がないデータ。''：写真がない商品
    };
    item.names = {};
    for (const lang of TERM_LANGS) {
      const translated = translateName(item.name, lang, terms);
      if (translated !== item.name) item.names[lang] = translated;
    }
    item.index = [item.maker, item.name, item.serial, ...new Set(Object.values(item.names))].map(normalize).join('\u0001');
    return item;
  });
}

function priceBand(id) {
  return PRICE_BANDS.find((b) => b[0] === id) ?? PRICE_BANDS[0];
}

function inBand(price, id) {
  if (id === 'all') return true;
  if (price == null) return false;
  const [, low, high] = priceBand(id);
  return (low == null || price > low) && (high == null || price <= high);
}

export function matchesFilters(it, state) {
  return inBand(it.price, state.price)
    && (state.ranks.size === 0 || state.ranks.has(it.rank))
    && (state.makers.size === 0 || state.makers.has(it.maker))
    && (state.categories.size === 0 || state.categories.has(it.category));
}

function matchesQuery(item, groups) {
  return groups.every((alts) => alts.some((a) => item.index.includes(a)));
}

export function pickFrom(selected, value, multi) {
  if (value == null) { selected.clear(); return; }
  if (multi) {
    if (!selected.delete(value)) selected.add(value);
    return;
  }
  const wasOnlyOne = selected.size === 1 && selected.has(value);
  selected.clear();
  if (!wasOnlyOne) selected.add(value);
}

export function runSearch(items, state, aliasTable, ranks = RANK_ORDER) {
  const groups = expandQuery(state.query, aliasTable);
  const hit = groups.length ? items.filter((it) => matchesQuery(it, groups)) : items;

  const okPrice = (it) => inBand(it.price, state.price);
  const okRank = (it) => state.ranks.size === 0 || state.ranks.has(it.rank);
  const okMaker = (it) => state.makers.size === 0 || state.makers.has(it.maker);
  const okCategory = (it) => state.categories.size === 0 || state.categories.has(it.category);
  const add = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

  const facets = { makers: new Map(), ranks: new Map(), prices: new Map(), categories: new Map() };
  const base = { makers: new Map(), ranks: new Map() };
  const results = [];
  for (const it of hit) {
    add(base.makers, it.maker);
    add(base.ranks, it.rank);
    const p = okPrice(it);
    const r = okRank(it);
    const m = okMaker(it);
    const c = okCategory(it);
    if (p && r && c) add(facets.makers, it.maker);
    if (p && m && c) add(facets.ranks, it.rank);
    if (r && m && c) {
      for (const [id] of PRICE_BANDS) if (inBand(it.price, id)) add(facets.prices, id);
    }
    if (p && r && m) add(facets.categories, it.category);
    if (p && r && m && c) results.push(it);
  }
  return { results: sortItems(results, state.sort, ranks), facets, base, groups };
}

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

export function sortItems(list, sort, ranks = RANK_ORDER) {
  const byNew = (a, b) => b.order - a.order;
  const out = [...list];
  switch (sort) {
    case 'rank': {
      const pos = (it) => { const i = ranks.indexOf(it.rank); return i === -1 ? null : i; };
      return out.sort((a, b) => nullLast(pos(a), pos(b), (x, y) => x - y) || byNew(a, b));
    }
    case 'priceAsc':
      return out.sort((a, b) => nullLast(a.price, b.price, (x, y) => x - y) || byNew(a, b));
    case 'priceDesc':
      return out.sort((a, b) => nullLast(a.price, b.price, (x, y) => y - x) || byNew(a, b));
    case 'name':
      return out.sort((a, b) => collator.compare(a.name, b.name) || byNew(a, b));
    default:
      return out.sort(byNew);
  }
}

function nullLast(a, b, cmp) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return cmp(a, b);
}

function modelOf(item, models) {
  if (item.modelRow !== undefined) return item.modelRow;
  item.nameSpans = wordSpans(item.name);
  let best = null;
  let bestLength = 0;
  for (const model of models) {
    for (const key of model.matchKeys) {
      if (key.length > bestLength && hasModelAt(item.nameSpans, key)) {
        best = model;
        bestLength = key.length;
      }
    }
  }
  item.modelRow = best;
  return best;
}

export function foreignNames(item, groups, models) {
  const typed = groups.map((g) => g[0]).filter((k) => k.length >= 2 && /[a-z]/.test(k) && !item.index.includes(k));
  if (!typed.length || !models?.length) return null;
  const model = modelOf(item, models);
  if (!model) return null;
  const hits = model.names.filter((n) => !hasWordAt(item.nameSpans, n.key, true) && typed.some((k) => hasWordAt(n.spans, k, false)));
  return hits.length ? hits.map((n) => n.display) : null;
}
