import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [S, P, C, H, R, { approach }, { Store }] } = await modules(['game/Space', 'game/Plane', 'game/Country', 'game/Hazards', 'game/Round', 'game/Bot', 'game/Store'])
after(() => server.close())
const DT = 1 / 120, { IDLE } = P, { ahead, far } = S, kinds = r => r.events.splice(0).map(e => e.type)
/** A shift with these strips, a steady wind and nothing else in the sky. */
const shift = (more = {}) => new R.Round({ id: 'morning', name: '', stops: [8, 6, 5, 4, 3], winds: [90], wind: 0, gusts: 0, birds: 0, drones: 0, tornados: 0, airliner: false, par: 99, ...more })
const run = (r, seconds, input = {}, each) => { for (let t = 0; t < seconds; t += DT) { r.step(DT, { ...IDLE, ...(typeof input === 'function' ? input(t) : input) }); if (each?.(r)) return t } return seconds }
/** In the air over open country, a long way from any strip. */
const up = (r, at = { x: 250, z: 300, yaw: Math.PI / 2 }, y = P.HIGH) => { r.plane.put(at, y); r.running = true; return r }
/** Takes away everything that stands up. */
const flat = r => { r.posts.length = 0 }
const carrying = (r, n) => { r.stack = Array.from({ length: n }, (_, i) => ({ from: i + 1, look: i })); return r }
/** Lined up on a strip, this far before the start of it. */
const lined = (r, s, yaw = s.yaw, out = 60) => up(r, { ...ahead({ ...s, yaw }, -s.length / 2 - out), yaw })

test('map: strips keep clear of each other, the lanes, the river and everything that stands up', () => {
  const posts = C.standing()
  for (const s of C.STRIPS) for (let d = -s.length / 2 - 60; d <= s.length / 2 + 60; d += 4) {
    const p = ahead(s, d), on = Math.abs(d) <= s.length / 2
    for (const o of posts) assert(o.kind === 'sock' || far(o, p) > o.r + P.SPAN + 1.5, `${o.kind} on the way in to ${s.name}`)
    if (on) { assert(S.nearLine(p, C.RIVER) > C.RIVER_WIDE + C.WIDE, `${s.name} is in the river`); for (const l of C.ROADS) assert(S.nearLine(p, l) > C.WIDE + 1, `a lane crosses ${s.name}`) }
  }
  assert.equal(posts.filter(p => p.kind === 'sock').length, C.STRIPS.length)
  for (const def of R.SHIFTS) { assert.equal(new Set(def.stops).size, R.CAPACITY); assert(!def.stops.includes(0)) }
})
test('map: nothing lies on a place name, or hides it from the camera, which looks from the south', () => {
  const posts = C.standing()
  assert.equal(C.NAMES.length, C.STRIPS.length)
  for (const n of C.NAMES) for (let d = -n.long / 2; d <= n.long / 2; d++) for (const left of [-2.5, 0, 2.5]) {
    const p = ahead(n, d, left)
    for (const o of posts) assert(Math.abs(o.x - p.x) > o.r || o.z < p.z - o.r || o.z > p.z + o.h, `a ${o.kind} covers ${n.name}`)
    for (const { a, b } of C.HEDGES) for (const south of [0, 0.9, 1.8]) assert(S.beside({ x: p.x, z: p.z + south }, a, b) > 1, `a hedge covers ${n.name}`)
    for (const l of C.ROADS) assert(S.nearLine(p, l) > 3, `a lane crosses ${n.name}`)
    assert(S.nearLine(p, C.RIVER) > C.RIVER_WIDE + 2, `${n.name} is in the river`); assert(!C.onStrip(p), `${n.name} is on a strip`)
  }
})
test('plane: it needs a run up, climbs by itself, and never stops in the air', () => {
  const r = shift(); r.time = 0
  run(r, 1); assert(r.plane.grounded); assert.equal(r.time, 0, 'the clock waits for you')
  const t = run(r, 9, { throttle: 1 }, r => !r.plane.grounded); assert(t > 2.5 && t < 4.5, `off the ground in ${t.toFixed(1)} s`)
  run(r, 8, { throttle: 1 }); run(r, 8, { brake: 1 })
  assert(Math.abs(r.plane.y - P.HIGH) < 1); assert(r.plane.v > 14, 'flat out on the brake it still flies')
})
test('plane: from the end of any strip, in any wind and with any load, it takes a proper run and is off the ground by halfway', () => {
  for (const [i, s] of C.STRIPS.entries()) for (const wind of [0, 4, 8]) for (let blows = 0; blows < 360; blows += 45) for (const n of [0, i ? 5 : 4]) {
    const r = carrying(shift({ winds: [blows], wind }), n); r.waiting = []; r.plane.put(s); r.recover()
    const from = { x: r.plane.x, z: r.plane.z }; run(r, 9, { throttle: 1 }, r => !r.plane.grounded)
    const rolled = far(from, r.plane), about = `${rolled.toFixed(1)} m along ${s.name} (${s.length} m) with ${n} on and a wind of ${wind}`
    assert(!r.plane.grounded, about); assert(rolled > 10, about); assert(rolled + 6 < s.length / 2, about)
    run(r, 5, { throttle: 1 }); assert.equal(r.owed, 0, `straight on it hits something after ${about}`)
  }
})
test('plane: holding descend comes down, letting go climbs away, and only short grass can be landed on', () => {
  const r = up(shift()); run(r, 6, { descend: true }); assert(!r.plane.grounded); assert(Math.abs(r.plane.y - P.SKIM) < 0.6, `skims at ${r.plane.y.toFixed(1)} m`)
  run(r, 6); assert(r.plane.y > P.HIGH - 2)
  const s = C.STRIPS[4]; lined(r, s); run(r, 12, { descend: true }); assert(r.plane.grounded && C.onStrip(r.plane) === s); assert.equal(r.plane.v, 0, 'it stops by itself')
})
test('plane: a faster turn banks harder, and parcels make it slower to answer', () => {
  const bank = (input, n) => { const r = carrying(up(shift()), n); run(r, 2, input); r.grace = 9; run(r, 1.2, { ...input, steer: 1 }); return r.plane }
  assert(bank({ throttle: 1 }, 0).roll > bank({ brake: 1 }, 0).roll + 0.2)
  const yaw = n => { const r = carrying(up(shift()), n), a = r.plane.yaw; r.grace = 9; run(r, 0.8, { steer: 1 }); return S.angle(a - r.plane.yaw) }
  assert(yaw(0) > 0, 'right lowers the yaw'); assert(yaw(5) < yaw(0) * 0.85)
})
test('wind: landing into it is short, and landing with it goes through the hedge', () => {
  const s = C.STRIPS[4], land = back => { const r = shift({ winds: [s.yaw * 180 / Math.PI], wind: 6 }); lined(r, s, s.yaw + (back ? Math.PI : 0)); run(r, 14, { descend: true }); return r }
  const into = land(true), along = land(false)
  assert(C.onStrip(into.plane) && into.owed === 0); assert.equal(along.hits.hedge, 1); assert.equal(into.into(s) === s.yaw, false)
})
test('landing: nearly lined up is near enough', () => {
  for (const [left, off] of [[9, 0], [-9, 0], [0, 0.35], [6, -0.3]]) { const r = shift(), s = C.STRIPS[6]; up(r, { ...ahead(s, -s.length / 2 - 75, left), yaw: s.yaw + off }); run(r, 14, { descend: true }); assert(C.onStrip(r.plane) && r.plane.grounded, `${left} m and ${off} out`) }
})
test('round: five parcels go on, one at each strip, and come off at the sorting office', () => {
  const r = shift(), park = i => { r.plane.put({ ...C.STRIPS[i] }); run(r, 3) }
  park(0); assert.equal(r.onboard, 0)
  for (const i of [3, 8, 6, 5, 4]) { park(i); assert.equal(r.stack.at(-1).from, i); assert(far(r.plane, C.STRIPS[i]) < 0.1, 'it stays where you stopped'); park(i) }
  assert.equal(r.onboard, 5); assert.equal(r.target.kind, 'office'); park(0); run(r, 3); assert(r.done); assert.equal(r.lost, 0)
})
test('take-off: it points you back to the start of the strip when there is less than half of it left', () => {
  const r = shift({ winds: [90, 90, 90] }), s = C.STRIPS[8], yaw = r.into(s), at = d => ({ ...ahead({ ...s, yaw }, d), yaw })
  r.plane.put(at(20)); run(r, 3); assert.equal(r.onboard, 1); assert.equal(r.target.kind, 'start'); assert(S.seen({ ...s, yaw }, r.target).ahead < -s.length / 3); kinds(r)
  r.plane.put({ ...at(5), yaw: yaw + Math.PI }); run(r, 3, { throttle: 1 }); assert(r.plane.grounded, 'room to turn round is not a run-up'); assert(kinds(r).includes('ready')); assert.notEqual(r.target.kind, 'start')
  r.plane.put(at(-20)); run(r, 9, { throttle: 1 }, r => !r.plane.grounded); assert(S.seen({ ...s, yaw }, r.plane).ahead < 6)
})
test('airport: the parcel is at one terminal, and the runway is the one that faces the wind', () => {
  for (const [terminal, blows, runway] of [[0, 90, 7], [1, 270, 7], [2, 0, 9], [1, 180, 9]]) {
    const r = shift({ stops: [7, 6, 5, 4, 3], terminal, winds: [blows] }), stop = i => { r.plane.put({ ...C.TERMINALS[i].bay, yaw: Math.PI }); run(r, 3) }
    r.plane.put({ ...C.STRIPS[runway] }); run(r, 3); assert.equal(r.onboard, 0, 'not on the runway'); assert.deepEqual([r.target.kind, r.target.x], ['terminal', C.TERMINALS[terminal].bay.x])
    stop((terminal + 1) % 3); assert.equal(r.onboard, 0); assert(kinds(r).includes('wrong')); stop(terminal); assert.equal(r.onboard, 1); assert.deepEqual([r.target.kind, r.target.stop], ['start', runway])
    r.recover(); assert.equal(C.onStrip(r.plane), C.STRIPS[runway]); assert.notEqual(r.target.kind, 'start')
  }
})
test('airport: the yellow lines are paved, clear of everything, and lead from anywhere to every terminal and runway', () => {
  const posts = C.standing().filter(o => o.kind !== 'sock')
  for (const [i, k] of C.LINES) { const [p, q] = [C.CORNERS[i], C.CORNERS[k]]; for (let t = 0; t <= 1; t += 0.02) { const at = { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }; assert(C.onTarmac(at) || C.onStrip(at), `${at.x},${at.z} is on the grass`); for (const o of posts) assert(far(o, at) > o.r + P.SPAN, `a ${o.kind} by ${at.x},${at.z}`) } }
  for (let x = 530; x < 710; x += 12) for (let z = 386; z < 470; z += 12) for (let goal = 0; goal < C.CORNERS.length; goal++) if (C.onTarmac({ x, z })) {
    const p = { x, z }; let n = 0
    for (; n < 900 && far(p, C.CORNERS[goal]) > 1; n++) { const to = C.taxi(p, goal), d = far(p, to) || 1, step = Math.min(1, d); p.x += (to.x - p.x) / d * step; p.z += (to.z - p.z) / d * step }
    assert(n < 400, `from ${x},${z} to corner ${goal}`)
  }
})
test('parcels: a full stack can only be turned gently, and one parcel is easy', () => {
  const turn = (n, input) => { const r = carrying(up(shift()), n); run(r, 2, { ...input, steer: 0 }); run(r, 4, input); return r.lost }
  assert.equal(turn(1, { steer: 1 }), 0); assert(turn(5, { steer: 1 }) > 0); assert.equal(turn(5, { steer: 0.5, brake: 1 }), 0); assert.equal(turn(3, { steer: 1, brake: 1 }), 0); assert(turn(3, { steer: 1, throttle: 1 }) > 0)
})
test('parcels: what falls off lands in the open, and is snatched back from low down', () => {
  const r = carrying(up(shift()), 5); run(r, 5, { steer: 1 }, r => r.lost)
  const [b] = r.dropped; assert(b && r.onboard === 4); assert(C.clearing(b, r.posts) > 9); assert.equal(r.target.kind, 'parcel')
  flat(r); run(r, 2); up(r, { ...ahead({ ...b, yaw: 0 }, -50), yaw: 0 }); run(r, 4); assert.equal(r.onboard, 4, 'too high')
  up(r, { ...ahead({ ...b, yaw: 0 }, -60), yaw: 0 }); run(r, 5, { descend: true }); assert.equal(r.onboard, 5); assert.equal(r.dropped.length, 0)
})
test('bills: a flattened windsock is £250 and a star, a tree is £20 and a parcel', () => {
  const r = shift(), sock = r.posts.find(p => p.kind === 'sock' && p.look === 4); up(r, { ...ahead({ ...sock, yaw: 0 }, -20), yaw: 0 }, 3); run(r, 2, { descend: true })
  assert(sock.down); assert.equal(r.owed, 250); assert.deepEqual(R.starsFor(r.def, 1, r.hits.sock), [true, true, false])
  const q = carrying(shift(), 2), tree = q.posts.find(p => p.kind === 'tree' && p.x > 40 && p.x < 600 && p.z > 40 && p.z < 440); up(q, { ...ahead({ ...tree, yaw: 0 }, -7), yaw: 0 }, 4); run(q, 0.6, { descend: true })
  assert(q.hits.tree >= 1); assert.equal(q.onboard, 1); assert(!q.plane.grounded, 'it bounces')
})
test('birds: they cost a parcel, unless the horn sees them off or you go underneath', () => {
  const meet = (input, y) => { const r = carrying(shift({ birds: 1 }), 2), [f] = r.flocks; flat(r); up(r, { ...ahead({ x: f.x, z: f.z, yaw: f.yaw + Math.PI }, -34), yaw: f.yaw + Math.PI }, y); run(r, 2, input); return r }
  assert.equal(meet({}).lost, 1); const honk = meet({ horn: true }); assert.equal(honk.lost, 0); assert(kinds(honk).includes('scatter')); assert.equal(meet({ descend: true }, 9).lost, 0)
})
test('drones: the thief takes the top parcel, and lets go of it when you sound the horn', () => {
  const r = carrying(shift({ drones: 1 }), 3), [d] = r.drones; up(r, { ...ahead(d, 4, 11), yaw: d.yaw }); run(r, 0.3)
  assert.equal(r.onboard, 2); assert.equal(r.target.kind, 'drone'); run(r, 0.1, { horn: true }); assert.equal(r.target.kind, 'parcel'); assert.equal(r.dropped.length, 1)
})
test('tornado: it pulls you in, takes a parcel and flings you out', () => {
  const r = carrying(shift({ tornados: 1 }), 2), [t] = r.tornados, calm = t.pull({ x: t.x + H.REACH, z: t.z }); assert(Math.hypot(calm.x, calm.z) < 0.01)
  up(r, { ...ahead({ x: t.x, z: t.z, yaw: 1 }, -30), yaw: 1 }); run(r, 6, {}, r => r.events.some(e => e.type === 'flung')); assert.equal(r.lost, 1); assert(r.plane.v > P.FAST); assert(!r.spun)
  run(r, 3); assert(!r.spun, 'and not straight back in'); assert(far(r.plane, t) > 30)
})
test('airliner: it rocks whatever flies through its wake, and going low ducks it', () => {
  const rock = input => { const r = up(shift({ airliner: true }), { x: 120, z: 270, yaw: Math.PI / 2 }); let most = 0; run(r, 18, input, r => { most = Math.max(most, Math.abs(r.plane.roll)) }); return [most, kinds(r)] }
  const [high, seen] = rock({}), [low] = rock({ descend: true }); assert(seen.includes('overhead') && seen.includes('wake')); assert(high > 0.4, high); assert(low < 0.2, low)
})
test('edge: past the end of the map it turns itself round', () => {
  const r = up(shift(), { x: C.WIDTH - 20, z: 240, yaw: Math.PI / 2 }); run(r, 20); assert(kinds(r).includes('edge')); assert(r.plane.x < C.WIDTH + 50 && r.plane.x > 0)
})
test('reset: only on the ground, to the end of the nearest strip, facing the wind', () => {
  const r = shift({ wind: 4, winds: [280] }), s = C.STRIPS[7]; r.plane.put({ ...ahead(s, 4, 26), yaw: 0 }); r.recover(); assert.equal(C.onStrip(r.plane), s); assert(Math.sin(r.plane.yaw) * r.wind.x + Math.cos(r.plane.yaw) * r.wind.z < 0)
  up(r); const { x } = r.plane; r.recover(); assert.equal(r.plane.x, x)
})
test('bot: the shortest way to line up ends where it should', () => {
  for (let i = 0; i < 40; i++) {
    const to = { x: Math.sin(i * 7) * 150, z: Math.cos(i * 3) * 150, yaw: i }, p = { x: 0, z: 0, yaw: i * 2.3 }, r = 20; let gone = 0
    for (; gone < 900 && !(far(p, to) < 3 && Math.abs(S.angle(p.yaw - to.yaw)) < 0.2); gone += 0.5) { const w = approach(p, to, r); if (Math.abs(w.turn) > 0.02) p.yaw -= w.side * Math.sign(w.turn) * 0.5 / r; Object.assign(p, ahead(p, 0.5)) }
    assert(gone < 900, `case ${i}`)
  }
})
test('storage: broken or missing values fall back', () => {
  const kept = new Map(), s = new Store('x'); globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }
  assert.equal(s.best('a'), null); kept.set('x:best:a', '{"time":"soon"}'); assert.equal(s.best('a'), null); kept.set('x:best:a', '{'); assert.equal(s.best('a'), null)
  s.save('a', 50, [true, false, true]); const { best, record } = s.save('a', 40, [true, true, false]); assert(record); assert.deepEqual(best, { time: 40, stars: [true, true, true] })
})
