
export const REMOVE_RE = /[\s\-‐‑‒–—―−_\/\\.,，、・･'’"“”()（）\[\]【】「」『』〔〕~〜]/g;

const HIRAGANA_RE = /[ぁ-ゖ]/g;
const NON_ASCII_RE = /[^\x00-\x7f]/;

export function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(HIRAGANA_RE, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .replace(/α/g, 'a') // SONY α6000 ⇔ a6000、MINOLTA α-7 ⇔ a7
    .replace(REMOVE_RE, '');
}

export function tokenize(query) {
  return String(query ?? '')
    .normalize('NFKC')
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);
}

export function buildAliasTable(aliasRows) {
  const exact = new Map();
  const partial = [];
  for (const row of aliasRows ?? []) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const canon = normalize(row[1]);
    if (!canon) continue;
    const rawAliases = Array.isArray(row[2]) ? row[2] : [];
    const aliases = rawAliases.map(normalize).filter((k) => k && k !== canon);
    const names = unique([canon, ...aliases]);
    const keys = [...names];
    for (const raw of [row[1], ...rawAliases]) {
      const words = String(raw ?? '').normalize('NFKC').trim().split(/\s+/);
      if (words.length >= 3) keys.push(normalize(words.slice(1).join(' ')));
    }
    for (const key of unique(keys)) exact.set(key, unique([...(exact.get(key) ?? []), ...names]));
    for (const key of aliases) {
      if (NON_ASCII_RE.test(key) && key.length >= 2) partial.push([key, canon]);
    }
  }
  partial.sort((a, b) => b[0].length - a[0].length);
  return { exact, partial };
}

const MAX_NAME_WORDS = 5;

export function expandQuery(query, table, stock = null) {
  const tokens = tokenize(query);
  const groups = [];
  const lookup = (key) => {
    const names = table.exact.get(key);
    if (!stock) return names && unique([key, ...names]);
    const whole = stock.models.filter((m) => m.matchKeys.includes(key));
    const rows = whole.some(stock.has) ? unique([...whole, ...stock.continuing(key)]) : stock.startingWith(key);
    if (!names) return rows.length ? [key, ...rows] : null;
    if (!whole.length) return unique([key, ...names]); // シリーズ名だけ（IXUS・Rebel）は、文字のならびで広げる
    const inRows = new Set(whole.flatMap((m) => m.names.map((n) => n.key)));
    return unique([key, ...names.filter((n) => !inRows.has(n)), ...(rows.length ? rows : whole)]);
  };
  let i = 0;
  while (i < tokens.length) {
    let used = 0;
    for (let len = Math.min(MAX_NAME_WORDS, tokens.length - i); len >= 2; len--) {
      const found = lookup(tokens.slice(i, i + len).join(''));
      if (found) {
        groups.push(found);
        used = len;
        break;
      }
    }
    if (used) {
      i += used;
      continue;
    }
    const token = tokens[i];
    const alts = [token];
    const found = lookup(token);
    if (found) {
      alts.push(...found);
    } else {
      let replaced = token;
      for (const [alias, canon] of table.partial) {
        if (replaced.includes(alias)) replaced = replaced.split(alias).join(canon);
      }
      if (replaced !== token) alts.push(replaced);
    }
    groups.push(unique(alts));
    i += 1;
  }
  return groups;
}

const WORD_SPLIT_RE = /[\s+＋\/／()（）\[\]［］【】「」『』、,，]+/;

const BRACKETED_RE = /[(\[【「『][^)\]】」』]*[)\]】」』]/g;

const FOCAL_RE = /^\d+(\.\d+)?(-\d|mm)/i;

const SCRIPT_BOUNDARY_RE = /(?<=[A-Za-z0-9])(?=[^\x00-\x7f])|(?<=[^\x00-\x7f])(?=[A-Za-z0-9])/g;

export function wordSpans(text) {
  let concat = '';
  const starts = new Set();
  const ends = new Set();
  const nextWord = new Map();
  const words = String(text ?? '')
    .normalize('NFKC')
    .replace(BRACKETED_RE, ' ') // かっこの中（「(8913302944)」などの番号）は機種名の続きとみなさない
    .replace(SCRIPT_BOUNDARY_RE, ' ')
    .split(WORD_SPLIT_RE);
  let lastEnd = -1;
  for (const word of words) {
    const key = normalize(word);
    if (!key) continue;
    if (lastEnd >= 0 && !FOCAL_RE.test(word)) nextWord.set(lastEnd, key);
    starts.add(concat.length);
    concat += key;
    ends.add(concat.length);
    lastEnd = concat.length;
  }
  return { concat, starts, ends, nextWord };
}

function continuesModel(word) {
  return word != null && (/^\d/.test(word) || /^[a-z0-9]{1,2}$/.test(word) || /^(mark|mk|iii)$/.test(word));
}

export function hasModelAt(spans, key) {
  if (!key) return false;
  for (let i = spans.concat.indexOf(key); i !== -1; i = spans.concat.indexOf(key, i + 1)) {
    const end = i + key.length;
    if (spans.starts.has(i) && spans.ends.has(end) && !continuesModel(spans.nextWord.get(end))) return true;
  }
  return false;
}

export function hasWordAt(spans, key, wholeWord) {
  if (!key) return false;
  for (let i = spans.concat.indexOf(key); i !== -1; i = spans.concat.indexOf(key, i + 1)) {
    if (spans.starts.has(i) && (!wholeWord || spans.ends.has(i + key.length))) return true;
  }
  return false;
}

export function buildModelIndex(aliasRows) {
  const models = [];
  for (const row of aliasRows ?? []) {
    if (!Array.isArray(row) || row[0] !== '機種') continue;
    const displays = [row[1], ...(Array.isArray(row[2]) ? row[2] : [])].map((s) => String(s ?? '').trim()).filter(Boolean);
    if (!displays.some((d) => /\d/.test(d))) continue;
    const names = displays.map((display) => ({ display, key: normalize(display), spans: wordSpans(display) })).filter((n) => n.key);
    const matchKeys = names.map((n) => n.key);
    for (const n of names) {
      const words = n.display.normalize('NFKC').split(/\s+/);
      const rest = normalize(words.slice(1).join(' '));
      if (words.length >= 3) matchKeys.push(rest);
      n.brandLength = normalize(words[0]).length;
      n.oneWord = words.length === 1;
      n.short = words.length >= 3 || (/[a-z]/.test(rest) && /\d/.test(rest)) ? rest : '';
    }
    models.push({ names, matchKeys: unique(matchKeys) });
  }
  return models;
}

export function nameStartsWith(name, key) {
  if (name.key.startsWith(key)) {
    const rest = key.slice(name.brandLength);
    if (name.oneWord ? key.length >= 3 : rest.length >= 2 || /\d/.test(rest)) return true;
  }
  return name.short.startsWith(key) && key.length >= (/\d/.test(key) ? 3 : 2);
}

function unique(list) {
  return [...new Set(list)];
}
