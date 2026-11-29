/**
 * Minimal ISO/IEC 18004 QR Code encoder (Versions 1-5, Byte mode, ECC Level L, single RS block).
 * Zero external dependencies — shared by the in-game QR pairing modal, terminal CLI, and SVG pair page.
 */

const VERSIONS = [
  { v: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] },
  { v: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
  { v: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
  { v: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
  { v: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] },
];

function gfMul(a, b) {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >>> 7) * 0x11d);
    if ((b >>> i) & 1) r ^= a;
  }
  return r;
}

function rsGenerator(degree) {
  let poly = new Uint8Array(degree);
  poly[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      poly[j] = gfMul(poly[j], root) ^ (j + 1 < degree ? poly[j + 1] : 0);
    }
    root = gfMul(root, 0x02);
  }
  return poly;
}

function rsRemainder(data, ecBytes) {
  const gen = rsGenerator(ecBytes);
  const rem = new Uint8Array(ecBytes);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecBytes - 1] = 0;
    for (let i = 0; i < ecBytes; i++) rem[i] ^= gfMul(gen[i], factor);
  }
  return rem;
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function formatBits(mask) {
  // ECC Level L = 01
  const data = (0b01 << 3) | (mask & 7);
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function penalty(grid, size) {
  let score = 0;
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) run++;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    if (run >= 5) score += run - 2;
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (grid[r][c] === grid[r - 1][c]) run++;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    if (run >= 5) score += run - 2;
  }
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

/** Encodes a UTF-8 string (up to 106 bytes) into a 2D boolean QR matrix (`true` = dark module). */
export function encodeQr(text) {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((s) => bytes.length <= s.dataBytes - 2);
  if (!spec) throw new Error(`QR payload too long (${bytes.length} bytes, max 106)`);

  // Build bit stream: Byte mode (0100) + 8-bit length + payload + terminator + padding
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const capBits = spec.dataBytes * 8;
  pushBits(0, Math.min(4, capBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  for (let padIdx = 0; bits.length < capBits; padIdx++) {
    pushBits(padIdx % 2 === 0 ? 0xec : 0x11, 8);
  }

  const data = new Uint8Array(spec.dataBytes);
  for (let i = 0; i < spec.dataBytes; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
    data[i] = v;
  }
  const ec = rsRemainder(data, spec.ecBytes);
  const codewords = new Uint8Array(data.length + ec.length);
  codewords.set(data, 0);
  codewords.set(ec, data.length);

  const { size, align } = spec;
  const base = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
  const setFunc = (r, c, dark) => { base[r][c] = dark; isFunc[r][c] = true; };

  // Finder patterns + separators
  const drawFinder = (cr, cc) => {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const r = cr + dr, c = cc + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const d = Math.max(Math.abs(dr), Math.abs(dc));
        setFunc(r, c, d !== 2 && d !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (Versions 2-5)
  for (const r of align) {
    for (const c of align) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Reserve format info + fixed dark module
  const applyFormat = (grid, mask) => {
    const fb = formatBits(mask);
    for (let i = 0; i <= 5; i++) grid[i][8] = Boolean((fb >>> i) & 1);
    grid[7][8] = Boolean((fb >>> 6) & 1);
    grid[8][8] = Boolean((fb >>> 7) & 1);
    grid[8][7] = Boolean((fb >>> 8) & 1);
    for (let i = 9; i < 15; i++) grid[8][14 - i] = Boolean((fb >>> i) & 1);
    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = Boolean((fb >>> i) & 1);
    for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = Boolean((fb >>> i) & 1);
    grid[size - 8][8] = true;
  };
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { isFunc[i][8] = true; isFunc[8][i] = true; }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = true;
    isFunc[size - 1 - i][8] = true;
  }

  // Zigzag codeword placement
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        const dark = bitIdx < codewords.length * 8
          ? Boolean((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1)
          : false;
        base[r][c] = dark;
        bitIdx++;
      }
    }
  }

  // Pick lowest-penalty mask (0..7)
  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const g = base.map((row, r) => row.map((v, c) => (isFunc[r][c] ? v : v !== maskBit(m, r, c))));
    applyFormat(g, m);
    const s = penalty(g, size);
    if (s < bestScore) {
      bestScore = s;
      bestGrid = g;
    }
  }
  return bestGrid;
}

/** Renders a QR matrix into compact Unicode half-blocks (white background, dark modules) for terminals. */
export function renderQrTerminal(text, quiet = 2) {
  const m = encodeQr(text);
  const n = m.length;
  const total = n + quiet * 2;
  const at = (r, c) => (r >= quiet && r < n + quiet && c >= quiet && c < n + quiet ? m[r - quiet][c - quiet] : false);
  const lines = [];
  for (let r = 0; r < total; r += 2) {
    let line = "  ";
    for (let c = 0; c < total; c++) {
      const top = at(r, c);
      const bot = r + 1 < total ? at(r + 1, c) : false;
      // Inverted colors for dark terminal backgrounds: light modules use full/half white blocks
      line += top && bot ? " " : top ? "▄" : bot ? "▀" : "█";
    }
    lines.push(line);
  }
  return lines.join("\n");
}

/** Renders a crisp vector SVG QR code (dark modules on light card) for browser pairing screens. */
export function renderQrSvg(text, quiet = 3) {
  const m = encodeQr(text);
  const n = m.length;
  const total = n + quiet * 2;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (m[r][c]) rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fffaf0"/><g fill="#120a1f">${rects.join("")}</g></svg>`;
}
