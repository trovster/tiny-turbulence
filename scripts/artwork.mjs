// Draws everything in public/assets/ from src/ui/logo.ts: npm run artwork
// Needs Playwright's headless Chromium (or Chrome, with CHROME_BIN) and ImageMagick. See docs/artwork.md.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ICON, LETTERING, LOGO } from '../src/ui/logo.ts'

const ROOT = resolve(import.meta.dirname, '..'), OUT = join(ROOT, 'public/assets'), work = mkdtempSync(join(tmpdir(), 'artwork-'))
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const shells = existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort() : []
const BIN = process.env.CHROME_BIN ?? join(cache, shells.at(-1) ?? '', 'chrome-headless-shell-mac-arm64/chrome-headless-shell')
if (!existsSync(BIN)) throw new Error('No Chrome found: set CHROME_BIN')
const base64 = file => readFileSync(join(ROOT, file)).toString('base64')
const face = `@font-face{font-family:Barlow;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${base64('node_modules/@fontsource/barlow/files/barlow-latin-900-italic.woff2')})}`

/** Takes a picture of some HTML, and saves it with ImageMagick's options. */
const draw = (file, width, height, html, ...options) => {
  const page = join(work, 'page.html'), picture = join(work, 'picture.png')
  writeFileSync(page, `<!doctype html><style>${face}body{margin:0;overflow:hidden}svg{display:block;width:100%}</style>${html}`)
  execFileSync(BIN, ['--headless', '--hide-scrollbars', '--default-background-color=00000000', '--virtual-time-budget=2000', `--window-size=${width},${height}`, `--screenshot=${picture}`, `file://${page}`], { stdio: 'ignore' })
  execFileSync('magick', [picture, ...options, '-strip', join(ROOT, file)])
}

for (const dir of ['public/assets/ui', 'public/assets/img', 'brand']) mkdirSync(join(ROOT, dir), { recursive: true })
for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) {
  draw(`public/assets/ui/${name}.png`, size, size, size > 32 ? ICON : ICON.replace('viewBox="0 0 512 512"', 'viewBox="36 36 440 440"'), '-alpha', 'off') // closer, at that size
}
draw('public/assets/ui/logo.webp', 1500, 1100, LOGO, '-trim', '+repage', '-resize', '1200x', '-quality', '90')
draw('brand/lettering.webp', 1500, 1100, LETTERING, '-trim', '+repage', '-resize', '1200x', '-quality', '90')
draw('public/assets/img/og-image.jpg', 1200, 630, `<style>
  body { height: 630px; background: #2b3a78 url(data:image/svg+xml;base64,${base64('public/assets/ui/horizon.svg')}) 0 100% repeat-x }
  .logo { position: absolute; left: 270px; top: 52px; width: 660px }
  p { position: absolute; left: 0; right: 0; bottom: 38px; margin: auto; width: fit-content; padding: 4px 22px 8px; rotate: -3deg; background: #ffbe3d; color: #161d3d; font: italic 900 52px/1.1 Barlow }
</style><div class="logo">${LOGO}</div><p>COMING SOON</p>`, '-quality', '88')
rmSync(work, { recursive: true })
