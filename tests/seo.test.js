/* Search and link-preview metadata. Run: node --test tests/seo.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { apply } = require('../scripts/set-site-url.js');

const dist = path.resolve(__dirname, '..', 'dist');
const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const robots = fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8');
const meta = (key, html = page) => [...html.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, 'g'))].map((m) => m[1]);
const jsonld = (html = page) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const TITLE = 'Ajitesh Channa — Filmmaker, Writer and Creative Storyteller';

// Width and height from a JPEG's frame header.
function jpegSize(buffer) {
  for (let i = 2; i < buffer.length; i += 2 + buffer.readUInt16BE(i + 2)) {
    if (buffer[i + 1] >= 0xc0 && buffer[i + 1] <= 0xc2) return [buffer.readUInt16BE(i + 7), buffer.readUInt16BE(i + 5)];
  }
}

test('title and description', () => {
  assert.equal(page.match(/<title>(.*?)<\/title>/)[1], TITLE);
  const [description] = meta('description');
  assert.ok(description.length >= 70 && description.length <= 160, String(description.length));
});

test('each sharing tag appears once and agrees with the title and description', () => {
  for (const key of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:image', 'og:image:alt',
    'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
    assert.equal(meta(key).length, 1, key);
  }
  assert.deepEqual([meta('og:title')[0], meta('twitter:title')[0]], [TITLE, TITLE]);
  assert.deepEqual([meta('og:description')[0], meta('twitter:description')[0]], [meta('description')[0], meta('description')[0]]);
  assert.equal(meta('twitter:card')[0], 'summary_large_image');
});

test('the sharing image exists, is 1200 x 630 and is small enough for chat previews', () => {
  const image = new URL(meta('og:image')[0], 'https://site.invalid/');
  assert.equal(new URL(meta('twitter:image')[0], 'https://site.invalid/').pathname, image.pathname);
  const file = fs.readFileSync(path.join(dist, image.pathname));
  assert.deepEqual(jpegSize(file), [1200, 630]);
  assert.deepEqual([meta('og:image:width')[0], meta('og:image:height')[0]], ['1200', '630']);
  assert.ok(file.length < 300 * 1024, String(file.length));
});

test('structured data describes the person and the website, with the profiles the page links to', () => {
  const data = jsonld();
  assert.equal(data['@context'], 'https://schema.org');
  const [person, website] = data['@graph'];
  assert.deepEqual([person['@type'], website['@type']], ['Person', 'WebSite']);
  assert.equal(website.author['@id'], person['@id']);
  // The profiles shown on the page: the footer's (rel="me") and the hero's LinkedIn, which only the hero links to.
  const footer = [...page.matchAll(/href="(https:[^"]+)" target="_blank" rel="me /g)].map((m) => m[1]);
  const linkedin = [...page.matchAll(/href="(https:\/\/www\.linkedin\.com\/[^"]+)" target="_blank" rel="noopener noreferrer"/g)].map((m) => m[1]);
  assert.equal(footer.length, 3);
  assert.deepEqual(linkedin, ['https://www.linkedin.com/in/ajiteshchanna/']);
  assert.deepEqual(person.sameAs, [...linkedin, ...footer]);
  assert.ok(fs.existsSync(path.join(dist, new URL(person.image, 'https://site.invalid/').pathname)));
});

test('robots.txt allows the site and keeps crawlers off the endpoint', () => {
  assert.match(robots, /^User-agent: \*/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
  assert.doesNotMatch(robots, /^Disallow: \/$/m);
  assert.doesNotMatch(page, /noindex/);
});

test('setting the production address fills in every full URL and can be repeated', () => {
  const once = apply({ page, robots }, 'https://first.example');
  const twice = apply(once, 'https://second.example/');
  for (const [result, site] of [[once, 'https://first.example'], [twice, 'https://second.example']]) {
    assert.deepEqual(result.page.match(/<link rel="canonical"[^>]*>/g), [`<link rel="canonical" href="${site}/">`]);
    assert.deepEqual(meta('og:url', result.page), [`${site}/`]);
    assert.deepEqual([...meta('og:image', result.page), ...meta('twitter:image', result.page)],
      [`${site}/assets/social-card.jpg`, `${site}/assets/social-card.jpg`]);
    const [person, website] = jsonld(result.page)['@graph'];
    assert.deepEqual([person.url, person['@id'], website.author['@id']], [`${site}/`, `${site}/#person`, `${site}/#person`]);
    assert.equal(person.image, `${site}/assets/optimized/profile.webp`);
    assert.deepEqual(result.robots.match(/^Sitemap: .*$/gm), [`Sitemap: ${site}/sitemap.xml`]);
    assert.match(result.sitemap, new RegExp(`<loc>${site}/</loc>`));
  }
  for (const bad of ['http://a.example', 'https://a.example/page', 'a.example', undefined]) {
    assert.throws(() => apply({ page, robots }, bad), String(bad));
  }
});
