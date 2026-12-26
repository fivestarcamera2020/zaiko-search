const MAX_LENGTH = 120;

const compact = (s) => (s ?? '').replace(/\s+/g, '');
const key = (s) => compact(s).toUpperCase();

export function itemLink(item, pageUrl) {
  const number = compact(item.serial);
  if (!number || number.length > MAX_LENGTH) return '';
  const url = new URL('.', pageUrl); // ?kiosk=1 や # は付かない
  return `${url.href}#i=${encodeURIComponent(number)}`;
}

export function readItemLink(hash) {
  const m = /^#i=(.+)$/.exec(hash);
  if (!m) return '';
  try {
    const number = decodeURIComponent(m[1]);
    return number.length <= MAX_LENGTH && !/[\u0000-\u001f\u007f]/.test(number) ? compact(number) : '';
  } catch {
    return '';
  }
}

export function matchItems(items, number) {
  const want = key(number);
  return want ? items.filter((it) => key(it.serial) === want) : [];
}

export const sameLook = (it) => [it.name, it.price, it.rank].join('\n');

export function isPlainNumber(number) {
  return /^[0-9A-Za-z/.*-]+$/.test(number) && !number.includes('//');
}

export function itemPageState({ number, items, check }) {
  const matches = items ? [...new Map(matchItems(items, number).map((it) => [sameLook(it), it])).values()] : [];
  if (matches.length) return { kind: matches.length > 1 ? 'many' : 'one', matches, stale: check === 'failed' };
  const kind = { ok: 'gone', failed: 'offline' }[check] ?? 'loading';
  return { kind, matches, stale: false };
}
