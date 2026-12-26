import { LANGS, LOCALES, STRINGS, RANK_TEXT } from './strings.js?v=314958d4a873';

let current = 'ja';

export function getLang() {
  return current;
}

export function setLang(lang) {
  current = LANGS.includes(lang) ? lang : 'ja';
  document.documentElement.lang = current;
  applyTranslations(document);
  document.title = t('appTitle');
}

export function t(key, vars = {}) {
  return tIn(current, key, vars);
}

export function tIn(lang, key, vars = {}) {
  const table = STRINGS[lang] ?? STRINGS.ja;
  const value = table[key] ?? STRINGS.ja[key] ?? key;
  if (typeof value !== 'string') return value;
  return value.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : ''));
}

export function rankText(rank) {
  return (RANK_TEXT[current] ?? RANK_TEXT.ja)[rank] ?? '';
}

export function formatYen(n) {
  return n.toLocaleString('ja-JP');
}

export function formatDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(LOCALES[current], {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tokyo',
  }).format(d);
}

export function applyTranslations(root) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
}
