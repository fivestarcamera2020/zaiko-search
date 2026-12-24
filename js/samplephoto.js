import { normalize } from './normalize.js?v=ad43570712f2';
import { photoSrc } from './photo.js?v=ad43570712f2';

const COLORS = ['ブラック', 'シルバー', 'ホワイト', 'レッド', 'ピンク', 'ブルー', 'ゴールド', 'ブラウン', 'グレー', 'オレンジ',
  'イエロー', 'グリーン', 'パープル', 'バイオレット', 'ベージュ', 'キャメル', 'ライム', 'プラム', 'チタン',
  'ブロンズ', 'ローズ', 'アイボリー', 'カーキ', 'ボルドー', 'ターコイズ', 'ガンメタ'];

export function colorOf(name) {
  const text = String(name).normalize('NFKC');
  const found = COLORS.filter((c) => text.includes(c));
  if (!found.length && text.includes('クローム')) return 'シルバー';
  return found.join('/');
}

const VERSION_RE = /第\d+世代|\d+枚玉|初期型|前期|後期|旧タイプ/g;
const LEICA_CODE_RE = /(?<!\d)\d{5}(?!\d)/g;
const SPECIAL_RE = /記念|限定|コラボ|モデル|エディション|Edition|仕様|ペイント|軍用|サファリ|Safari/gi;

const marks = (name, re) => [...new Set(String(name).normalize('NFKC').match(re) ?? [])].sort().join('/');

function isOtherVersion(item, other) {
  const clash = (re) => { const [a, b] = [marks(item.name, re), marks(other.name, re)]; return Boolean(a && b && a !== b); };
  return clash(VERSION_RE) || (item.maker === 'Leica' && clash(LEICA_CODE_RE)) || marks(item.name, SPECIAL_RE) !== marks(other.name, SPECIAL_RE);
}

const wordsOf = (name) => new Set(String(name).normalize('NFKC').split(/[\s/()+]+/).map(normalize).filter(Boolean));

function closeness(item, other) {
  if (normalize(item.name) === normalize(other.name)) return 1000;
  const [a, b] = [colorOf(item.name), colorOf(other.name)];
  const color = a === b && a ? 3 : a && b ? 1 : 2;
  const [x, y] = [wordsOf(item.name), wordsOf(other.name)];
  const differ = [...x].filter((w) => !y.has(w)).length + [...y].filter((w) => !x.has(w)).length;
  return color * 100 - Math.min(differ, 99);
}

export function attachSamples(items) {
  const byEntry = new Map();
  for (const it of items) {
    if (!photoSrc(it.image, 1)) continue;
    for (const e of it.entries) byEntry.set(e, [...(byEntry.get(e) ?? []), it]);
  }
  for (const it of items) {
    it.sample = null;
    if (it.image !== '') continue; // 自分の写真がある。null は、写真の項目がないデータ
    let best = null;
    for (const other of it.entries.flatMap((e) => byEntry.get(e) ?? [])) {
      if (isOtherVersion(it, other)) continue;
      const score = closeness(it, other);
      if (!best || score > best.score) best = { other, score };
    }
    if (!best) continue;
    const [a, b] = [colorOf(it.name), colorOf(best.other.name)];
    it.sample = { url: best.other.image, otherColor: Boolean(a && b && a !== b) };
  }
}
