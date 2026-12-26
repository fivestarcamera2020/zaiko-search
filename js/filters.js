import { t, rankText } from './i18n.js?v=314958d4a873';
import { PRICE_BANDS, OTHER_MAKER, CATEGORY_IDS } from './search.js?v=314958d4a873';
import { icon } from './icons.js?v=314958d4a873';
import { rankBadge } from './rankbadge.js?v=314958d4a873';

export const MAKER_PREVIEW = 6;
export const FILTER_ORDER = ['price', 'rank', 'maker'];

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
  if (badge) main.append(rankBadge(badge));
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

function headWith(wrap, button) {
  const head = el('div', 'filter-head');
  wrap.prepend(head);
  head.append(wrap.querySelector('.filter-title'), button);
}

export function renderFilters(root, ctx) {
  const { state, facets, base } = ctx;
  const frag = document.createDocumentFragment();
  const hitCount = [...base.makers.values()].reduce((a, b) => a + b, 0);
  const holdCountWidth = (list, max) => list.style.setProperty('--count-w', `${String(max).length}ch`);

  const price = section('priceTitle', 'radiogroup');
  price.wrap.classList.add('is-price');
  holdCountWidth(price.list, hitCount);
  const labels = t('prices');
  PRICE_BANDS.forEach(([id], i) => {
    price.list.append(row({
      role: 'radio', checked: state.price === id, label: labels[i], count: facets.prices.get(id) ?? 0,
      onClick: () => ctx.onPrice(id),
    }));
  });

  const rank = section('rankTitle', 'group');
  rank.wrap.classList.add('is-rank');
  const guideButton = el('button', 'multi-toggle', t('rankGuideOpen'));
  guideButton.type = 'button';
  guideButton.addEventListener('click', ctx.onRankGuide);
  headWith(rank.wrap, guideButton);
  holdCountWidth(rank.list, Math.max(0, ...base.ranks.values()));
  [...ctx.ranks, ''].forEach((r) => {
    const count = facets.ranks.get(r) ?? 0;
    const checked = state.ranks.has(r);
    if (!base.ranks.has(r) && !checked) return;
    rank.list.append(row({
      role: 'checkbox', checked, badge: r || null, label: r ? rankText(r) : t('rankNone'), count,
      onClick: () => ctx.onRank(r),
    }));
  });

  const multi = state.multiMaker;
  const single = !multi && state.makers.size <= 1;
  const maker = section('makerTitle', single ? 'radiogroup' : 'group');
  maker.wrap.classList.add('is-maker');
  const makerRole = single ? 'radio' : 'checkbox';
  maker.list.classList.toggle('is-multi', multi);
  holdCountWidth(maker.list, hitCount);
  const multiButton = el('button', 'multi-toggle', t('multiSelect'));
  multiButton.type = 'button';
  multiButton.setAttribute('aria-pressed', String(multi));
  multiButton.addEventListener('click', ctx.onToggleMulti);
  headWith(maker.wrap, multiButton);
  const names = [...new Set([...base.makers.keys(), ...state.makers])]
    .sort((a, b) => {
      if (a === OTHER_MAKER) return 1;
      if (b === OTHER_MAKER) return -1;
      return (base.makers.get(b) ?? 0) - (base.makers.get(a) ?? 0) || a.localeCompare(b);
    });
  const visible = ctx.showAllMakers ? names : names.filter((n, i) => i < MAKER_PREVIEW || state.makers.has(n));
  if (names.length) {
    maker.list.append(row({
      role: makerRole, checked: state.makers.size === 0, label: t('categoryAll'),
      count: [...facets.makers.values()].reduce((a, b) => a + b, 0), onClick: () => ctx.onMaker(null),
    }));
  }
  visible.forEach((name) => {
    maker.list.append(row({
      role: makerRole, checked: state.makers.has(name), label: name === OTHER_MAKER ? t('makerOther') : name,
      count: facets.makers.get(name) ?? 0, onClick: () => ctx.onMaker(name),
    }));
  });
  if (names.length > MAKER_PREVIEW) {
    const more = el('button', 'filter-more', ctx.showAllMakers ? t('showLess') : t('showAll', { n: names.length }));
    more.type = 'button';
    more.addEventListener('click', ctx.onToggleMakers);
    maker.wrap.append(more);
  }

  for (const g of [maker, rank]) g.wrap.hidden = g.list.children.length === 0;
  const sections = { price, rank, maker };
  frag.append(...FILTER_ORDER.map((id) => sections[id].wrap));

  root.replaceChildren(frag);
}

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
    const number = el('span', 'chip-count', count.toLocaleString());
    const widest = (ctx.stock.get(id) ?? 0).toLocaleString();
    const commas = widest.split(',').length - 1;
    number.style.minWidth = `${widest.length - commas * 0.5}ch`; // 「,」は数字の半分の幅
    button.append(el('span', 'chip-label', label), number);
    button.addEventListener('click', onClick);
    return button;
  };
  const frag = document.createDocumentFragment();
  frag.append(chip('all', t('categoryAll'), ctx.total, state.categories.size === 0, () => ctx.onCategory(null)));
  CATEGORY_IDS.forEach((id) => {
    frag.append(chip(id, names[id], facets.categories.get(id) ?? 0, state.categories.has(id), () => ctx.onCategory(id)));
  });
  root.replaceChildren(frag);
  if (focused) root.querySelector(`[data-category="${focused}"]`)?.focus();
}

export function activeFilterCount(state) {
  return (state.price !== 'all' ? 1 : 0) + state.ranks.size + state.makers.size;
}
