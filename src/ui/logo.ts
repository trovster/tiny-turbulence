const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
const INK = '#161d3d', SKY = '#2b3a78', HIGH = '#4a62b5'
/** The plane seen from the side, about 262 × 190, with its wheels on y = 176. */
export const PLANE = `
  <g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
    <g transform="translate(22 -26) rotate(-7 80 100)">
      <path fill="#c4915a" d="M22 72h56v44H22z"/><path fill="#b27f4b" d="M80 72h56v44H80z"/><path fill="#c4915a" d="M34 32h46v40H34z"/><path fill="#b27f4b" d="M82 36h42v36H82z"/><path fill="#d09c63" d="M58-2h38v34H58z"/>
      <path stroke="none" fill="#ffbe3d" d="M45 75h10v38H45zM103 75h10v38h-10zM52 35h9v34h-9zM99 39h8v30h-8zM73 1h8v28h-8z"/>
    </g>
    <path fill="none" stroke-width="9" d="M150 140l-4 18M206 140l6 18"/>
    <circle cx="146" cy="161" r="15" fill="#2f3138"/><circle cx="212" cy="161" r="15" fill="#2f3138"/>
    <path fill="#df3b30" d="M6 34h30l22 48h92l20-26h32l18 28h22q14 4 14 24t-14 26q-40 14-96 12Q64 138 22 100z"/>
    <path fill="#9fd0d8" d="M160 84l16-20h22l13 20z"/>
    <path fill="none" stroke="#fff6e4" stroke-width="6" d="M56 104h180"/>
    <path fill="#fff6e4" d="M116 106h66l-24 50H78q-8 0-4-8z"/><path fill="#ffbe3d" d="M88 132h82l-12 24H78q-8 0-4-8z"/>
    <path fill="#fff6e4" d="M14 78h36l-10 20H2z"/>
    <path fill="#ffbe3d" d="M256 100h12v20h-12z"/><path fill="#fff6e4" d="M260 58q12 24 4 50-12-24-4-50zM264 112q12 26 0 50-10-26 0-50z"/>
  </g>`
/** The windsock, standing on y = 0 and leaning after a wing has caught it. */
const WINDSOCK = `
  <g transform="rotate(10)" stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
    <path fill="none" stroke-width="25" d="M0 0V-128"/><path fill="none" stroke="#8b97b8" stroke-width="12" d="M0 0V-128"/>
    <g transform="translate(0 -122) rotate(9)" stroke-width="7"><path fill="#ff8a3c" d="M0-24l25 3v42l-25 3z"/><path fill="#fff6e4" d="M25-21l22 3v36l-22 3z"/><path fill="#ff8a3c" d="M47-18l22 3v30l-22 3z"/><path fill="#fff6e4" d="M69-15l20 3v24l-20 3z"/></g>
  </g>`
const SLABS = `
    <path fill="${SKY}" d="M78 66h432l-22 146H56z"/><path fill="${SKY}" d="M52 200h922l-32 212H20z"/>
    <path fill="${HIGH}" d="M66 360h884l-8 52H20l4-24z"/>`
/** The app icon: square and full-bleed, because iOS and Android round the corners themselves. */
export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <path fill="${SKY}" d="M0 0h512v512H0z"/>
  <path fill="none" stroke="#fff6e4" stroke-width="14" stroke-linecap="round" stroke-dasharray="44 40" d="M-20 424q90 40 170 0t170-20 210-30"/>
  <g transform="translate(46 108) rotate(-9 210 150) scale(1.58)">${PLANE}</g>
</svg>`
/** Each letter of TURBULENCE: how far it has been thrown up or down, and how far round. */
const BUMPS = [[0, 0], [-7, -3], [5, 3], [-4, -2], [8, 2], [-6, 3], [5, -4], [-8, 2], [4, -3], [-3, 4]]
const WIDTHS = [84, 90, 88, 88, 90, 74, 78, 94, 88, 78]
const WORD = [...'TURBULENCE'].map((c, i) => {
  const x = 64 + WIDTHS.slice(0, i).reduce((a, b) => a + b, 0) * 1.035, [y, turn] = BUMPS[i]
  return `<text x="${x.toFixed(1)}" y="${338 + y}" font-size="168" textLength="${(WIDTHS[i] * 0.98).toFixed(1)}" lengthAdjust="spacingAndGlyphs" transform="rotate(${turn} ${(x + 42).toFixed(1)} 280)">${c}</text>`
}).join('')
export const TAGLINE = 'Mind the windsock.'
/** The title lockup: Tiny Tarmac's sign, with a flight path for a road, the plane, and the windsock it should have minded. */
const lockup = (tagline: string) => `<svg class="logo-art" xmlns="http://www.w3.org/2000/svg" viewBox="-8 -52 1016 560" role="img" aria-label="Tiny Turbulence">
  <style>.halo *{fill:#fff!important;stroke:#fff!important;stroke-width:44px!important;stroke-linejoin:round}</style>
  <g transform="rotate(-3 500 250)">
    <g class="halo">${SLABS}<path d="M506 120h60v90h-70z"/><g transform="translate(534 24)">${PLANE}</g><g transform="translate(846 200)">${WINDSOCK}</g></g>
    ${SLABS}
    <path fill="none" stroke="#fff6e4" stroke-width="10" stroke-dasharray="46 30" d="M56 392c70-22 110 18 180 0s90-28 160-4 110 14 170-4 100-14 160 4 130 14 200-6"/>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <g fill="#fff">${WORD}</g>
    </g>
    <g transform="translate(534 24)">${PLANE}</g>
    <g transform="translate(846 200)">${WINDSOCK}</g>
    ${tagline}
  </g></svg>`
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
export const LOGO = lockup(outlined(`<text x="500" y="480" text-anchor="middle" ${FONT} font-size="45" fill="#fff" stroke="${INK}" stroke-width="14" stroke-linejoin="round" paint-order="stroke">${TAGLINE}</text>`))
/** Without its tagline, for games.trovster.com. */
export const LETTERING = lockup('')
