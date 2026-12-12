// 地下1階の地図（設計書「商品の詳しい画面」）。
// 形と棚の位置は、持ち主の手書きの図（12/12）から作った下書き web/dev/floormap.html と同じ。上が売り場の奥。
// スタッフ専用・エレベーターは描かない。DOM は関数の中だけで使う（node のテストで import できるように）。
import { t } from './i18n.js?v=475314e53c43';

// 場所の棚（location.js の B1_ZONES と 'try'）→ 地図の上で光らせるまとまり
export const MAP_GROUPS = Object.freeze({ new: 'np', p50: 'np', p30: 'p30', p20: 'p20', u20: 'uf', film: 'uf', try: 'try' });

const NS = 'http://www.w3.org/2000/svg';

/** 光らせる棚（例 ['p30']）→ 地図の <svg> */
export function createFloorMap(zones = []) {
  const L = t('mapLabels');
  const active = new Set(zones.map((z) => MAP_GROUPS[z]).filter(Boolean));
  const svg = node('svg', { class: 'floormap', viewBox: '0 0 505 680', role: 'img' });
  if (active.size) svg.classList.add('has-active');
  const title = node('title');
  title.textContent = t('mapTitle');
  svg.append(title);

  // 部屋の形（入口のところだけ壁を切る）
  svg.append(node('path', { class: 'fm-room', d: 'M345 440 H335 V30 H20 V520 H180 V660 H485 V440 H400' }));

  // 入口
  const door = node('g', { class: 'fm-door', 'aria-hidden': 'true' });
  door.append(
    label(372, 384, L.entrance, 'fm-door-text', 140),
    node('path', { d: 'M372 396 V430 M360 418 L372 432 L384 418' }),
  );
  svg.append(door);

  // 奥の壁：2〜3万円
  svg.append(zone('p20', active, [40, 48, 275, 80], 'p20', (g) => {
    g.append(label(178, 84, L.p20[0], 'fm-t1 fm-c-p20', 263), label(178, 114, L.p20sub, 'fm-t2', 263));
  }));
  // 左の壁：2万円以下（左はしの細い帯が、上の段のフィルム）
  svg.append(zone('uf', active, [36, 150, 90, 200], 'u20', (g) => {
    g.append(node('rect', { class: 'fm-strip', x: 36, y: 150, width: 14, height: 200, rx: 6 }));
    lines(g, 88, [238, 270], 254, L.u20, 'fm-t1 fm-c-u20', 70);
  }));
  // まんなかの台
  svg.append(zone(null, active, [152, 210, 54, 120], 'island', (g) => {
    const text = label(179, 279, L.island, 'fm-t1 fm-c-island', 46);
    text.dataset.vmax = 108; // 入りきらないときは縦にする（箱の高さ 120）
    text.dataset.cy = 270;
    g.append(text);
  }));
  // 右の壁：3〜5万円
  svg.append(zone('p30', active, [232, 150, 90, 200], 'p30', (g) => {
    lines(g, 277, [240, 272], 256, L.p30, 'fm-t1 fm-c-p30', 82);
  }));
  // 右の壁の手前：5万円以上（いちばん上の段が新品）
  svg.append(zone('np', active, [232, 362, 90, 88], 'p50', (g) => {
    g.append(node('rect', { class: 'fm-band', x: 232, y: 362, width: 90, height: 28, rx: 6 }));
    g.append(label(277, 383, L.new, 'fm-t3 fm-c-new', 82));
    lines(g, 277, [416, 442], 428, L.p50, 'fm-t2b fm-c-p50', 82);
  }));
  // 左の壁の手前：お試しコーナー
  svg.append(zone('try', active, [36, 372, 90, 92], 'try', (g) => {
    g.append(
      label(81, 401, L.try, 'fm-t3 fm-c-try', 82),
      label(81, 429, L.tryPrice, 'fm-t4 fm-c-try', 82),
      label(81, 454, L.tryAll, 'fm-t5', 82),
    );
  }));
  // レジ（お試しコーナーの横の小さいレジと、売り場の手前の大きいレジ）
  svg.append(zone(null, active, [36, 472, 90, 34], 'counter', (g) => {
    g.append(label(81, 496, L.counter, 'fm-t3 fm-c-counter', 82));
  }));
  svg.append(zone(null, active, [200, 566, 100, 72], 'counter', (g) => {
    g.append(label(250, 598, L.counter, 'fm-t1 fm-c-counter', 92), label(250, 624, L.counterSub, 'fm-t6', 92));
  }));
  // 入口を入ってすぐ：付属品
  svg.append(zone(null, active, [408, 452, 70, 130], 'acc', (g) => {
    lines(g, 443, [508, 532], 524, L.acc, 'fm-t7 fm-c-acc', 62);
  }));
  return svg;
}

/**
 * 地図が画面に出たあとで呼ぶ：箱に入りきらない文字（長い言語のとき）を箱に収める。
 * 文字を小さくする（同じ箱の2行は同じ大きさにそろえる）。小さくしすぎになる（8割未満）ときだけ、縦長の箱（data-vmax）では文字を縦にする。
 */
export function fitMapLabels(svg) {
  const labels = [...svg.querySelectorAll('text[data-max]')];
  for (const el of labels) { el.removeAttribute('transform'); el.style.fontSize = ''; }
  const scales = new Map();
  for (const el of labels) {
    const len = el.getComputedTextLength();
    const max = Number(el.dataset.max);
    if (len <= max) continue;
    if (max / len < 0.8 && el.dataset.vmax && len <= Number(el.dataset.vmax)) {
      el.setAttribute('transform', `rotate(-90 ${el.getAttribute('x')} ${el.dataset.cy})`);
      continue;
    }
    const key = el.dataset.group ?? el;
    scales.set(key, Math.min(scales.get(key) ?? 1, (max / len) * 0.96)); // 0.96：小さい文字は幅がぴったり比例しないので少し余裕をみる
  }
  for (const el of labels) {
    const scale = scales.get(el.dataset.group ?? el);
    if (scale) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * scale}px`;
  }
}

// 棚のまとまり。group が光らせるまとまりの名前（null は光らない）、kind が色
function zone(group, active, [x, y, w, h], kind, fill) {
  const g = node('g', { class: `fm-zone fm-${kind}` });
  if (group && active.has(group)) g.classList.add('is-active');
  g.append(node('rect', { class: 'fm-shape', x, y, width: w, height: h, rx: 8 }));
  if (group) g.append(node('rect', { class: 'fm-halo', x: x - 6, y: y - 6, width: w + 12, height: h + 12, rx: 12 }));
  fill(g);
  return g;
}

// 1〜2行の文字（1行のときは single の高さに置く）。2行は同じ大きさにそろえる（data-group）
function lines(g, x, [y1, y2], single, list, cls, max) {
  if (list.length === 1) { g.append(label(x, single, list[0], cls, max)); return; }
  const a = label(x, y1, list[0], cls, max);
  const b = label(x, y2, list[1], cls, max);
  a.dataset.group = b.dataset.group = `${x},${y1}`;
  g.append(a, b);
}

function label(x, y, text, cls, max) {
  const el = node('text', { x, y, class: cls, 'data-max': max });
  el.textContent = text;
  return el;
}

function node(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}
