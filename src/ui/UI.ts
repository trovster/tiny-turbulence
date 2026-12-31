import { STRIPS } from '../game/Country'
import type { Control, Input } from '../game/Input'
import { BILLS, CAPACITY, SHIFTS } from '../game/Round'
import type { Bill, Round } from '../game/Round'
import { Store } from '../game/Store'
import type { Best, Steering } from '../game/Store'
import { icons } from './icons'
import { LOGO } from './logo'

export const store = new Store('tiny-turbulence')
export const clockTime = (s: number) => { const t = Math.floor(s * 10 + 1e-6); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`
export const billed = (b: Bill) => `${BILLS[b].why}: −${pounds(BILLS[b].cost)}`
/** ?unlock opens every shift. Never saved. */
export const unlocked = (i: number) => i === 0 || new URLSearchParams(globalThis.location?.search).has('unlock') || !!store.best(SHIFTS[i - 1].id)
const BREAKS: Record<string, string> = { windy: 'Hold on to your hat', night: 'Shipping forecast', storm: 'Any port in a storm', snow: 'Mince pie time' }
export interface Actions { start(i: number): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; preview(i: number): void }
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`

export class UI {
  readonly root = document.createElement('div')
  private $ = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private clock = ''
  private load = ''
  private toastTimer = 0
  private steering: Steering = store.steering
  private actions: Actions
  constructor(parent: HTMLElement, input: Input, actions: Actions) {
    this.actions = actions
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <div class="lockup">${LOGO}</div>
        <div class="levels"></div>
        <p class="keys"><span><kbd>← →</kbd> or <kbd>A D</kbd> Steer</span><span><kbd>↑ ↓</kbd> or <kbd>W S</kbd> Faster, slower</span><span><kbd>Space</kbd> Hold to descend</span><span><kbd>H</kbd> Horn</span></p>
      </section>
      <section class="hud" aria-label="Shift">
        <div class="card load"><div class="slots">${`<i>${icons.parcel}</i>`.repeat(CAPACITY)}</div></div>
        <div class="card time"><b>0:00.0</b><span class="bill"></span></div>
        <div class="distance"></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="stick" aria-label="Thumbstick: push the way you want to go"><i class="knob"></i></div>
        <div class="pedals">${pad('throttle', 'Faster, and to take off', icons.up, 'Faster')}${pad('brake', 'Slower', icons.down, 'Slower')}${pad('descend', 'Hold to descend', icons.descend, 'Descend')}</div>
        <div class="corner">${pad('reset', 'Back to the end of the strip', icons.reset)}</div>
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2></h2>
        <button class="big resume">${icons.play} Carry on</button>
        <button class="big plain restart">${icons.reset} Restart shift</button>
        <fieldset class="steering"><legend>Steering</legend>${(['buttons', 'stick'] as const).map(s => `<label><input type="radio" name="steering" value="${s}"><span>${s === 'stick' ? 'Thumbstick' : 'Buttons'}</span></label>`).join('')}</fieldset>
        <button class="link menu">Hang up your goggles</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <ol class="won"></ol>
        <dl></dl>
        <button class="big next"></button>
        <button class="big plain restart">${icons.reset} Fly it again</button>
        <button class="link menu">Hang up your goggles</button>
      </div></section>`
    parent.append(this.root)
    for (const s of ['.steer', '.pedals', '.corner']) input.bind(this.$(s))
    input.bindStick(this.$('.stick'))
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.resume', actions.resume); on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute)
    this.root.querySelectorAll<HTMLInputElement>('[name=steering]').forEach(el => { el.checked = el.value === this.steering; el.addEventListener('change', () => { this.steering = store.steering = el.value as Steering; this.applySteering() }) })
    this.applySteering()
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  /** Where thumbs rest, for Haptics. */
  get thumbs() { return [...this.root.querySelectorAll<HTMLElement>('.steer .pad, .pedals .pad, .stick')] }
  get touch() { return document.body.classList.contains('touch') }
  private applySteering() { document.body.classList.toggle('sticks', this.steering === 'stick') }

  private screen(name: 'title' | 'playing' | 'paused' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'
    this.$('.title').inert = name !== 'title'
  }
  title() {
    this.screen('title')
    const list = this.$('.levels')
    list.innerHTML = SHIFTS.map((s, i) => {
      const best = store.best(s.id), free = unlocked(i)
      return `<button class="level ${s.id}" ${free ? '' : 'disabled'}><b>${s.name}</b><small>${free ? best ? `best ${clockTime(best.time)}` : `beat ${clockTime(s.par)}` : `Finish ${SHIFTS[i - 1].name} first`}</small>${free ? starRow(best?.stars ?? [false, false, false]) : `<span class="lock">${icons.lock}</span>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => {
      el.addEventListener('click', () => this.actions.start(i))
      if (!el.disabled) for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => this.actions.preview(i))
    })
  }
  play(round: Round) {
    this.root.querySelectorAll('.slots i').forEach(el => { el.innerHTML = round.def.id === 'christmas' ? icons.present : icons.parcel })
    this.load = ''; this.update(round, round.onboard, null); this.screen('playing'); this.toast(''); if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  pause() { this.$('.paused h2').textContent = BREAKS[document.body.dataset.mood ?? ''] ?? 'Tea break'; this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  results(index: number, round: Round, stars: boolean[], best: Best, record: boolean, onStar: (i: number) => void) {
    this.screen('results')
    const def = round.def, next = index + 1 < SHIFTS.length, el = this.$('.results')
    el.querySelector('h2')!.textContent = stars.every(Boolean) && !round.owed && !round.lost ? 'First class!' : 'Post’s in!'
    el.querySelector('.won')!.innerHTML = ['Shift worked', `Under ${clockTime(def.par)}`, 'Windsocks minded'].map((t, i) => `<li class="${stars[i] ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${t}</li>`).join('')
    el.querySelector('dl')!.innerHTML = [
      ['Time', `${clockTime(round.time)}${record ? ' <mark>New best</mark>' : ''}`], ...(record || best.time === round.time ? [] : [['Best', clockTime(best.time)]]), ['Parcels dropped', round.lost],
      ...(Object.keys(BILLS) as Bill[]).filter(b => round.hits[b]).map(b => [BILLS[b].why, `${round.hits[b]} hit${round.hits[b] > 1 ? 's' : ''} · ${pounds(round.hits[b] * BILLS[b].cost)}`]),
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const button = el.querySelector<HTMLButtonElement>('.next')!
    button.hidden = !next; button.innerHTML = next ? `${icons.play} ${SHIFTS[index + 1].name}` : ''; button.onclick = () => this.actions.start(index + 1)
    stars.forEach((s, i) => { if (s) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260) })
    el.querySelector<HTMLElement>(next ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2800)
  }
  /** Called every frame; only touches the page when something has changed. */
  update(round: Round, shown: number, label: { x: number; y: number; text: string } | null) {
    const time = clockTime(round.time)
    if (time !== this.clock) this.$('.time b').textContent = this.clock = time
    const { stack } = round, teeter = round.sway > 0.7, load = `${shown}${teeter}${stack.map(p => p.from)}`
    if (load !== this.load) {
      this.load = load
      this.$('.load').classList.toggle('teeter', teeter)
      this.root.querySelectorAll<HTMLElement>('.slots i').forEach((el, i) => { const p = i < shown ? stack[i] : undefined; el.classList.toggle('on', !!p); el.style.setProperty('--c', p ? hex(STRIPS[p.from].colour) : '#8f949c') })
    }
    document.body.classList.toggle('down', round.stuck)
    const bill = [round.lost && `${round.lost} dropped`, round.owed && `−${pounds(round.owed)}`].filter(Boolean).join(' · ')
    if (this.$('.bill').textContent !== bill) this.$('.bill').textContent = bill
    const d = this.$('.distance')
    d.style.opacity = label ? '1' : '0'
    if (label) { d.style.translate = `calc(${label.x}px - 50%) calc(${label.y}px - 50%)`; if (d.textContent !== label.text) d.textContent = label.text }
  }
}
