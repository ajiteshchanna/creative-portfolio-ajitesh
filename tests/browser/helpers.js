// Shared by the browser suites: browser launch, a static server on a free port and pass/fail counting.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..', '..');
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

// Software rendering: GPU rasterization varies between runs and makes screenshot comparisons unreliable.
const launch = async ({ intro = false } = {}) => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'msedge',
    args: ['--disable-gpu', '--disable-gpu-rasterization', '--num-raster-threads=1', '--disable-partial-raster',
      '--disable-checker-imaging', '--disable-threaded-animation', '--force-color-profile=srgb'],
  });
  // The opening animation plays once per session; every suite but its own starts with it already played.
  if (!intro) {
    const create = browser.newContext.bind(browser);
    browser.newContext = async (options) => {
      const context = await create(options);
      await context.addInitScript(() => { try { sessionStorage.setItem('ac-intro', '1'); } catch (e) {} });
      return context;
    };
  }
  return browser;
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };

// Resolves to the URL of a server for one folder. It does not keep the process alive.
function serve(dir = path.join(root, 'dist')) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(dir, name.endsWith('/') ? name + 'index.html' : name);
    fs.readFile(file, (error, data) => {
      if (error || !file.startsWith(dir + path.sep)) { res.statusCode = 404; return res.end(); }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      res.setHeader('Accept-Ranges', 'bytes');
      if (!range) return res.end(data);
      const from = Number(range[1] || 0), to = Math.min(Number(range[2] || data.length - 1), data.length - 1);
      res.writeHead(206, { 'Content-Range': `bytes ${from}-${to}/${data.length}`, 'Content-Length': to - from + 1 });
      res.end(data.subarray(from, to + 1));
    });
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => { server.unref(); done(`http://127.0.0.1:${server.address().port}/`); }));
}

// Waits for running CSS transitions, so a slow machine is not read halfway through a fade.
const settled = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

function counter(name) {
  let passed = 0, failed = 0;
  return {
    ok(condition, message) { if (condition) passed++; else { failed++; console.log('FAIL', message); } },
    done() { console.log(name, 'passed', passed, 'failed', failed); if (failed) process.exitCode = 1; },
    crash(error) { console.log(name, 'CRASH', error.message); process.exit(1); },
  };
}

module.exports = { root, OUT, launch, serve, settled, counter };
