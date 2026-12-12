// 表記揺れをそろえる処理。GAS 側 gas/Maker.gs の normKey_ と必ず同じ結果にする（テストで照合）。

// 取り除く記号とスペース（24-70 → 2470、f/2.8 → f28、【中古】→ 中古）
export const REMOVE_RE = /[\s\-‐‑‒–—―−_\/\\.,，、・･'’"“”()（）\[\]【】「」『』〔〕~〜]/g;

const HIRAGANA_RE = /[ぁ-ゖ]/g;
const NON_ASCII_RE = /[^\x00-\x7f]/;

/** 全角→半角、小文字、ひらがな→カタカナ、α→a、記号とスペースを取る */
export function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(HIRAGANA_RE, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .replace(/α/g, 'a') // SONY α6000 ⇔ a6000、MINOLTA α-7 ⇔ a7
    .replace(REMOVE_RE, '');
}

/** 検索語を言葉ごとに分けて、それぞれそろえる */
export function tokenize(query) {
  return String(query ?? '')
    .normalize('NFKC')
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);
}

/**
 * 別名辞書 [[種類, 正式名, [別名…]], …] から、検索語を広げる表を作る。
 *  exact  : そろえた名前（正式名・別名のどれでも）→ 同じ物のそろえた名前すべて
 *           国内名で打っても海外名で登録された在庫に当たり、その逆も当たる
 *           （「Kiss X8i」⇔「EOS 750D」、「IXUS 185」⇔「IXY 200」）
 *  partial: 日本語・中国語・韓国語の別名は、言葉の一部でも置き換える（「ライカm6」→「leicam6」）
 */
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
    // 3語以上の名前は、頭の1語（PowerShot・EOS など）を省いた形でも引けるようにする
    // 「PowerShot ELPH 185」→「ELPH 185」、「EOS Kiss X8i」→「Kiss X8i」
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

/**
 * 検索語 → 言葉ごとの「候補のまとまり」。
 * 商品は、すべてのまとまりについて、どれか1つの候補を含んでいれば当たりとする。
 * 例：「IXUS 185」→ [["ixus185", "ixy200", "powershotelph185"]]、「ソニー 2470」→ [["ソニー", "sony", …], ["2470"]]
 */
export function expandQuery(query, table) {
  const tokens = tokenize(query);
  const groups = [];
  let i = 0;
  while (i < tokens.length) {
    let used = 0;
    // 2〜4語で1つの名前になるもの（「IXUS 185」「Kiss X8i」など）
    for (let len = Math.min(4, tokens.length - i); len >= 2; len--) {
      const joined = tokens.slice(i, i + len).join('');
      const names = table.exact.get(joined);
      if (names) {
        groups.push(unique([joined, ...names]));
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
    const names = table.exact.get(token);
    if (names) {
      alts.push(...names);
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

// 名前を語に分ける区切り（スペースと、語をつなぐ記号）
const WORD_SPLIT_RE = /[\s+＋\/／()（）\[\]［］【】「」『』、,，]+/;

const BRACKETED_RE = /[(\[【「『][^)\]】」』]*[)\]】」』]/g;

// 英数字と日本語の境目も語の切れ目にする（「25 ISブラック」→ 25 / IS / ブラック）
const SCRIPT_BOUNDARY_RE = /(?<=[A-Za-z0-9])(?=[^\x00-\x7f])|(?<=[^\x00-\x7f])(?=[A-Za-z0-9])/g;

/**
 * 名前 → そろえた文字のならびと、語の始まり・終わりの位置、語の終わりのすぐ後ろの語
 * （「Canon IXY 200 シルバー」→ canonixy200シルバー）
 */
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
    if (lastEnd >= 0) nextWord.set(lastEnd, key);
    starts.add(concat.length);
    concat += key;
    ends.add(concat.length);
    lastEnd = concat.length;
  }
  return { concat, starts, ends, nextWord };
}

// 機種名の続きに見える語（「IXY DIGITAL」+「10」、「Kiss Digital」+「N」、「5D」+「Mark」）
function continuesModel(word) {
  return word != null && (/^\d/.test(word) || /^[a-z0-9]{1,2}$/.test(word) || /^(mark|mk|iii)$/.test(word));
}

/** 商品名の中に、機種名 key が1つの機種としてそのまま入っているか（後ろに型番の続きがあれば別の機種とみなす） */
export function hasModelAt(spans, key) {
  if (!key) return false;
  for (let i = spans.concat.indexOf(key); i !== -1; i = spans.concat.indexOf(key, i + 1)) {
    const end = i + key.length;
    if (spans.starts.has(i) && spans.ends.has(end) && !continuesModel(spans.nextWord.get(end))) return true;
  }
  return false;
}

/** key が語の始まりから現れるか。wholeWord なら語の終わりで終わることも見る（ixy200 は IXY 2000 に当てない） */
export function hasWordAt(spans, key, wholeWord) {
  if (!key) return false;
  for (let i = spans.concat.indexOf(key); i !== -1; i = spans.concat.indexOf(key, i + 1)) {
    if (spans.starts.has(i) && (!wholeWord || spans.ends.has(i + key.length))) return true;
  }
  return false;
}

/**
 * 別名辞書の「機種」の行 → カードに海外名を出すための表。
 * 型番（数字）のある行だけを使う（「IXY ⇔ IXUS」のようなシリーズ名だけの行は、検索を広げるためだけに使う）。
 */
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
      if (words.length >= 3) matchKeys.push(normalize(words.slice(1).join(' ')));
    }
    models.push({ names, matchKeys: unique(matchKeys) });
  }
  return models;
}

function unique(list) {
  return [...new Set(list)];
}
