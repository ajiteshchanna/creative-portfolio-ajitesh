# Changelog

## After 1.1.1

- `checkpoint-28-original-music-player` — **Original Music player and liquid audio visualizer.** Four beat loops produced by Ajitesh Channa replace "Coming Soon": Beat Loop 01 (282 KB, 0:28), 02 (114 KB, 0:10), 03 (201 KB, 0:24) and 04 (253 KB, 0:24), all 64 kbps stereo at 48 kHz, deployed byte for byte from `source-assets/music/` without re-encoding. One shared player with seek, previous/next, volume, repeat (off, all, this track), automatic advance and four waves driven by the live audio (champagne gold in dark mode, black in light mode; still with reduced motion). The Creative Archive now holds 33 works, and its music cards open the same player in a dialog. Nothing is downloaded until play is pressed. The local dev server now supports byte ranges.

### Master mute
The speaker button in the header mutes both the click sounds and the music player, including every later track and every way into the player. A muted track keeps playing, so its position, selection and play/pause state are unchanged, and the waves lie flat because they follow what is heard. The player's volume slider still works while muted but does not unmute. The choice is remembered (`ac-sound`). Embedded video players are not affected.

Music also stops when you leave the Music tab, close the player dialog (unless the Music tab is showing it) or open a video.

### Music player limitations
- Tested in Microsoft Edge only, with a simulated mouse and touch. Safari, Firefox and real phones are untested.
- Expected from how iOS generally behaves, not tested: the volume slider is likely to have no effect on iPhone, and the silent switch or screen lock may mute playback because the sound passes through Web Audio.
- MP3 loops have a short gap when repeated, so "repeat this track" is not seamless.
- Seeking needs a server with byte-range support. Vercel and `node scripts/dev-server.js` have it; `py -m http.server` does not, and the player then says seeking is unavailable. Restart a dev server that was started before this checkpoint.
- Suites: `tests/browser/music-player.js`, `music-seek.js`, `music-mute.js`.

- `checkpoint-27-fluid-ink-cursor` — **Fluid ink cursor trail.** A thin, tapering ribbon flows from the pen nib's tip (champagne gold in dark mode, black in light mode) and dissolves in about 700 ms. Drawn on one transparent canvas that never takes the pointer. The nib artwork, size, hotspot and hover colours are unchanged.

### Cursor trail limitations
- **Browsers:** tested in Microsoft Edge only, with a simulated mouse. Safari, Firefox and real hardware of other kinds are untested.
- **Where it is off:** over body text and headings, text fields, open dialogs and embedded players, while a button is held, during the opening animation, on touch devices, with reduced motion and when the tab or window is inactive. Because the text column covers much of the page, the trail shows mainly in margins, gaps, and over cards, buttons and links.
- **Lag:** the operating system draws the nib cursor itself, while the trail is painted on the next frame, so a small gap can appear on fast movements.
- **Performance:** at 2x screen density, drawing took 0.28 ms per frame on average and 0.5 ms at the 95th percentile on the development machine. One long task (over 50 ms) was recorded during that run and its source was not traced. Low-powered devices have not been measured. Suite: `tests/browser/ink-trail.js`.

- `checkpoint-26-embedded-video-player` — **Embedded video viewer.** Films and reels now open in one shared frosted-glass dialog from Selected Work, Short Films & Reels, View All and the Creative Archive, with a "Watch on …" link. Embeds are built only from recognised Instagram, Google Drive and YouTube addresses (`youtube-nocookie.com`), load only when the viewer opens, never autoplay and are removed on close. YouTube videos and Shorts are supported for future projects.

### Instagram playback limitations
Checked live in desktop Edge, signed out of Instagram:
- Plays inside the viewer: Chai Ki Tapri (Google Drive) and Kuch Kehna Tha.
- The Man Who Believed and Mai Kon Hu: the player loads, but pressing play opens Instagram in a new tab.
- Akhri Baar Bye and Junoon: The Psycho Killer: Instagram shows only a preview with "Watch on Instagram".

This is decided by Instagram and is not worked around. Signed-in visitors may see something different.

### Interface limitations
- Instagram's player brings its own header, footer and blank areas, and scrolls inside the frame.
- Once focus is inside a player, Escape goes to the player; use the close button.
- A player that loads but shows its own restriction cannot be detected, so the external link is always shown. The loading fallback appears after 12 seconds or when offline.
- Third-party players are mocked in `tests/browser/video-viewer.js`. Safari, Firefox and real phones are untested.
- `tests/browser/covers.js touch` crashes the browser tab on the development machine, on `main` too, so its updated film check has not run.

### Pending roadmap
- [ ] Migrate the five Instagram videos to Google Drive for embedded playback, keeping their original "Watch on Instagram" links. (The viewer builds the player and the external link from the same `url`, so this needs a second field for the playback source.)

## 1.1.1 — Frosted Glass Update

Live at https://creative-portfolio-ajitesh.vercel.app. One visual refinement on top of 1.1.0; no functional change (tag `v1.1.0` is untouched).

- `checkpoint-25-contact-glass` — **Frosted glass contact dialog.** The "Let's create" dialog is 60% translucent black (dark) or white (light) with a 24px backdrop blur, saturation boost, thin translucent border and soft shadow. Input backgrounds stay opaque. Browsers without `backdrop-filter` keep the original opaque panel. Typography, dimensions, wording, fields, animation and all form, Resend and security code are unchanged. Tag `v1.1.0` is not moved.
  - **Known contrast limitation:** text contrast was measured on the real page at 7.17:1 or better in dark mode and 7.93:1 or better in light mode (WCAG needs 4.5:1), because the dialog's dimming overlay and blur keep the area behind it uniform. If bright content (for example a white image) sat directly behind the dark dialog, the grey subtitle could drop to about 2.4:1; behind the light dialog the worst case is about 7.4:1. Adjust the dark subtitle colour if the page behind the dialog is ever changed. Suite: `tests/browser/contact-glass.js`.

## 1.1.0 — Creative Identity Update

Live at https://creative-portfolio-ajitesh.vercel.app. Built as twelve small, individually approved upgrades (checkpoints 13–24) on top of 1.0.0. Content, fonts and the contact form are unchanged.

| # | Checkpoint | Upgrade |
|---|---|---|
| 1 | `checkpoint-13-piano-scroll` | **Piano Scroll.** A keyboard-shaped scroll bar on the right edge mirrors the page position and can be clicked, dragged or driven by keyboard. Native scrolling is untouched; the native scroll bar is hidden once it initialises. |
| 2 | `checkpoint-14-creative-identity` | **Creative identity.** Circular "AC" piano logo, favicons (16, 32, 48 px, `favicon.ico`), Apple touch icon and 512 px icon, generated from the original by `scripts/build-icons.js`. |
| 3 | `checkpoint-15-cinematic-footer` | **Cinematic end-credits footer**, with a champagne-gold (#C8A66A) hover in dark mode. |
| 4 | `checkpoint-16-availability-pulse` | **Availability pulse.** The status dot animates. |
| 5 | `checkpoint-17-cinematic-intro` | **Cinematic opening animation** (2.4 s, once per browser session, with a CSS fail-safe and reduced-motion support). |
| 6 | `checkpoint-18-creative-cursor` | **Pen-nib cursor** over interactive elements (white in dark mode, red in light mode). The reference image was not supplied, so the nib is an original drawing. |
| 7 | `checkpoint-19-light-theme` | **Pure white / pure black themes**, with stronger contrast in light mode. |
| 8 | `checkpoint-20-creative-archive` | **Complete Creative Archive.** All 29 works in one dialog with All, Films & Reels, Articles, Stories, Poetry and Music filters and a live count. |
| 9 | `checkpoint-21-hero-social-links` | **Hero social links.** LinkedIn, Instagram and X icons after "Explore my work"; LinkedIn added to the Person structured data. |
| 10 | `checkpoint-22-animated-tab-border` | **Animated selection borders.** One dash orbits the selected category tab, Writings subtab and Creative Archive filter every 4 s (static with reduced motion). |
| 11 | `checkpoint-23-institution-logos` | **Institution logos** for GSV, FTII (sanitized vector SVG) and NSD in Education & Training, on a light plate so they read in both themes. |
| 12 | `checkpoint-24-portrait-ink-reveal` | **Portrait ink reveal.** Hover, touch hold or holding Enter/Space on the profile photo reveals a second portrait through an organic SVG ink mask (700 ms in, 500 ms out; instant with reduced motion). |

### Added files
- `dist/assets/institutions/`, `dist/assets/optimized/branding/profile-creative.webp`, favicon and icon files under `dist/assets/icons/`.
- `scripts/optimize-logos.js`; `scripts/optimize-images.js` now also builds the alternate portrait.
- Originals in `source-assets/artwork/` (`education/`, `branding/`) with fingerprints in `source-assets/SHA256SUMS`.
- Browser suites in `tests/browser/`: `cursor.js`, `footer.js`, `intro.js`, `light-theme.js`, `archive.js`, `hero-social.js`, `tab-border.js`, `institution-logos.js`, `portrait-ink.js`.

### Known limitations
- `tests/browser/selected-work-focus.js` crashes the browser tab on the development machine, also on `main`, since checkpoint-17. It is unverified until it runs cleanly elsewhere.
- Each upgrade was checked with its own focused suite. The full `tests/browser/run.js` set and `compare.js` were not re-run for the release, and `run.js` does not yet list the newer suites; run them individually.
- Everything was tested in Microsoft Edge (Chromium) only. Touch behaviour was simulated; Safari, Firefox and real phones have not been tried. This matters most for the ink reveal (SVG filter and mask) and the orbiting borders.
- The profile photo is now a keyboard stop with `role="button"`; the alternate portrait (about 29 KB) loads with the page.
- Unchanged from 1.0.0 and still open: the contact form sends through Resend's testing sender (`onboarding@resend.dev`), which only delivers to the Resend account's own address; and spam protection is basic (see below).

### Deferred security improvements
- Verify a domain in Resend and set `RESEND_FROM_EMAIL` to an address on it.
- Stronger spam protection (Vercel Firewall rate limiting or Cloudflare Turnstile). The current rate limit is per server instance, in memory, and resets on restart.
- Nothing credential-related is stored in Git: `.env` is ignored and only `.env.example` is tracked.

## 1.0.0

First production release: Selected Work, Writings, Short Films & Reels, poem reader, contact form through Resend, optimized images and fonts, SEO and hardening (`checkpoint-01` to `checkpoint-12`, tag `v1.0.0`).
