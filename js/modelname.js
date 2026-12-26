import { normalize } from './normalize.js?v=d077a903445f';

const JA = '\\u3040-\\u30ff\\u3400-\\u9fff\\uff66-\\uff9f';
const JA_RE = new RegExp(`[${JA}]`);
const JA_EDGE_RE = new RegExp(`(?<=[${JA}])(?=[^${JA}\\s])|(?<=[^${JA}\\s])(?=[${JA}])`, 'g');
const COUNTER_RE = /^\d+(枚|年|周年|カム|世代|型|本|群|点)/;
const BRACKET_RE = /\[mju:\]|[([【「『“"][^)\]】」』”"]*[)\]】」』”"]/gi;

const CODE_RE = /^(ILCE-|DSLR-|SLT-|SEL\d|SAL\d|H-[A-Z]+\d|S-[A-Z]+\d|\d{5}$)/i;
const SOFT_CODE_RE = /^(DSC-|DC-|DMC-|Cyber-?shot$)/i;
const BODY_STOP_RE = /^(\d+(\.\d+)?(-\d+(\.\d+)?)?mm.*|\d+-\d+(\.\d+)?|f\/.*|0\.\d+|set|kit|leicavit|(xqd|cf)-type)$/i;
const LENS_WORD_RE = /^(XF|XC|EF|EF-[SM]|RF|RF-S|DT|AF|AF-[SP]|DX|NIKKOR|Z|VR|WR|SMC|G|VARIO|E|FE|EZ|ED)$/i;
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };

export function modelNameOf(name, makerKeys, isLens) {
  const words = String(name ?? '').normalize('NFKC').replace(/μ\s*\[mju:\]/gi, 'μ').replace(BRACKET_RE, ' ')
    .split(/\s+/).flatMap((w) => (COUNTER_RE.test(w) ? [w] : w.replace(JA_EDGE_RE, ' ').split(' '))).filter(Boolean);
  for (let end = Math.min(3, words.length - 1); end >= 1; end--) {
    if ([0, 1].some((from) => from < end && makerKeys.has(normalize(words.slice(from, end).join(' '))))) {
      words.splice(0, end);
      break;
    }
  }
  const out = [];
  const codes = [];
  let cut = false;
  let beforeLens = false;
  for (const word of words) {
    const isCode = CODE_RE.test(word) || (SOFT_CODE_RE.test(word) && out.some((w) => /\d/.test(w)));
    if (isCode) {
      if (out.length) cut = true;
      if (/\d/.test(word)) codes.push(word);
      if (!out.length && !/^\d{5}$/.test(word)) out.push(word);
      continue;
    }
    if (cut) continue;
    if (JA_RE.test(word) || word.includes('+') || word === '/' || (!isLens && BODY_STOP_RE.test(word))) {
      cut = true;
      beforeLens = !JA_RE.test(word);
      continue;
    }
    if (ROMAN[normalize(word)] && out.length && new RegExp(`-${word}$`, 'i').test(out[out.length - 1])) continue;
    out.push(word);
  }
  if (!isLens) {
    while (out.length > 1 && (beforeLens ? LENS_WORD_RE : /^EZ$/i).test(out[out.length - 1])) out.pop();
  }
  const display = out.join(' ').replace(/[,/&-]+$/, '').trim();
  const key = normalize(display);
  if (!key) return null;
  return { display, key: key.replace(/^(cybershot)?(dsc)?(?=.)/, '').replace(/^carlzeiss(?=.)/, ''), codes };
}

export function nameForms(display) {
  const words = String(display).normalize('NFKC').split(/\s+/).filter(Boolean);
  let gen = null; // { index: 語の位置, count: 語の数, glued: くっついた前の部分, tail: 続く文字, n: 世代, hasMark }
  for (let i = words.length - 1; i >= 1 && !gen; i--) {
    const m = /^(III|II)(x)$/.exec(words[i]); // GR IIIx
    const n = ROMAN[(m ? m[1] : words[i]).toLowerCase()] ?? (/^(mark|mk)$/i.test(words[i - 1]) && /^[2-9]$/.test(words[i]) ? Number(words[i]) : 0);
    if (!n) continue;
    const hasMark = /^(mark|mk)$/i.test(words[i - 1]);
    gen = { index: hasMark ? i - 1 : i, count: hasMark ? 2 : 1, n, hasMark, tail: m ? m[2] : '' };
  }
  for (let i = 0; i < words.length && !gen; i++) {
    const m = /^(.*[A-Za-z0-9μα]-?)(III|II|IV)$/.exec(words[i]) ?? /^([αa]\d+[A-Z]?)(V)$/i.exec(words[i]);
    if (m) gen = { index: i, count: 1, glued: m[1], n: ROMAN[m[2].toLowerCase()], hasMark: false };
  }
  const forms = [build(words, null)];
  if (gen) {
    const roman = Object.keys(ROMAN).find((r) => ROMAN[r] === gen.n);
    for (const prefix of ['', 'm', 'mk', 'mark']) {
      for (const num of [roman, String(gen.n)]) {
        if (prefix === 'm' && num === roman) continue;
        const form = build(words, gen, prefix + num);
        if (form.text !== forms[0].text) forms.push(form);
      }
    }
  }
  if (words.some((w) => /μ/.test(w))) for (const mu of ['mju', 'mu']) forms.push(...forms.filter((f) => !f.mu).map((f) => ({ ...build(words.map((w) => w.replace(/μ/g, mu)), f.gen && gen && { ...gen, glued: gen.glued?.replace(/μ/g, mu) }, f.alt), mu: true })));
  return forms;
}

function build(words, gen, alt = null) {
  let text = '';
  const starts = [];
  const ends = new Set();
  let range = null;
  words.forEach((word, i) => {
    const inGen = gen && i >= gen.index && i < gen.index + gen.count;
    if (inGen && i > gen.index) return;
    if (inGen && !gen.glued) {
      if (gen.hasMark && alt.startsWith('m') && !/^m\d/.test(alt)) starts.push([text.length, 1]);
      range = [text.length, text.length + alt.length];
      text += alt + (gen.tail ?? '');
    } else {
      const source = inGen ? gen.glued : word;
      const from = text.length;
      if (!/^f\//i.test(word)) starts.push([from, i === 0 ? 0 : 1]);
      if (!/^\d/.test(word)) {
        for (const m of source.matchAll(/[-αμ/](?=[A-Za-z0-9])/g)) {
          const at = from + normalize(source.slice(0, m.index + 1)).length;
          if (at > from) starts.push([at, 2]);
        }
      }
      text += normalize(source);
      if (inGen) {
        range = [text.length, text.length + alt.length];
        text += alt;
      }
    }
    ends.add(text.length);
  });
  return { text, starts, ends, gen: range, alt };
}

export function matchRank(forms, key, minLength = 2) {
  let best = -1;
  if (key.length < minLength && key !== 'μ') return best;
  const exact = /\d|i{2,3}$|iv$/.test(key);
  for (const form of forms) {
    for (const [at, type] of form.starts) {
      if (!form.text.startsWith(key, at)) continue;
      const end = at + key.length;
      const rank = type === 2 ? 5 : type === 1 ? (exact && form.ends.has(end) ? 3 : 4) : end === form.text.length ? 0 : exact && form.ends.has(end) ? 1 : 2;
      if (best < 0 || rank < best) best = rank;
    }
  }
  return best;
}

export function isVariantOf(forms, key) {
  return forms.some((form) => form.starts.some(([at]) => form.text.startsWith(key, at)
    && ((form.gen && at <= form.gen[0] && at + key.length >= form.gen[1]) || (form.mu && at === 0 && key.length >= 3))));
}
