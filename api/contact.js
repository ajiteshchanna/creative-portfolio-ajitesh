/* POST /api/contact: validates the contact form and emails it through Resend.
   Runs as a Vercel function, and locally through scripts/dev-server.js.
   Environment: RESEND_API_KEY (required), RESEND_FROM_EMAIL (required in production). */
const crypto = require('node:crypto');

// Fixed here on purpose: nothing in a request can change where mail goes.
const RECIPIENT = 'ac.ajiteshchanna@gmail.com';
const TEST_SENDER = 'onboarding@resend.dev';
// Resend's shared domain is for testing: local runs and previews only.
const TEST_DOMAIN = /@resend\.dev>?$/i;
// Mailbox providers' domains can never be verified in Resend, so they cannot be senders.
const UNVERIFIABLE = /@(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|proton|protonmail)\.[a-z.]+>?$/i;
const SENDER = /^(?:[^<>@]*<[^\s<>@]+@[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+)$/;

// Keep these in step with the form in dist/index.html.
const PROJECT_TYPES = ['Film / video', 'Writing', 'Creative collaboration', 'Other'];
const TIMELINES = ['Flexible', 'This month', 'Next 1–3 months', 'Exploring an idea'];
const LIMITS = { name: 100, email: 254, message: 5000 };
const MAX_BODY_BYTES = 32 * 1024;
const MAX_LINKS = 5;

// Best effort only: each serverless instance keeps its own counts.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;
const recent = new Map();

function rateLimited(ip, now = Date.now()) {
  if (recent.size > 1000) recent.clear();
  const hits = (recent.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) return true;
  hits.push(now);
  recent.set(ip, hits);
  return false;
}

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(JSON.stringify(body));
}

const fail = (res, status, error, headers) => send(res, status, { ok: false, error }, headers);

async function readBody(req) {
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) throw { status: 413 };
  let body = req.body; // Vercel parses JSON lazily and throws here if it is malformed.
  if (body === undefined) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw { status: 413 };
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') body = JSON.parse(body);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw { status: 400 };
  if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY_BYTES) throw { status: 413 };
  return body;
}

// Removes control and text-direction characters. Single-line fields also lose line breaks.
function clean(value, multiline = false) {
  if (typeof value !== 'string') return '';
  let text = value.replace(/\r\n?/g, '\n').replace(/[\u202A-\u202E\u2066-\u2069]/g, '');
  text = multiline
    ? text.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    : text.replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, ' ');
  return text.trim();
}

const EMAIL = /^[^\s@<>()[\],;:\\"]+@[^\s@<>()[\],;:\\"]+\.[^\s@<>()[\],;:\\".]{2,}$/;

function validate(body) {
  const data = {
    name: clean(body.name),
    email: clean(body.email),
    type: clean(body.type),
    timeline: clean(body.timeline) || 'Flexible',
    message: clean(body.message, true),
  };
  let error = '';
  if (!data.name) error = 'Please enter your name.';
  else if (data.name.length > LIMITS.name) error = `Please keep your name under ${LIMITS.name} characters.`;
  else if (data.email.length > LIMITS.email || !EMAIL.test(data.email)) error = 'Please enter a valid email address.';
  else if (!PROJECT_TYPES.includes(data.type)) error = 'Please choose a project type.';
  else if (!TIMELINES.includes(data.timeline)) error = 'Please choose a timeline.';
  else if (!data.message) error = 'Please tell me about your project.';
  else if (data.message.length > LIMITS.message) error = `Please keep your message under ${LIMITS.message} characters.`;
  else if ((data.message.match(/https?:\/\/|www\./gi) || []).length > MAX_LINKS) error = `Please include no more than ${MAX_LINKS} links.`;
  return { data, error };
}

const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The sender actually used, and why RESEND_FROM_EMAIL was ignored if it was. The value is only
// echoed once it looks like an address, so a key pasted into the wrong variable is never printed.
function effectiveSender() {
  const wanted = (process.env.RESEND_FROM_EMAIL || '').trim();
  let sender = wanted || TEST_SENDER;
  let ignored = '';
  if (!SENDER.test(sender)) ignored = 'RESEND_FROM_EMAIL is not an email address';
  else if (UNVERIFIABLE.test(sender)) ignored = `RESEND_FROM_EMAIL (${sender}) is on a domain Resend cannot verify`;
  if (ignored) sender = TEST_SENDER;
  return { from: sender.includes('<') ? sender : `Ajitesh Portfolio <${sender}>`, ignored };
}

// VERCEL_ENV separates production from preview. NODE_ENV covers a project that does not expose it.
const isProduction = () => (process.env.VERCEL_ENV || process.env.NODE_ENV) === 'production';

// In production a missing or unusable sender is an error, not something to quietly replace.
function senderProblem() {
  if (!isProduction()) return '';
  if (!(process.env.RESEND_FROM_EMAIL || '').trim()) return 'RESEND_FROM_EMAIL is not set';
  const { from, ignored } = effectiveSender();
  if (ignored) return ignored;
  return TEST_DOMAIN.test(from) ? 'RESEND_FROM_EMAIL is the Resend test sender; production needs a verified domain' : '';
}

function buildEmail(data) {
  const rows = [['Name', data.name], ['Email', data.email], ['Project type', data.type], ['Timeline', data.timeline]];
  const cell = 'padding:6px 0;vertical-align:top;font-size:14px;';
  const html =
    '<div style="font-family:Georgia,serif;color:#222420;max-width:560px;margin:0 auto;padding:24px;">' +
    '<h1 style="font-size:20px;font-weight:600;margin:0 0 18px;">New message from your portfolio</h1>' +
    '<table role="presentation" style="border-collapse:collapse;width:100%;border-top:1px solid #dfe1da;border-bottom:1px solid #dfe1da;">' +
    rows.map(([label, value]) =>
      `<tr><td style="${cell}color:#646861;width:120px;">${label}</td><td style="${cell}">${escapeHtml(value)}</td></tr>`).join('') +
    '</table>' +
    `<p style="font-size:15px;line-height:1.65;white-space:pre-wrap;margin:20px 0;">${escapeHtml(data.message).replace(/\n/g, '<br>')}</p>` +
    '<p style="font-size:12px;color:#646861;margin:0;">Reply to this email to answer the sender directly.</p></div>';
  const text = 'New message from your portfolio\n\n' +
    rows.map(([label, value]) => `${label}: ${value}`).join('\n') +
    `\n\n${data.message}\n\nReply to this email to answer the sender directly.`;
  return {
    from: effectiveSender().from,
    to: [RECIPIENT],
    reply_to: data.email,
    subject: `Portfolio enquiry: ${data.type} from ${data.name}`,
    html,
    text,
  };
}

async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed.', { Allow: 'POST' });

  // Browsers send Origin on POST; refuse forms posted from other sites.
  const origin = req.headers.origin;
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch {}
    if (host !== req.headers.host) return fail(res, 403, 'This request is not allowed.');
  }
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return fail(res, 415, 'Unsupported request format.');

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return error && error.status === 413
      ? fail(res, 413, 'Your message is too large.')
      : fail(res, 400, 'The message could not be read.');
  }

  // Hidden field that people never see. Report success so bots learn nothing.
  if (clean(body.contact_ref)) return send(res, 200, { ok: true });

  const { data, error } = validate(body);
  if (error) return fail(res, 422, error);

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error('contact: RESEND_API_KEY is not set');
    return fail(res, 503, 'The contact form is not set up yet.');
  }
  const problem = senderProblem();
  if (problem) {
    console.error('contact:', problem);
    return fail(res, 503, 'The contact form is not set up yet.');
  }

  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '')
    .split(',')[0].trim();
  if (rateLimited(ip)) {
    return fail(res, 429, 'Too many messages. Please try again in a few minutes.', { 'Retry-After': String(RATE_WINDOW_MS / 1000) });
  }

  const email = buildEmail(data);
  if (!process.env.VERCEL) { // Local development only.
    console.log(`contact [dev]: sending from "${email.from}" to ${RECIPIENT}`);
  }
  const payload = JSON.stringify(email);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        // Resend sends an identical message only once in 24 hours, so retries cannot duplicate it.
        'Idempotency-Key': 'contact-' + crypto.createHash('sha256').update(payload).digest('hex'),
      },
      body: payload,
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) return send(res, 200, { ok: true });
    const problem = await response.json().catch(() => ({}));
    // The reason goes to the server log only. It names no visitor and never includes the key.
    console.error('contact: Resend refused the message:', response.status, problem.name || '',
      response.status === 401 || response.status === 403 ? problem.message || '' : '');
    if (problem.name === 'concurrent_idempotent_requests') return fail(res, 409, 'This message is already being sent.');
    return fail(res, 502, 'Your message could not be sent. Please try again later.');
  } catch (error) {
    console.error('contact: could not reach Resend:', error && error.name);
    return fail(res, 502, 'Your message could not be sent. Please try again later.');
  }
}

module.exports = handler;
module.exports.effectiveSender = effectiveSender;
