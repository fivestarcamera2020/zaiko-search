import { normalize, expandQuery, nameStartsWith, wordSpans, hasWordAt, hasModelAt } from './normalize.js?v=ad43570712f2';
import { modelNameOf, nameForms, matchRank, isVariantOf } from './modelname.js?v=ad43570712f2';
import { buildTermTable, translateName, TERM_LANGS } from './translate.js?v=ad43570712f2';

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
  return groups.every((alts) => alts.some((a) => (typeof a === 'string' ? item.index.includes(a) : item.models.includes(a))));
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

export function runSearch(items, state, aliasTable, ranks = RANK_ORDER, stock = null) {
  const groups = expandQuery(state.query, aliasTable, stock);
  const hit = pickedItems(items, state, aliasTable, stock) ?? (groups.length ? typedItems(items, state.query, groups, aliasTable, stock) : items);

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

function modelsOf(item, models) {
  if (item.models) return item.models;
  item.nameSpans = wordSpans(item.name);
  const found = [];
  for (const model of models) {
    const keys = model.matchKeys.filter((key) => hasModelAt(item.nameSpans, key));
    if (keys.length) found.push([keys.reduce((a, b) => (b.length > a.length ? b : a)), model]);
  }
  found.sort((a, b) => b[0].length - a[0].length);
  item.models = found.filter(([key], i) => !found.slice(0, i).some(([longer]) => longer.includes(key))).map(([, model]) => model);
  return item.models;
}

export function stockModels(items, models) {
  const inStock = new Set(items.flatMap((it) => modelsOf(it, models)));
  const rows = models.filter((m) => inStock.has(m));
  const entries = rows.map((model) => ({
    id: `row:${model.names.map((n) => n.key).join('|')}`,
    names: model.names.map((n, i) => ({ ...n, forms: nameForms(n.display), foreign: i > 0 })),
    makerKeys: new Set(),
  }));
  const entryOfRow = new Map(rows.map((m, i) => [m, entries[i]]));
  const derived = new Map();
  const makerKeys = new Set(items.map((it) => normalize(it.maker)));
  for (const it of items) {
    if (it.models.length || it.category === OTHER_CATEGORY) {
      it.entries = it.models.map((m) => entryOfRow.get(m));
      it.entries.forEach((e) => e.makerKeys.add(normalize(it.maker)));
      continue;
    }
    const found = modelNameOf(it.name, makerKeys, it.category === 'lens');
    it.entries = [];
    if (!found) continue;
    const makerKey = normalize(it.maker);
    const id = `name:${makerKey}|${found.key}`;
    if (!derived.has(id)) derived.set(id, { id, makerKeys: new Set([makerKey]), maker: it.maker, spellings: new Map(), codes: new Set() });
    const entry = derived.get(id);
    entry.spellings.set(found.display, (entry.spellings.get(found.display) ?? 0) + 1);
    found.codes.forEach((c) => entry.codes.add(c));
    it.entries.push(entry);
  }
  for (const entry of derived.values()) {
    const display = [...entry.spellings].sort((a, b) => b[1] - a[1])[0][0];
    const forms = [...entry.spellings.keys(), ...entry.codes].flatMap(nameForms);
    entry.names = [{ display, key: normalize(display), forms, foreign: false }];
    entries.push(entry);
  }
  const byId = new Map(entries.map((e) => [e.id, e]));
  return {
    models,
    entries,
    has: (model) => inStock.has(model),
    entry: (id) => byId.get(id) ?? null,
    startingWith(key) {
      const found = rows.filter((m) => m.names.slice(1).some((n) => nameStartsWith(n, key)));
      const isOther = (it) => hasWordAt(it.nameSpans, key, true) && !it.models.some((m) => found.includes(m));
      return found.length && /\d/.test(key) && items.some(isOther) ? [] : found;
    },
    continuing: (key) => rows.filter((m) => m.names.slice(1).some((n) => n.key.length > key.length && n.key.startsWith(key) && n.spans.ends.has(key.length))),
  };
}

const splitWords = (query) => query.trim().split(/\s+/).filter((w) => normalize(w));

function pickedItems(items, { query, pick }, aliasTable, stock) {
  const entry = pick && pick.query === query ? stock?.entry(pick.id) : null;
  if (!entry) return null;
  const groups = expandQuery(pick.before, aliasTable, stock);
  return items.filter((it) => it.entries.includes(entry) && matchesQuery(it, groups));
}

function typedItems(items, query, groups, aliasTable, stock) {
  const words = stock ? splitWords(query) : [];
  for (let i = 0; i < words.length; i++) {
    const key = normalize(words.slice(i).join(' '));
    const found = new Set(stock.entries.filter((e) => e.names.some((n) => isVariantOf(n.forms, key))));
    if (!found.size) continue;
    const before = expandQuery(words.slice(0, i).join(' '), aliasTable, stock);
    return items.filter((it) => matchesQuery(it, groups) || (it.entries.some((e) => found.has(e)) && matchesQuery(it, before)));
  }
  return items.filter((it) => matchesQuery(it, groups));
}

function foreignRank(name, key, isSeries) {
  const rank = matchRank(name.forms, key);
  if (nameStartsWith(name, key) || (isSeries && (name.key.startsWith(key) || name.short.startsWith(key)))) return rank >= 0 ? rank : 4;
  return rank >= 3 && /[a-z]/.test(key) ? rank : -1;
}

export function suggestModels(items, state, aliasTable, stock, limit = Infinity) {
  const words = splitWords(state.query);
  const pool = items.filter((it) => it.entries.length && matchesFilters(it, state));
  for (let i = 0; i < words.length; i++) {
    const before = words.slice(0, i).join(' ');
    const key = normalize(words.slice(i).join(' '));
    const isSeries = aliasTable.exact.has(key); // シリーズ名（IXUS・Rebel）なら、1語だけでも出す
    const maker = normalize(before);
    const makerNames = new Set([maker, ...(aliasTable.exact.get(maker) ?? [])]); // 前に打ったメーカー名（ライカ → leica）
    const found = [];
    for (const entry of stock.entries) {
      let best = null;
      for (const name of entry.names) {
        const rank = name.foreign ? foreignRank(name, key, isSeries) : matchRank(name.forms, key);
        if (rank >= 0 && (!best || rank < best.rank)) best = { entry, name, rank };
      }
      if (key.length === 1 && [...entry.makerKeys].some((m) => makerNames.has(m))) {
        const rank = matchRank(entry.names[0].forms, key, 1);
        if (rank >= 0 && rank <= 2) best = { entry, name: entry.names[0], rank };
      }
      if (best) found.push(best);
    }
    if (!found.length) continue;
    const groups = expandQuery(before, aliasTable, stock);
    const counts = new Map();
    for (const it of pool) if (matchesQuery(it, groups)) for (const e of it.entries) counts.set(e, (counts.get(e) ?? 0) + 1);
    return found
      .filter((f) => counts.has(f.entry))
      .sort((a, b) => a.rank - b.rank || collator.compare(a.name.key, b.name.key))
      .slice(0, limit)
      .map(({ entry, name }) => {
        const query = [...words.slice(0, i).filter((w) => !name.key.includes(normalize(w))), name.display].join(' ');
        return {
          query,
          name: name.display,
          local: entry.maker ?? (name.foreign ? entry.names[0] : entry.names[1]).display,
          count: counts.get(entry),
          pick: { id: entry.id, query, before },
        };
      });
  }
  return [];
}

export function foreignNames(item, groups, models) {
  const typed = groups.map((g) => g[0]).filter((k) => k.length >= 2 && /[a-z]/.test(k) && !item.index.includes(k));
  if (!typed.length || !models?.length) return null;
  for (const model of modelsOf(item, models)) {
    const hits = model.names.filter((n) => !hasWordAt(item.nameSpans, n.key, true) && typed.some((k) => hasWordAt(n.spans, k, false)));
    if (hits.length) return hits.map((n) => n.display);
  }
  return null;
}
