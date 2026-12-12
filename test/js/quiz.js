// おすすめ診断の決まり：撮りたい写真 → 予算 → メーカー → 色 → 状態 の順に聞いて、在庫を数台まで絞る。
// 在庫表には「どんな写りか」がないので、撮りたい写真は種類と機種の名前で分ける（設計書「おすすめ診断」）。

/** 残りがこの台数以下になったら、質問の途中でも結果にする */
export const QUIZ_LIMIT = 6;
export const QUESTIONS = ['style', 'budget', 'maker', 'color', 'cond'];
export const QUIZ_STYLES = ['clean', 'emo', 'zoom', 'travel', 'film'];
/** 予算：[id, 下限(この値より上), 上限(この値以下)] */
export const QUIZ_BUDGETS = [
  ['q1', null, 20000],
  ['q2', 20000, 30000],
  ['q3', 30000, 50000],
  ['q4', 50000, 100000],
  ['q5', 100000, 200000],
  ['q6', 200000, null],
];
/** 色：[id, 商品名に入っている言葉] */
export const QUIZ_COLORS = [
  ['black', ['ブラック']], ['silver', ['シルバー']], ['white', ['ホワイト']], ['red', ['レッド']],
  ['blue', ['ブルー', 'ネイビー']], ['pink', ['ピンク']], ['gold', ['ゴールド']], ['brown', ['ブラウン']],
  ['gray', ['グレー']], ['green', ['グリーン']], ['orange', ['オレンジ']], ['purple', ['パープル']], ['yellow', ['イエロー']],
];
/** 状態：[id, ランク] */
export const QUIZ_CONDS = [['fine', ['N', 'S', 'A1', 'A2']], ['value', ['B1', 'B2', 'C']]];

const FILM = ['cfilm', 'fslr', 'rf', 'mf'];
const COMPACT = ['cdigi', 'cfilm'];

/**
 * センサーが1型以上の高級コンデジ（「綺麗に・くっきり」に入れる）。新しい機種が入ったら、ここに足す。
 * 値段では分けられない（古い IXY DIGITAL が3〜5万円、RX100・G7 X・GR が3万円以下のこともある。12/12 調べ）
 */
const PREMIUM_COMPACTS = [
  /RX1/i,                                   // SONY RX1・RX10・RX100
  /ZV-1(?![0-9])/i,                         // SONY ZV-1
  /\bG[1-579] ?X\b/i,                       // Canon PowerShot G7 X・G5 X・G9 X・G1 X・G3 X
  /\bGR(?! ?DIGITAL)\b/,                    // RICOH GR（GR DIGITAL は小さいセンサーなので入れない）
  /\bX100|\bX70\b|\bXF10\b/i,               // FUJIFILM
  /\bLX100|\bLX9\b|\b(?:DMC|DC)-TX[12]|\bFZ(?:1000|2000|H1)/i, // Panasonic
  /COOLPIX A(?=\s|$)/i,                     // Nikon COOLPIX A（A10・A900・AW などは入れない）
  /\bLeica (?:Q|X[12]\b|X Vario|D-LUX ?7|D-LUX.*Typ ?109|C-LUX)/i,
  /SIGMA (?:DP|dp)\d/,                      // SIGMA DP・dp Quattro
];

/**
 * 高倍率ズームとして作られたシリーズのコンデジ（「ズームで遠くまで」に入れる。光学10〜60倍くらい）。
 * IXY・Cyber-shot W・EXILIM などの普通のコンデジは、10倍前後のズームがあっても入れない。
 */
const ZOOM_COMPACTS = [
  /PowerShot SX\d/i,                                         // Canon PowerShot SX
  /DSC-HX\d|DSC-WX(?:300|350|500|800)\b|DSC-H\d|\bRX10\b|DSC-RX10M/i, // SONY HX・WX300/350/500/800・H・RX10
  /COOLPIX (?:S[89]\d{3}|A9\d\d|A1000|B\d{3}|P(?:[5-9]\d\d|1000|80|90|100)\b|L(?:1\d0|3\d0|6\d0|8\d0)\b)/i, // Nikon
  /\b(?:DMC|DC)-(?:TZ|ZS|FZ|TX)\d/i,                          // Panasonic LUMIX TZ・ZS・FZ・TX
  /FinePix (?:S\d|HS\d|F[3-9]\d0 ?EXR)/i,                     // FUJIFILM FinePix S・HS・F EXR
  /\bSH-\d|\bSZ-\d|SP-\d+ ?UZ/i,                              // OLYMPUS SH・SZ・SP UZ
  /PENTAX (?:X-5|X90|XG-1)|PIXPRO AZ|Leica [CV]-LUX/i,
];

/** 高倍率ズームのうち、一眼のような大きい形のもの（「旅行で気軽に」には入れない） */
const LARGE_ZOOMS = [
  /PowerShot SX(?:1|[1-7]0|[45]\d0)\b/i,
  /DSC-H(?:[1-9]|10|20|50|100|200|300|400)\b|DSC-HX(?:100|200|300|400)|\bRX10\b|DSC-RX10M/i,
  /COOLPIX (?:B\d{3}|P(?:[5-9]\d\d|1000|80|90|100)\b|L(?:1\d0|3\d0|8\d0)\b)/i,
  /\b(?:DMC|DC)-FZ\d|FinePix (?:S\d|HS\d)|SP-\d+ ?UZ|PENTAX (?:X-5|X90|XG-1)|PIXPRO AZ|Leica V-LUX/i,
];

/** 高級コンデジのうち、ポケットに入る大きさのもの（「旅行で気軽に」に入れる） */
const POCKET_PREMIUMS = [
  /RX100/i, /ZV-1(?![0-9])/i, /\bG[579] ?X\b/i, /\bGR(?! ?DIGITAL)\b/, /\bXF10\b/i, /\bLX9\b|\b(?:DMC|DC)-TX[12]/i, /COOLPIX A(?=\s|$)/i, /Leica C-LUX/i,
];

const anyOf = (list, name) => list.some((re) => re.test(name));

export function isPremiumCompact(name) {
  return anyOf(PREMIUM_COMPACTS, name);
}

export function isZoomCompact(name) {
  return anyOf(ZOOM_COMPACTS, name);
}

/** 撮りたい写真の答えのどれに入るか（1台が2つ以上に入ることもある。レンズ・付属品などはどれにも入れず、診断には出さない） */
export function stylesOf(item) {
  if (item.category === 'dslr') return ['clean'];
  if (FILM.includes(item.category)) return ['film'];
  if (item.category !== 'cdigi') return [];
  const { name } = item;
  const styles = [isPremiumCompact(name) ? 'clean' : 'emo'];
  const zoom = isZoomCompact(name);
  if (zoom) styles.push('zoom');
  if ((zoom && !anyOf(LARGE_ZOOMS, name)) || anyOf(POCKET_PREMIUMS, name)) styles.push('travel');
  return styles;
}

/** 商品名に入っている色（2色の名前は両方） */
export function colorsOf(name) {
  return QUIZ_COLORS.filter(([, words]) => words.some((w) => name.includes(w))).map(([id]) => id);
}

function inBudget(price, id) {
  const band = QUIZ_BUDGETS.find((b) => b[0] === id);
  if (!band || price == null) return false;
  const [, low, high] = band;
  return (low == null || price > low) && (high == null || price <= high);
}

/** 1つの商品が、その質問のどの答えに入るか */
function answersOf(item, question) {
  switch (question) {
    case 'style': return stylesOf(item);
    case 'budget': return QUIZ_BUDGETS.filter(([id]) => inBudget(item.price, id)).map(([id]) => id);
    case 'maker': return [item.maker];
    case 'color': return colorsOf(item.name);
    case 'cond': return QUIZ_CONDS.filter(([, ranks]) => ranks.includes(item.rank)).map(([id]) => id);
    default: return [];
  }
}

function matches(item, question, answer) {
  return answer === 'any' || answersOf(item, question).includes(answer);
}

const FIXED_ORDER = {
  style: QUIZ_STYLES,
  budget: QUIZ_BUDGETS.map(([id]) => id),
  cond: QUIZ_CONDS.map(([id]) => id),
  color: QUIZ_COLORS.map(([id]) => id),
};

/** 答えと、その答えで残る台数（0台の答えは入れない）。予算・状態は決まった順、メーカー・色は多い順 */
function optionsFor(items, question) {
  const count = new Map();
  for (const it of items) {
    for (const id of answersOf(it, question)) if (id != null) count.set(id, (count.get(id) ?? 0) + 1);
  }
  const fixed = FIXED_ORDER[question];
  return [...count].map(([id, n]) => ({ id, count: n })).sort((a, b) => {
    if (question === 'maker' || question === 'color') {
      if (b.count !== a.count) return b.count - a.count;
      return fixed ? fixed.indexOf(a.id) - fixed.indexOf(b.id) : a.id.localeCompare(b.id);
    }
    return fixed.indexOf(a.id) - fixed.indexOf(b.id);
  });
}

/**
 * 診断の次の一歩。answers は [{ q: 質問, a: 答えの id か 'any' }] を答えた順に。
 * 次に聞く質問と答え、または結果（店に入ってきたのが古い順）を返す。
 */
export function quizStep(items, answers) {
  let remain = items.filter((it) => stylesOf(it).length > 0);
  for (const { q, a } of answers) remain = remain.filter((it) => matches(it, q, a));
  const result = () => ({ done: true, remain: remain.length, results: [...remain].sort((a, b) => a.order - b.order) });
  if (remain.length <= QUIZ_LIMIT) return result();

  const last = answers.length ? QUESTIONS.indexOf(answers[answers.length - 1].q) : -1;
  for (const question of QUESTIONS.slice(last + 1)) {
    // 色は、残りがコンパクトカメラだけのときに聞く（一眼などは商品名に色がないことが多く、正しく分けられないため）
    if (question === 'color' && !remain.every((it) => COMPACT.includes(it.category))) continue;
    const options = optionsFor(remain, question);
    // 選んでも絞れない質問は飛ばす
    if (options.length === 0 || (options.length === 1 && options[0].count === remain.length)) continue;
    return { done: false, question, options, remain: remain.length };
  }
  return result();
}
