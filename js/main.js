import { CONFIG } from './config.js?v=ad43570712f2';
import { fetchMeta, fetchData, requestRefresh, loadCached, saveCached, touchCached, clearCached } from './api.js?v=ad43570712f2';
import { buildAliasTable, buildModelIndex } from './normalize.js?v=ad43570712f2';
import { prepareItems, pickFrom, runSearch, foreignNames, stockModels, suggestModels, SORTS } from './search.js?v=ad43570712f2';
import { setLang, getLang, t, formatDateTime, applyTranslations } from './i18n.js?v=ad43570712f2';
import { LANGS, WELCOME, STRINGS } from './strings.js?v=ad43570712f2';
import { attachSamples } from './samplephoto.js?v=ad43570712f2';
import { appendCards, cardItem } from './render.js?v=ad43570712f2';
import { openDetail, closeDetail } from './detail.js?v=ad43570712f2';
import { openQuiz, closeQuiz, quizBack } from './quizview.js?v=ad43570712f2';
import { createSuggest } from './suggestview.js?v=ad43570712f2';
import { findSimilar } from './similar.js?v=ad43570712f2';
import { renderFilters, renderCategoryBar, activeFilterCount } from './filters.js?v=ad43570712f2';
import { createIdleTimer } from './kiosk.js?v=ad43570712f2';
import { createListScroller } from './listscroll.js?v=ad43570712f2';
import { hydrateIcons } from './icons.js?v=ad43570712f2';

const KIOSK = new URLSearchParams(location.search).get('kiosk') === '1';
const PREFS_KEY = CONFIG.prefsKey;
const DEFAULT_SETTINGS = { idleSeconds: 1800, warnSeconds: 10, shopName: '' }; // 30分（12/12 変更）
const DEFAULT_RANKS = ['N', 'S', 'A1', 'A2', 'B1', 'B2', 'C'];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const els = {
  welcome: $('#welcome'),
  welcomeList: $('[data-welcome-list]'),
  app: $('#app'),
  home: $('#home'),
  homeForm: $('[data-home-form]'),
  homeQ: $('#home-q'),
  browseLabel: $('[data-browse-label]'),
  similar: $('[data-similar]'),
  detail: $('[data-detail]'),
  quiz: $('[data-quiz]'),
  q: $('#q'),
  form: $('[data-search-form]'),
  clear: $('[data-action="clear"]'),
  sort: $('[data-sort]'),
  results: $('[data-results]'),
  sentinel: $('[data-sentinel]'),
  count: $('[data-result-count]'),
  resultNote: $('.result-note'),
  empty: $('[data-empty]'),
  emptyTitle: $('[data-empty-title]'),
  loading: $('[data-loading]'),
  unavailable: $('[data-unavailable]'),
  status: $('[data-status]'),
  sheet: $('[data-filter-sheet]'),
  sheetShow: $('[data-show-results]'),
  langMenu: $('[data-lang-menu]'),
  idleWarning: $('[data-idle-warning]'),
  idleText: $('[data-idle-text]'),
  toast: $('[data-toast]'),
  refreshButtons: $$('[data-action="refresh"]'),
  filterRoots: $$('[data-filter-root]'),
  filterCount: $('[data-filter-count]'),
  categoryRow: $('[data-category-row]'),
  categoryBar: $('[data-category-bar]'),
  multiCategory: $('[data-action="multi-category"]'),
};

const emptyFilters = () => ({ query: '', pick: null, categories: new Set(), price: 'all', ranks: new Set(), makers: new Set(), multiMaker: false, multiCategory: false, sort: 'new' });
const state = { ...emptyFilters(), view: 'cards', showAllMakers: false };

let data = null;
let current = { results: [], facets: null };
const list = createListScroller({ main: $('.main'), sentinel: els.sentinel, onNearEnd: () => renderMore() });
let rendered = 0;
let suggests = []; // 検索欄の下の候補（探す画面・一覧の画面）
let lastCheck = 0;
let checking = null;


function setData(payload) {
  const items = prepareItems(payload);
  const models = buildModelIndex(payload.aliases);
  const inStock = stockModels(items, models);
  attachSamples(items); // stockModels が付けた機種を使う
  data = {
    payload,
    items,
    aliasTable: buildAliasTable(payload.aliases),
    models,
    stockModels: inStock,
    ranks: Array.isArray(payload.ranks) ? payload.ranks : DEFAULT_RANKS,
    hasCategory: payload.fields.includes('category'),
    stock: new Map(),
    settings: { ...DEFAULT_SETTINGS, ...(payload.settings ?? {}) },
  };
  data.stock.set('all', data.items.length);
  data.items.forEach((it) => data.stock.set(it.category, (data.stock.get(it.category) ?? 0) + 1));
  $$('[data-shop-name]').forEach((n) => { n.textContent = data.settings.shopName; n.hidden = !data.settings.shopName; });
  els.categoryRow.hidden = !data.hasCategory;
  els.loading.hidden = true;
  els.unavailable.hidden = true;
  updateDataTime();
  updateBrowseLabel();
  update({ keepScroll: true });
}

function updateBrowseLabel() {
  els.browseLabel.textContent = t('browseAll', { n: data ? data.items.length.toLocaleString() : '…' });
}

function updateDataTime() {
  const text = data ? t('dataTime', { t: formatDateTime(data.payload.updatedAt) }) : '';
  $$('[data-data-time]').forEach((n) => { n.textContent = text; });
}

function setStale(isStale) {
  els.status.hidden = !isStale;
  if (isStale && data) els.status.textContent = t('staleNote', { t: formatDateTime(data.payload.updatedAt) });
}

function checkForUpdate({ manual = false } = {}) {
  if (checking) return checking;
  lastCheck = Date.now();
  checking = (async () => {
    try {
      const meta = manual ? await requestRefresh() : await fetchMeta();
      let changed = false;
      if (!data || meta.version !== data.payload.version) {
        const payload = await fetchData();
        saveCached(payload);
        setData(payload);
        changed = true;
      } else if (meta.updatedAt !== data.payload.updatedAt) {
        touchCached(data.payload, meta.updatedAt);
        updateDataTime();
      }
      setStale(false);
      return changed ? 'changed' : 'same';
    } catch {
      els.loading.hidden = true;
      if (data) setStale(true);
      else els.unavailable.hidden = false;
      return 'failed';
    } finally {
      checking = null;
    }
  })();
  return checking;
}

const VIEWPORT_FREE = 'width=device-width, initial-scale=1, viewport-fit=cover';
const VIEWPORT_FIXED = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

function lockZoom() {
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const meta = document.querySelector('meta[name="viewport"]');
  if ((!standalone && !KIOSK) || !meta) return;
  meta.setAttribute('content', VIEWPORT_FIXED);
  const resetIfZoomed = () => {
    if ((window.visualViewport?.scale ?? 1) <= 1.01) return;
    meta.setAttribute('content', VIEWPORT_FREE);
    requestAnimationFrame(() => meta.setAttribute('content', VIEWPORT_FIXED));
  };
  window.visualViewport?.addEventListener('resize', resetIfZoomed);
  window.addEventListener('pageshow', resetIfZoomed);
}

let newAppWaiting = false;
let lastAppCheck = 0;

async function checkAppVersion() {
  if (CONFIG.appVersion === 'dev') return false;
  lastAppCheck = Date.now();
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const { version } = await res.json();
      newAppWaiting = typeof version === 'string' && version !== '' && version !== CONFIG.appVersion;
    }
  } catch {
  }
  return newAppWaiting;
}

function reloadForNewApp() {
  if (!newAppWaiting) return false;
  const key = `${CONFIG.storageKey}:reloaded`;
  try {
    const last = Number(sessionStorage.getItem(key)) || 0;
    if (Date.now() - last < 15 * 60 * 1000) return false;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

async function checkApp({ now = false } = {}) {
  if (!(await checkAppVersion())) return;
  if (now || (KIOSK && !els.welcome.hidden)) reloadForNewApp();
}


function update({ keepScroll = false } = {}) {
  if (!data) return;
  current = runSearch(data.items, state, data.aliasTable, data.ranks, data.stockModels);
  els.results.replaceChildren();
  rendered = 0;
  renderMore();
  if (!keepScroll) list.toTop();

  const n = current.results.length;
  els.count.textContent = t('count', { n: n.toLocaleString() });
  els.sheetShow.textContent = t('showResults', { n: n.toLocaleString() });
  els.empty.hidden = n > 0;
  els.resultNote.hidden = n === 0;
  if (n === 0) {
    els.emptyTitle.textContent = state.query.trim() ? t('noResultsQuery', { q: state.query.trim() }) : t('noResults');
  }
  renderSimilar(n === 0 && state.query.trim() ? findSimilar(data.items, state, data.aliasTable) : null);
  const active = activeFilterCount(state);
  els.filterCount.textContent = active ? String(active) : '';
  els.filterCount.hidden = !active;
  drawFilters();
}

function renderSimilar(similar) {
  const groups = [];
  if (similar?.byName.length) groups.push([t('similarName'), similar.byName]);
  if (similar?.bySpec.length) groups.push([t(similar.specKind === 'lens' ? 'similarLens' : 'similarSeries'), similar.bySpec]);
  els.similar.replaceChildren(...groups.map(([title, list]) => {
    const section = document.createElement('section');
    section.className = 'similar-group';
    const heading = document.createElement('h2');
    heading.className = 'similar-title';
    heading.textContent = title;
    const grid = document.createElement('div');
    grid.className = `results similar-results ${state.view === 'list' ? 'is-list' : 'is-cards'}`;
    appendCards(grid, list, 0, list.length);
    section.append(heading, grid);
    return section;
  }));
  els.similar.hidden = groups.length === 0;
}

function renderMore() {
  const next = Math.min(rendered + CONFIG.pageSize, current.results.length);
  if (next > rendered) {
    appendCards(els.results, current.results, rendered, next, (it) => foreignNames(it, current.groups, data.models));
    rendered = next;
  }
}

function drawFilters() {
  const ctx = {
    state,
    facets: current.facets,
    base: current.base,
    ranks: data.ranks,
    showAllMakers: state.showAllMakers,
    onPrice: (id) => { state.price = id; update(); },
    onRank: (r) => { toggle(state.ranks, r); update(); },
    onMaker: (m) => { pickFrom(state.makers, m, state.multiMaker); update(); },
    onToggleMulti: () => { state.multiMaker = !state.multiMaker; drawFilters(); },
    onToggleMakers: () => { state.showAllMakers = !state.showAllMakers; drawFilters(); },
  };
  els.filterRoots.forEach((root) => renderFilters(root, ctx));
  renderCategoryBar(els.categoryBar, {
    state,
    facets: current.facets,
    stock: data.stock,
    total: [...current.facets.categories.values()].reduce((a, b) => a + b, 0),
    onCategory: (id) => { pickFrom(state.categories, id, state.multiCategory); update(); },
  });
  els.categoryRow.classList.toggle('is-multi', state.multiCategory);
  els.multiCategory.setAttribute('aria-pressed', String(state.multiCategory));
}

function toggle(set, value) {
  if (set.has(value)) set.delete(value);
  else set.add(value);
}

function setView(view) {
  state.view = view === 'list' ? 'list' : 'cards';
  els.results.classList.toggle('is-list', state.view === 'list');
  els.results.classList.toggle('is-cards', state.view === 'cards');
  els.similar.querySelectorAll('.similar-results').forEach((g) => {
    g.classList.toggle('is-list', state.view === 'list');
    g.classList.toggle('is-cards', state.view === 'cards');
  });
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  savePrefs();
}

function buildSortOptions() {
  els.sort.replaceChildren(...SORTS.map((id) => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = t(`sort_${id}`);
    return opt;
  }));
  els.sort.value = state.sort;
}

function resetFilters() {
  Object.assign(state, emptyFilters());
  els.q.value = '';
  els.sort.value = state.sort;
  toggleClear();
  update();
}


function changeLang(lang) {
  setLang(lang);
  buildSortOptions();
  updateDataTime();
  updateBrowseLabel();
  setStale(!els.status.hidden);
  if (data) update({ keepScroll: true });
  savePrefs();
}

function savePrefs() {
  if (KIOSK) return;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: getLang(), view: state.view })); } catch { /* なくても動く */ }
}

function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') ?? {}; } catch { return {}; }
}

function openLangMenu(button) {
  const menu = els.langMenu;
  if (!menu.hidden) { closeLangMenu(); return; }
  menu.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.lang === getLang())));
  const rect = button.getBoundingClientRect();
  menu.style.top = `${Math.round(rect.bottom + 8)}px`;
  menu.style.right = `${Math.max(12, Math.round(window.innerWidth - rect.right))}px`;
  menu.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  menu.querySelector('[aria-checked="true"]')?.focus();
}

function closeLangMenu() {
  els.langMenu.hidden = true;
  $$('[data-action="lang"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}


let warnClosedAt = 0;
function showIdleWarning(show) {
  const w = els.idleWarning;
  if (show) {
    const host = [els.detail, els.quiz, els.sheet].find((d) => d.open) ?? document.body;
    if (w.parentElement !== host) host.append(w);
  } else if (!w.hidden) {
    warnClosedAt = Date.now();
  }
  w.hidden = !show;
}
window.addEventListener('click', (e) => {
  if (Date.now() - warnClosedAt < 600) { e.preventDefault(); e.stopPropagation(); }
}, true);

const idle = createIdleTimer({
  getSeconds: () => ({
    idle: data?.settings.idleSeconds ?? DEFAULT_SETTINGS.idleSeconds,
    warn: data?.settings.warnSeconds ?? DEFAULT_SETTINGS.warnSeconds,
  }),
  onWarn: (remain) => {
    if (remain != null) els.idleText.textContent = t('idleWarning', { s: remain });
    showIdleWarning(remain != null);
  },
  onTimeout: () => backToWelcome(),
});

function buildWelcome() {
  document.querySelectorAll('[data-welcome-title]').forEach((n) => { n.textContent = STRINGS[n.dataset.welcomeTitle].appTitle; });
  els.welcomeList.replaceChildren(...WELCOME.map((w) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'welcome-btn glass';
    b.lang = w.lang;
    b.dataset.lang = w.lang;
    const text = document.createElement('span');
    text.className = 'welcome-text';
    const greet = document.createElement('span');
    greet.className = 'welcome-greet';
    greet.textContent = w.greet;
    const tap = document.createElement('span');
    tap.className = 'welcome-tap';
    tap.textContent = w.tap;
    text.append(greet, tap);
    const name = document.createElement('span');
    name.className = 'welcome-lang';
    name.textContent = w.name;
    b.append(text, name);
    b.addEventListener('click', () => enterApp(w.lang));
    return b;
  }));
}

function enterApp(lang) {
  changeLang(lang);
  els.welcome.hidden = true;
  els.app.hidden = true;
  els.homeQ.value = '';
  els.home.classList.remove('is-raised');
  els.home.hidden = false;
  list.toTop();
  if (KIOSK) idle.start();
}

function showResults(query, pick = null) {
  suggests.forEach((s) => s.close());
  els.homeQ.blur();
  els.home.hidden = true;
  els.app.hidden = false;
  els.q.value = query;
  state.query = query;
  state.pick = pick;
  toggleClear();
  update();
}

function backToWelcome() {
  suggests.forEach((s) => s.close());
  if (els.sheet.open) els.sheet.close();
  closeDetail(els.detail);
  closeQuiz(els.quiz);
  closeLangMenu();
  document.activeElement?.blur?.();
  state.showAllMakers = false;
  setView('cards');
  resetFilters();
  els.app.hidden = true;
  els.home.hidden = true;
  els.homeQ.value = '';
  els.homeQ.blur();
  els.welcome.hidden = false;
  list.toTop();
  reloadForNewApp();
}


let toastTimer = null;
function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2600);
}

function toggleClear() {
  els.clear.hidden = els.q.value === '';
}

async function manualRefresh() {
  els.refreshButtons.forEach((b) => { b.disabled = true; b.classList.add('is-busy'); });
  const result = await checkForUpdate({ manual: true });
  if (await checkAppVersion() && reloadForNewApp()) return;
  els.refreshButtons.forEach((b) => { b.disabled = false; b.classList.remove('is-busy'); });
  toast(result === 'failed' ? t('refreshFailed') : result === 'changed' ? t('refreshed') : t('upToDate'));
}


function wire() {
  let composing = false;
  let timer = null;
  const find = (query) => (data ? suggestModels(data.items, { ...state, query }, data.aliasTable, data.stockModels) : []);
  const pickOnList = (query, pick) => { clearTimeout(timer); els.q.blur(); els.q.value = query; state.query = query; state.pick = pick; toggleClear(); update(); };
  const suggest = createSuggest({ input: els.q, find, onPick: pickOnList });
  const homeSuggest = createSuggest({ input: els.homeQ, find, onPick: showResults });
  suggests = [suggest, homeSuggest];
  els.homeQ.addEventListener('focus', () => { if (matchMedia('(any-pointer: coarse)').matches) els.home.classList.add('is-raised'); });

  const onQuery = () => {
    toggleClear();
    clearTimeout(timer);
    timer = setTimeout(() => { state.query = els.q.value.slice(0, 100); state.pick = null; update(); }, 150);
  };
  els.q.addEventListener('compositionstart', () => { composing = true; });
  els.q.addEventListener('compositionend', () => { composing = false; onQuery(); });
  els.q.addEventListener('input', (e) => { if (!composing && !e.isComposing) onQuery(); else toggleClear(); });
  els.form.addEventListener('submit', (e) => { e.preventDefault(); els.q.blur(); });
  els.homeForm.addEventListener('submit', (e) => { e.preventDefault(); showResults(els.homeQ.value.trim()); });
  $('[data-action="browse"]').addEventListener('click', () => showResults(''));
  $('[data-action="quiz"]').addEventListener('click', () => { if (data) openQuiz(els.quiz, () => data.items); });
  els.quiz.querySelector('[data-quiz-back]').addEventListener('click', quizBack);
  els.quiz.querySelector('[data-quiz-close]').addEventListener('click', () => closeQuiz(els.quiz));
  els.quiz.addEventListener('click', (e) => { if (e.target === els.quiz) closeQuiz(els.quiz); });
  $$('[data-action="to-welcome"]').forEach((b) => b.addEventListener('click', backToWelcome));
  els.clear.addEventListener('click', () => { els.q.value = ''; onQuery(); suggest.close(); els.q.focus(); });

  els.sort.addEventListener('change', () => { state.sort = SORTS.includes(els.sort.value) ? els.sort.value : 'new'; update(); });
  $$('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $$('[data-action="reset"]').forEach((b) => b.addEventListener('click', resetFilters));
  els.refreshButtons.forEach((b) => b.addEventListener('click', manualRefresh));
  els.multiCategory.addEventListener('click', () => { state.multiCategory = !state.multiCategory; if (data) drawFilters(); });
  $$('[data-action="open-filters"]').forEach((b) => b.addEventListener('click', () => els.sheet.showModal()));
  $$('[data-action="close-filters"]').forEach((b) => b.addEventListener('click', () => els.sheet.close()));
  els.sheet.addEventListener('click', (e) => { if (e.target === els.sheet) els.sheet.close(); });

  const openFromCard = (e) => {
    const card = e.target.closest?.('.card.is-tappable');
    const item = card && cardItem.get(card);
    if (!item || !data) return;
    e.preventDefault();
    openDetail(els.detail, item, { items: data.items, foreignFor: (it) => foreignNames(it, current.groups ?? [], data.models) });
  };
  for (const box of [els.results, els.similar, els.detail, els.quiz]) {
    box.addEventListener('click', openFromCard);
    box.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.card.is-tappable')) openFromCard(e);
    });
  }
  els.detail.querySelector('[data-detail-close]').addEventListener('click', () => closeDetail(els.detail));
  els.detail.addEventListener('click', (e) => { if (e.target === els.detail) closeDetail(els.detail); });

  $$('[data-action="lang"]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openLangMenu(b); }));
  els.langMenu.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { closeLangMenu(); changeLang(b.dataset.lang); }));
  document.addEventListener('click', (e) => { if (!els.langMenu.hidden && !els.langMenu.contains(e.target)) closeLangMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLangMenu(); });

  const root = document.documentElement;
  root.dataset.input = 'pointer';
  document.addEventListener('pointerdown', () => { root.dataset.input = 'pointer'; }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') root.dataset.input = 'keyboard'; }, true);

  setInterval(() => { checkForUpdate(); checkApp(); }, CONFIG.recheckMinutes * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - lastCheck > CONFIG.recheckMinutes * 60 * 1000) checkForUpdate();
    if (newAppWaiting) reloadForNewApp();
    else if (Date.now() - lastAppCheck > 60 * 1000) checkApp({ now: true });
  });
}

function addManifest() {
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = KIOSK ? 'manifest-kiosk.webmanifest' : 'manifest.webmanifest';
  document.head.append(link);
  if (!KIOSK) {
    document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', 'img/staff-touch-icon.png');
    document.querySelector('link[rel="icon"]')?.setAttribute('href', 'img/staff-icon.svg');
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', '在庫検索 店員');
  }
}

function buildLangMenu() {
  els.langMenu.replaceChildren(...LANGS.map((lang) => {
    const w = WELCOME.find((x) => x.lang === lang);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lang-option';
    b.setAttribute('role', 'menuitemradio');
    b.dataset.lang = lang;
    b.lang = lang;
    b.textContent = w.name;
    return b;
  }));
}

function start() {
  lockZoom();
  addManifest();
  hydrateIcons();
  buildWelcome();
  buildLangMenu();
  wire();

  const prefs = KIOSK ? {} : loadPrefs();
  setLang(prefs.lang ?? 'ja');
  applyTranslations(document);
  buildSortOptions();
  setView(prefs.view ?? 'cards');

  const cached = loadCached();
  let shown = false;
  if (cached) {
    try {
      setData(cached);
      shown = true;
    } catch {
      clearCached();
    }
  }
  if (!shown) els.loading.hidden = false;

  if (KIOSK) {
    document.documentElement.classList.add('is-kiosk');
    document.addEventListener('contextmenu', (e) => {
      if (!(e.target instanceof Element && e.target.closest('input, textarea'))) e.preventDefault();
    });
    $('.topbar-home').hidden = false;
    els.welcome.hidden = false;
  } else {
    els.app.hidden = false;
  }
  checkForUpdate();
  checkApp({ now: true });
}

if (window.top === window.self) start();
