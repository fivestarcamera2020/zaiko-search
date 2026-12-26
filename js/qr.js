
const BLOCKS = [
  null,
  [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]],
  [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]],
];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const dataWords = (version) => BLOCKS[version].slice(1).reduce((n, [count, len]) => n + count * len, 0);

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const version = BLOCKS.findIndex((b, v) => b && bytes.length + 2 <= dataWords(v));
  if (version < 0) return null;
  const base = drawFixed(version);
  placeData(base, codewords(bytes, version));
  let best = null;
  MASKS.forEach((mask, i) => {
    const cells = base.cells.map((row, y) => row.map((v, x) => (base.fixed[y][x] ? v : v !== mask(x, y))));
    drawFormat(cells, i);
    const score = penalty(cells);
    if (!best || score < best.score) best = { score, cells };
  });
  return best.cells;
}

export function qrPath(matrix) {
  let d = '';
  matrix.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return d;
}

export function createQr(text, label) {
  const matrix = qrMatrix(text);
  if (!matrix) return null;
  const NS = 'http://www.w3.org/2000/svg';
  const size = matrix.length + 8;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `-4 -4 ${size} ${size}`);
  svg.setAttribute('class', 'qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', qrPath(matrix));
  svg.append(path);
  return svg;
}


function codewords(bytes, version) {
  const [eccLen, ...groups] = BLOCKS[version];
  const total = dataWords(version);
  const data = [0x40 | (bytes.length >> 4)];
  [...bytes, null].forEach((b, i) => {
    const prev = i === 0 ? bytes.length : bytes[i - 1];
    data.push(((prev & 15) << 4) | (b == null ? 0 : b >> 4));
  });
  for (let pad = 0xec; data.length < total; pad ^= 0xec ^ 0x11) data.push(pad);

  const blocks = [];
  let at = 0;
  groups.forEach(([count, len]) => {
    for (let i = 0; i < count; i++) {
      const part = data.slice(at, at + len);
      blocks.push({ part, ecc: errorCorrection(part, eccLen) });
      at += len;
    }
  });
  const out = [];
  const longest = Math.max(...blocks.map((b) => b.part.length));
  for (let i = 0; i < longest; i++) blocks.forEach((b) => { if (i < b.part.length) out.push(b.part[i]); });
  for (let i = 0; i < eccLen; i++) blocks.forEach((b) => out.push(b.ecc[i]));
  return out;
}

const EXP = [];
const LOG = [];
for (let i = 0, v = 1; i < 255; i++) {
  EXP[i] = v;
  LOG[v] = i;
  v = v << 1 ^ (v & 0x80 ? 0x11d : 0);
}
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

export function errorCorrection(data, length) {
  let gen = [1];
  for (let i = 0; i < length; i++) {
    const next = [...gen, 0];
    gen.forEach((g, k) => { next[k + 1] ^= mul(g, EXP[i]); });
    gen = next;
  }
  const rest = new Array(length).fill(0);
  data.forEach((d) => {
    const factor = d ^ rest.shift();
    rest.push(0);
    for (let k = 0; k < length; k++) rest[k] ^= mul(gen[k + 1], factor);
  });
  return rest;
}


function drawFixed(version) {
  const size = 17 + 4 * version;
  const cells = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, v) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    cells[y][x] = v;
    fixed[y][x] = true;
  };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // 点線
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) { // 3つの角の目印
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const ring = Math.max(Math.abs(dx), Math.abs(dy));
      set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
    }
  }
  const pos = ALIGN[version];
  const last = pos.length - 1;
  pos.forEach((cx, i) => pos.forEach((cy, j) => { // 小さい目印（角の目印と重なる3か所は置かない）
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  for (let i = 0; i < 9; i++) { // 形式の情報を書く場所を空けておく（中身は drawFormat）
    if (i !== 6) { set(8, i, false); set(i, 8, false); }
    if (i < 8) { set(size - 1 - i, 8, false); set(8, size - 1 - i, false); }
  }
  if (version >= 7) { // 型の番号（7型から）
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, ((bits >> i) & 1) === 1);
      set(b, a, ((bits >> i) & 1) === 1);
    }
  }
  return { size, cells, fixed };
}

function drawFormat(cells, mask) {
  const size = cells.length;
  let rem = mask; // 訂正の強さ M は 00
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const bits = ((mask << 10) | rem) ^ 0x5412;
  const on = (i) => ((bits >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) cells[i][8] = on(i);
  cells[7][8] = on(6);
  cells[8][8] = on(7);
  cells[8][7] = on(8);
  for (let i = 9; i < 15; i++) cells[8][14 - i] = on(i);
  for (let i = 0; i < 8; i++) cells[8][size - 1 - i] = on(i);
  for (let i = 8; i < 15; i++) cells[size - 15 + i][8] = on(i);
  cells[size - 8][8] = true; // いつも黒
}

function placeData({ size, cells, fixed }, words) {
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
        if (fixed[y][x] || i >= words.length * 8) continue;
        cells[y][x] = ((words[i >> 3] >> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }
}

function penalty(cells) {
  const size = cells.length;
  let score = 0;
  let black = 0;
  const lines = [...cells, ...cells.map((_, x) => cells.map((row) => row[x]))];
  for (const line of lines) {
    const text = line.map((v) => (v ? '1' : '0')).join('');
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    for (let i = 0; i + 11 <= size; i++) {
      const part = text.slice(i, i + 11);
      if (part === '10111010000' || part === '00001011101') score += 40;
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (cells[y][x]) black++;
    if (x + 1 < size && y + 1 < size && cells[y][x] === cells[y][x + 1] && cells[y][x] === cells[y + 1][x] && cells[y][x] === cells[y + 1][x + 1]) score += 3;
  }
  return score + Math.floor(Math.abs((black * 20) / (size * size) - 10)) * 10;
}
