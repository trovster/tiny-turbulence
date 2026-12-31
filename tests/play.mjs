// Lets the bot play whole shifts and prints how it got on: node tests/play.mjs [shift number]. V=1 prints everything that happens.
import { modules } from './harness.mjs'
const { server, result: [{ Round, SHIFTS }, { Bot }] } = await modules(['game/Round', 'game/Bot'])
const DT = 1 / 120, only = process.argv[2]
for (const def of only ? [SHIFTS[only - 1]] : SHIFTS) {
  const round = new Round(def), bot = new Bot(round), log = {}
  let sway = 0, wall = performance.now()
  while (!round.done && round.time < 480) {
    round.step(DT, bot.input()); sway = Math.max(sway, round.sway)
    for (const e of round.events.splice(0)) { log[e.type] = (log[e.type] ?? 0) + 1; if (process.env.V) console.log(round.time.toFixed(1), e.type, e.bill ?? e.stop ?? '', e.at.x.toFixed(0), e.at.z.toFixed(0), e.power?.toFixed(1) ?? '') }
  }
  const { x, z } = round.plane
  console.log(def.name.padEnd(10), round.done ? 'done' : `STUCK at ${x.toFixed(0)},${z.toFixed(0)}`, `${round.time.toFixed(1)}s of ${def.par}`, `lost ${round.lost}`, `owed £${round.owed}`, `sway ${sway.toFixed(2)}`, JSON.stringify(round.hits), JSON.stringify(log), `${((performance.now() - wall) / 1000).toFixed(1)}s to run`)
}
await server.close()
