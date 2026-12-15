import { CONFIG } from './config.js?v=40bf30a46627';

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.requestTimeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'follow', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json || json.ok !== true) throw new Error('NOT_OK');
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function endpoint(action) {
  return `${CONFIG.apiUrl}?action=${action}`;
}

export async function fetchMeta() {
  if (!CONFIG.apiUrl) {
    const p = await getJson(CONFIG.mockUrl);
    return { version: p.version, updatedAt: p.updatedAt };
  }
  return getJson(endpoint('meta'));
}

export async function fetchData() {
  const payload = await getJson(CONFIG.apiUrl ? endpoint('data') : CONFIG.mockUrl);
  if (!isValidPayload(payload)) throw new Error('BAD_PAYLOAD');
  return payload;
}

export async function requestRefresh() {
  if (!CONFIG.apiUrl) return fetchMeta();
  return getJson(endpoint('refresh'));
}

const isStr = (v) => typeof v === 'string';
const isStrList = (v) => Array.isArray(v) && v.every(isStr);

export function isValidPayload(p) {
  if (!p || typeof p !== 'object' || !isStr(p.version) || !isStr(p.updatedAt)) return false;
  if (!isStrList(p.fields) || !p.fields.includes('name') || !Array.isArray(p.items)) return false;
  const width = p.fields.length;
  const priceAt = p.fields.indexOf('price');
  const goodRow = (row) => Array.isArray(row) && row.length === width &&
    row.every((v, i) => (i === priceAt ? v === null || Number.isFinite(v) : isStr(v)));
  if (!p.items.every(goodRow)) return false;
  if (p.ranks !== undefined && !isStrList(p.ranks)) return false;
  if (p.aliases !== undefined && !(Array.isArray(p.aliases) &&
    p.aliases.every((a) => Array.isArray(a) && a.length === 3 && isStr(a[0]) && isStr(a[1]) && isStrList(a[2])))) return false;
  if (p.terms !== undefined && !(Array.isArray(p.terms) && p.terms.every(isStrList))) return false;
  if (p.settings !== undefined && !isValidSettings(p.settings)) return false;
  return true;
}

function isValidSettings(s) {
  if (!s || typeof s !== 'object') return false;
  const { idleSeconds: idle, warnSeconds: warn, shopName } = s;
  return Number.isInteger(idle) && idle >= 30 && idle <= 3600 &&
    Number.isInteger(warn) && warn >= 0 && warn <= 60 && warn < idle &&
    (shopName === undefined || isStr(shopName));
}

export function loadCached() {
  try {
    const text = localStorage.getItem(CONFIG.storageKey);
    if (!text) return null;
    const payload = JSON.parse(text);
    return isValidPayload(payload) ? payload : null;
  } catch {
    return null;
  }
}

export function clearCached() {
  try {
    localStorage.removeItem(CONFIG.storageKey);
  } catch {
  }
}

export function saveCached(payload) {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(payload));
  } catch {
  }
}

export function touchCached(payload, updatedAt) {
  payload.updatedAt = updatedAt;
  saveCached(payload);
}
