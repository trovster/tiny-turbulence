import './style.css'
import { Bot } from './game/Bot'
import { Game } from './game/Game'
import { SHIFTS } from './game/Round'

// iOS home-screen apps under the translucent status bar can lay out one status bar short of the screen, leaving a strip at the
// bottom. A full-screen app is the size of the screen, so when the window is full width, size the game from the screen (--app-h).
if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  root.classList.add('standalone')
  const fit = () => {
    const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height), w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100%')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}

for (const type of ['gesturestart', 'gesturechange']) addEventListener(type, e => e.preventDefault(), { passive: false }) // iPad Safari ignores user-scalable=no

const app = document.querySelector<HTMLDivElement>('#app')!, splash = document.getElementById('splash')
app.innerHTML = '<canvas aria-label="Tiny Turbulence, the countryside from above"></canvas><div class="haze"></div>'
try {
  const game = new Game(app.querySelector('canvas')!, app)
  // ?shift=1 to 5 starts a shift straight away.
  const jump = Number(new URLSearchParams(location.search).get('shift'))
  if (SHIFTS[jump - 1]) game.start(jump - 1)
  if (import.meta.env.DEV) Object.assign(window, { game, Bot }) // for scripts/artwork.mjs
  if (import.meta.hot) import.meta.hot.dispose(() => game.dispose())
  void document.fonts.ready.then(() => {
    const fill = document.getElementById('splash-fill')
    if (fill) Object.assign(fill.style, { transition: 'width .2s ease-out', width: '100%' })
    setTimeout(() => { splash?.classList.add('done'); setTimeout(() => splash?.remove(), 500) }, 250)
  })
} catch (error) {
  splash?.remove()
  app.innerHTML = '<div class="boot">Tiny Turbulence needs WebGL.<span>Turn on graphics acceleration and reload to take off.</span></div>'
  console.error(error)
}

// Offline: sw.js (emitted by the build) precaches the whole game. Needs https or localhost.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
