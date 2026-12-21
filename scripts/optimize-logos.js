/* Builds the institution logos shown in Education & Training into dist/assets/institutions/.
   Originals live in source-assets/artwork/education/ and are only read.
   - ftii.svg is kept as a vector: editor metadata, namespaces and comments are removed so the file is self-contained
     (one <svg>, no scripts, no external references); the artwork path is unchanged.
   - gsv.png and nsd.png are resized to 3x their drawn size (132px, aspect ratio kept, never enlarged) and recompressed
     losslessly as PNG, keeping transparency.
   Run:  node scripts/optimize-logos.js     Needs the "sharp" package (set SHARP to its folder if installed elsewhere). */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'source-assets', 'artwork', 'education');
const out = path.join(root, 'dist', 'assets', 'institutions');
const SIZE = 132;
const PNGS = ['gsv.png', 'nsd.png'];

function cleanSvg(text) {
  return text
    .replace(/<\?xml[^>]*\?>\s*/g, '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+xmlns:(?!xlink)\w+="[^"]*"/g, '')                       // dc, cc, rdf, svg, sodipodi, inkscape
    .replace(/\s+(?:sodipodi|inkscape):[\w-]+="[^"]*"/g, '')
    .replace(/\s+id="[^"]*"/g, '')
    .replace(/\s+version="[^"]*"/g, '')
    .replace(/\s+stroke-width="[^"]*"/g, '').replace(/;?stroke-width:[^;"]*/g, '')
    .replace(/\s+/g, ' ').replace(/ >/g, '>').replace(/> </g, '><').trim() + '\n';
}

async function main() {
  const sharp = require(process.env.SHARP || 'sharp');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'ftii.svg'), cleanSvg(fs.readFileSync(path.join(source, 'ftii.svg'), 'utf8')));
  for (const name of PNGS) {
    await sharp(path.join(source, name)).resize({ width: SIZE, height: SIZE, fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true }).toFile(path.join(out, name));
  }
}

module.exports = { cleanSvg, out, source, PNGS, SIZE };
if (require.main === module) main().then(() => console.log('institution logos written to dist/assets/institutions/'), (e) => { console.error(e); process.exit(1); });
