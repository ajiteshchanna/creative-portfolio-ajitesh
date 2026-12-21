/* Local server: serves dist/ and runs api/contact.js, much as Vercel does.
   Usage: node scripts/dev-server.js   (PORT defaults to 8000)
   Reads RESEND_API_KEY and RESEND_FROM_EMAIL from .env.local or .env. */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const contact = require('../api/contact.js');

const root = path.resolve(__dirname, '..');
const site = path.join(root, 'dist');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

function serveFile(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { pathname = '/..'; }
  const file = path.join(site, pathname.endsWith('/') ? pathname + 'index.html' : pathname);
  if (!file.startsWith(site + path.sep)) { res.statusCode = 404; return res.end('Not found'); }
  fs.readFile(file, (error, data) => {
    if (error) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', types[path.extname(file).toLowerCase()] || 'application/octet-stream');
    // Byte ranges let the audio player seek, as it can on the deployed site.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    res.setHeader('Accept-Ranges', 'bytes');
    if (!range || (!range[1] && !range[2])) return res.end(data);
    const from = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
    if (from > to) { res.writeHead(416, { 'Content-Range': `bytes */${data.length}` }); return res.end(); }
    res.writeHead(206, { 'Content-Range': `bytes ${from}-${to}/${data.length}`, 'Content-Length': to - from + 1 });
    res.end(data.subarray(from, to + 1));
  });
}

const createServer = () => http.createServer((req, res) => {
  if (req.url.split('?')[0] !== '/api/contact') return serveFile(req, res);
  contact(req, res).catch((error) => {
    console.error(error && error.name);
    res.statusCode = 500;
    res.end('{"ok":false}');
  });
});

if (require.main === module) {
  // Variables already set in the terminal win; .env.local wins over .env.
  const loaded = ['.env.local', '.env'].filter((name) => fs.existsSync(path.join(root, name)));
  for (const name of loaded) process.loadEnvFile(path.join(root, name));
  const port = Number(process.env.PORT) || 8000;
  createServer().listen(port, '127.0.0.1', () => {
    console.log(`Portfolio: http://localhost:${port}`);
    console.log(process.env.RESEND_API_KEY
      ? 'Contact form: RESEND_API_KEY found. Submitting the form sends a real email.'
      : 'Contact form: RESEND_API_KEY is not set, so submissions will show an error.');
    const { from, ignored } = contact.effectiveSender();
    console.log(`Environment files: ${loaded.join(', ') || 'none'}`);
    if (ignored) console.log(`Warning: ${ignored}. Using the test sender instead.`);
    console.log(`Sender: ${from}`);
  });
}

module.exports = { createServer };
