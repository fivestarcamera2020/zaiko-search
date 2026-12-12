// 絞り込み欄（価格帯・コンディション・メーカー）。iPadOS の設定画面のような、チェックの付く行で並べる。
import { t, rankText } from './i18n.js?v=475314e53c43';
import { PRICE_BANDS, OTHER_MAKER, CATEGORY_IDS } from './search.js?v=475314e53c43';
import { icon } from './icons.js?v=475314e53c43';

const MAKER_PREVIEW = 12;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function row({ role, checked, label, count, badge, onClick }) {
  const button = el('button', 'filter-row');
  button.type = 'button';
  button.setAttribute('role', role);
  button.setAttribute('aria-checked', String(checked));
  if (count === 0 && !checked) button.classList.add('is-empty');
  const main = el('span', 'filter-row-main');
  if (badge) main.append(el('span', 'rank-badge', badge));
  main.append(el('span', 'filter-row-label', label));
  button.append(main, el('span', 'filter-row-count', String(count ?? 0)), icon('check', 'icon filter-check'));
  button.addEventListener('click', onClick);
  return button;
}

function section(titleKey, role) {
  const wrap = el('section', 'filter-section');
  const id = `f-${titleKey}-${Math.random().toString(36).slice(2, 7)}`;
  const title = el('h2', 'filter-title', t(titleKey));
  title.id = id;
  const list = el('div', 'filter-list');
  list.setAttribute('role', role);
  list.setAttribute('aria-labelledby', id);
  wrap.append(title, list);
  return { wrap, list };
}

/**
 * 絞り込み欄を描き直す。
 * ctx: { state, facets, ranks, onPrice(id), onRank(rank), onMaker(name), onToggleMakers() }
 */
export function renderFilters(root, ctx) {
  const { state, facets } = ctx;
  const frag = document.createDocumentFragment();

  // 価格帯（1つだけ選ぶ）
  const price = section('priceTitle', 'radiogroup');
  const labels = t('prices');
  PRICE_BANDS.forEach(([id], i) => {
    price.list.append(row({
      role: 'radio', checked: state.price === id, label: labels[i], count: facets.prices.get(id) ?? 0,
      onClick: () => ctx.onPrice(id),
    }));
  });

  // コンディション（いくつでも選べる）
  const rank = section('rankTitle', 'group');
  [...ctx.ranks, ''].forEach((r) => {
    const count = facets.ranks.get(r) ?? 0;
    const checked = state.ranks.has(r);
    if (!count && !checked) return;
    rank.list.append(row({
      role: 'checkbox', checked, badge: r || null, label: r ? rankText(r) : t('rankNone'), count,
      onClick: () => ctx.onRank(r),
    }));
  });

  // メーカー（件数の多い順。最初は12件だけ）
  const maker = section('makerTitle', 'group');
  const names = [...new Set([...facets.makers.keys(), ...state.makers])]
    .sort((a, b) => {
      if (a === OTHER_MAKER) return 1;
      if (b === OTHER_MAKER) return -1;
      return (facets.makers.get(b) ?? 0) - (facets.makers.get(a) ?? 0) || a.localeCompare(b);
    });
  const visible = ctx.showAllMakers ? names : names.filter((n, i) => i < MAKER_PREVIEW || state.makers.has(n));
  visible.forEach((name) => {
    maker.list.append(row({
      role: 'checkbox', checked: state.makers.has(name), label: name === OTHER_MAKER ? t('makerOther') : name,
      count: facets.makers.get(name) ?? 0, onClick: () => ctx.onMaker(name),
    }));
  });
  if (names.length > MAKER_PREVIEW) {
    const more = el('button', 'filter-more', ctx.showAllMakers ? t('showLess') : t('showAll', { n: names.length }));
    more.type = 'button';
    more.addEventListener('click', ctx.onToggleMakers);
    maker.wrap.append(more);
  }

  // 並び：メーカー → 価格 → コンディション（メーカーで探すお客様が多いので一番上）
  // 1件も出ないときなど、選べるものが1つもない見出しは出さない
  for (const g of [maker, rank]) g.wrap.hidden = g.list.children.length === 0;
  frag.append(maker.wrap, price.wrap, rank.wrap);

  root.replaceChildren(frag);
}

/**
 * 種類のボタンの列（検索欄の下）。いくつでも選べる。「すべて」で選んだものを外す。
 * ctx: { state, facets, total, onAll(), onCategory(id) }
 */
export function renderCategoryBar(root, ctx) {
  const { state, facets } = ctx;
  const focused = root.contains(document.activeElement) ? document.activeElement.dataset.category : null;
  const names = t('categories');
  const chip = (id, label, count, pressed, onClick) => {
    const button = el('button', 'chip');
    button.type = 'button';
    button.dataset.category = id;
    button.setAttribute('aria-pressed', String(pressed));
    if (count === 0 && !pressed) button.classList.add('is-empty');
    button.append(el('span', 'chip-label', label), el('span', 'chip-count', count.toLocaleString()));
    button.addEventListener('click', onClick);
    return button;
  };
  const frag = document.createDocumentFragment();
  frag.append(chip('all', t('categoryAll'), ctx.total, state.categories.size === 0, ctx.onAll));
  CATEGORY_IDS.forEach((id) => {
    frag.append(chip(id, names[id], facets.categories.get(id) ?? 0, state.categories.has(id), () => ctx.onCategory(id)));
  });
  root.replaceChildren(frag);
  if (focused) root.querySelector(`[data-category="${focused}"]`)?.focus();
}

// 「絞り込み」ボタンの数字。種類は画面に出ているので数えない。
export function activeFilterCount(state) {
  return (state.price !== 'all' ? 1 : 0) + state.ranks.size + state.makers.size;
}
