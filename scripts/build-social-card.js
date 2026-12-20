/* Draws the 1200 x 630 link-preview image, dist/assets/social-card.jpg, from the portrait and the heading font.
   Run after changing either:  node scripts/build-social-card.js
   Needs playwright-core (npm install --prefix tests/browser) and Microsoft Edge, or set BROWSER_CHANNEL. */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
let chromium;
try { ({ chromium } = require(require.resolve('playwright-core', { paths: [path.join(root, 'tests', 'browser')] }))); }
catch { ({ chromium } = require('playwright-core')); }

const data = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;

// Black card with white lettering. The portrait's white studio background is cut away and replaced by a
// white cut-out outline around the figure; the figure itself is only converted to grayscale.
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Display;src:url(${data('dist/assets/channa-geometry.ttf', 'font/ttf')})}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#000;color:#fff;font-family:Display;position:relative}
img{display:none}canvas{position:absolute;left:0;top:0}
.text{position:absolute;left:84px;top:0;height:630px;display:flex;flex-direction:column;justify-content:center}
h1{margin:0;font-weight:400;font-size:132px;line-height:1.12;letter-spacing:.055em}
.rule{width:120px;height:6px;background:#fff;margin:34px 0 30px}
p{margin:0;font-size:45px;line-height:1.5;letter-spacing:.045em;white-space:nowrap;-webkit-text-stroke:1.1px #fff}
</style><img src="${data('source-assets/artwork/profile.webp', 'image/jpeg')}" alt=""><canvas width="1200" height="630"></canvas>
<div class="text"><h1>Ajitesh<br>Channa</h1><div class="rule"></div><p>Filmmaker · Writer ·<br>Creative Storyteller</p></div>`;

// Runs in the page. Background = near-white pixels connected to the edge of the photo.
function drawPortrait() {
  const img = document.images[0], w = img.naturalWidth, h = img.naturalHeight;
  const cut = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const c = cut.getContext('2d');
  c.filter = 'grayscale(1) brightness(1.02) contrast(1.06)';
  c.drawImage(img, 0, 0);
  const plain = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
  plain.drawImage(img, 0, 0);
  const rgb = plain.getImageData(0, 0, w, h).data, shown = c.getImageData(0, 0, w, h);
  const seen = new Uint8Array(w * h), stack = [];
  const visit = (i) => {
    if (!seen[i] && Math.min(rgb[i * 4], rgb[i * 4 + 1], rgb[i * 4 + 2]) >= 236) { seen[i] = 1; stack.push(i); }
  };
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop(), x = i % w;
    shown.data[i * 4 + 3] = 0;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
  c.putImageData(shown, 0, 0);

  const white = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const s = white.getContext('2d');
  s.drawImage(cut, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#fff';
  s.fillRect(0, 0, w, h);

  // Same size and place as before: 600px high, standing on the bottom edge.
  const card = document.querySelector('canvas').getContext('2d');
  const height = 600, width = w * height / h, left = 541, top = 630 - height, outline = 8;
  card.imageSmoothingQuality = 'high';
  for (let a = 0; a < 64; a++) {
    const turn = a / 64 * 2 * Math.PI;
    card.drawImage(white, left + outline * Math.cos(turn), top + outline * Math.sin(turn), width, height);
  }
  card.drawImage(cut, left, top, width, height);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate(() => Promise.all([document.fonts.ready, document.images[0].decode()]));
  await page.evaluate(drawPortrait);
  const target = path.join(root, 'dist', 'assets', 'social-card.jpg');
  await page.screenshot({ path: target, type: 'jpeg', quality: 88 });
  await browser.close();
  console.log(`Wrote dist/assets/social-card.jpg (${fs.statSync(target).size} bytes)`);
})().catch((error) => { console.error(error.message); process.exit(1); });
