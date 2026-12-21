/* Writes web-sized WebP copies of the site's images to dist/assets/optimized/. Originals live in source-assets/artwork/,
   outside the deployed folder, and are only read.
   Run after adding or changing an image:  node scripts/optimize-images.js
   Needs the "sharp" package. Set SHARP to its folder if it is installed somewhere else. */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'source-assets', 'artwork');
const out = path.join(root, 'dist', 'assets', 'optimized');

// Covers come in two widths. Small cards use 640; Selected Work and high-density screens use 1280.
const COVER_DIRS = ['films', 'writings/articles', 'writings/stories', 'writings/poetry'];
const COVER_WIDTHS = [640, 1280];
// Fitted inside a square of this size, about three times the largest size each is drawn at.
const SINGLE = {
  'profile.webp': 640,
  'branding/profile-creative.jpeg': 480, // alternate portrait shown by the ink reveal (output: branding/profile-creative.webp)
  'toolkit/bandlab.png': 128, 'toolkit/chatgpt.png': 128, 'toolkit/claude.png': 128,
  'toolkit/fade-in.png': 256, // shown enlarged (scale 2.28) to crop its margins
  'toolkit/notion.webp': 128, 'toolkit/premiere-pro.webp': 128, 'toolkit/waveform.png': 128,
};

function jobs() {
  const list = [];
  for (const dir of COVER_DIRS) {
    for (const name of fs.readdirSync(path.join(source, dir)).filter((n) => /\.(png|jpe?g)$/i.test(n)).sort()) {
      for (const width of COVER_WIDTHS) {
        list.push({ from: `${dir}/${name}`, to: `${dir}/${name.replace(/\.\w+$/, '')}-${width}.webp`,
          resize: { width, withoutEnlargement: true }, quality: 86 });
      }
    }
  }
  for (const [from, size] of Object.entries(SINGLE)) {
    list.push({ from, to: from.replace(/\.\w+$/, '.webp'),
      resize: { width: size, height: size, fit: 'inside', withoutEnlargement: true }, quality: 92 });
  }
  return list;
}

async function build({ from, to, resize, quality }) {
  const sharp = require(process.env.SHARP || 'sharp');
  const target = path.join(out, to);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // smartSubsample keeps coloured lettering (red or pink on dark) from smearing.
  await sharp(path.join(source, from)).resize(resize).webp({ quality, smartSubsample: true, effort: 6 }).toFile(target);
}

if (require.main === module) {
  Promise.all(jobs().map(build)).then(() => console.log(`Wrote ${jobs().length} files to dist/assets/optimized/`))
    .catch((error) => { console.error(error.message); process.exit(1); });
}

module.exports = { jobs, root, source, out };
