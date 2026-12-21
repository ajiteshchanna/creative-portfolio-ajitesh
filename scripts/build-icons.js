/* Writes the site icons from the original logo, source-assets/artwork/branding/ac-logo.png, which is only read.
   The logo is placed, unchanged, centred on a black circle with transparent corners; it is scaled uniformly, never
   stretched, redrawn or recoloured. The circle is sized from the artwork's farthest point, so nothing is ever clipped.
   It also writes dist/assets/intro-logo.webp, the logo's artwork alone as a mask (white where the logo is ink, transparent
   elsewhere), which the opening animation colours to suit the theme.
   Run after replacing the logo:  node scripts/build-icons.js
   Needs the "sharp" package. Set SHARP to its folder if it is installed somewhere else. */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const logo = path.join(root, 'source-assets', 'artwork', 'branding', 'ac-logo.png');
const dist = path.join(root, 'dist');
const CLEARANCE = 0.07; // gap between the artwork's farthest point and the circle's edge, as a share of the circle's radius
const SIZES = { 'favicon-16.png': 16, 'favicon-32.png': 32, 'favicon-48.png': 48, 'apple-touch-icon.png': 180, 'icon-512.png': 512 };
const ICO_SIZES = [16, 32, 48];

/* The logo's artwork, centred, on a black circle with a transparent surround. Returns a PNG buffer of the given size. */
async function render(sharp, size) {
  const { data, info } = await sharp(logo).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [info.width, info.height, -1, -1];
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[y * info.width + x] > 64) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
  // Distance from the artwork's centre to its farthest ink; the circle is just larger than that.
  let far = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (data[y * info.width + x] > 16) far = Math.max(far, Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
  const side = Math.ceil(2 * far * (1 + CLEARANCE)), left = Math.round(cx - side / 2), top = Math.round(cy - side / 2);
  const art = await sharp(logo).removeAlpha().extract({ left: x0, top: y0, width: w, height: h }).toBuffer();
  const square = await sharp({ create: { width: side, height: side, channels: 3, background: '#000000' } })
    .composite([{ input: art, left: x0 - left, top: y0 - top }]).png().toBuffer();
  // The logo is black and white; faint colour fringes from its edges are dropped so the icons are strictly neutral.
  const grey = await sharp(square).greyscale().resize(size, size, { kernel: 'lanczos3' }).raw().toBuffer(); // one channel
  const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
  const alpha = await sharp(circle).greyscale().raw().toBuffer();
  const rgba = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = grey[i]; rgba[i * 4 + 3] = alpha[i]; }
  return sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
}

/* The artwork cropped to its own edges, as white on transparent: the logo's brightness becomes the alpha channel. */
async function renderMask(sharp, width) {
  const { data, info } = await sharp(logo).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [info.width, info.height, -1, -1];
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[y * info.width + x] > 16) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, rgba = Buffer.alloc(w * h * 4, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba[(y * w + x) * 4 + 3] = data[(y0 + y) * info.width + x0 + x];
  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).resize(width, null, { kernel: 'lanczos3' }).webp({ lossless: true, effort: 6 }).toBuffer();
}

/* favicon.ico holding PNG images, which every current browser reads. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head[at] = size; head[at + 1] = size; head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8); head.writeUInt32LE(offset, at + 12); offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

async function main() {
  const sharp = require(process.env.SHARP || 'sharp');
  const made = {};
  for (const size of new Set([...Object.values(SIZES), ...ICO_SIZES])) made[size] = await render(sharp, size);
  fs.mkdirSync(path.join(dist, 'assets', 'icons'), { recursive: true });
  for (const [name, size] of Object.entries(SIZES)) fs.writeFileSync(path.join(dist, 'assets', 'icons', name), made[size]);
  fs.writeFileSync(path.join(dist, 'favicon.ico'), ico(ICO_SIZES.map((size) => ({ size, png: made[size] }))));
  fs.writeFileSync(path.join(dist, 'assets', 'intro-logo.webp'), await renderMask(sharp, 640));
  console.log('icons written to dist/assets/icons/ and dist/favicon.ico; mask to dist/assets/intro-logo.webp');
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { SIZES, ICO_SIZES };
