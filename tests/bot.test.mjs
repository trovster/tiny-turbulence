import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ Round, SHIFTS }, { Bot }] } = await modules(['game/Round', 'game/Bot'])
after(() => server.close())
const DT = 1 / 120
for (const def of SHIFTS) test(`the bot finishes ${def.name} inside the time to beat`, () => {
  const round = new Round(def), bot = new Bot(round)
  while (!round.done && round.time < def.par * 1.5) round.step(DT, bot.input())
  assert(round.done, 'not finished'); assert(round.time <= def.par, `${round.time.toFixed(1)} s`); assert(round.time > def.par * 0.8, `par is too kind: ${round.time.toFixed(1)} s`)
})
