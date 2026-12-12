// GAS の窓口との通信と、端末への保存。
import { CONFIG } from './config.js?v=249359a279e2';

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

/** 受け取ったデータの形を確かめる（壊れたデータで画面を壊さない） */
export function isValidPayload(p) {
  return Boolean(
    p && typeof p.version === 'string' && typeof p.updatedAt === 'string' &&
    Array.isArray(p.fields) && p.fields.includes('name') && Array.isArray(p.items) &&
    p.items.every((row) => Array.isArray(row) && row.length === p.fields.length),
  );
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

export function saveCached(payload) {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(payload));
  } catch {
    // 保存できなくても画面は動く（次に開いたときに取り直す）
  }
}

/** 最新の時刻だけを保存データに反映する（中身が同じで時刻だけ新しいとき） */
export function touchCached(payload, updatedAt) {
  payload.updatedAt = updatedAt;
  saveCached(payload);
}
