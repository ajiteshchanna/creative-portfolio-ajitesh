# Source assets

Original artwork, kept byte for byte and outside `dist/`, so it is never deployed.

- `artwork/`: originals the site's WebP images are generated from (`node scripts/optimize-images.js`).
- `unused/`: files nothing on the site uses: early concept art, category placeholder covers and two trial fonts with their licences.
- `SHA256SUMS`: fingerprints of the original images and fonts, including those still in `dist/assets/`. `node --test tests/assets.test.js` checks them.

After deliberately adding or replacing an original, add or update its line in `SHA256SUMS`.
