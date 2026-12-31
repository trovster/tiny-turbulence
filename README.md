![Tiny Turbulence: Mind the windsock. A red plane piled with parcels takes off from Upper Draught Airport, past the control tower and a windsock.](public/assets/img/og-image.jpg)

# Tiny Turbulence

> **Mind the windsock.**

[![Play Tiny Turbulence](play-the-game.svg)](https://tiny-turbulence.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-turbulence/)

A little red plane does the post round for seven villages and an airport. It was built for one parcel, and there are five. Collect them from the short grass strips and bring them back to the sorting office, stacked as high as they go.

Follow the arrow: it says which strip is next and how far it is. The windsock says which way to land. Fly in at its open end, so that the wind slows you down. Come in the other way and you run out of grass, and there's a hedge at the end. You can't stop in mid-air, so if you miss the strip, go round again. Watch the plane's shadow to see how high you are.

The plane needs a run-up. Once a parcel is on, the arrow points to the start of the strip if there isn't room to take off: taxi back there, turn round to face the wind, and go.

Upper Draught Airport, in the bottom right of the map, has two runways and three terminals. Land on the one that the arrow points to, then follow the yellow lines to the terminal that has your parcel, and back out to a runway. The big plane on its stand costs £500 to scratch. Market Rolling, the town in the top right, has nowhere to land.

Every parcel makes the plane sway more. Bank too hard and the top one goes overboard, so slow down before you turn. It has a parachute: swoop down and snatch it back.

Other things in the sky:

- **Birds** fly at the same height as you. Sound the horn and they scatter.
- **Drones** keep to their routes. The one in the striped jersey steals parcels. The horn keeps it away, and makes it let go.
- **Tornados** pull you in, spin you round and fling you out.
- **Airliners** leave rough air behind them. Duck under it.

Flattening a windsock costs £250. A roof is £400, a drone £150, a hedge £50 and a tree £20.

There are three stars a shift: finish it, beat the time, and leave every windsock standing. There are five shifts, and finishing one opens the next.

| Shift | What's different |
| --- | --- |
| Morning | A light wind, and marks on the ground that show the way in |
| Crosswind | More wind, from every direction, and the first drones |
| Night | Lamps along the strips, a landing light, and airliners |
| Storm | Rain, strong wind and tornados |
| Christmas | Presents, snow, and somebody else with a lot of deliveries, and nine reindeer |

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Faster, and take off / slower | ↑ ↓ or W S | Pads, bottom right |
| Descend and land | Hold Space | Hold the tall pad, bottom right |
| Horn | H | Tap the land |
| Landing light | L | – |
| Back to the end of the strip | R | Button, when on the ground |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

Use Node 24 (`.nvmrc`).

```sh
npm ci
npm run dev          # http://localhost:5173/
npm test             # the plane, the map, the hazards and the rules, with a bot and a clumsy player on every shift
npm run build        # type check and production build
node tests/play.mjs  # the bot works every shift and reports its time
```

`?unlock` opens every shift, `?shift=3` starts one, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests replay whole shifts:

- `src/game/Plane.ts` is how the plane flies, lands and rolls.
- `src/game/Country.ts` is the map: the strips, the airport and its yellow lines, the town, windsocks, villages, hedges, lanes and river.
- `src/game/Hazards.ts` has the birds, drones, tornados and airliners.
- `src/game/Round.ts` has the shifts and the rules, and `Bot.ts` the pilot who sets the times to beat and plays behind the title.
- `src/view/` draws it all, and `src/game/Game.ts` puts the two together.

After changing the map, the plane or a shift, run `node tests/play.mjs` and set the shift's `par` a little above the bot's time. `tests/person.test.mjs` checks that somebody with slow reactions, who only does what the game tells them, can still finish.

A push to `main` tests, builds and deploys the game to GitHub Pages. See `docs/artwork.md` to draw the icons, logo and social card again.

## Credits

[Barlow](https://github.com/jpt/barlow) (SIL Open Font License) and [Hugeicons](https://hugeicons.com) (MIT License).
