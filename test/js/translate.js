
export const TERM_LANGS = ['en', 'zh-Hans', 'zh-Hant', 'ko', 'fr'];

const SPACED = new Set(['en', 'ko', 'fr']);

const JA_RUN_RE = /[々぀-ヿ㐀-鿿]+/g;

const WORD = '';
const STICK = ''; // 前の言葉にくっつける

const ATTACHED = { 用: { en: '-compatible', 'zh-Hans': '用', 'zh-Hant': '用', ko: '용', fr: ' compatible' } };

const frOrdinal = (n, first) => (+n === 1 ? `1${first}` : `${+n}e`);

function ordinal(n) {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${n}${suffix}`;
}

const PATTERNS = [
  [/第\s*(\d+)\s*世代/g, { en: (n) => `${ordinal(+n)} Gen`, 'zh-Hans': (n) => `第${n}代`, 'zh-Hant': (n) => `第${n}代`, ko: (n) => `${n}세대`, fr: (n) => `${frOrdinal(n, 're')} génération` }],
  [/(\d{4})\s*年製/g, { en: (n) => `Made in ${n}`, 'zh-Hans': (n) => `${n}年制造`, 'zh-Hant': (n) => `${n}年製造`, ko: (n) => `${n}년 제조`, fr: (n) => `Fabriqué en ${n}` }],
  [/シリアル\s*(\d+)\s*万番台/g, { en: (n) => `Serial ${n}xxxx`, 'zh-Hans': (n) => `序列号 ${n}xxxx`, 'zh-Hant': (n) => `序號 ${n}xxxx`, ko: (n) => `시리얼 ${n}xxxx번대`, fr: (n) => `N° de série ${n}xxxx` }],
  [/(\d+)\s*万番台/g, { en: (n) => `${n}xxxx`, 'zh-Hans': (n) => `${n}xxxx`, 'zh-Hant': (n) => `${n}xxxx`, ko: (n) => `${n}xxxx번대`, fr: (n) => `${n}xxxx` }],
  [/(\d+)\s*周年(?:記念)?モデル/g, { en: (n) => `${ordinal(+n)} Anniversary Model`, 'zh-Hans': (n) => `${n}周年纪念款`, 'zh-Hant': (n) => `${n}週年紀念款`, ko: (n) => `${n}주년 기념 모델`, fr: (n) => `Modèle ${frOrdinal(n, 'er')} anniversaire` }],
  [/(\d{4})\s*年記念モデル/g, { en: (n) => `${n} Commemorative Model`, 'zh-Hans': (n) => `${n}年纪念款`, 'zh-Hant': (n) => `${n}年紀念款`, ko: (n) => `${n}년 기념 모델`, fr: (n) => `Modèle commémoratif ${n}` }],
  [/(\d+)\s*枚玉/g, { en: (n) => `${n}-element`, 'zh-Hans': (n) => `${n}片式`, 'zh-Hant': (n) => `${n}片式`, ko: (n) => `${n}매 구성`, fr: (n) => `${n} éléments` }],
];

export function buildTermTable(rows) {
  const maps = Object.fromEntries(TERM_LANGS.map((lang) => [lang, new Map()]));
  let maxLen = 1;
  for (const row of rows ?? []) {
    if (!Array.isArray(row)) continue;
    const ja = String(row[0] ?? '').trim();
    if (!ja) continue;
    TERM_LANGS.forEach((lang, i) => {
      const value = String(row[i + 1] ?? '').trim();
      if (value) maps[lang].set(ja, value);
    });
    maxLen = Math.max(maxLen, ja.length);
  }
  return { maps, maxLen };
}

export function translateName(name, lang, table) {
  const words = table?.maps?.[lang];
  if (!words || !name) return name;
  let text = String(name);
  for (const [re, out] of PATTERNS) text = text.replace(re, (_, n) => `${WORD}${out[lang](n)}${WORD}`);
  text = text.replace(JA_RUN_RE, (run) => translateRun(run, lang, words, table.maxLen));
  return tidy(text, SPACED.has(lang));
}

function translateRun(run, lang, words, maxLen) {
  let out = '';
  let i = 0;
  while (i < run.length) {
    let hit = '';
    for (let len = Math.min(maxLen, run.length - i); len >= 1; len--) {
      const part = run.slice(i, i + len);
      if (ATTACHED[part] || (words.has(part) && (len > 1 || singleCharFits(run, i)))) {
        hit = part;
        break;
      }
    }
    if (!hit) {
      out += run[i]; // 辞書にない文字は日本語のまま
      i += 1;
      continue;
    }
    const attached = ATTACHED[hit]?.[lang];
    if (attached === undefined) out += words.has(hit) ? `${WORD}${words.get(hit)}${WORD}` : hit;
    else if (attached.startsWith(' ')) out += `${WORD}${attached.trim()}${WORD}`;
    else out += `${STICK}${attached}${WORD}`;
    i += hit.length;
  }
  return out;
}

function singleCharFits(run, i) {
  return i === run.length - 1 || (i === run.length - 2 && run[i + 1] === '用');
}

function tidy(text, spaced) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === STICK) {
      out = out.replace(/\s+$/, '');
      continue;
    }
    if (ch !== WORD) {
      out += ch;
      continue;
    }
    let j = i + 1;
    while (text[j] === WORD) j++;
    const next = text[j] ?? '';
    const prev = out.slice(-1);
    if (!prev || !next || /\s/.test(prev) || /\s/.test(next) || next === STICK) continue;
    const ascii = /[A-Za-z0-9]/;
    if (spaced ? !/[(\[（【「/]/.test(prev) && !/[)\]）】」,、/.]/.test(next) : ascii.test(prev) && ascii.test(next)) out += ' ';
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}
