/* Contact endpoint tests. Resend is MOCKED: no request leaves this machine and no email is sent.
   Run: node --test tests/contact.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../scripts/dev-server.js');

const realFetch = global.fetch;
const realError = console.error, realLog = console.log;
let server, base, calls, reply, logs, ip = 0;

test.before(async () => {
  server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
  console.error = console.log = (...args) => logs.push(args.join(' '));
  global.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.resend.com/')) return realFetch(url, options);
    calls.push({ url: String(url), headers: options.headers, body: JSON.parse(options.body) });
    return reply();
  };
});
test.after(() => { server.close(); global.fetch = realFetch; console.error = realError; console.log = realLog; });
test.beforeEach(() => {
  calls = []; logs = [];
  reply = () => Response.json({ id: 'mock-id' });
  process.env.RESEND_API_KEY = 're_test_not_a_real_key';
  delete process.env.RESEND_FROM_EMAIL;
  delete process.env.VERCEL_ENV;
  delete process.env.NODE_ENV;
});

const good = { name: 'Asha Rao', email: 'asha@example.com', type: 'Writing', timeline: 'Flexible', message: 'Hello.\nA second line.', contact_ref: '' };

async function post(body, { headers = {}, method = 'POST', from } = {}) {
  const response = await realFetch(base + '/api/contact', {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Real-IP': from || `10.0.0.${++ip}`, ...headers },
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, json: await response.json() };
}

test('a valid message is sent once, to the fixed recipient, with Reply-To', async () => {
  const result = await post({ ...good, to: 'someone-else@example.com', from: 'spoof@example.com', reply_to: 'x@example.com' });
  assert.equal(result.status, 200);
  assert.deepEqual(result.json, { ok: true });
  assert.equal(calls.length, 1);
  const { body, headers } = calls[0];
  assert.deepEqual(body.to, ['ac.ajiteshchanna@gmail.com']);
  assert.equal(body.from, 'Ajitesh Portfolio <onboarding@resend.dev>');
  assert.equal(body.reply_to, 'asha@example.com');
  assert.equal(body.subject, 'Portfolio enquiry: Writing from Asha Rao');
  assert.match(body.text, /Hello\.\nA second line\./);
  assert.match(body.html, /Hello\.<br>A second line\./);
  assert.equal(headers.Authorization, 'Bearer re_test_not_a_real_key');
  assert.match(headers['Idempotency-Key'], /^contact-[0-9a-f]{64}$/);
});

test('RESEND_FROM_EMAIL sets the sender', async () => {
  process.env.RESEND_FROM_EMAIL = 'Portfolio <hello@example.org>';
  await post(good);
  assert.equal(calls[0].body.from, 'Portfolio <hello@example.org>');
});

test('a Gmail or malformed RESEND_FROM_EMAIL falls back to the test sender', async () => {
  for (const value of ['ac.ajiteshchanna@gmail.com', 'Me <someone@Outlook.com>', 're_test_pasted_in_wrong_place', 'a@b.com, c@d.com']) {
    process.env.RESEND_FROM_EMAIL = value;
    assert.equal((await post(good)).status, 200);
    assert.equal(calls.at(-1).body.from, 'Ajitesh Portfolio <onboarding@resend.dev>', value);
    assert.equal(calls.at(-1).body.reply_to, 'asha@example.com');
  }
  assert.doesNotMatch(logs.join('\n'), /re_test|asha@example\.com/);
});

test('in production a missing or unusable sender sends nothing', async () => {
  for (const environment of [{ VERCEL_ENV: 'production' }, { NODE_ENV: 'production' }]) {
    Object.assign(process.env, environment);
    for (const value of [undefined, '  ', 'ac.ajiteshchanna@gmail.com', 're_test_pasted_in_wrong_place', 'a@b.com, c@d.com']) {
      if (value === undefined) delete process.env.RESEND_FROM_EMAIL;
      else process.env.RESEND_FROM_EMAIL = value;
      const result = await post(good);
      assert.equal(result.status, 503, String(value));
      assert.deepEqual(result.json, { ok: false, error: 'The contact form is not set up yet.' });
    }
    delete process.env.VERCEL_ENV;
    delete process.env.NODE_ENV;
  }
  assert.equal(calls.length, 0);
  assert.match(logs.join('\n'), /RESEND_FROM_EMAIL is not set/);
  assert.doesNotMatch(logs.join('\n'), /re_test|asha@example\.com/);
});

test('production sends with a usable sender, and previews keep the test fallback', async () => {
  process.env.VERCEL_ENV = 'production';
  process.env.RESEND_FROM_EMAIL = 'Portfolio <hello@example.org>';
  assert.equal((await post(good)).status, 200);
  process.env.RESEND_FROM_EMAIL = 'onboarding@resend.dev';
  assert.equal((await post({ ...good, message: 'Explicit test sender.' })).status, 200);
  assert.equal(calls.at(-1).body.from, 'Ajitesh Portfolio <onboarding@resend.dev>');
  assert.deepEqual(calls.at(-1).body.to, ['ac.ajiteshchanna@gmail.com']);
  assert.equal(calls.at(-1).body.reply_to, 'asha@example.com');
  process.env.VERCEL_ENV = 'preview';
  process.env.NODE_ENV = 'production';
  delete process.env.RESEND_FROM_EMAIL;
  assert.equal((await post(good)).status, 200);
  assert.equal(calls.at(-1).body.from, 'Ajitesh Portfolio <onboarding@resend.dev>');
  process.env.RESEND_FROM_EMAIL = 'onboarding@resend.dev';
  assert.equal((await post({ ...good, message: 'Preview with the test sender.' })).status, 200);
  assert.equal(calls.length, 4);
});

test('the sender is logged locally but not on Vercel', async () => {
  await post(good);
  assert.match(logs.join('\n'), /sending from "Ajitesh Portfolio <onboarding@resend\.dev>"/);
  logs = []; process.env.VERCEL = '1';
  await post({ ...good, message: 'On Vercel.' });
  delete process.env.VERCEL;
  assert.equal(logs.length, 0);
});

test('identical messages share an idempotency key; different ones do not', async () => {
  await post(good); await post(good); await post({ ...good, message: 'Different.' });
  const keys = calls.map((c) => c.headers['Idempotency-Key']);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], keys[2]);
});

test('HTML is escaped and line breaks cannot be injected into the subject', async () => {
  await post({ ...good, name: 'Eve\r\nBcc: x@y.com', message: '<script>alert(1)</script> & "quotes"' });
  const { subject, html } = calls[0].body;
  assert.doesNotMatch(subject, /[\r\n]/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;quotes&quot;/);
});

for (const [label, change] of Object.entries({
  'blank name': { name: '   ' }, 'long name': { name: 'a'.repeat(101) }, 'bad email': { email: 'nope' },
  'two addresses': { email: 'a@b.com, c@d.com' }, 'long email': { email: 'a'.repeat(250) + '@b.com' },
  'unknown type': { type: 'Spam' }, 'unknown timeline': { timeline: 'Now' }, 'blank message': { message: ' \n ' },
  'long message': { message: 'a'.repeat(5001) }, 'too many links': { message: 'http://a.co '.repeat(6) },
  'non-text name': { name: { toString: 'x' } },
})) {
  test(`rejects ${label}`, async () => {
    const result = await post({ ...good, ...change });
    assert.equal(result.status, 422);
    assert.ok(result.json.error);
    assert.equal(calls.length, 0);
  });
}

test('accepts a message at exactly the length limit', async () => {
  assert.equal((await post({ ...good, message: 'क'.repeat(5000) })).status, 200);
});

test('rejects wrong method, content type, origin, bad JSON and oversized bodies', async () => {
  const get = await post(null, { method: 'GET' });
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal((await post(good, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await post(good, { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await post(good, { headers: { Origin: 'null' } })).status, 403);
  assert.equal((await post('{not json')).status, 400);
  assert.equal((await post('[1]')).status, 400);
  assert.equal((await post({ ...good, message: 'a'.repeat(40000) })).status, 413);
  assert.equal(calls.length, 0);
  assert.equal((await post(good, { headers: { Origin: base } })).status, 200);
});

test('a filled honeypot looks successful but sends nothing', async () => {
  const result = await post({ ...good, contact_ref: 'bot' });
  assert.equal(result.status, 200);
  assert.equal(calls.length, 0);
});

test('a sixth message from one address is rate limited', async () => {
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await post(good, { from: '192.0.2.1' })).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
  assert.equal(calls.length, 5);
});

test('a missing API key gives a clear error and calls nothing', async () => {
  delete process.env.RESEND_API_KEY;
  assert.equal((await post(good)).status, 503);
  assert.equal(calls.length, 0);
});

test('Resend failures are reported without leaking details or the key', async () => {
  const failures = [
    () => Response.json({ name: 'validation_error', message: 'secret detail' }, { status: 403 }),
    () => Response.json({ name: 'rate_limit_exceeded' }, { status: 429 }),
    () => new Response('<html>', { status: 500 }),
    () => { throw new TypeError('network down'); },
    () => { throw new DOMException('slow', 'TimeoutError'); },
  ];
  for (const failure of failures) {
    reply = failure;
    const result = await post(good);
    assert.equal(result.status, 502);
    assert.doesNotMatch(JSON.stringify(result.json), /secret detail|re_test/);
  }
  assert.ok(logs.length >= failures.length);
  assert.doesNotMatch(logs.join('\n'), /re_test|asha@example\.com/);
});

test('a duplicate that is still in flight returns 409', async () => {
  reply = () => Response.json({ name: 'concurrent_idempotent_requests' }, { status: 409 });
  assert.equal((await post(good)).status, 409);
});

test('the local server serves the site and nothing outside dist', async () => {
  assert.equal((await realFetch(base + '/')).status, 200);
  for (const path of ['/..%2f.env.example', '/%2e%2e/README.md', '/..%5cREADME.md', '/%']) {
    assert.equal((await realFetch(base + path)).status, 404, path);
  }
});
