"""Writes WOFF2 copies of the fonts the site uses to dist/assets/optimized/fonts/.

Lossless repackaging only: no subsetting, so every glyph and layout rule is kept.
Needs fontTools and brotli.  Run: python scripts/build-web-fonts.py
"""
from pathlib import Path
from fontTools.ttLib import TTFont

assets = Path(__file__).resolve().parent.parent / "dist" / "assets"
out = assets / "optimized" / "fonts"
out.mkdir(parents=True, exist_ok=True)

for name in ("arvo-regular", "arvo-bold", "channa-geometry", "noto-serif-devanagari"):
    font = TTFont(assets / f"{name}.ttf", recalcTimestamp=False)
    font.flavor = "woff2"
    font.save(out / f"{name}.woff2")
    print(f"{name}: {(assets / f'{name}.ttf').stat().st_size} -> {(out / f'{name}.woff2').stat().st_size} bytes")
