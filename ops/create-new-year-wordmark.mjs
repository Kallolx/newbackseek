// Create the universal, transparent New Year wordmark from the original brand art.
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

async function createWordmark() {
  const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'brand');
  const { data, info } = await sharp(path.join(directory, 'backpage-new-logo.png'))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const main = new Uint8Array(width * height);
  const small = new Uint8Array(width * height);
  for (let p = 0; p < main.length; p++) {
    const i = p * 4;
    const [r, g, b, a] = data.subarray(i, i + 4);
    if (a < 48 || b <= r * 1.3 || b <= g * 1.15) continue;
    const x = p % width, y = Math.floor(p / width);
    const isSwoosh = y > 530 || (x > 1100 && y > 480);
    (isSwoosh ? small : main)[p] = a;
  }

  // Separable dilation keeps the outline even around the original letter shapes.
  function expand(mask, radius) {
    const horizontal = new Uint8Array(mask.length);
    const result = new Uint8Array(mask.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let value = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        if (x + dx >= 0 && x + dx < width) value = Math.max(value, mask[y * width + x + dx]);
      }
      horizontal[y * width + x] = value;
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let value = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        if (y + dy >= 0 && y + dy < height) value = Math.max(value, horizontal[(y + dy) * width + x]);
      }
      result[y * width + x] = value;
    }
    return result;
  }
  const mainEdge = expand(main, 9);
  const smallEdge = expand(small, 4);
  const outline = Buffer.alloc(width * height * 4, 255);
  for (let p = 0; p < main.length; p++) outline[p * 4 + 3] = Math.max(mainEdge[p], smallEdge[p]);

  const decorations = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="2172" height="724" viewBox="0 0 2172 724">
    <g fill="#e9b54b" stroke="#bd8831" stroke-width="2" stroke-linejoin="round">
      <path d="M190 54 Q195 87 223 93 Q195 99 190 133 Q185 99 157 93 Q185 87 190 54Z"/>
      <path d="M266 102 Q269 117 283 121 Q269 125 266 141 Q262 125 249 121 Q262 117 266 102Z"/>
      <path d="M1083 75 Q1088 99 1108 104 Q1088 109 1083 133 Q1078 109 1058 104 Q1078 99 1083 75Z"/>
      <path d="M1998 91 Q2002 110 2019 114 Q2002 118 1998 137 Q1994 118 1977 114 Q1994 110 1998 91Z"/>
    </g>
    <g fill="none" stroke="#e9b54b" stroke-width="4" stroke-linecap="round">
      <path d="M101 99 l-15 -7 M133 58 l-7 -13 M228 52 l8 -15 M1035 86 l-12 -9 M1129 72 l8 -12 M2040 91 l10 -10"/>
    </g>
    <path d="M353 221 Q500 126 665 129 Q822 131 948 210 Q808 145 664 145 Q500 141 353 221Z" fill="#f4fbff" stroke="#c9e4f3" stroke-width="2"/>
  </svg>`);
  const base = await sharp(outline, { raw: { width, height, channels: 4 } })
    .composite([{ input: data, raw: { width, height, channels: 4 } }]).png().toBuffer();
  await sharp(base).composite([{ input: decorations }]).png()
    .toFile(path.join(directory, 'backpage-new-year.png'));
}
createWordmark().catch(error => { console.error(error); process.exitCode = 1; });
