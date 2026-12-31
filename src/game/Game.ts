import { Group, Mesh, Scene, Vector3, WebGLRenderer } from 'three'
import type { MeshBasicMaterial, Object3D } from 'three'
import { Haptics } from '../Haptics'
import { billed, store, UI, unlocked } from '../ui/UI'
import { Overhead } from '../view/Camera'
import { Birds, Funnel, Puffs, searchlight, Trail, words } from '../view/Effects'
import { airliner, canopy, model, paintMood, Quad, RACK, RedPlane, sleigh, solid, TITLE } from '../view/Fleet'
import { Light } from '../view/Light'
import type { MoodName } from '../view/Light'
import { chevrons, Pointers, ring } from '../view/Pointers'
import { RED, WHITE, YELLOW } from '../view/Scenery'
import { Batch, shade } from '../view/Shapes'
import { World } from '../view/World'
import { Bot } from './Bot'
import { AIRPORT, atAirport, hutOf, STRIPS, TERMINALS } from './Country'
import { JET, OVERHEAD, REACH, WAKE_LASTS } from './Hazards'
import { Input } from './Input'
import { FAST, HIGH, IDLE } from './Plane'
import { CAPACITY, FALL, Round, SHIFTS, starsFor } from './Round'
import type { Parcel, RoundEvent, ShiftId } from './Round'
import { Sound } from './Sound'
import { ahead, angle, clamp, far, seen } from './Space'

const STEP = 1 / 120, SIZE = 1.34, DUST = 0xd9cfa8 // SIZE: metres across a parcel
const MOOD: Record<ShiftId, MoodName> = { morning: 'morning', crosswind: 'windy', night: 'night', storm: 'storm', christmas: 'snow' }
const FEEL = { roll: [14, 46], sway: [18, 70], touch: [40, 30], bump: [80, 40], lost: [160, 50, 90, 40], done: [60, 60, 60, 60, 160, 40] }

interface Flight { mesh: Mesh | Group; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; done: () => void }

/** A parcel tied up in the colour of the strip that it came from, or a present at Christmas. */
function parcel({ from, look }: Parcel, present: boolean) {
  const c = STRIPS[from].colour, b = new Batch(), h = [1, 0.86, 1.08, 0.92, 1][look] * SIZE * 0.92, w = SIZE * [1, 1.06, 0.96, 1, 1.04][look]
  b.box(present ? c : 0xc99a60, w, h, w).box(present ? WHITE : c, w * 1.02, h * 1.012, w * 0.34).box(present ? WHITE : c, w * 0.34, h * 1.012, w * 1.02)
  if (present) for (const s of [-1, 1]) b.blob(WHITE, 0.2, { x: s * 0.17, y: h + 0.08, sx: 1.3, sy: 0.7 }); else b.box(0xfff6e4, w * 0.3, 0.03, w * 0.22, { x: w * 0.3, y: h, z: w * 0.32 })
  return solid(b)
}
/** Where each parcel stands on the rack, leaning: like the logo, two, two and one on the top. A lean above 0 is to the right. */
const slot = (i: number, lean: number) => { const layer = Math.floor(i / 2), h = layer * SIZE * 0.95; return { x: (layer < 2 ? (i % 2 ? -0.69 : 0.69) : 0) - Math.sin(lean) * (h + 0.4) * 1.1, y: RACK.y + h, z: RACK.z, tilt: lean * (0.4 + layer * 0.5) } }

/** Takes it out of the picture for good. Everything here shares its paint, so only the shapes are let go. */
const bin = (o: Object3D) => { o.removeFromParent(); o.traverse(m => { if (m instanceof Mesh) m.geometry.dispose() }) }

type Mode = 'title' | 'playing' | 'paused' | 'results'
export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  round!: Round
  mode: Mode = 'title'
  private haptics: Haptics
  private scene = new Scene()
  private view = new Overhead({ tilt: 34, low: 98, high: 124, top: FAST, narrowest: 70, lead: 1.1 })
  private light: Light
  private world?: World
  private red = new RedPlane()
  private cargo = new Group()
  private lamp = searchlight()
  private pointers = new Pointers()
  private halo = ring(6.5, WHITE, 0.7)
  private way = chevrons()
  private puffs = new Puffs()
  private flights: Flight[] = []
  /** What belongs to this shift alone, and has to be moved: hazards, and parcels on the grass. */
  private cast = new Group()
  private flocks: Birds[] = []; private drones: Quad[] = []; private funnels: Funnel[] = []
  private jet?: Group; private trail?: Trail
  private waiting = new Map<number, Mesh>(); private grass = new Map<number, Mesh>()
  private sound?: Sound
  private muted = store.muted
  private bot?: Bot
  private index = 0
  /** Whether the parcels are presents. On the title screen it follows the shift that's picked. */
  private christmas = false
  private shown = 0
  private accumulator = 0
  private last = 0
  private ending = 0
  private jammed = 0
  private beam = 1
  private told = new Set<string>()
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.red.root.add(this.cargo)
    this.scene.add(this.red.root, this.lamp, this.pointers.root, this.halo, this.way, this.puffs.mesh, this.cast)
    this.ui = new UI(parent, this.input, { start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(i) })
    this.haptics = new Haptics(...this.ui.thumbs)
    this.ui.muted(this.muted)
    const { signal } = this.controller, sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the sky sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    const wake = () => { if (this.mode === 'playing') this.wake() } // sound needs a tap or key press first, which ?shift= skips
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title(); this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.look(0, true); this.draw()
  }
  private look(dt: number, snap = false) { this.view.update(this.red.root.position, this.round.plane, dt, this.aside, snap) }
  private get aside() { return this.mode === 'title' ? this.canvas.clientWidth > this.canvas.clientHeight ? 0.2 : 0.0001 : 0 }
  private wake() { try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ } }
  private mood(i: number) {
    const { id } = SHIFTS[i], m = this.light.set(MOOD[id]), christmas = id === 'christmas'
    if (christmas !== this.christmas) this.wrap(christmas)
    this.world?.mood(m, christmas, id === 'storm'); paintMood(m.glow); this.lamp.visible = m.glow > 0.5; this.beam = christmas ? 0.3 : 1
  }
  /** Turns every parcel into a present, or back again. show() makes most of them afresh. */
  private wrap(on: boolean) {
    this.christmas = on; this.cargo.userData.key = ''
    this.waiting.forEach((m, i) => { m.geometry.dispose(); m.geometry = parcel({ from: i, look: i % 5 }, on).geometry })
    this.grass.forEach(bin); this.grass.clear()
    for (const { root } of this.drones) if (root.userData.held) { bin(root.userData.held as Mesh); root.userData.held = undefined }
  }
  private load(round: Round) {
    this.round = round
    const { id } = round.def
    this.christmas = id === 'christmas'
    this.world?.dispose(); this.world = new World(round.posts)
    for (const o of [...this.cast.children, ...this.flights.map(f => f.mesh)]) bin(o)
    this.waiting.clear(); this.grass.clear(); this.flights = []
    this.flocks = round.flocks.map(() => new Birds()); this.drones = round.drones.map(d => new Quad(d.thief)); this.funnels = round.tornados.map(() => new Funnel())
    this.jet = round.airliner && model(id === 'christmas' ? sleigh() : airliner(undefined, undefined, true)); this.trail = round.airliner && new Trail()
    const { jet } = this; if (jet && id !== 'christmas') void document.fonts.load('italic 900 100px Barlow').then(() => jet.add(words(TITLE.text, TITLE.colour, TITLE.width, 0, TITLE.z, { ry: -Math.PI / 2, y: TITLE.y })))
    for (const i of round.waiting) { const m = parcel({ from: i, look: i % 5 }, this.christmas), s = STRIPS[i], { bay } = round.terminal, p = i === AIRPORT ? { x: bay.x, z: bay.z - 9.6 } : ahead(s, -1, s.side * -9.6); m.position.set(p.x, 0, p.z); m.rotation.y = i; m.scale.setScalar(1.3); this.waiting.set(i, m) }
    this.cast.add(...this.flocks.map(f => f.mesh), ...this.drones.map(d => d.root), ...this.funnels.map(f => f.mesh), ...this.waiting.values(), ...(this.jet && this.trail ? [this.jet, this.trail.mesh] : []))
    this.scene.add(this.world.root)
    this.shown = round.onboard; this.accumulator = 0; this.ending = 0; this.last = performance.now(); this.input.clear(); this.show(0)
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.haptics.stop(); this.demo(); this.ui.title() }
  /** The bot flies the latest shift behind the title, over and over. */
  private demo() {
    const i = Math.max(0, SHIFTS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Round(SHIFTS[i])); this.bot = new Bot(this.round)
    for (let t = 0; t < 120 && (this.round.onboard < 2 || this.round.plane.y < HIGH - 1); t += STEP) this.round.step(STEP, this.bot.input()) // start in the air, with something to lose
    this.round.events = []; this.shown = this.round.onboard; this.waiting.forEach((m, i) => { m.visible = this.round.waiting.includes(i) }); this.mood(i); this.show(0); this.look(0, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined; this.told.clear()
    this.wake(); this.sound?.play('tap')
    this.load(new Round(SHIFTS[i])); this.mood(i); this.ui.play(this.round); this.look(0, true)
    setTimeout(() => { if (this.mode === 'playing' && !this.round.running) this.tell('go', this.ui.touch ? 'Hold Faster to take off' : 'Hold ↑ to take off') }, 500)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(this.round); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = store.muted = !this.muted; this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  private finish() {
    const { def, time, hits } = this.round, stars = starsFor(def, time, hits.sock), { best, record } = store.save(def.id, time, stars)
    this.mode = 'results'; this.haptics.stop()
    this.ui.results(this.index, this.round, stars, best, record, i => this.sound?.play('star', i)); this.input.clear()
  }

  /** Something to say after what's being said now. */
  private later(say: () => void) { const s = this.round; setTimeout(() => { if (this.round === s && this.mode === 'playing') say() }, 2300) }
  /** Says something once a shift. */
  private tell(id: string, text: string) { if (this.told.has(id) || this.mode !== 'playing') return; this.told.add(id); this.ui.toast(text) }
  /** Explains landing, the first few times that it matters. */
  private coach() {
    const s = this.round, { plane, target } = s
    if (this.index || store.best('morning') || plane.grounded || target.stop === undefined) return
    if (s.onboard === 3 && plane.y > HIGH - 2) this.tell('heavy', 'It’s getting heavy. Slow down to turn')
    const strip = STRIPS[target.stop], at = seen({ ...strip, yaw: s.into(strip) }, plane), d = far(plane, target)
    if (d < 150 && s.time > 5) this.tell('sock', 'Fly in at the open end of the windsock')
    if (at.ahead > -strip.length / 2 - 85 && at.ahead < 0 && Math.abs(at.left) < 14 && Math.abs(angle(strip.yaw - plane.track)) % Math.PI < 0.6) this.tell('down', this.ui.touch ? 'Hold Descend to land' : 'Hold Space to land')
  }

  private slot(i: number) { const { x, y, z } = slot(i, this.round.tower.lean); return this.red.root.localToWorld(new Vector3(x, y, z)) }
  private fly(item: Parcel, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void, spin = 0) {
    const mesh = parcel(item, this.christmas); mesh.position.copy(from); this.scene.add(mesh); this.flights.push({ mesh, from, to, age: 0, length, height, spin, done })
  }
  /** The same, but slowly, under a parachute. */
  private float(item: Parcel, from: Vector3, x: number, z: number) {
    const mesh = new Group(); mesh.add(parcel(item, this.christmas), model(canopy())); mesh.position.copy(from); this.scene.add(mesh)
    this.flights.push({ mesh, from, to: () => new Vector3(x, 0, z), age: 0, length: FALL, height: 1, spin: 0, done: () => this.puffs.burst(x, 0.4, z, [DUST, 0x9cc05c], 9, 0.3, 4) })
  }
  private react(e: RoundEvent) {
    const { x, y, z } = e.at, s = this.round, n = s.onboard, quiet = this.mode === 'title', near = clamp(1 - far(e.at, s.plane) / 90, 0, 1)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }, shake = (k: number) => { if (!quiet) this.view.shake(k) }, feel = (k: keyof typeof FEEL) => { if (!quiet) this.haptics.play(FEEL[k]) }
    const lands = (k: number) => () => { this.shown = Math.max(this.shown, Math.min(k + 1, s.onboard)); sound('pickup', k + 1) }
    switch (e.type) {
      case 'airborne': if (!this.index && !store.best('morning')) this.tell('arrow', 'Follow the arrow to the next strip'); break
      case 'touch': if (s.target.kind === 'terminal') say(`Follow the yellow lines to ${s.terminal.name}`); sound('touch', e.power); feel('touch'); if (e.power! > 2.4) shake(0.3); this.puffs.burst(x, 0.3, z, [DUST, 0xb4d673], 8, 0.34, 4, 4); break
      case 'load': {
        const m = this.waiting.get(e.stop!)!, k = n - 1; m.visible = false
        this.fly(e.item!, m.position.clone(), () => this.slot(k), 0.55, 4, lands(k))
        if (n === CAPACITY) { say('That’s all five! Back to the sorting office'); sound('full') } else say(`${n} of ${CAPACITY}. ${s.target.kind === 'start' ? 'Taxi round for a run-up' : `${this.ui.touch ? 'Faster' : '↑'} to take off`}`)
        break
      }
      case 'unload': { this.shown = n; const h = hutOf(STRIPS[0]), p = ahead(h, 5.5, (n - 2) * 1.6); this.fly(e.item!, this.slot(n), () => new Vector3(p.x, 0.2, p.z), 0.5, 3.6, () => { this.puffs.burst(p.x, 1, p.z, [STRIPS[e.item!.from].colour, WHITE], 10, 0.24, 5); sound('drop', n) }, 4); break }
      case 'pickup': { const k = n - 1; this.fly(e.item!, new Vector3(e.loose!.x, 0.2, e.loose!.z), () => this.slot(k), 0.35, 1.5, lands(k)); this.puffs.burst(e.loose!.x, 0.5, e.loose!.z, [DUST, WHITE], 10, 0.28, 5); say('Got it!'); break }
      case 'knock': this.shown = Math.min(this.shown, n); this.float(e.item!, this.slot(n), e.loose!.x, e.loose!.z); sound('knock'); sound('chute'); shake(0.6); feel('lost'); say('Parcel overboard! Swoop down and snatch it', true); this.later(() => this.tell('slow', 'Slow down before you turn')); break
      case 'bump': sound('bump', e.power); if (e.power! > 2) { shake(Math.min(1, e.power! * 0.08)); feel('bump') } break
      case 'bill': {
        const b = e.bill!
        if (b === 'sock') sound('clang'); else sound('bump', 6)
        shake(0.8); feel('lost'); this.puffs.burst(x, Math.max(1, y), z, { tree: [0x86a94a, 0x6f8f3c], hedge: [0x5f7f3a, 0x86a94a], drone: [0x26272d, 0xf5933a, WHITE], sock: [0xff8a3c, WHITE], roof: [0xb5533f, 0xf2ead8, 0x5f6d7c], jet: [WHITE, 0x178a93] }[b], 18, 0.36, 7)
        say(billed(b), true); break
      }
      case 'scatter': sound('birds', 1, Math.max(0.3, near)); break
      case 'birds': sound('birds'); shake(0.4); this.puffs.burst(x, y, z, [WHITE, 0xe4e7ea], 16, 0.22, 6, 2); if (!s.lost || !n) say('Mind the birds! Sound the horn', true); break
      case 'pinched': this.shown = n; sound('pinched'); feel('lost'); say('Stop, thief! Sound the horn at that drone', true); break
      case 'dropped': this.float(e.item!, new Vector3(x, y, z), e.loose!.x, e.loose!.z); sound('chute'); say('It’s let go! Swoop down and snatch it'); break
      case 'caught': sound('whoosh'); shake(1); feel('lost'); break
      case 'flung': sound('whoosh', 0.7); say('Tornados: best admired from a distance', true); break
      case 'overhead': this.tell('jet', this.christmas ? 'Look out, he’s behind schedule!' : 'Airliner overhead! Duck under its wake'); break
      case 'wake': shake(0.35); feel('bump'); break
      case 'wind': sound('wind'); if (!quiet) this.later(() => this.ui.toast('The wind’s gone round. Check the windsock')); break
      case 'ready': say(`Room to go! Face the wind, then ${this.ui.touch ? 'Faster' : '↑'}`); break
      case 'wrong': say(`That’s ${TERMINALS[e.stop!].name}. You want ${s.terminal.name}`, true); break
      case 'around': sound('around'); say('Missed it. Round again'); break
      case 'edge': say('That’s the next postcode. Turning back', true); break
      case 'done': sound('done'); feel('done'); this.puffs.burst(x, 2.4, z, [YELLOW, WHITE, 0x4fb0c9, RED], 44, 0.3, 11); this.ending = 1.8; break
    }
  }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause') && (this.mode === 'playing' || this.mode === 'paused')) this.pause()
    if (this.mode === 'paused' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lamp.visible = !this.lamp.visible; this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing' && this.round.stuck) { this.round.recover(); this.show(0); this.look(0, true) }
    const s = this.round, { plane } = s
    this.accumulator += dt
    while (this.accumulator >= STEP) { this.input.update(STEP, plane.yaw); s.step(STEP, this.bot ? this.bot.input() : this.mode === 'results' ? IDLE : this.input); this.accumulator -= STEP }
    for (const e of s.events.splice(0)) this.react(e)
    this.show(dt); this.exhaust(dt); this.puffs.update(dt); this.airborne(dt); this.look(dt)
    this.world!.update(dt, s.clock, s.wind, this.view.focus, this.view.reach, plane, clamp(1 - (plane.y - 4) / 12, 0, 1))
    const { target } = s, playing = this.mode === 'playing' && !s.done, tint = target.kind === 'terminal' ? shade(s.terminal.colour, 1.15) : target.stop ? shade(STRIPS[target.stop].colour, 1.15) : target.kind === 'office' ? YELLOW : WHITE
    const label = this.pointers.update(this.red.root.position, playing && !s.busy ? target : undefined, s.clock, tint, { via: s.route, round: 11, close: target.kind === 'parcel' ? 16 : target.kind === 'terminal' || target.kind === 'start' ? 9 : 44, high: target.kind === 'drone' ? HIGH + 3 : target.kind === 'parcel' ? 3 : 7 })
    this.way.visible = playing && !this.index && !plane.grounded && target.stop !== undefined
    if (this.way.visible) { const strip = STRIPS[target.stop!], yaw = s.into(strip), p = ahead({ ...strip, yaw }, -strip.length / 2 - 17); this.way.position.set(p.x, 0.14, p.z); this.way.rotation.y = yaw }
    this.halo.visible = playing && !s.busy && (target.kind === 'parcel' || target.kind === 'terminal' || target.kind === 'start'); this.halo.position.set(target.x, 0.2, target.z); this.halo.rotation.y = s.clock; this.halo.scale.setScalar(1 + Math.sin(s.clock * 5) * 0.05)
    if (this.mode === 'playing') {
      const roar = Math.max(s.airliner?.flying ? 1 - far(s.airliner, plane) / 130 : 0, ...s.tornados.map(t => 0.8 * (1 - far(t, plane) / (REACH * 1.6))), 0), power = this.input.throttle ? plane.power : this.input.brake || this.input.descend || plane.grounded ? 0 : 0.45
      this.coach()
      this.jammed = s.stuck && this.input.throttle && plane.v < 1.6 ? this.jammed + dt : 0
      if (this.jammed > 1.5) { this.jammed = -4; this.ui.toast(`${this.ui.touch ? 'Tap ↻' : 'Press R'} to go back to the strip`) }
      this.sound?.update({ speed: Math.min(1, plane.v / FAST), throttle: power, horn: this.input.horn, sway: s.sway, wind: s.def.wind / 7, roar })
      this.haptics.loop(plane.grounded && plane.v > 4 ? FEEL.roll : s.sway > 0.7 ? FEEL.sway : undefined)
      const p = label && new Vector3(label.x, plane.y, label.z).project(this.view.camera), what = target.kind === 'drone' ? 'Thief' : target.kind === 'parcel' ? 'Parcel' : target.kind === 'terminal' ? s.terminal.name : target.kind === 'start' ? 'Take-off' : STRIPS[target.stop!].name, w = this.canvas.clientWidth, h = this.canvas.clientHeight
      const beside = p ? (p.x + 1) / 2 * w + label!.side * 84 : 0, x = clamp(beside, 100, w - 100), under = Math.abs(beside - x) > 20 ? 32 : 0 // no room beside the arrow
      this.ui.update(s, this.shown, p ? { x, y: clamp((1 - p.y) / 2 * h + under, Math.max(110, h * 0.17), h - 20), text: `${what} ${label.metres} m` } : null)
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update({ speed: 0, throttle: 0 })
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw(); this.adapt(raw)
  }
  /** Puts everything that flies where it is. */
  private show(dt: number) {
    const s = this.round, { plane } = s, { root } = this.red, at = plane.between(this.accumulator / STEP)
    root.position.set(at.x, at.y, at.z); root.rotation.set(-at.pitch, at.yaw, at.roll)
    this.red.spin(dt, plane.grounded ? 0.2 + plane.power * 0.6 : 0.4 + plane.v / FAST * 0.6)
    this.lamp.position.set(at.x, 0, at.z); this.lamp.rotation.y = at.yaw; (this.lamp.material as MeshBasicMaterial).opacity = this.beam * (1 - at.y / HIGH * 0.6)
    s.flocks.forEach((f, i) => this.flocks[i].update(f, s.clock)); s.tornados.forEach((t, i) => this.funnels[i].update(t, s.clock))
    s.drones.forEach((d, i) => {
      const { root } = this.drones[i], held = root.userData.held as Mesh | undefined
      this.drones[i].spin(dt); root.position.set(d.x, d.y, d.z); root.rotation.set(0.16, d.yaw, 0)
      if (d.carried && !held) { const m = parcel(d.carried, this.christmas); m.position.y = -2; root.add(m); root.userData.held = m } else if (!d.carried && held) { bin(held); root.userData.held = undefined }
    })
    if (s.airliner && this.jet && this.trail) { const a = s.airliner; this.jet.visible = a.flying; this.jet.position.set(a.x, OVERHEAD, a.z); this.jet.rotation.set(0, a.yaw, 0); this.trail.update(a, a.from, JET, WAKE_LASTS) }
    // Cargo.
    const key = s.stack.slice(0, this.shown).map(p => `${p.from}${p.look}`).join()
    if (this.cargo.userData.key !== key) { this.cargo.userData.key = key; [...this.cargo.children].forEach(bin); s.stack.slice(0, this.shown).forEach(p => this.cargo.add(parcel(p, this.christmas))) }
    this.cargo.children.forEach((m, i) => { const p = slot(i, s.tower.lean); m.position.set(p.x, p.y, p.z); m.rotation.z = p.tilt; m.rotation.y = (i % 3 - 1) * 0.06 })
    for (const [id, m] of this.grass) if (!s.dropped.some(b => b.id === id)) { bin(m); this.grass.delete(id) }
    for (const b of s.dropped) {
      let m = this.grass.get(b.id)
      if (!m) { this.grass.set(b.id, m = parcel(b.item, this.christmas)); m.position.set(b.x, 0, b.z); m.rotation.y = b.id * 1.3; m.scale.setScalar(1.35); this.cast.add(m) }
      m.visible = b.age > FALL
    }
  }
  /** Smoke when it's working hard, dust off the grass, and whatever a tornado has picked up. */
  private exhaust(dt: number) {
    const s = this.round, { plane } = s, rand = () => Math.random() - 0.5, fast = this.mode === 'playing' && this.input.throttle > 0
    if (Math.random() < dt * (fast ? 22 : 3)) { const p = this.red.root.localToWorld(new Vector3(0.7, 0.9, 2.6)); this.puffs.add(p.x, p.y, p.z, fast ? 0xc9c4bd : 0xe4e0d8, 0.22 + Math.random() * 0.2, 0.8, plane.gx * 0.3 + s.wind.x, 0.8, plane.gz * 0.3 + s.wind.z) }
    if (plane.grounded && Math.random() < dt * plane.v * 1.7) { const p = this.red.root.localToWorld(new Vector3(rand() * 2.6, 0.1, -1)); this.puffs.add(p.x, 0.2, p.z, Math.random() < 0.5 ? DUST : atAirport(plane) ? 0xc9c4bd : 0xb4d673, 0.24 + Math.random() * 0.24, 0.6, rand() * 2, 1.4, rand() * 2, 4) }
    for (const t of s.tornados) if (Math.random() < dt * 12) { const a = Math.random() * 6.3; this.puffs.add(t.x + Math.cos(a) * 5, 0.4, t.z + Math.sin(a) * 5, [DUST, 0x7a5a40, 0x86a94a][Math.floor(Math.random() * 3)], 0.4, 1.1, Math.sin(a) * 12, 9, -Math.cos(a) * 12) }
  }
  private airborne(dt: number) {
    const landed: Flight[] = []
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length)
      f.mesh.position.lerpVectors(f.from, f.to(), t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height; f.mesh.rotation.set(f.spin ? f.spin * t * 0.7 : 0, f.spin * t, f.spin ? 0 : Math.sin(f.age * 6) * 0.16)
      if (t < 1) return true
      bin(f.mesh); landed.push(f); return false
    })
    for (const f of landed) f.done()
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() }
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.world?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
