// 言語の切り替え。画面の言葉は data-i18n などの属性で指定する。
import { LANGS, LOCALES, STRINGS, RANK_TEXT } from './strings.js?v=249359a279e2';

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

/** 言葉を取り出す。{n} などは vars で置き換える */
export function t(key, vars = {}) {
  const table = STRINGS[current] ?? STRINGS.ja;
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

/** data-i18n（文字）、data-i18n-placeholder、data-i18n-label（aria-label）を訳す */
export function applyTranslations(root) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
}
