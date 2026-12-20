# Ajitesh Channa — Creative Portfolio V2

A static portfolio site in `dist/`, with one serverless function in `api/` that emails the contact form through [Resend](https://resend.com). No credentials are stored in the repository.

## Run locally

Needs [Node.js](https://nodejs.org) 20.12 or newer. There is nothing to install and no build step.

```powershell
node scripts/dev-server.js
```

Open http://localhost:8000 and stop the server with Ctrl+C. Set `$env:PORT` to use another port.

A plain static server (`py -m http.server 8000 --directory dist`) still shows the site, but the contact form will report that it could not send.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `RESEND_API_KEY` | Yes | Resend API key. Server only. |
| `RESEND_FROM_EMAIL` | No | Sender. Defaults to `onboarding@resend.dev`. |

The recipient is fixed in `api/contact.js`.

### Set up the key locally

1. Create a Resend account using **ac.ajiteshchanna@gmail.com**. The test sender `onboarding@resend.dev` only delivers to the account's own address.
2. At https://resend.com/api-keys create a key with **Sending access**.
3. If there is no `.env` yet, run `Copy-Item .env.example .env` in the project folder. Do not run this over an existing `.env`, because it would erase your key.
4. Open `.env` in the editor, paste the key after `RESEND_API_KEY=` and save. Keep this as the only local credentials file.
5. Run `git status`. `.env` must not be listed.
6. Start the server. It reports whether it found the key. Restart it after changing the file.

Never put the key in `.env.example`, in anything under `dist/`, in a commit or in a chat. If it leaks, delete it in Resend and create a new one.

## Test

```powershell
node --test tests/contact.test.js
```

These tests replace Resend with a stand-in, so they send nothing. To check real delivery, set up the key, submit the form on the local server, then confirm the email arrives (check spam too), that Reply goes to the address you typed, and that the message appears in the Resend dashboard.

## Deploy to Vercel

1. Import the repository in Vercel. Keep **Framework Preset: Other**, the root directory as the repository root, and no build command. `vercel.json` already publishes `dist/`.
2. Under **Settings → Environment Variables** add `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for Production and Preview. Redeploy after changing them.
3. Deploy a preview first. Check that the site loads, that opening `/api/contact` shows "Method not allowed", and that a test message arrives.

Before relying on the form in production, complete the list below.

## Pending before production

- [ ] **Verified sending domain.** Verify your own domain at https://resend.com/domains and set `RESEND_FROM_EMAIL` to an address on it, such as `Portfolio <hello@yourdomain.com>`.
- [ ] **Strict production sender validation.** Today a missing, malformed or free-mailbox sender silently falls back to `onboarding@resend.dev` (with only a log line when running locally). In production it should fail with a clear server log instead, and accept only the verified domain.
- [ ] **Stronger spam protection.** Add a CAPTCHA (such as Cloudflare Turnstile) or Vercel firewall rate limiting. The current rate limit is per server instance.
- [ ] **Vercel environment variables.** Add `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for Production and Preview. `.env` is not uploaded through Git.
- [ ] **Production delivery check.** After deploying, submit the live form and confirm that the email arrives, is not marked as spam, and that Reply addresses the visitor.

## What is where

- `dist/index.html` — original page markup, embedded CSS and JavaScript. The primary editing file.
- `dist/assets/` — locally hosted fonts, cover artwork for the published works, and unused placeholder images. Includes licenses for third-party fonts and previously trialled font assets.
- `dist/assets/media/` — five placeholder covers for each portfolio category.
- `api/contact.js` — the contact form endpoint (`POST /api/contact`).
- `scripts/dev-server.js` — local server for the site and the endpoint.
- `tests/contact.test.js` — endpoint tests with a mocked Resend.
- `vercel.json`, `.env.example` — deployment settings and the list of environment variables.
- `dist/assets/optimized/` — generated WebP images and WOFF2 fonts that the page loads. Do not edit by hand.
- `scripts/optimize-images.js`, `scripts/build-web-fonts.py` — regenerate them. See "Images and fonts".
- `scripts/build-heading-font.py` — optional source generator for the custom geometric TTF. It requires Python and fontTools only if regenerating that font; ordinary site development does not require it.
- `CLAUDE_CODE_HANDOFF.txt` — the initial prompt for Claude Code.

## Images and fonts

The lists in `dist/index.html` name the original artwork, which stays untouched. The page loads copies from `dist/assets/optimized/`. After adding or changing an image, run:

```powershell
npm install --prefix $env:TEMP\sharp-tool sharp
$env:SHARP="$env:TEMP\sharp-tool\node_modules\sharp"
node scripts/optimize-images.js
node --test tests/assets.test.js
```

A new toolkit icon also needs a line in `scripts/optimize-images.js`. After changing a font, run `python scripts/build-web-fonts.py` (needs `fontTools` and `brotli`).

## What must stay intact

Pure white (#ffffff) light and pure black (#000000) dark mode; custom geometric heading font including the subtitle; Arvo body and secondary typography; selected work rail; category tabs and cover rails with four visible on desktop where space permits; drag/touch, arrows, view-all archives, previews, focus blur, reveal transitions, interactions and synthesized Web Audio sounds. Theme and sound preferences are localStorage-backed.

## Known intentional placeholders / limits

- Original Music has no released tracks yet and shows "Coming Soon".
- The AC monogram and toolkit initials are CSS/text placeholders. They may be replaced later by supplied portraits or official software icons.
- Contact form messages are emailed to ac.ajiteshchanna@gmail.com and are not stored by the site.
- Spam protection is a hidden field, input limits and a limit of 5 messages per 10 minutes per address. That last limit is kept in memory by each server instance, so it is not strict.

## Working on the site

Make small changes, test the affected flows and commit only when approved.
