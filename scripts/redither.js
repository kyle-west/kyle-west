// Rewrites the <mask id="dither"> in a banner SVG with a 4-tone ordered dither:
// blocks are transparent, 33% opaque, 67% opaque, or solid, chosen with an
// 8x8 Bayer matrix (plus a per-row jitter) so the left/right edges fade into
// the page background.
//
// Usage: node scripts/redither.js assets/banner-v2-jitter.svg
// Edits the file in place. The SVG must already contain a <mask id="dither">
// applied to its content (banner-v2-orig.svg predates it and has none).
const fs = require('fs');

const FILE = process.argv[2];
const W = 1280;
const H = 440;
const BLOCK = 10;
const EDGE_COLS = 12;       // 120px each side; the tagline starts at x~126
// 8x8 rather than 4x4: the gradient steps every 4 columns, and a 4-wide
// matrix lines up with that and leaves solid vertical stripes.
const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const N = 8;
const BAYER = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) =>
  4 * B4[y % 4][x % 4] + [[0, 2], [3, 1]][Math.floor(y / 4)][Math.floor(x / 4)]));
const TONES = [0, 0.34, 0.67, 1]; // page shows through, blend 1, blend 2, solid

// Every block in a column would otherwise share one density, and the columns
// that land on a pure tone read as vertical stripes. A fixed per-row nudge
// (up to +-1 block) staggers the gradient so the edge dissolves instead.
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const JITTER = 1;

let blocks = '';
for (let row = 0; row * BLOCK < H; row++) {
  const shift = [(rand() * 2 - 1) * JITTER, (rand() * 2 - 1) * JITTER]; // left, right
  for (let c = 0; c < EDGE_COLS; c++) {
    // choose between the two nearest tones, with the Bayer cell as threshold
    for (const [side, x] of [[0, c * BLOCK], [1, W - (c + 1) * BLOCK]]) {
      // 0 at the outer edge -> 1 inside; the innermost column stays near solid
      const density = Math.max(0, Math.min(1, (c + 0.5 + shift[side]) / EDGE_COLS));
      const scaled = density * (TONES.length - 1);
      const lower = Math.min(TONES.length - 2, Math.floor(scaled));
      const bx = x > W / 2 ? N - 1 - (c % N) : c % N; // mirror the pattern on the right
      const step = (BAYER[row % N][bx] + 0.5) / (N * N) < scaled - lower ? 1 : 0;
      const tone = TONES[Math.min(TONES.length - 1, lower + step)];
      if (tone > 0) {
        blocks += `<rect x="${x}" y="${row * BLOCK}" width="${BLOCK}" height="${BLOCK}"${tone < 1 ? ` fill-opacity="${tone}"` : ''}/>`;
      }
    }
  }
}

// crispEdges turns off anti-aliasing so neighbouring blocks tile without
// seams (partly transparent blocks can't overlap to hide them).
const mask = `<mask id="dither" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <g fill="#fff" shape-rendering="crispEdges"><rect x="${EDGE_COLS * BLOCK}" width="${W - 2 * EDGE_COLS * BLOCK}" height="${H}"/>${blocks}</g>
    </mask>`;

const svg = fs.readFileSync(FILE, 'utf8');
const re = /<mask id="dither"[\s\S]*?<\/mask>/;
if (!re.test(svg)) throw new Error('no dither mask found');
fs.writeFileSync(FILE, svg.replace(re, mask));
console.log('rewrote mask in', FILE);
