/* Every file the page asks for must exist, the originals must be unchanged and none may sit in dist/.
   Run: node --test tests/assets.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { jobs, root, source, out } = require('../scripts/optimize-images.js');

const dist = path.join(root, 'dist');
const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const poems = fs.readFileSync(path.join(dist, 'assets/writings/poetry/poems.js'), 'utf8');
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'));

test('every cover, icon and avatar has its optimized copies, and nothing else is left over', () => {
  assert.deepEqual(files(out).filter((f) => !f.startsWith('fonts/')).sort(), jobs().map((job) => job.to).sort(),
    'run: node scripts/optimize-images.js');
});

test('every file named in the page exists', () => {
  const named = [...page.matchAll(/["'(](assets\/[^"'()\s]+\.\w+)/g)].map((m) => m[1]);
  assert.ok(named.length >= 15);
  assert.deepEqual(named.filter((file) => !fs.existsSync(path.join(dist, file))), []);
});

test('every cover named in the page has both widths', () => {
  const covers = [
    ...[...page.matchAll(/cover:"([^"]+)"/g)].map((m) => m[1]),
    ...[...poems.matchAll(/file:"([^"]+)"/g)].map((m) => 'writings/poetry/' + m[1]),
  ];
  assert.equal(covers.length, 29);
  const missing = covers.flatMap((c) => [640, 1280].map((w) => `${c}-${w}.webp`)).filter((f) => !fs.existsSync(path.join(out, f)));
  assert.deepEqual(missing, []);
});

test('original artwork and fonts match their recorded fingerprints', () => {
  const recorded = fs.readFileSync(path.join(root, 'source-assets/SHA256SUMS'), 'utf8').trim().split(/\r?\n/)
    .map((line) => line.split('  '));
  const wrong = recorded.filter(([hash, file]) => !fs.existsSync(path.join(root, file)) ||
    crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex') !== hash).map(([, file]) => file);
  assert.deepEqual(wrong, []);
  const listed = new Set(recorded.map(([, file]) => file));
  assert.deepEqual(files(source).map((f) => 'source-assets/artwork/' + f).filter((f) => !listed.has(f)), []);
});

test('dist holds only what the site serves', () => {
  assert.deepEqual(files(dist).sort().filter((f) => !f.startsWith('assets/optimized/')), [
    'assets/arvo-OFL.txt', 'assets/arvo-bold.ttf', 'assets/arvo-regular.ttf', 'assets/channa-geometry.ttf',
    'assets/favicon.svg', 'assets/noto-serif-devanagari-OFL.txt', 'assets/noto-serif-devanagari.ttf',
    'assets/social-card.jpg', 'assets/writings/poetry/poems.js', 'index.html', 'robots.txt',
  ].concat(fs.existsSync(path.join(dist, 'sitemap.xml')) ? ['sitemap.xml'] : []));
});
