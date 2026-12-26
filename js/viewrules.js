
export function defaultView(saved, narrow) {
  if (saved?.view === 'list') return 'list';
  if (saved?.view === 'cards' && saved.viewPicked) return 'cards';
  return narrow ? 'list' : 'cards';
}

export function hasConditions(state) {
  return state.price !== 'all' || state.categories.size + state.ranks.size + state.makers.size > 0;
}

const JAPANESE = /[ぁ-んァ-ヶ一-龠]/;
const LONG_WORD = 9; // これより短い言葉は、まるごと次の行に送れば足りる
let segmenter;

export function nameParts(name) {
  const parts = [];
  const add = (text, extra = {}) => { if (text) parts.push({ text, ...extra }); };
  for (const word of String(name).split(/(\s+)/)) {
    if (/^[\x21-\x7e]*[-/][\x21-\x7e]+$/.test(word)) add(word, { keep: true });
    else if (word.length >= LONG_WORD && JAPANESE.test(word)) splitWords(word).forEach((w, i, all) => add(w, i < all.length - 1 ? { breakAfter: true } : {}));
    else add(word);
  }
  return parts;
}

function splitWords(word) {
  if (typeof Intl === 'undefined' || !Intl.Segmenter) return [word];
  segmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  const out = [];
  let last = null;
  for (const { segment } of segmenter.segment(word)) {
    const solid = (s) => s.length >= 2 && !/^\d+$/.test(s);
    if (last !== null && solid(last) && solid(segment)) out.push(segment);
    else out[Math.max(0, out.length - 1)] = (out.at(-1) ?? '') + segment;
    last = segment;
  }
  return out;
}
