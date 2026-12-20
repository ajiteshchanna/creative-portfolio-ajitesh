/* Every image and font the page asks for must exist, including the generated copies.
   Run: node --test tests/assets.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { jobs, assets, out } = require('../scripts/optimize-images.js');

const dist = path.resolve(assets, '..');

test('every cover, icon and avatar has its optimized copies', () => {
  const missing = jobs().filter((job) => !fs.existsSync(path.join(out, job.to))).map((job) => job.to);
  assert.deepEqual(missing, [], 'run: node scripts/optimize-images.js');
});

test('every file named in the page exists', () => {
  const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const poems = fs.readFileSync(path.join(assets, 'writings/poetry/poems.js'), 'utf8');
  const named = [
    ...[...page.matchAll(/["'(](assets\/[^"'()\s]+\.\w+)/g)].map((m) => m[1]),
    ...[...poems.matchAll(/file:"([^"]+)"/g)].map((m) => 'assets/writings/poetry/' + m[1]),
  ];
  assert.ok(named.length > 40);
  assert.deepEqual(named.filter((file) => !fs.existsSync(path.join(dist, file))), []);
});
