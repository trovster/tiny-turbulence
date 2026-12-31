import { Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { MeshLambertMaterial as Lambert } from 'three'
import { COLS, corner, HEDGES, hutOf, JET_STAND, NAMES, outside, RIVER, RIVER_WIDE, ROADS, ROWS, RUNWAYS, STRIPS, WIDE } from '../game/Country'
import type { Post } from '../game/Country'
import { ahead, far, nearLine, noise, seeded } from '../game/Space'
import type { Point } from '../game/Space'
import { airport } from './Airport'
import type { Lamp } from './Airport'
import { Clouds, dispose, pool, Weather, words } from './Effects'
import { TITLE } from './Fleet'
import type { Mood } from './Light'
import { river as stream } from './River'
import type { Glints } from './River'
import { barn, church, CREAM, field, hedge, house, Kit, mill, office, pole, RED, ribbon, sails, sheep, sock, stacks, stop, tree, WHITE, YELLOW } from './Scenery'
import { Batch, flat, Grid, shade, snow, snowy } from './Shapes'
import { terrace, town } from './Town'

/** A windsock, which streams out in the wind until somebody flies into it. */
class Sock {
  readonly root = new Group()
  private cloth = new Group()
  private pieces: Group[] = []
  private post: Post
  private tilt = 0; private speed = 0; private phase: number
  constructor(post: Post, paint: Lambert) {
    this.post = post; this.phase = post.look * 1.7
    this.root.position.set(post.x, 0, post.z); this.cloth.position.y = 5.3; this.cloth.rotation.order = 'YXZ'
    let from = this.cloth
    for (const [i, b] of sock().entries()) { const g = new Group(); g.position.z = i ? 1.35 : 0.1; g.add(b.mesh(paint)); from.add(g); this.pieces.push(g); from = g }
    this.root.add(pole().mesh(paint), this.cloth)
  }
  update(dt: number, time: number, wind: Point) {
    const { post } = this, v = Math.hypot(wind.x, wind.z), limp = Math.max(0.04, 0.5 - v * 0.075)
    if (post.down && this.tilt < 1.42) { this.speed += (Math.sin(this.tilt) * 9 + 6) * dt; this.tilt += this.speed * dt; if (this.tilt >= 1.42) this.tilt = 1.42 }
    this.root.quaternion.setFromAxisAngle(new Vector3(post.dz ?? 0, 0, -(post.dx ?? 0)).normalize(), this.tilt)
    this.cloth.rotation.y = Math.atan2(wind.x, wind.z) + Math.sin(time * 1.9 + this.phase) * 0.09
    this.pieces.forEach((g, i) => g.rotation.set((post.down ? 0.02 : limp * (0.4 + i * 0.25)) + Math.sin(time * 9 - i * 1.3 + this.phase) * 0.05, Math.sin(time * 7 - i * 1.1 + this.phase) * 0.09, 0))
  }
}

/** The county: fields, villages, grass strips, a town, an airport and the sky over them. */
export class World {
  readonly root = new Group()
  private breeze = new Weather('wind'); private rain = new Weather('rain'); private flakes = new Weather('snow')
  private clouds = new Clouds()
  private kit = new Kit()
  private paint = flat()
  private water = new MeshLambertMaterial({ vertexColors: true })
  private glints: Glints
  private socks: Sock[]
  private sails: Group[] = []
  private lamps: InstancedMesh
  /** The yard at the sorting office: cardboard for most of the year, and then presents and a tree. */
  private yard = new Group(); private festive = new Group()
  private names: ReturnType<typeof words>[] = []
  private christmas = false
  constructor(posts: Post[]) {
    const { kit } = this, land = new Grid(), over = new Batch(), river = new Batch()
    // Fields, the river and the lanes.
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
      const at = [corner(c, r), corner(c + 1, r), corner(c + 1, r + 1), corner(c, r + 1)], pick = noise(c * 7.3 + 0.5, r * 9.1 + 0.5), mid = { x: (at[0].x + at[2].x) / 2, z: (at[0].z + at[2].z) / 2 }
      field(land, at, pick, (c * 5 + r * 3) % 2 === 0)
      const roomy = (p: Point) => outside(p, 4) && STRIPS.every(s => far(s, p) > 66) && nearLine(p, RIVER) > 16 && ROADS.every(l => nearLine(p, l) > 9) && posts.every(o => far(o, p) > o.r + 3)
      if (pick > 0.6) { const b = kit.solid.at(mid.x, mid.z); for (let i = 0; i < 7; i++) { const x = mid.x + Math.sin(i * 2.4 + c) * (4 + i * 1.7), z = mid.z + Math.cos(i * 2.4 + r) * (3 + i * 1.5); if (roomy({ x, z })) sheep(b, x, z, i * 1.9 + c) } }
      else if (pick < 0.2) for (let i = 0; i < 6; i++) { const x = mid.x + (i % 3 - 1) * 11, z = mid.z + (Math.floor(i / 3) - 0.5) * 13; if (roomy({ x, z })) kit.solid.put({ x, z }, i + c).cylinder(0xe0bb5c, 1.1, 1.8, { x: -0.9, y: 1.1, rz: -Math.PI / 2 }, 12).cylinder(0xc99f45, 0.6, 1.84, { x: -0.92, y: 1.1, rz: -Math.PI / 2 }, 9) }
    }
    this.glints = stream(RIVER, RIVER_WIDE, { bank: over, water: river, stones: kit.solid, room: p => outside(p, 2) && ROADS.every(l => nearLine(p, l) > 4), rand: seeded(82) })
    for (const l of ROADS) { ribbon(over, 0xb9a883, l, 2.6, 0.09); ribbon(over, 0x8d8a86, l, 2, 0.1) }
    for (const l of ROADS) l.forEach((p, i) => { // a bridge wherever a lane meets the river
      const q = l[i + 1]
      if (!q) return
      const n = Math.ceil(far(p, q)); let best = 99, at = p
      for (let k = 0; k <= n; k++) { const m = { x: p.x + (q.x - p.x) * k / n, z: p.z + (q.z - p.z) * k / n }, d = nearLine(m, RIVER); if (d < best) { best = d; at = m } }
      if (best < 0.8) { const b = kit.solid.put(at, Math.atan2(q.x - p.x, q.z - p.z)); b.box(0xb9b0a2, 5.4, 0.12, 19, { y: 0.02 }).box(0x8d8a86, 4, 0.02, 19, { y: 0.14 }); for (const s of [-1, 1]) b.box(0xa79d8d, 0.5, 1, 19, { x: s * 2.6, y: 0.1 }) }
    })
    // The strips: mown in bands, with white edges, bars at both ends, and lamps for the night.
    const spots: Lamp[] = []
    for (const [i, s] of STRIPS.entries()) {
      const k = posts.find(p => p.kind === 'sock' && p.look === i)!; land.put(k).disc(0xfffdf2, 2.6, 0, 0, 0.05, 20).disc(0x9cc05c, 1.9, 0, 0, 0.06, 20)
      if (RUNWAYS.includes(i)) continue
      const b = land.put(s, s.yaw), c = kit.clean.put(s, s.yaw), half = s.length / 2, bands = Math.round(s.length / 8)
      b.quad(0x86aa4e, WIDE * 2 + 5, s.length + 16, 0, 0, 0.022)
      for (let k = 0; k < bands; k++) b.quad(k % 2 ? 0xb4d673 : 0xa2c763, WIDE * 2, s.length / bands, 0, -half + (k + 0.5) * s.length / bands, 0.09)
      for (const e of [-1, 1]) {
        for (let k = -2; k <= 2; k++) c.quad(0xfffdf2, 1.3, 5, k * 2.7, e * (half - 4), 0.1)
        for (let z = -half; z <= half + 0.1; z += s.length / 8) { c.box(0xfffdf2, 0.5, 0.36, 2, { x: e * (WIDE + 0.5), z }); spots.push({ ...ahead(s, z, e * (WIDE + 0.5)), colour: 0xffc061, big: 1 }) }
      }
      for (let k = 0; k < 3; k++) c.quad(0xfffdf2, 0.5, 5, 0, (k - 1) * 14, 0.1)
      const h = hutOf(s)
      if (i) stop(kit, h, s); else { office(kit, h); const colours = STRIPS.map(t => t.colour); this.yard.add(stacks(h, colours, false).mesh(this.paint)); this.festive.add(stacks(h, colours, true).mesh(this.paint), fir(ahead(s, 30, -21)).mesh(this.paint)) }
      for (const e of [-1, 1]) { const f = ahead(s, e * (half - 1), s.side * -11.5); kit.clean.put(f, s.yaw).cylinder(WHITE, 0.09, 3.2, {}, 6).box(s.colour, 0.08, 1, 1.7, { y: 2.2, z: 0.85 }) }
    }
    const { labels, lamps } = airport(kit, land); spots.push(...lamps, ...town(kit, land))
    for (const { a, b } of HEDGES) hedge(kit, (a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), far(a, b))
    for (const o of posts) ({ tree, house, terrace, church, barn, mill } as Partial<Record<Post['kind'], (kit: Kit, o: Post) => void>>)[o.kind]?.(kit, o)
    for (const o of posts) if (o.kind === 'mill') { const g = new Group(); g.position.set(...at3(ahead(o, 2.9), 10.2)); g.rotation.order = 'YXZ'; g.rotation.y = o.yaw; g.add(sails().mesh(this.paint)); this.sails.push(g) }
    this.socks = posts.filter(o => o.kind === 'sock').map(o => new Sock(o, this.paint))
    this.lamps = new InstancedMesh(new PlaneGeometry(7, 7).rotateX(-Math.PI / 2), pool(0xffffff), spots.length); this.lamps.frustumCulled = false; this.lamps.renderOrder = 4
    spots.forEach((p, i) => { this.lamps.setMatrixAt(i, new Matrix4().compose(new Vector3(p.x, 0.2, p.z), new Quaternion(), new Vector3(p.big, 1, p.big))); this.lamps.setColorAt(i, new Color(p.colour)) })
    this.root.add(...land.meshes(snowy(), false), over.mesh(snowy(), false), river.mesh(this.water, false), this.glints.mesh, kit.root(), ...this.socks.map(s => s.root), ...this.sails, this.yard, this.festive, this.lamps, this.clouds.mesh, this.breeze.mesh, this.rain.mesh, this.flakes.mesh)
    const top = ahead(JET_STAND, TITLE.z)
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      this.names = NAMES.map(n => words(n.name.toUpperCase(), '#ffffff', n.long, n.x, n.z, { ry: n.yaw - Math.PI / 2, opacity: 0.85 })); this.label()
      this.root.add(...this.names, ...labels.map(([text, colour, wide, x, z, ry, y]) => words(text, colour, wide, x, z, { ry, y })), words(TITLE.text, TITLE.colour, TITLE.width, top.x, top.z, { ry: JET_STAND.yaw - Math.PI / 2, y: TITLE.y }))
    })
  }
  /** White on the grass, and blue on the snow. */
  private label() { for (const n of this.names) (n.material as MeshBasicMaterial).color.set(this.christmas ? 0x3a4a86 : 0xffffff) }
  mood(m: Mood, christmas: boolean, storm: boolean) {
    this.rain.mesh.visible = storm; this.flakes.mesh.visible = christmas
    this.christmas = christmas; snow.value = christmas ? 1 : 0; this.yard.visible = !christmas; this.festive.visible = christmas; this.label()
    this.kit.mood(m.leaves, m.glow); this.clouds.mood(m.cloud); this.lamps.visible = m.glow > 0.2; (this.lamps.material as MeshBasicMaterial).opacity = m.glow
    this.paint.color.setRGB(1 + m.glow * 1.3, 1 + m.glow, 1 + m.glow * 0.6); this.paint.emissive.setScalar(m.glow * 0.12)
  }
  /** wind: what moves the socks and the sky. at: the plane, and low: how near the ground it is, 0 to 1. */
  update(dt: number, time: number, wind: Point, focus: Point, reach: number, at: Point, low: number) {
    for (const s of this.socks) s.update(dt, time, wind)
    for (const g of this.sails) g.rotation.z += dt * (0.4 + Math.hypot(wind.x, wind.z) * 0.22)
    this.glints.update(time, focus, reach); this.breeze.update(dt, wind, focus, reach); this.clouds.update(dt, wind, at, low)
    for (const w of [this.rain, this.flakes]) if (w.mesh.visible) w.update(dt, wind, focus, reach)
  }
  dispose() { this.root.removeFromParent(); dispose(this.root) }
}
/** The county Christmas tree. */
function fir(p: Point) {
  const b = new Batch(); b.offset = { x: p.x, z: p.z }
  b.cylinder(0x6b4a32, 0.5, 2).box(RED, 2, 1, 2)
  for (let i = 0; i < 5; i++) b.cone(shade(0x2f7d4a, 0.85 + i * 0.09), 3.6 - i * 0.62, 3, { y: 1.4 + i * 1.7, ry: i }, 9)
  for (let i = 0; i < 38; i++) { const t = i / 38, r = 3.3 * (1 - t) + 0.25, a = i * 2.4; b.blob([RED, YELLOW, 0x4fb0c9, CREAM][i % 4], 0.26, { x: Math.cos(a) * r, y: 2 + t * 8, z: Math.sin(a) * r }, 0) }
  b.blob(YELLOW, 0.6, { y: 11.4 }, 0)
  return b
}
const at3 = (p: Point, y: number): [number, number, number] => [p.x, y, p.z]
