# Tiny Turbulence artwork

The tagline is **Mind the windsock.** and the brand background is `#2b3a78` (the page, theme colour and icons).

```sh
npm run artwork      # needs Playwright's headless Chromium (CHROME_BIN to point elsewhere) and ImageMagick
```

- **Logo:** `public/assets/ui/logo.webp`, drawn from `src/ui/logo.ts`. Tiny Tarmac's road-sign slabs and yellow TINY, with the plane and the windsock.
- **Lettering:** `brand/lettering.webp`, the logo without its tagline, for games.trovster.com.
- **App icons:** `favicon-32.png`, `apple-touch-icon.png` (180 × 180), `icon-192.png` and `icon-512.png` in `public/assets/ui/`, square and full-bleed, because iOS and Android round the corners themselves.
- **Social card:** `public/assets/img/og-image.jpg` (1200 × 630), the logo and Coming soon. Replace it with a scene from the game once there is one.
- **Horizon:** `public/assets/ui/horizon.svg`, the clouds along the bottom of the page and the card. Edit it by hand; it repeats every 256 pixels.
