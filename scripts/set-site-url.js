/* Writes the production address into everything that needs a full URL: the canonical link, the sharing
   metadata, the structured data, dist/sitemap.xml and dist/robots.txt. Safe to run again with a new address.
   Usage: node scripts/set-site-url.js https://example.vercel.app */
const fs = require('node:fs');
const path = require('node:path');

const dist = path.resolve(__dirname, '..', 'dist');

function origin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username) {
    throw new Error('Give only the https address of the site, such as https://example.vercel.app');
  }
  return url.origin;
}

function apply({ page, robots }, address) {
  const site = origin(address);
  const eol = page.includes('\r\n') ? '\r\n' : '\n';

  page = page.replace(/\r?\n<link rel="canonical"[^>]*>|\r?\n<meta property="og:url"[^>]*>/g, '');
  page = page.replace(/(<meta name="description"[^>]*>)/,
    `$1${eol}<link rel="canonical" href="${site}/">${eol}<meta property="og:url" content="${site}/">`);
  page = page.replace(/(<meta (?:property="og:image"|name="twitter:image") content=")(?:https:\/\/[^/"]+)?\//g, `$1${site}/`);

  page = page.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (all, open, json, close) => {
    const data = JSON.parse(json);
    const absolute = (value) => new URL(value.replace(/^https:\/\/[^/]+/, ''), site + '/').href;
    for (const node of data['@graph']) {
      node['@id'] = absolute(node['@id']);
      node.url = `${site}/`;
      if (node.image) node.image = absolute(node.image);
      for (const key of ['author', 'about']) if (node[key]) node[key]['@id'] = absolute(node[key]['@id']);
    }
    return open + eol + JSON.stringify(data, null, 1).replace(/\n/g, eol) + eol + close;
  });

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `  <url><loc>${site}/</loc></url>\n</urlset>\n`;
  robots = robots.replace(/\r?\n?Sitemap:.*(\r?\n)?/g, '').replace(/\s*$/, '\n') + `\nSitemap: ${site}/sitemap.xml\n`;
  return { page, robots: robots.replace(/\n{3,}/g, '\n\n'), sitemap };
}

if (require.main === module) {
  try {
    const read = (name) => fs.readFileSync(path.join(dist, name), 'utf8');
    const result = apply({ page: read('index.html'), robots: read('robots.txt') }, process.argv[2]);
    fs.writeFileSync(path.join(dist, 'index.html'), result.page);
    fs.writeFileSync(path.join(dist, 'robots.txt'), result.robots);
    fs.writeFileSync(path.join(dist, 'sitemap.xml'), result.sitemap);
    console.log('Updated dist/index.html and dist/robots.txt, and wrote dist/sitemap.xml. Review with git diff.');
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = { apply };
