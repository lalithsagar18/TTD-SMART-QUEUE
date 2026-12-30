/** Small QR encoder: error correction M, versions 1-6. Capital letters and digits pack tighter (154) than other text (106). */
const COMPACT = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

// [data codewords, error codewords per block, blocks]
const VERSIONS = [
  [16, 10, 1],
  [28, 16, 1],
  [44, 26, 1],
  [64, 18, 2],
  [86, 24, 2],
  [108, 16, 4],
];

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function errorWords(data: number[], n: number) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((c, j) => {
      next[j] ^= c;
      next[j + 1] ^= mul(c, EXP[i]);
    });
    gen = next;
  }
  const rem = new Array(n).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < n; i++) rem[i] ^= mul(gen[i + 1], factor);
  }
  return rem as number[];
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penalty(m: boolean[][]) {
  const n = m.length;
  let score = 0;
  let dark = 0;
  for (let a = 0; a < n; a++) {
    for (const line of [m[a], m.map((row) => row[a])]) {
      let run = 1;
      for (let i = 1; i <= n; i++) {
        if (i < n && line[i] === line[i - 1]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
    }
    for (let b = 0; b < n; b++) {
      if (m[a][b]) dark++;
      if (a < n - 1 && b < n - 1 && m[a][b] === m[a + 1][b] && m[a][b] === m[a][b + 1] && m[a][b] === m[a + 1][b + 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

export function qrMatrix(text: string): boolean[][] {
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  const at = [...text].map((c) => COMPACT.indexOf(c));
  if (at.every((i) => i >= 0)) {
    push(2, 4); // alphanumeric mode: two characters in eleven bits
    push(at.length, 9);
    for (let i = 0; i < at.length; i += 2) {
      if (i + 1 < at.length) push(at[i] * 45 + at[i + 1], 11);
      else push(at[i], 6);
    }
  } else {
    const bytes = Array.from(new TextEncoder().encode(text));
    push(4, 4); // byte mode
    push(bytes.length, 8);
    bytes.forEach((b) => push(b, 8));
  }
  const v = VERSIONS.findIndex(([d]) => bits.length <= d * 8);
  if (v < 0) throw new Error('Text is too long for this QR code');
  const [dataLen, eccLen, blocks] = VERSIONS[v];
  push(0, Math.min(4, dataLen * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0; data.length < dataLen; pad++) data.push(pad % 2 ? 0x11 : 0xec);

  const size = dataLen / blocks;
  const dataBlocks = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size));
  const eccBlocks = dataBlocks.map((b) => errorWords(b, eccLen));
  const words: number[] = [];
  for (let i = 0; i < size; i++) dataBlocks.forEach((b) => words.push(b[i]));
  for (let i = 0; i < eccLen; i++) eccBlocks.forEach((b) => words.push(b[i]));

  const n = 21 + 4 * v;
  const m: (boolean | null)[][] = Array.from({ length: n }, () => new Array(n).fill(null));
  const set = (r: number, c: number, on: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) m[r][c] = on;
  };
  const finder = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++)
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const ring = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        set(r + dr, c + dc, inside && (ring || core));
      }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  if (v > 0) {
    const p = n - 7;
    for (let dr = -2; dr <= 2; dr++)
      for (let dc = -2; dc <= 2; dc++) set(p + dr, p + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  for (let i = 8; i < n - 8; i++) {
    m[6][i] = i % 2 === 0;
    m[i][6] = i % 2 === 0;
  }
  for (let i = 0; i < 9; i++) {
    if (m[8][i] === null) m[8][i] = false;
    if (m[i][8] === null) m[i][8] = false;
  }
  for (let i = 0; i < 8; i++) {
    m[8][n - 1 - i] = false;
    m[n - 1 - i][8] = false;
  }

  const reserved = m.map((row) => row.map((cell) => cell !== null));
  let bit = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) {
      const r = ((right + 1) & 2) === 0 ? n - 1 - i : i;
      for (const c of [right, right - 1]) {
        if (reserved[r][c]) continue;
        m[r][c] = bit < words.length * 8 ? ((words[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1 : false;
        bit++;
      }
    }
  }

  const finish = (mask: number) => {
    const out = m.map((row, r) => row.map((cell, c) => (reserved[r][c] ? !!cell : !!cell !== MASKS[mask](r, c))));
    let rem = mask; // level M is 00, so the data bits are just the mask number
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmt = ((mask << 10) | rem) ^ 0x5412;
    const bitAt = (i: number) => ((fmt >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) out[i][8] = bitAt(i);
    out[7][8] = bitAt(6);
    out[8][8] = bitAt(7);
    out[8][7] = bitAt(8);
    for (let i = 9; i < 15; i++) out[8][14 - i] = bitAt(i);
    for (let i = 0; i < 8; i++) out[8][n - 1 - i] = bitAt(i);
    for (let i = 8; i < 15; i++) out[n - 15 + i][8] = bitAt(i);
    out[n - 8][8] = true;
    return out;
  };

  let best = finish(0);
  let bestScore = penalty(best);
  for (let mask = 1; mask < 8; mask++) {
    const candidate = finish(mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}
