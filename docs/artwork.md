# Tiny Turbulence artwork

The tagline is **Mind the windsock.** and the brand background is `#2b3a78` (the page, theme colour and icons).

```sh
npm run dev          # in another terminal: the social card is a picture of the game
npm run artwork      # needs Playwright's headless Chromium (CHROME_BIN to point elsewhere) and ImageMagick
npm run startup      # the iOS launch images, which need Pillow and aren't committed: the workflow makes them
```

- **Logo:** `public/assets/ui/logo.webp`, drawn from `src/ui/logo.ts`. Tiny Tarmac's road-sign slabs and yellow TINY, with the plane and the windsock.
- **Lettering:** `brand/lettering.webp`, the logo without its tagline, for games.trovster.com.
- **App icons:** `favicon-32.png`, `apple-touch-icon.png` (180 × 180), `icon-192.png` and `icon-512.png` in `public/assets/ui/`, square and full-bleed, because iOS and Android round the corners themselves.
- **Social card:** `public/assets/img/og-image.jpg` (1200 × 630), the title screen without its buttons, over a scene that the bot plays. `SCENE` in the script sets it up.
- **Launch images:** `public/assets/startup/`, the logo on the background colour, for every size of iPhone and iPad. `index.html` lists them.
- **Horizon:** `public/assets/ui/horizon.svg`, the clouds under the pause menu and the results. Edit it by hand; it repeats every 256 pixels.
