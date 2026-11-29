// main.ts — "The World Today": a one-page newspaper front page summing up
// Sunday 29 November 2026, drawn programmatically and written to /output/entry.png.
// Node 22, standard library only. No network. Fully deterministic: the same
// bytes on every run. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The page: a masthead, one lead story (Spain votes), four more stories
// (Taiwan, Hormuz, Myanmar, Kuwait) and an "also in the news" strip.
// All news text is baked into this file; the picture is drawn pixel by pixel
// with a small built-in 5x7 bitmap font and a hand-rolled PNG encoder.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// ---------------------------------------------------------------------------
// CRC32 (PNG chunks) and the PNG encoder
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

/** Encode raw RGB pixels (width*height*3 bytes) as a PNG. Deterministic. */
function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // filter: none
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Canvas: an RGB pixel buffer with rectangle / text drawing
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

const PAPER: RGB = [246, 241, 230];
const INK: RGB = [26, 26, 26];
const NAVY: RGB = [20, 38, 76];
const GOLD: RGB = [201, 162, 39];
const RED: RGB = [179, 39, 30];
const BLUE: RGB = [31, 78, 121];
const GREEN: RGB = [46, 107, 52];
const TEAL: RGB = [14, 107, 107];
const GRAY: RGB = [107, 107, 107];

class Canvas {
  readonly width: number;
  readonly height: number;
  readonly px: Uint8Array;

  constructor(width: number, height: number, bg: RGB) {
    this.width = width;
    this.height = height;
    this.px = new Uint8Array(width * height * 3);
    this.fillRect(0, 0, width, height, bg);
  }

  setPixel(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }

  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(this.width, x + w);
    const y1 = Math.min(this.height, y + h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * this.width + xx) * 3;
        this.px[i] = c[0];
        this.px[i + 1] = c[1];
        this.px[i + 2] = c[2];
      }
    }
  }

  hline(x: number, y: number, w: number, c: RGB, thick = 1): void {
    this.fillRect(x, y, w, thick, c);
  }

  vline(x: number, y: number, h: number, c: RGB, thick = 1): void {
    this.fillRect(x, y, thick, h, c);
  }

  /** Hollow rectangle outline, `thick` pixels. */
  strokeRect(x: number, y: number, w: number, h: number, c: RGB, thick = 1): void {
    this.fillRect(x, y, w, thick, c);
    this.fillRect(x, y + h - thick, w, thick, c);
    this.fillRect(x, y, thick, h, c);
    this.fillRect(x + w - thick, y, thick, h, c);
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Each glyph is 7 rows of 5 cells ('#' = on, ' ' = off).
// Written out by hand for this entry; scale multiplies every pixel.
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

// Lowercase (x-height forms; descenders sit on the last row).
const LOWERCASE: Record<string, string[]> = {
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '11110', '10001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01110', '10001', '10000', '10001', '01110'],
  d: ['00001', '00001', '01111', '10001', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01001', '01000', '11110', '01000', '01000', '01000'],
  g: ['00000', '01110', '10001', '10001', '01110', '00100', '01100'],
  h: ['10000', '10000', '11110', '10001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '10010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  n: ['00000', '00000', '11110', '10001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '00000', '10000', '11110', '10001', '11110', '10000'],
  q: ['00000', '00000', '01111', '10001', '10001', '01111', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['01000', '01000', '11110', '01000', '01000', '01000', '00110'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10101', '10101', '10101', '01010'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  y: ['00000', '00000', '10001', '10001', '01111', '00001', '01110'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
};

const DIGITS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

const PUNCT: Record<string, string[]> = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '*': ['00000', '10101', '01110', '10101', '00000', '00000', '00000'],
};

const BLANK: string[] = ['00000', '00000', '00000', '00000', '00000', '00000', '00000'];

function glyph(ch: string): string[] {
  return GLYPHS[ch] ?? LOWERCASE[ch] ?? DIGITS[ch] ?? PUNCT[ch] ?? BLANK;
}

const CHAR_ADVANCE = 6; // 5 px glyph + 1 px gap, times the scale

/** Pixel width of `text` at the given scale. */
function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * CHAR_ADVANCE * scale - scale;
}

/** Draw `text` with its top-left corner at (x, y). Returns the width drawn. */
function drawText(cv: Canvas, text: string, x: number, y: number, scale: number, color: RGB): number {
  let cx = x;
  for (const ch of text) {
    const g = glyph(ch);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row][col] === '1') cv.fillRect(cx + col * scale, y + row * scale, scale, scale, color);
      }
    }
    cx += CHAR_ADVANCE * scale;
  }
  return cx - x - scale;
}

/** Draw `text` centered on `centerX`. */
function drawTextCentered(cv: Canvas, text: string, centerX: number, y: number, scale: number, color: RGB): void {
  drawText(cv, text, centerX - Math.floor(textWidth(text, scale) / 2), y, scale, color);
}

/** Greedy word wrap: split `text` into lines no wider than `maxWidth` px at `scale`. */
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const trial = line === '' ? word : `${line} ${word}`;
    if (textWidth(trial, scale) <= maxWidth || line === '') {
      line = trial;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

/** Draw wrapped lines starting at (x, y); returns the y just below the last line. */
function drawWrapped(
  cv: Canvas,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  scale: number,
  color: RGB,
  lineGap = 5,
): number {
  const lines = wrapText(text, maxWidth, scale);
  const lineHeight = 7 * scale + lineGap;
  lines.forEach((ln, i) => drawText(cv, ln, x, y + i * lineHeight, scale, color));
  return y + lines.length * lineHeight;
}

// ---------------------------------------------------------------------------
// The day's news — verified against reporting from 28-29 November 2026
// (Reuters, The Hindu, CENTCOM, Le Monde, The Economist and wire roundups).
// All text is baked in here; the program reads no network and no files.
// ---------------------------------------------------------------------------

interface Story {
  kicker: string;
  accent: RGB;
  headline: string;
  summary: string;
}

const LEAD: Story = {
  kicker: 'SPAIN - ELECTION DAY',
  accent: RED,
  headline: 'SPAIN VOTES AS FAR RIGHT\nEYES KINGMAKER ROLE',
  summary:
    "38.7 million Spaniards vote today for 350 Congress seats. Polls tip the conservative People's Party to win, with Vox poised to decide the government - a first since Franco.",
};

const STORIES: Story[] = [
  {
    kicker: 'TAIWAN - ELECTIONS',
    accent: BLUE,
    headline: 'KMT WINS LOCAL VOTE AS\nNUCLEAR REFERENDUM PASSES',
    summary:
      'Opposition takes 11 of 22 mayor and county posts. Voters back restarting nuclear power, 62% to 38%.',
  },
  {
    kicker: 'STRAIT OF HORMUZ',
    accent: TEAL,
    headline: 'US DISABLES BLOCKADE SHIP;\nIRAN VOWS REVENGE',
    summary:
      "US forces disable the Pacific Archer in the Gulf of Oman. Tehran threatens action 'from the air and sea'.",
  },
  {
    kicker: 'MYANMAR - CONFLICT',
    accent: RED,
    headline: 'AIRSTRIKES KILL ABOUT 60,\nHIT WEDDING',
    summary:
      'Military jets bomb a wedding in Moe Bye and a school in In Yon. Twenty-one die at the wedding, five of them children.',
  },
  {
    kicker: 'KUWAIT - DRONE ATTACK',
    accent: GREEN,
    headline: 'DRONE DEBRIS KILLS\nTWO ITALIANS',
    summary:
      'Two technicians die as intercepted drones hit a military site. A Kuwaiti and a Pakistani are wounded.',
  },
];

const ALSO: string[] = [
  'Hackers breach Cloud One, the US Air Force flagship cloud platform.',
  'Blast at an Afghan school explosives depot kills 10, wounds 110.',
  'Spain reach the Davis Cup final after beating Great Britain 2-0.',
];

// ---------------------------------------------------------------------------
// Layout — a 1024x1024 front page
// ---------------------------------------------------------------------------

const W = 1024;
const H = 1024;
const MARGIN = 28;
const INNER_W = W - 2 * MARGIN; // 968

function renderPage(): Buffer {
  const cv = new Canvas(W, H, PAPER);
  cv.strokeRect(14, 14, W - 28, H - 28, INK, 3);

  // Masthead: navy band, paper name and the date it sums up.
  cv.fillRect(MARGIN, MARGIN, INNER_W, 122, NAVY);
  drawTextCentered(cv, 'THE WORLD TODAY', W / 2, 46, 8, PAPER);
  drawTextCentered(cv, 'SUNDAY, 29 NOVEMBER 2026', W / 2, 116, 3, GOLD);
  cv.hline(MARGIN, 154, INNER_W, GOLD, 4);

  // Lead story: Spain votes.
  const leadX = MARGIN + 20;
  cv.fillRect(MARGIN, 172, 8, 178, LEAD.accent);
  drawText(cv, LEAD.kicker, leadX, 172, 2, RED);
  let y = 198;
  for (const line of LEAD.headline.split('\n')) {
    drawText(cv, line, leadX, y, 4, INK);
    y += 7 * 4 + 8;
  }
  drawWrapped(cv, LEAD.summary, leadX, 282, INNER_W - 20, 3, INK, 5);
  cv.hline(MARGIN, 400, INNER_W, INK, 2);

  // Four stories in a 2x2 grid.
  const colW = 468;
  const colX = [MARGIN, MARGIN + colW + 32];
  const rowY = [416, 612];
  STORIES.forEach((story, i) => {
    const x = colX[i % 2];
    const top = rowY[Math.floor(i / 2)];
    cv.fillRect(x, top, colW, 6, story.accent);
    drawText(cv, story.kicker, x, top + 16, 2, story.accent);
    let hy = top + 38;
    for (const line of story.headline.split('\n')) {
      drawText(cv, line, x, hy, 3, INK);
      hy += 7 * 3 + 6;
    }
    drawWrapped(cv, story.summary, x, hy, colW, 2, INK, 5);
  });
  cv.hline(MARGIN, 808, INNER_W, INK, 2);

  // "Also in the news" strip.
  drawText(cv, 'ALSO IN THE NEWS', MARGIN, 824, 3, INK);
  let ay = 856;
  for (const item of ALSO) {
    cv.fillRect(MARGIN, ay + 2, 10, 10, GOLD);
    drawText(cv, item, MARGIN + 20, ay, 2, INK);
    ay += 24;
  }

  // Footer: sources and a note that the picture is drawn, not photographed.
  drawTextCentered(
    cv,
    'Sources: Reuters - The Hindu - CENTCOM - Le Monde - The Economist',
    W / 2,
    948,
    2,
    GRAY,
  );
  drawTextCentered(cv, 'Drawn by program - no photographs - 29 November 2026', W / 2, 972, 2, GRAY);

  return encodePng(W, H, cv.px);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = renderPage();
writeFileSync(join(outDir, 'entry.png'), png);
console.log(
  `wrote entry.png: ${png.length} bytes, sha256 ${createHash('sha256').update(png).digest('hex')}`,
);
