import { expandQuery, normalize } from './normalize.js?v=a70525748166';
import { matchesFilters } from './search.js?v=a70525748166';

const LIMIT = 8;
const COMMON_SHARE = 0.02;
const SPEC_WORD_RE = /^(\d+mm|f\d{1,3}|1:\d{1,3})$/;

const SPLIT_RE = /[\s/／+＋,、()（）[\]［］【】「」『』]+/;
const SCRIPT_BOUNDARY_RE = /(?<=[A-Za-z0-9])(?=[^\x00-\x7f])|(?<=[^\x00-\x7f])(?=[A-Za-z0-9])/g;

const ZOOM_RE = /(\d{1,4}(?:\.\d)?)\s*[-~〜–]\s*(\d{1,4}(?:\.\d)?)\s*mm/i;
const PRIME_RE = /(\d{1,4}(?:\.\d)?)\s*mm/i;
const APERTURE_RE = /(?:(?:^|[^a-z])f\s*\/?\s*|1\s*:\s*)(\d{1,2}(?:\.\d{1,2})?)/i;

const MODEL_A_RE = /^([a-z]+)(\d+)([a-z]*)$/;
const MODEL_B_RE = /^(\d+)([a-z]+)$/;

export function findSimilar(items, state, aliasTable) {
  const query = String(state.query ?? '').trim();
  const empty = { byName: [], bySpec: [], specKind: null };
  if (!query) return empty;
  const pool = items.filter((it) => matchesFilters(it, state));
  if (!pool.length) return empty;

  const groups = expandQuery(query, aliasTable);
  const makerKeys = new Map(items.map((it) => [normalize(it.maker), it.maker]));
  const isMaker = (alts) => alts.some((a) => makerKeys.has(a));
  const makerGroups = groups.filter(isMaker);
  const otherGroups = groups.filter((g) => !isMaker(g));
  const makers = new Set();
  for (const alts of groups) {
    for (const a of alts) {
      for (const [key, name] of makerKeys) if (key.length >= 3 && a.startsWith(key)) makers.add(name);
    }
  }
  const sameMaker = (it) => makers.size === 0 || makers.has(it.maker);

  const lens = parseLens(query);
  const nameGroups = (otherGroups.length ? otherGroups : groups).filter((alts) => !(lens && SPEC_WORD_RE.test(alts[0])));
  const common = Math.max(20, items.length * COMMON_SHARE);
  const df = nameGroups.map((alts) => items.filter((it) => alts.some((a) => it.index.includes(a))).length);
  const byName = nameMatches(pool.filter(sameMaker), nameGroups, df.map((n) => n > common));
  const seen = new Set(byName);

  let bySpec = [];
  let specKind = null;
  if (lens) {
    bySpec = lensMatches(pool.filter(sameMaker), lens, otherGroups).filter((it) => !seen.has(it));
    specKind = 'lens';
  } else {
    const models = tokensOf(query).map(parseModel).filter(Boolean);
    if (models.length) {
      const near = seriesMatches(pool.filter(sameMaker), models);
      bySpec = near.filter((it) => it.maker === near[0]?.maker && !seen.has(it));
      specKind = 'series';
    }
  }
  return { byName, bySpec: bySpec.slice(0, LIMIT), specKind: bySpec.length ? specKind : null };
}


function nameMatches(pool, groups, isCommon) {
  if (!groups.length) return [];
  const scored = [];
  for (const it of pool) {
    let total = 0;
    let strong = false;
    groups.forEach((alts, g) => {
      let s = groupScore(it, alts);
      if (s === 1 && isCommon[g]) s = 0.5;
      total += s;
      if (s >= 0.6) strong = true;
    });
    const score = total / groups.length;
    if (strong && score >= 0.5) scored.push([score, it]);
  }
  return scored
    .sort((a, b) => b[0] - a[0] || b[1].order - a[1].order)
    .slice(0, LIMIT)
    .map(([, it]) => it);
}

function groupScore(item, alts) {
  let best = 0;
  for (const a of alts) {
    if (item.index.includes(a)) return 1;
    if (a.length < 4 || a.length > 24) continue;
    const max = a.length >= 7 ? 2 : 1;
    const hasLetter = /[^\d]/.test(a);
    const d = /\d/.test(a)
      ? Math.min(max + 1, ...wordRuns(item).filter((w) => !hasLetter || /[^\d]/.test(w)).map((w) => editDistance(a, w, max)))
      : substringDistance(a, nameText(item), max);
    const s = d > max ? 0 : d === 1 ? 0.75 : 0.6;
    if (s > best) best = s;
  }
  return best;
}

function wordRuns(item) {
  if (item.wordRuns === undefined) {
    const w = wordsOf(item);
    const runs = new Set(w);
    for (let i = 0; i < w.length; i++) {
      if (i + 1 < w.length) runs.add(w[i] + w[i + 1]);
      if (i + 2 < w.length) runs.add(w[i] + w[i + 1] + w[i + 2]);
    }
    item.wordRuns = [...runs];
  }
  return item.wordRuns.length ? item.wordRuns : [''];
}

export function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = new Uint16Array(b.length + 1);
  let cur = new Uint16Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const sub = prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1);
      cur[j] = Math.min(sub, prev[j] + 1, cur[j - 1] + 1);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length] > max ? max + 1 : prev[b.length];
}

function nameText(item) {
  if (item.nameText === undefined) {
    item.nameText = [item.maker, item.name, item.names?.en ?? ''].map(normalize).join('\u0001');
  }
  return item.nameText;
}

export function substringDistance(a, text, max) {
  const n = a.length;
  let prev = new Uint16Array(n + 1);
  let cur = new Uint16Array(n + 1);
  for (let i = 0; i <= n; i++) prev[i] = i;
  let best = n;
  for (let j = 1; j <= text.length; j++) {
    const c = text.charCodeAt(j - 1);
    cur[0] = 0; // どこから始まってもよい
    for (let i = 1; i <= n; i++) {
      const sub = prev[i - 1] + (a.charCodeAt(i - 1) === c ? 0 : 1);
      const del = prev[i] + 1;
      const ins = cur[i - 1] + 1;
      cur[i] = sub < del ? (sub < ins ? sub : ins) : (del < ins ? del : ins);
    }
    if (cur[n] < best) {
      best = cur[n];
      if (best === 0) return 0;
    }
    [prev, cur] = [cur, prev];
  }
  return best > max ? max + 1 : best;
}


export function parseLens(text) {
  const s = String(text ?? '').normalize('NFKC');
  const zoom = s.match(ZOOM_RE);
  const prime = zoom ? null : s.match(PRIME_RE);
  if (!zoom && !prime) return null;
  const lo = Number(zoom ? zoom[1] : prime[1]);
  const hi = Number(zoom ? zoom[2] : prime[1]);
  if (!(lo > 0) || !(hi >= lo)) return null;
  const ap = s.match(APERTURE_RE);
  const f = ap ? Number(ap[1]) : null;
  return { lo, hi, f: f > 0 && f < 100 ? f : null };
}

function lensMatches(pool, q, otherGroups) {
  const scored = [];
  for (const it of pool) {
    if (it.category && it.category !== 'lens') continue; // フードやカメラ（レンズ一体型）は出さない
    if (it.lens === undefined) it.lens = parseLens(it.name);
    const l = it.lens;
    if (!l) continue;
    const focal = focalDistance(q, l);
    if (focal > 0.35) continue;
    let stops = 0;
    if (q.f && l.f) {
      stops = Math.abs(2 * Math.log2(l.f / q.f)); // F値の差（段）
      if (stops > 1.5) continue;
    } else if (q.f) {
      stops = 0.5;
    }
    const words = otherGroups.filter((alts) => alts.some((a) => it.index.includes(a))).length;
    scored.push([focal + stops * 0.2 - words * 0.3, it]);
  }
  return scored.sort((a, b) => a[0] - b[0] || b[1].order - a[1].order).map(([, it]) => it);
}

function focalDistance(q, l) {
  if (q.lo === q.hi) {
    const f = q.lo;
    if (l.lo <= f && f <= l.hi) return l.lo === l.hi ? 0 : 0.1;
    return Math.min(Math.abs(f - l.lo), Math.abs(f - l.hi)) / f;
  }
  return (Math.abs(l.lo - q.lo) / q.lo + Math.abs(l.hi - q.hi) / q.hi) / 2;
}


export function parseModel(word) {
  const a = word.match(MODEL_A_RE);
  if (a) return { head: a[1], num: Number(a[2]), tail: a[3], word };
  const b = word.match(MODEL_B_RE);
  if (b) return { head: '', num: Number(b[1]), tail: b[2], word };
  return null;
}

function seriesMatches(pool, models) {
  const scored = [];
  for (const it of pool) {
    if (it.category === 'other') continue; // 「D850用」などの付属品は出さない
    let best = Infinity;
    for (const w of wordsOf(it)) {
      const m = parseModel(w);
      if (!m) continue;
      for (const q of models) {
        if (q.head ? m.head !== q.head : (m.head !== '' || m.tail !== q.tail)) continue;
        if (m.word === q.word) continue;
        const rel = Math.abs(m.num - q.num) / Math.max(m.num, q.num, 1);
        const d = rel + (m.num === q.num ? 0.05 : 0);
        if (rel <= 0.5 && d < best) best = d;
      }
    }
    if (best < Infinity) scored.push([best, it]);
  }
  return scored.sort((a, b) => a[0] - b[0] || b[1].order - a[1].order).map(([, it]) => it);
}

function tokensOf(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .split(SPLIT_RE)
    .flatMap((w) => w.split(SCRIPT_BOUNDARY_RE))
    .map(normalize)
    .filter(Boolean);
}

function wordsOf(item) {
  if (item.words === undefined) item.words = [...new Set(tokensOf(item.name))];
  return item.words;
}


export const NEARBY_LIMIT = 12;
const SAME_MAKER_PRICE = 0.3; // 同じメーカーなら値段 ±30％まで
const ANY_MAKER_PRICE = 0.2; // ほかのメーカーは ±20％まで

const kindOf = (item) => (item.category === 'ml' ? 'dslr' : item.category || '');

export function findNearby(items, item, limit = NEARBY_LIMIT) {
  const category = kindOf(item);
  const lens = category === 'lens' ? parseLens(item.name) : null;
  const models = lens ? [] : modelsOf(item);
  const scored = [];
  for (const it of items) {
    if (it === item || kindOf(it) !== category) continue;
    const s = lens ? lensScore(lens, it) : cameraScore(item, models, it);
    if (s < Infinity) scored.push([s, it]);
  }
  return scored
    .sort((a, b) => a[0] - b[0] || a[1].order - b[1].order)
    .slice(0, limit)
    .map(([, it]) => it)
    .sort((a, b) => a.order - b.order);
}

function modelsOf(item) {
  return wordsOf(item).map(parseModel).filter(Boolean);
}

function lensScore(q, it) {
  if (it.lens === undefined) it.lens = parseLens(it.name);
  const l = it.lens;
  if (!l) return Infinity;
  const focal = focalDistance(q, l);
  if (focal > 0.35) return Infinity;
  let stops = 0;
  if (q.f && l.f) {
    stops = Math.abs(2 * Math.log2(l.f / q.f));
    if (stops > 1.5) return Infinity;
  } else if (q.f || l.f) {
    stops = 0.5;
  }
  return focal + stops * 0.2;
}

function cameraScore(item, models, it) {
  let s = Infinity;
  const sameMaker = item.maker === it.maker;
  if (sameMaker) {
    for (const m of modelsOf(it)) {
      for (const q of models) {
        if (q.head ? m.head !== q.head : (m.head !== '' || m.tail !== q.tail)) continue;
        const rel = Math.abs(m.num - q.num) / Math.max(m.num, q.num, 1);
        if (rel <= 0.5) s = Math.min(s, rel);
      }
    }
  }
  if (isPrice(item.price) && isPrice(it.price) && item.price > 0) {
    const r = Math.abs(it.price - item.price) / item.price;
    if (sameMaker && r <= SAME_MAKER_PRICE) s = Math.min(s, 1 + r);
    if (r <= ANY_MAKER_PRICE) s = Math.min(s, 2 + r);
  }
  return s;
}

function isPrice(p) {
  return typeof p === 'number' && Number.isFinite(p);
}
