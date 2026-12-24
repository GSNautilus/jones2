# Status

## Milestone 1 — sim core (DONE 2026-09-14)
Deterministic game core, first content tables, headless balance runner, ugly hot-seat debug client.

- [x] Repo scaffold (npm workspaces, TypeScript, vitest)
- [x] `packages/town`: schema, Riverton town JSON (35 nodes, 66 edges, streets/paths/highway/bus lines), Dijkstra travel per transport mode
- [x] `packages/sim`: state/action/event types (`src/types.ts` is the contract)
- [x] `packages/sim`: content tables — 27 locations, 26 jobs across 5 tracks, 9 degrees, 10 items, 5 foods + groceries, 6 activities, 6 housing options, 4 news sources, 12 achievements, 8 economy event templates
- [x] `packages/sim`: `applyAction` for all 22 action types, with `availableActions` giving enabled/disabled + reason for the UI
- [x] `packages/sim`: `resolveWeek` in the DESIGN.md 6.13 order (jobs → property → achievements → upkeep → economy → forecasts → winner)
- [x] `packages/sim`: 15 unit tests, all passing (`npx vitest run --root packages/sim`)
- [x] `apps/balance`: 4 scripted strategies, N-game runner (`npm run balance -- --games 30 --weeks 80`), ~0.3–0.9s per game
- [x] `apps/debug-client`: React hot-seat client, builds clean (`npm run debug` then open http://localhost:5173)

### How to run (PowerShell)
```powershell
npm install
npm test
npm run debug          # hot-seat debug client
npm run balance -- --games 30 --weeks 80
```

### First balance observations (not yet tuned)
- Health drain is harsh: any strategy that eats only burgers and never exercises hits 0 health within ~20 weeks. Fast food or weekly drift probably needs softening, or missed-meal/burger penalties need rebalancing.
- Money is the easy goal: strategies that study reach $10k by ~week 15 and $50–80k by week 80. Education (20 credits) is the long pole. Consider raising the default money target or lowering wages at rungs 3–4.
- Study-heavy strategies reach career 100 and happiness ~96 comfortably; happiness may be too easy once you have a home and a couple of items.
- Random play goes deep into debt via auto-loan for rent; that is the intended slow failure mode.

## Milestone 2 — town renderer + editor (DONE 2026-09-14)
three.js isometric map from the town JSON, movement/replay from event logs, in-browser editor, hot-seat harness in the real client.

- [x] `packages/town`: `BuildingRecipe` + `Decor` in the schema; all 27 Riverton locations have recipes; coordinates scaled ×2 so buildings don't overlap
- [x] `apps/client` scaffold (Vite, React, three@0.170); contracts in `src/map/api.ts` and `src/replay/types.ts`
- [x] `src/map/` renderer: procedural buildings/roofs/signs/props, roads by kind, decor, figures, ortho iso camera (rotate/zoom/pan/follow/fit), picking, editor node-drag
- [x] `src/replay/` timeline (binary-searched intervals) + ReplayView controls (play/pause/speed/scrub/markers/follow); 9 tests
- [x] `src/editor/` EditorPanel: select/move/add nodes, edges, decor, recipe inspector, validation, undo/redo, export/import; 14 tests
- [x] `src/game/` hot-seat harness: setup, stats, actions, map-click travel with route preview, resolve → replay → report
- [x] `App.tsx` integration: `/` play, `/?replay` demo replay, `/?editor`, `/?map` renderer demo
- [x] typecheck + 43 tests + vite build green; all four modes screenshot-verified in headless Edge

### How to run (PowerShell)
```powershell
npm run dev -w @jones2/client
```
Then open http://localhost:5174 (play), /?replay, /?editor, /?map.

### Known limitations after M2
- Verified by screenshot only; nobody has clicked through a full week in the 3D client yet. Map-click travel, hover route preview, and the resolve→replay flow need a human pass.
- Location name labels hide at the fit-all zoom level (renderer threshold); zoom in to see them. Signs are single-sided.
- Editor uses window.prompt/alert for a couple of inputs; edges are selectable only through a node's edge list.
- Screenshot harness lives outside the repo (scratchpad `shoot.cjs` using playwright-core + the installed Edge via `channel: 'msedge'`); worth turning into a project skill.
- Bundle is one ~600 kB chunk (three.js); code-split later.

## Milestone 2b — pixel art direction (IN PROGRESS, started 2026-09-14)
Direction change after reviewing the original: 2D pixel art generated as code replaces three.js. Fixed top-down camera, integer zoom, curvy roads rasterised from edge control points.

Phase A (DONE): `packages/pixelart` (DSL, 54-colour palette, 5×7 font, parts, 6 hero buildings, tiles, nature, walk cycles; 96 tests; `npm run sheet -w @jones2/pixelart` writes `art/sheets/`), and the 2D renderer in `apps/client/src/map` behind the unchanged contract (42 tests). Real art wired via `src/map/art.ts`; unknown locations fall back to a signed house.

Phase B (DONE 2026-09-14):
- All 27 locations have distinct buildings (`LOCATION_RECIPES`), plus `PROPS` (lamps, benches, cars, bus, fences, dock, bridge…) and `UI` sprites (9-slice panel/buttons, 96px clock face + hands, 12 icons). 326 pixelart tests.
- Riverton re-authored at 1 unit = 1 px on a 768×448 canvas by `packages/town/tools/riverton.ts` (source of truth; JSON is output): 27 locations, 13 junctions, 63 curved edges, 146 decor. `tools/overlaps.ts` checks real sprite boxes vs buildings/roads/canvas and reports clean. `tools/preview.ts` renders `art/sheets/riverton-graph.png`.
- Clock HUD (`apps/client/src/hud/`): pixel analog clock with draining week ring, DAY/TIME/WEEK plates, LED hours-left, hover-preview arcs from action buttons and map hover; full-screen map with overlay panels (status strip, location panel, week log, map controls). 17 clock-math tests.
- Renderer adapter uses `LOCATION_RECIPES` and `PROPS`; `PX_PER_UNIT = 1`.
- Screenshot-verified in headless Edge: map and play modes.

Phase C — roads and distances (DONE 2026-09-14):
- Renderer: streets are chained by `edge.street` into one continuous stroke (continuous dashes through mid-street nodes); kerbs are the outline of the asphalt mask so they cannot cross junctions; junction aprons with kerb-return fillets; dashes stop short of junctions; highway double line; bus routes as a 1px blue dotted line at the kerb with stop markers; zoom level 1 added for overview. `apps/client/tools/roads-png.ts` renders `art/sheets/roads-test.png`. 125 client tests.
- Town: streets-first generator on 1280×768 — 13 named streets + 4 bus lines, side streets meet parents at ≥70°, buildings placed along streets with doors to the road using real sprite boxes; 93 nodes, 133 edges, 246 decor; per-pixel minute rate halved so hop times stay as before (downtown median 9 min; depot→lookout 147 min walking). Note: cross-town totals to some places dropped because arterials replaced building-to-building chains (e.g. zmart 183→88 min); tune the street rates in `tools/riverton.ts` if the game needs longer trips.
- Overlap checker also flags near-crossings and missing street ids; reports clean.

Phase D — the river/highway map (DONE 2026-09-16):
Riverton rebuilt to the scheme in `docs/PLAN.md` §1: a meandering river on one diagonal, a
highway sweeping the other, crossing near an off-centre town centre, four wedges of buildings
round the crossing. `packages/town/test/scheme.test.ts` (written first, as the target) is green.

- **Canvas 1920×1152**, declared as `town.canvas` and read by every tool and test.
- **Water is authored like a street.** New `Town.water: WaterCourse[]` — a curve with a width.
  Four courses: the `river` (8 waypoints, width 48, top-left corner to bottom-right, ~100px off
  its chord), the `lake` in the south-east and two small pools. One rectangle `water` decor pond
  remains so that path keeps working. The rectangle-chain river is gone.
- **The highway is a barrier.** It shares no node with any street or path, so walkers can never
  step onto it. Streets that cross it get an `underpass` decor with a `dir` and NO junction —
  grade separation falls out of the streets-first generator. Four underpasses, two per half.
- **Three bridges**, found automatically where a walkable road runs through a water course:
  the town bridge on Bridge Street, a footbridge on the upper river to the bluff, and the lake
  lane over the lower river. The highway's own span over the river is a `viaduct` (a documented
  fifth decor kind) so the bridge count stays at three.
- **Generator split into modules** under `packages/town/tools/riverton/`: `spec.ts` (types and
  tuning constants), `curves.ts` (street resolution, masks, the per-street pixel bitmask),
  `water.ts` (course rasterising, water and road crossings), `plan.ts` (all the geometry as
  data). `tools/riverton.ts` is now just the assembly. A side street may declare its parent
  junction as a POINT, which is snapped to the nearest arc position, so the plan reads as
  coordinates rather than arc lengths.
- **Driveways are honest.** A driveway is clamped to 2–5 minutes (how far a sprite had to be
  pushed off the kerb is an art problem, not a travel cost), it may not cross water, another
  road or a building, and no later building may land under one. The four buildings on the
  centre crossroads use `nudge` to spread over its four corners.
- **Renderer** (`apps/client/src/map/`): new `water.ts` rasterises courses exactly like roads
  and traces the SHORELINE off the water mask the way kerbs come off the asphalt mask; new
  `crossings.ts` draws bridge/viaduct decks and underpass portals along `dir`; `PAINT_ORDER` now
  paints the highway LAST so it covers the street it passes over; `townBounds` includes the
  water and the authored canvas. 15 new tests in `apps/client/test/map/water.test.ts`.
- `packages/pixelart`: new `rent_office` building (brick municipal counter, barred windows,
  payment slot) and its recipe; `rent_office` added to the sim-location list in the tests.

**Tools (PowerShell, from the repo root):**
```powershell
npx tsx packages/town/tools/riverton.ts    # rebuild src/towns/riverton.json (source of truth)
npx tsx packages/town/tools/classic.ts     # rebuild src/towns/classic.json (the original's ring)
npx tsx packages/town/tools/ladder.ts      # the pairwise hour table + any offenders
npx tsx packages/town/tools/overlaps.ts    # overlaps, wet buildings, unmarked crossings
npx tsx packages/town/tools/preview.ts     # art/sheets/riverton-graph.png (the graph sketch)
npx tsx apps/client/tools/town-png.ts      # art/sheets/riverton-client.png (the real renderer)
npx tsx apps/client/tools/town-png.ts 1 "1300,580,230,180" 3   # shrink, crop x,y,w,h, zoom
npm test
```

**Achieved hour ladder at the end of Phase D** (superseded by Phase E; walking minutes, bands `<=60` = 1h, `61..120` = 2h, `121..180` = 3h):

| pair                | minutes  | hours |
|---------------------|---------:|------:|
| centre ↔ centre     | 10       | 1h    |
| centre ↔ uptown     | 41–59    | 1h    |
| centre ↔ campus     | 48–58    | 1h    |
| centre ↔ mill       | 96–109   | 2h    |
| centre ↔ strip      | 95–111   | 2h    |
| uptown ↔ uptown     | 17–28    | 1h    |
| campus ↔ campus     | 20       | 1h    |
| mill ↔ mill         | 23       | 1h    |
| strip ↔ strip       | 10–26    | 1h    |
| uptown ↔ campus     | 79–107   | 2h    |
| mill ↔ strip        | 71–100   | 2h    |
| mill ↔ uptown       | 127–158  | 3h    |
| mill ↔ campus       | 134–157  | 3h    |
| strip ↔ uptown      | 126–160  | 3h    |
| strip ↔ campus      | 133–159  | 3h    |

Street rate 9 px/min, path 7, highway 14 (`PER_MINUTE` in `tools/riverton/spec.ts`). The tight
edges are centre↔uptown at 59/60 and centre↔strip at 111/120; anything that lengthens Uptown
Road or Strip Road will break a band, so run `tools/ladder.ts` after every geometry change.

**Known weaknesses of the new map:**
- The margins above are thin at two boundaries (see previous paragraph). The ladder tool exists
  because hand-checking is hopeless.
- The four centre buildings sit up to ~200px from `j_center` on radial driveways; the square
  reads as a star of lanes rather than a tight market square.
- The west and south-west of the canvas are large stretches of trees and grass with one road
  through them. Correct for a poor half on the far side of a river, but it is a lot of green.
- The highway and the streets share an asphalt colour, so the highway reads as "a wide street"
  rather than as a different class of road until you notice the double centre line.
- Bridge decks are procedural bars, not art: a parapet line each side and a shadow. The
  `bridge` prop sprite in `packages/pixelart` is now unused by the town.
- 27 of the 28 buildings are drawn but only 13 are active in the classic ruleset; nothing on the
  map says which yet (the CLOSED treatment from the plan is still to do).

Known weaknesses (from the art agent's own critique): QT Clothing palm trees read as blobs; `fence_v` reads as a zigzag; the dress form in QT's window; cinema marquee second line cramped. Editor has no curve-point editing yet (edit `curve` arrays in JSON or the generator).

Suggested next: a human plays a full week in the client on the new map; editor curve handles; UI sprites adopted by the HUD skin (currently CSS fallbacks); the interiors (location screens with clerks) as the next art chunk.

Phase E — final layout and the new buildings (DONE 2026-09-16):
The layout was revised after seeing Phase D rendered, and is now FINAL (DESIGN.md decision log,
docs/PLAN.md §1 "Where things live"):
- Employment Office and Monolith Burgers moved to the poor bank at the town bridge; the Research
  Lab (closed) closes the lane up from the mill road past the footbridge turn. The old star junction is a plain crossroads with the
  Rent Office south of the high street and the Clinic north of it; the centre plaza is gone.
- Everyone starts at the Bus Depot, now beside Low-Cost Housing. A second Bus Station (closed,
  depot art) stands between Hi-Tech U and Security Apartments; Riverside Park is just north of
  the apartments; the lake-lane house is the new `modern` house style (flat slate roof, glass
  band, garage wing).
- Closed placeholders with their own art: Theme Park (west end of the high street, the widest
  sprite in town), Corpo Ltd. (the tallest), Riverton Stadium, Government (two-storey civic hall
  on the open ground opposite the Rent Office), Research Lab. Honest Al's sign board now sizes to
  its text; the Bijou blade reads MOVIES. Pet Store (closed) added between Monolith and Honest
  Al's on the mill road. 35 sim locations. 34 sim locations now; every one has a
  node and a pixelart recipe (`MAX_SPAN` raised to 150, `MAX_HEIGHT` 110).
- Hour ladder is now a trip table, `packages/town/tools/ladder-table.ts`, shared by
  `test/scheme.test.ts` and `tools/ladder.ts`: Low-Cost is 1h from Factory/Employment/Monolith/
  Depot, 2h from the strip and Rent Office, 3h from the rich bank; Security Apartments is 1h from
  Hi-Tech U, 2h from the Rent Office, uptown and the jobs board, 3h from the poor side; the Depot
  is 2h from the jobs board once. Walking rate raised to 10.5 px/min on streets (8 on paths) to
  land it; the thinnest margins are Low-Cost→Employment (56 min) and mill→strip (63 min).
- Props are placed by their real sprite footprint against building boxes, so trees no longer
  stand in front of doors or over signs.
- Tests: pixelart 393, sim 15, town 44, client 140. Generator: no warnings; overlap checker clean.

Known weaknesses: the stadium crowd reads as
confetti at 1×; the satellite dish part is a white blob at 1×; the CLOSED sign/board treatment
on the sprites is still to do.

## Milestone 2c — classic ruleset (IN PROGRESS, started 2026-09-16)
Steps 1–3 of the plan's work breakdown are built (three agents, ~276k + 266k + 364k tokens), all verified by the parent session:

- **Classic content tables** — `packages/sim/src/content/classic/` (14 tables, exported as the `classic` namespace): time costs, 13 locations with clerk quotes, 39 jobs, 11 degrees, 19 items, 5 clothes, 9 foods + lottery, housing/rent rules, bank/loans/6 stocks, 65 happiness entries, goal formulas + dependability, 60 weekend texts + doctor/Willy data, 45 headlines. Every entry cites `docs/original-rules.md` lines; contradictions are resolved in comments (the more specific section wins). 41 tests in `test/classic-content.test.ts`.
- **Interface art** — `packages/pixelart/src/portraits/` (13 clerk portraits, 56×64, `PORTRAITS`), `src/ui/classic.ts` (`window_frame` 9-slice with `FRAME_INSETS` 12, `bubble` + `bubble_tail_l/r`, `title_plate`, `TOKENS` 1–4 at 14px, `sign_closed` 28×14). Sheets: `art/sheets/portraits.png`, `art/sheets/ui-classic.png` (a mock location window assembled from the slices). 76 new tests. Known: faces are flat (two skin tones per ramp); token numerals have no margin at 14px.
- **Classic ruleset** — `packages/sim/src/classic/` (context, actions, turnStart, week, economy, goals, state, effects, config, game), dispatched on `GameConfig.ruleset` (`'classic' | 'jones2'`, default jones2 so nothing existing changes). State hangs off `PlayerState.classic` / `GameState.classic`. 13 additive `Action` variants. 60h weeks in minutes (3600); travel charged as `routeHours × 60` while events keep route minutes for the replay; work 6h, apply/raise 4h, lesson 6h, relax 6h, loan 2h, broker 2h, newspaper 1h, everything else 0h. Start-of-week cards: weekend → lottery → starvation → stats → breakdown → spoilage → household → rent → loan → consumables → news; win check after, in `resolveWeek`, tie-break on goal excess then seat. No Wild Willy, no doctor (decision 6). Every number the wiki lacks is a marked GUESS in `classic/config.ts` (START_CASH 200, FIRED_HAPPINESS −5, boom/crash odds and deltas, stock volatility, DEFAULT_GOALS 50×4…). 38 tests in `test/classic.test.ts` + `classic-week.test.ts`.

- **Classic interface** — `apps/client/src/classic/` (pure modules: locations, menu, cards, tooltip, tokens, layout, screens, paint; React: `PixelPanel.tsx`, `ClassicScreen.tsx`), dispatched from `GameRoot` on `config.ruleset`; the Jones 2 screen is untouched. Board full-screen with numbered tokens (marker convention on `FigureStyle.label`, contract unchanged), hover tooltip "Bank · 2h" with the not-enough-time reason, pie clock (`pieFraction`/`pieSweep`/`previewWedge` in `clockMath.ts`), WEEK #N, cash readout, the framed centre window (title plate, clerk portrait, greeting bubble, priced menu from `availableActions`, DONE + verb buttons), start-of-week cards from `weekStart`, GOALS and STATISTICS screens, CLOSED boards on the 22 shut buildings, resolve → replay kept. 66 new tests (206 client). Screenshots: `art/sheets/ui-play.png`, `ui-window.png`, `ui-cards.png`, `ui-goals.png`, `ui-hover.png`, `ui-stats.png`, `ui-setup.png` (headless Edge via a cached playwright-core; not a dependency). Known: card dismissal and greeting rotation are per-session; bank amounts are all-in and stock buys one unit (the sim offers no quantities); the window is a fixed 380px native at ×2; no keyboard control; no player portraits yet.
- Wanted from the sim (additive, not done yet): `ActionOption.price?/payout?` so the client stops parsing labels; `ActionOption.kind?: 'verb' | 'item'` so the sim decides buttons vs rows.

- **After the first playthrough (2026-09-16):** travel doubled (walking rate halved in `spec.ts`; `ladder-table.ts` re-derived: Low-Cost→Employment 2h, cross-river 4–6h); the Employment Office groups jobs by workplace (`ActionOption.group`, `menu.ts` drill-in with BACK); Hi-Tech U lists only open courses and enrolled lessons (`ActionOption.hidden`); the clerk's bubble reports each action's outcome; tokens haloed, route outlined and marching, walks animated (`classic/walk.ts`); New game button; `/?new`; versioned saves.

- **Original sounds extracted (2026-09-16):** `tools/sci/` (new workspace `@jones2/sci`) reads the floppy release's SCI resource files (6-byte map entries, 8-byte headers, LZW1 method 2), parses the SCI1 sound resources (per-device tracks, 60 Hz deltas) and writes the MT-32 arrangement as standard MIDI (`assets/sierra/source/midi/`, 34 files + manifest), then renders them with spessasynth_core and the MuseScore General soundfont (git-ignored) to `assets/sierra/source/ogg/` (8.7 MB) via ffmpeg, with an audition page `assets/sierra/source/index.html` for naming them into `assets/sierra/source/names.json`. 8 tests (the two against the real game files skip when F: is absent). See `tools/sci/README.md`. Not wired into the client yet.

- **Audio in the client (2026-09-16):** `apps/client/src/audio/` — `map.ts` turns `assets/sierra/audio/names.json` (the audition-page names) into a sound map by keyword (music/theme → rotation; cash, hired, refused, buy, study, graduate, travel, door, weekend, card, end week, win, click) with an `overrides` block; `events.ts` maps player-log events to moments; `player.ts` plays SFX and rotates the music with 2 s fades and a 5 s rest, never repeating a piece back to back, with mute/volume in localStorage. `ClassicScreen` starts the music on mount, plays a sound for every new log entry, at walk start, on window open and per card; SOUND ON/OFF button above the cash readout. The OGGs are served from `assets/sierra/audio/ogg/` (copied from `assets/sierra/source/ogg/`). `names.json` now carries the 27 names from the audition (rotation = 8 random pieces — sound 7, the intro sequence, taken out 2026-09-30 as too loud and busy; theme 6 at game start; start-of-turn 9 at the first card; cash register 23 for work, purchases and payments; hired 45; refused/can't 44; time's up 29 on End week; rent due 27; forgot to eat 20; new clothes 28; economy 32/34 from the news card; university 41 on entering Hi-Tech U; graduation 42; new-game screen 10; robbed 8, sick 21 and shady 100 reserved). Stingers (theme, start of turn, university, graduation, new game) pause the rotation and it resumes after the rest. 15 tests.

- **CD edition (2026-09-17):** `Jones3x/CD` (git-ignored copy of the 1992 CD-ROM release). Its 533 spoken lines (34 min, raw 8-bit PCM at 11025 Hz) are extracted by `tools/sci/src/voices.ts` to `assets/sierra/source/voice/ogg/` (11 MB). Its `NNNN.snd` files carry General MIDI tracks, now layered over the floppy set in `assets/sierra/source/midi` and re-rendered (sound 100 stays MT-32).

- **Voices labelled and wired (2026-09-18):** the audio map's offsets are 28-bit (the first extraction read 24 and sliced lines 516+ from the wrong place; fixed, 195 lines re-extracted). All 533 lines transcribed with faster-whisper on the GPU, matched to the wiki quotes and the CD text resources and settled by run position (`tools/sci/voices/`, data and `labels.html` in `assets/sierra/source/voice/`), result in `assets/sierra/audio/voices.json`: every location's greetings in wiki order, every wiki quote group, the CD-only responses (got the job, no openings + reasons, raise, not enough cash, no time, pawn/bank/university answers, per-workplace fired/not-dressed/garnished), the 60 weekend texts and 63 headlines. `docs/VOICES.md` has the numbering table and the seven lines whose recording differs from the on-screen text. Client: `audio.speak()` (one voice at a time, music ducked to 5 %, stingers included, stingers wait, `voice` volume; the Hi-Tech U music fades out in 0.6 s when its window closes), the clerk speaks the greeting on window open, the answer to every logged outcome and refusal while the window is open, and reads the weekend and news cards. 8 new tests + a `voices.json` invariants test (252 client tests). Not yet: a human ear check (`labels.html`), lip sync.

- **Classic chrome and the recap (2026-09-18):** bottom right is now a big cash readout with END TURN under it (the SOUND ON toggle and the play/replay/editor/map links are gone from play mode; the other modes still answer to their URLs). Bottom left: GOALS, STATISTICS, OPTIONS. OPTIONS (`src/classic/OptionsPanel.tsx`, a DOM window) has a Music slider and a Sound slider (effects and voices together), a MUTE for each (`AudioSettings.musicMuted` / `soundMuted`; a stinger counts as music), and NEW GAME. Week end: "Resolve and watch the recap" or "Skip the recap"; the ABANDON GAME button is gone. The recap keeps the numbered tokens (each on its own seat beside the door, so players never overlap), draws what each player is doing as a caption bubble over their name plate (`FigureStyle.caption`; `wrapCaption` and `placeCaption` in `src/map/figures.ts`, bubbles stack upward when two players at one door would cover each other, and draw at every zoom: zoomed out, where the name plates hide, the text is doubled via `textScaled`), and frames the town one zoom step in so the plates are legible. Only the active player's token is big and bobbing (`FigureStyle.emphasis`); seats are 20 px apart so plain tokens clear each other. **Travel charges twice the hour ladder** (since the two-maps work, `travelHourMultiplier: 2` on the Riverton town JSON, read by `classic.travelHours`); the replay and the walk animation keep the route's real minutes, so the walk is the same speed as before. 14 new tests (269 client, 94 sim). Screenshot-verified in headless Edge over the CDP (a scratch driver, not in the repo).

- **Audio latency (2026-09-18):** an old saved master mute (the removed SOUND OFF toggle) is migrated into the two channel mutes on load, so OPTIONS can undo it (`migrateSettings`). Effects are preloaded into memory as object URLs once the map is known (`audio.preload()`, 12 files; music and the 533 voice lines still stream), so a WORK or purchase no longer waits on a round trip (~200 ms on the dev server). A one-second silent WAV (`SILENCE_URI`, generated in code) loops from `start()` to `stop()` so the output device never idles between sounds; idle wake-up on HDMI/Bluetooth/USB outputs is the usual cause of a 1–2 s late or clipped first effect. 273 client tests.

- **Two maps (2026-09-18):** the setup screen has a **Map** select, Classic or Jones 2, defaulting to the ruleset's map until picked. `townId: 'classic'` is the original board as a ring: `packages/town/tools/classic.ts` (source of truth) writes `src/towns/classic.json` — the 13 buildings clockwise from the top-left as the original screen (Security Apts, Rent Office, Low-Cost, Pawn, Z-Mart, Monolith, QT, Socket City, Hi-Tech U, Employment, Factory, Bank, Black's), canvas 640×400 (the original at 2×), a paved band with a path on it for the walkway, a few trees, nothing closed. Every node is ON the walkway and the sprite hangs off it via the new `TownNode.spriteOffset` (renderer: placements, pick boxes and bounds honour it; the node is where tokens stand). A lap is 600 minutes (the fan wiki's "about 10 Hours"), so a hop to the neighbour is 1h, the clock gap 2h, the far side 5h. Players start at Low-Cost Housing (their apartment). The travel doubling moved from a sim constant to `Town.travelHourMultiplier` (Riverton 2, classic 1; `classic.travelHours(minutes, multiplier)`), and `@jones2/town` exports `TOWNS` by id, which the sim's `getGraph` and the client's `GameRoot` (which now loads the game's town into the scene) use. Tools take a town id: `tools/preview.ts classic`, `tools/overlaps.ts classic`, `apps/client/tools/town-png.ts 1 "" 2 classic`; the balance runner takes `--town`. 12 new town tests, 3 sim, 6 client (sim 97, town 56, client 280). The wiki's "entering any Location advances the clock by 2 Hours" is deliberately not charged (decided 2026-09-22). The camera now centres a town smaller than the screen instead of pinning it top-left (`clampOrigin`). Verified in headless Edge over the CDP (a scratch driver, not in the repo): week 1 on the ring, DONE on the weekend card, click the Bank, Ann walks the short way round (3h charged), the Bank window opens over the loop. Screenshots: `art/sheets/ui-classic-map.png`, `ui-classic-map-window.png`, `classic-client.png`, `classic-graph.png`. Polish wanted: the destination halos on the walkway are as wide as the buildings and run into each other along the top row.

- **Map life, exits, corner chrome and the week log (2026-09-18):**
  - **Roads leave through the edge of Riverton.** `EXITS` in `packages/town/tools/riverton.ts`: seven street ends (both highway ends, main street east, uptown road north, campus road east, mill road west, works road south) get a straight stub on the same street id to an `exit_*` junction 80 px past the canvas, so the renderer draws one stroke that the map edge cuts off. The renderer's layer is now exactly the authored canvas plus its margin (`townBounds`), so content past the edge never grows the map. Tests skip `exit_` nodes in the inside-the-canvas checks and assert the seven exits.
  - **Ambient life.** `packages/pixelart/src/props/vehicles.ts`: a true top-down car rasterised at any heading (`carTopDown`, 16 headings × 6 colours cached by the art adapter's `vehicle()`), and `SKY` sprites (two bird frames, the plane both ways, the helicopter with a two-frame rotor both ways; `sky()`). `apps/client/src/map/ambient.ts` is the pure simulation: cars on street and highway chains (never driveways, paths, bus lines, so the classic ring stays a walkway), one per ~320/230 units, keeping to the right, turning back at dead ends (off the map for the exit stubs); one or two flocks of 3–6 birds crossing and resting; a plane every 40–90 s straight across with a ground shadow; a helicopter every 60–120 s through the middle. Seeded from the town id, ticked in real seconds by `TownScene`'s loop, which redraws at ~30 fps when only ambient life moves and every frame during a walk; cars go under buildings in the occlusion pass, the sky over everything. Off in the editor and when the OS asks for reduced motion; OPTIONS has a "Traffic and birds" switch (localStorage `jones2-ambient`); `TownScene.setAmbient`.
  - **Camera:** a map smaller than the screen (Riverton at zoom 1 on a 4K display, the ring at zoom 2) can now be dragged anywhere fully inside the screen instead of being pinned (`clampOrigin`); `fitAll` centres it.
  - **Week Resolved** (and the game-over window) lists what each player did, one column per player, each action with the hour it started at and its deltas (`PlayerLogs` in `ResolveScreen.tsx`, from the report's per-player logs); the town notes follow only when there are any.
  - **Pixel chrome:** the bottom-left GOALS / STATISTICS / OPTIONS bar and the bottom-right cash readout with END TURN are painted pixel art (`src/classic/chrome.ts` layout + paint, `PixelChrome.tsx` canvas with hover/pressed states and `data-buttons` for the screenshot harness): the window frame nine-slice, a dark readout with the cash doubled in green and the hours line (clock hover) under it, the catalogue's gold buttons.
  - Tests: pixelart 484 (+5), client 294 (+12: ambient, chrome, camera), town 57. Screenshots: `art/sheets/ui-classic-chrome.png`, `riverton-traffic.png`, `ui-week-resolved.png`. Verified in headless Edge: chrome and hover, cars and a flock moving between two shots on Riverton, a played week ending in the log.

- **Fixed menu order (2026-09-30, DESIGN decision log):** `menu.ts` no longer moves affordable rows to the top (`byEnabled` and `WindowOptions.sort` removed); rows keep the sim's order and grey out in place. Sim lists now match the original: Monolith ends Shakes, Colas; QT Clothing is Suit, Dress, Casual; Z-Mart follows `ZMART_SHELF` (`content/classic/items.ts`); the broker always lists a Sell row per stock ("You hold none" when empty). Tests: order unchanged broke vs rich at six buildings, Monolith/QT/Z-Mart/Socket City orders, stable broker rows. Noticed, not changed: Z-Mart's Color TV is $450 in `items.ts` but $349 in the wiki table (the 33% saving agrees with $349), and Z-Mart's 6-of-17 weekly stock rotation is not implemented (everything is always on sale).

**Classic balance, first look** (30 games × 60 weeks; run it directly, npm swallows the flags):
```powershell
npx tsx apps/balance/src/run.ts --ruleset classic --games 30 --weeks 60 --town riverton
```
(`--town` defaults to `classic` for the classic ruleset since 2026-09-18; on the ring, 6 games × 40 weeks: student wins 4/6 by week ~27.) On Riverton the student strategy wins 30/30 by week ~22 (career wk 8, education wk 12, happiness wk 16, money wk 23); the grinder gets money by wk 17 but never happiness or education; the shopper gets happiness by wk 10 and nothing else. Two things to act on before a human playthrough: **degrees are dominant** (10 lessons × 6h = one degree per week of study, +9 education and +5 dependability cap) and **clothes can softlock** a broke player whose uniform expires ($73 casual, 6 weeks). Neither is a map problem.

## NEXT SESSION STARTS HERE
Everything through Milestone 2c is committed (latest: 777736f, 2026-09-19). The classic ruleset
plays on both maps and a human has played it through; the voice lines are checked by ear.
Decided 2026-09-22: no 2-hour entry charge; balance (degrees, clothes softlock, food prices) is
parked as good enough for now. Remaining, in order:
1. **Jones 2 expansion buildings:** the system and the first pack, Wheels & Whiskers, are
   built (section below). Next pack: **Life of Leisure** (variety rule: happiness sources wear
   out and recover; DESIGN log 2026-10-14), rules decided (default happiness goal 150 on a doubled scale), and what the five buildings
   offer is decided (DESIGN log 2026-10-14, "Life of Leisure buildings"). **Built 2026-10-14**
   (section below); committed 2026-12-24; next: publish, redeploy the server. Fit & Fed (health) is on hold.
2. Additive sim tweaks the client wants: price/payout and kind on `ActionOption`, amounts for
   bank and stock actions, player portraits at setup.
3. Polish: the classic ring's destination halos are too wide and run together on the top row.

## Milestone 3 — server + async multiplayer (DONE 2026-09-30)
Plan (DESIGN decision log 2026-09-22), in order:
1. DONE 2026-09-22. `apps/client/src/audio/assets.ts`: `AssetLoader` over an `AssetSource` (`localSource` fetch beside the page, `supabaseSource` download from the private `sierra` bucket via a minimal client interface, no supabase-js dependency yet). Local mode streams paths exactly as before; bucket mode downloads whole files to object URLs and keeps them in the Cache API (`jones2-sierra-v1`; bump to force refetch). The player takes the loader as a third constructor argument or via `useAssets()`; every play goes through it, with turn counters so a line or piece that finishes downloading after being cut stays silent, and the music ducks from the moment a line is asked for. `prefetch()` pulls music, stingers and labelled lines in the background (bucket mode only); `prefetchPlace(loc)` pulls one clerk's lines on entry. Wired in ClassicScreen. Not yet switched on anywhere: that happens when a seat signs in (steps 3 and 5). 21 new tests (`assets.test.ts`, `player-assets.test.ts`); old player tests unchanged.
2. DONE 2026-09-22. Everything from the original game now lives in gitignored `assets/sierra/`: `audio/` (what the client plays and the bucket will hold), `source/` (extractor outputs and labels), `reference/` (screenshots), `cd/` (the CD-ROM zip, which had been committed at the root). That folder is its own local git repo with no remote; keep it that way unless the remote is private. History rewritten with git filter-repo so no commit ever held those files; `.git` went from 75 MB to under 5 MB. The Vite dev server serves `assets/sierra/audio` at `/audio/`; builds contain no audio. Tests that read the real label files skip without the folder. The pre-rewrite backup still contains all of it and must never be uploaded: `C:\Users\Nautilus\Projects\Jones2-backup-before-asset-removal-2026-09-22.bundle`.
3. DONE 2026-09-26. Project ref adqanptxzjlxoiwhvvvk (URL https://adqanptxzjlxoiwhvvvk.supabase.co); both migrations applied; 573 files in the private bucket, public URL refuses them. Setup steps: `docs/SUPABASE.md`. `supabase/` from `supabase init` (CLI is a root devDependency; anonymous sign-ins on in `config.toml`). Migration `…000000_games.sql`: games, seats, snapshots, turns, RLS, `redeem_seat(token)`, `my_seats()`, helper functions. Migration `…000100_sierra_bucket.sql`: private `sierra` bucket, readable only by a session holding a seat. `tools/host` (`@jones2/host`): `upload-assets` script (skips unchanged files, refuses a public bucket) and 30 tests, 21 of them the access rules on PGlite with a Supabase stand-in (`test/supabase-stub.ts`).
4. DONE 2026-09-30: deployed by the user and smoke-tested live (CORS preflight answered by our handler; a request carrying only the publishable key reaches the function and is refused by the Auth lookup). Publishable key (public, goes in the client build): sb_publishable_18EYuISjhr_S2X06LDyRiA_0JIpi13q. Anonymous sign-ins were still OFF on 2026-09-30 (Auth said anonymous_provider_disabled); step 5 needs them on. Redeploy with `npm run deploy -w @jones2/server` after any sim or server change (`docs/SUPABASE.md` §4). Sim: in-week dice now come from a per-player weekly stream (`classic/state.ts` `playerRoll`); `src/online.ts` has `checkTurn`, `mergeWeek` (earliest-in-week order, contested actions fall through with a note), `resolveOnlineWeek`; 14 tests, one of them shown to fail under the old shared stream. `packages/server` (`@jones2/server`): `submitTurn` (one transaction, game row locked, last submission resolves, identical retry accepted), `handle` (CORS, caller via Supabase Auth), bundled by esbuild into the function; 43 tests on PGlite, including the step 3 access-rule tests moved here from `tools/host`. `supabase/functions/submit-turn/index.ts` is only wiring. Still untested live: postgres.js against the real database (needs a signed-in, seated player; the first real game in step 5 is that test).
5. PUBLISHED 2026-09-30 at https://gsnautilus.github.io/jones2/ (repo GSNautilus/jones2, public). Before the first push the history was rewritten twice: commit emails to 194151465+GSNautilus@users.noreply.github.com (also set as this repo's git user.email), and a personal folder path scrubbed; backups of each pre-rewrite history sit beside the project folder as Jones2-backup-*.bundle (they contain what was removed; never upload them). Migration `…0930000000_play.sql` (save_draft, week_status, ping) is live. `tools/host`: new-game, list-games, reissue-seat (`docs/SUPABASE.md` §5). Client `src/online/`: route, api, the `OnlineGame` state machine (13 tests against an in-memory server), OnlineRoot/JoinScreen/OnlineGames; audio switches to the bucket once seated. Workflows: `pages.yml` (npm ci, npm test, build with JONES2_BASE=/jones2/, deploy; ~1 min) and `keepalive.yml`. Checked live: site and script load, no audio is served from Pages, anonymous sign-in works, submit-turn reaches the database (404 for a missing game), an unseated session reads nothing. First real test game (2026-09-30, user in two browser windows): playing worked; two bugs found and fixed the same day. (1) Every hand-in failed with a 500: postgres.js asks the server for parameter types and JSON-encoded our already-encoded JSON, so actions reached the turns check as a string; parameters are now `$n::text::jsonb`, covered by `packages/server/test/postgresjs.test.ts` (PGlite served over a socket, driven by postgres.js). Function redeployed. (2) No audio online: the classic screen loaded the sound map in its first effect, before OnlineRoot's effect switched the loader to the bucket (child effects run first); the switch now happens during OnlineRoot's first render. Retried: both weeks handed in, the week resolved, the recap played, audio works from the bucket. End-to-end verified live. 2026-10-01: invite links made permanent (DESIGN decision log 2026-10-01): migration `…1001000000_permanent_links.sql` adds `seat_devices` and drops `seats.user_id`; existing seat holders were carried over; applied live with the function redeployed straight after. reissue-seat now signs out every device on the old link; list-games shows devices per player. 2026-10-02: hosting from the site (DESIGN decision log 2026-10-02): migration `…1002000000_hosting.sql` (host_keys, host_devices, seats.link, host_* functions; 11 tests in `packages/server/test/hosting.test.ts`), `npm run host-link`, client HostKeyScreen / HostPanel / the new game screen's Where: Online. Hosting tried live by the user; 2026-10-01: browsers that clear data on close lost their host sign-in, so host-link now saves the link to git-ignored host-link.txt and host.bat opens it (re-signs in every time; DESIGN log 2026-10-01). The user must run host-link once more to create the saved file. The test game (players Test A, Test B) is still in the database; harmless. The extractor's real-file tests now need JONES_GAME_DIR (floppy) and Jones3x/CD. 2026-10-03: all three live games stuck with Garrick in and the opponent showing no turn row; opponents said they had ended their week. Cause: a hand-in whose answer was lost (phone slept mid-send) showed "did not go through… your week is saved", and `refresh()` refused to run while that error was up, so the page never noticed the week resolving and never opened the next one. Fixed in `online/game.ts` (refresh runs after a non-refused error and clears it once the server shows the week in), `api.ts` (30 s timeout on submit, honest message); 3 tests, 2 shown to fail before. Needs a push to publish; opponents must reload their page once.
## Classic rules accuracy pass (DONE 2026-09-30)
The classic sim checked rule by rule against the fan wiki, including nine pages the original
extract lacked (now `docs/original-rules-extra.md`; the full decision is in the DESIGN.md log).
- Economy rewritten (`classic/economy.ts`): hidden trend and reading, crash only at reading 80+,
  boom only at +15 or less, ~1/31 a week each, equal severities, documented price shocks,
  firings, 80% pay cuts and the major crash's bank wipe. State gains optional `reading`/`trend`
  (older saves derive them from `index`, which stays the price multiplier). Over 200 simulated
  100-week games: ~1.5 booms and ~0.3 crashes a game, economy hot 9% of weeks.
- Experience (start 10, +2 per hire, cap 10 + req + 5/degree), no clip of over-cap stats,
  early "No openings", no Happiness for a refused raise, 4-course limit.
- Week start split in two (`openWeek` / `continueWeek`) around the win check; order now the
  wiki's Turn page; spoilage before starvation; low-clothes reminder; Donations.
- Rent debt accrues monthly and counts against Liquid Assets; rent office only at month end or
  on extension (`extensionUntil`, the due week no longer moves); loan payments stack a month
  each; default tracked as `loanMissed`, cleared one payment per missed month.
- Z-Mart: 6 random shelf rows per player per week (`zmartStock`); paid prices recorded
  (`itemPaid`, pawn `paidPrice`) for repairs, redemption and net worth; one of each item pawned.
- 20 new tests in `packages/sim/test/classic-rules.test.ts`; all workspaces green.
- **Needs a server redeploy** (`npm run deploy -w @jones2/server`) together with the next site
  publish: submit-turn runs the sim, and both sides must agree on the rules.

## Expansions: Wheels & Whiskers (BUILT 2026-09-30, not yet committed or published)
Decisions in the DESIGN.md log (2026-09-30, "Expansions").
- Sim: `GameConfig.expansions`; `content/classic/expansions.ts` (EXPANSIONS, EXPANSION_LOCATIONS
  for `auto` and `pet_store` with greetings, EXPANSION_ITEMS: 4 vehicles and 6 pets,
  `ALL_CLASSIC_ITEMS`, `isOpenLocation`, `locationInfo`, `expansionsFor`, `expansionProblem`);
  `createClassicGame` refuses an unknown pack or one the map cannot host. `locationAt`/`isClosed`
  follow the game's packs. Travel uses `bestVehicle` and `rideHours`; travel events carry
  `vehicle` and `pet`. Vehicle breakdowns ride the appliance roll (bill only); `petComfort` gives
  +1 a week; pets cannot be pawned. 12 tests in `test/classic-expansions.test.ts`.
- Client: new game screen **Expansions…** button and `ExpansionsWindow` (Jones 2 map only;
  `src/game/expansions.ts` pure helpers); `classic/locations.ts` takes the game's packs (CLOSED
  boards, tooltips, clicks); stats screen names expansion items. Map contract (`map/api.ts`):
  `FigureStyle.pet` and a `vehicle` on the moving pose; `figures.ts` draws riders, player cars
  and the following pet; the walk is quicker on wheels; the weekly replay rides too.
- Art (`packages/pixelart`): `props/rides.ts` (skateboard, bicycle, `rideCar` in any colour and
  heading), `props/pets.ts` (six pets, two frames, both facings, `PET_MOTION`), clerk portraits
  for Honest Al and the Pet Store clerk.
- Tests: sim 147, client 347, pixelart 497, all workspaces green. Checked in headless Edge: the
  picker (config saved with `expansions`), no CLOSED board on the two buildings, a sports car
  with a dragon driving to Z-Mart on the road (2h charged), Honest Al's window with portrait.
- **Needs a server redeploy** (`npm run deploy -w @jones2/server`) before an online game uses a
  pack: submit-turn runs the sim. Local games work as soon as the site is published.
- Not done: balance runner has no vehicle strategy yet (pets: 2026-10-14); no voice lines for the new clerks.

## Phones and touch (DONE 2026-10-01)
Decisions in the DESIGN.md log (2026-10-01, "Phones and touch") and PLAN §7. Classic screen only, both maps; mouse play unchanged.
- **Crisp sizing** (`src/classic/screen.ts`, pure): `crispScales` offers ×2, ×1 and every step that lands on whole device pixels (×1.67, ×1.33 on a 3× phone); `fitPanel` picks a window's scale, width and visible rows for the screen (the designed ×2 window on a desktop, unchanged); `chromeScale` sizes the clock and corner boxes; `usesDock` (portrait, under 900px wide). `useScreen` hook tracks viewport, DPR and `pointer: coarse`. Canvases (`PixelPanel`, `PixelChrome`, `Clock`) size their backing store in device pixels.
- **Window on touch:** `layout.ts` `density: 'touch'` (rows 16, buttons 24 native); `PixelPanel` on pointer events: drag to scroll (`scrollAfterDrag`), tap a greyed row/button to show its reason on the status line. Long titles widen the plate and drop leading words (`fitTitle`: "GRATUITY YIELD BANK").
- **Map on touch:** `src/classic/touch.ts` `tapResult` (two-tap travel); `ClassicScreen` splits the old hover/pick into `preview`/`go`, pins the tooltip at the top of the map with a GO button. `TownScene`: 10px tap slop for a finger, pinch steps the zoom, a release after a pinch is not a tap, pointercancel never picks; `pickNode(…, slop)` takes the nearest building a finger just missed (14 CSS px).
- **Portrait dock:** clock + cash/END TURN side by side, GOALS/STATISTICS/OPTIONS under; the map shrinks above it (`--classic-dock-h`, `.stage:has(.classic-root.is-docked)`); safe-area insets. Hours-left always shown on touch.
- **Nothing overlaps (same day, after a report of overlaps at some sizes):** `chooseLayout` picks corners / rail / dock and the furniture scale (`placeFurniture` models each; the rail splits into two columns when one is too tall); windows live in `.classic-area`, the room measured off the real elements, and are fitted to it (`PixelPanel room`); the map gives up the rail's or dock's space (`--classic-map-right` / `--classic-map-bottom`). A stacked chrome box is now as wide as its widest button. END TURN is off while the start-of-week cards show. Tests: a sweep of 360–2560 × 360–1440 at five pixel ratios, mouse and touch, checks the furniture fits and the biggest window fits beside it. Verified in headless Edge at 16 sizes (desktop, short laptop, phones both ways, tablets) by measuring the real elements: no overlap, nothing off screen, no window scrolling. Trade-off: on a short desktop window (e.g. 1280×620) the rail is two columns at ×2 and takes about 40% of the width, because a monitor has no crisp step between ×1 and ×2.
- **Page:** `viewport-fit=cover`, `100dvh`, no overscroll bounce, no double-tap zoom on the stage, no selection/callout on the board.
- Tests: client 372 (+24: screen, touch, pick slop, title). Verified in headless Edge with real touch events (scratch CDP driver, not in the repo): portrait 390×664@3 on Riverton and the ring (card, board, first tap → tooltip + GO, second tap walks and opens the window, greyed-row reason), landscape 844×390@3, stats list drag-scroll, pinch 1→4→1 with no stray tap, desktop 1440×900 unchanged.
- Not done: no zoom level below ×1, so on a phone Riverton shows about a fifth of the town at once (pan, or pinch in); a sub-×1 overview step would need the map canvas to render at device resolution. Not yet tried on a real phone (iOS audio unlock, Safari's `:has` and `100dvh` are the things to watch).

## Player reports and pet rebalance (DONE and published 2026-10-14)
Six reports from online players; decisions in the DESIGN.md log (2026-10-14).
- **Pets** (`content/classic/expansions.ts`): new prices and purchase bonuses, and a per-pet `weekly` bonus (`ClassicItem.weekly`: amount, every N weeks). `petComfort` pays the best pet due this week; `boughtWeek` in the classic player state (absent in older saves, read as week 0) times the every-other-week pets. 4 new tests in `test/classic-expansions.test.ts`.
- **Balance runner:** `--expansions wheels_whiskers` (with `--ruleset classic --town riverton`). Run it as `npx tsx src/run.ts ...` inside `apps/balance`: `npm run balance -- ...` drops the flags. With Wheels & Whiskers the `petLover` strategy takes the random player's seat.
- **"You already own one" after buying** (ticket 1): the purchase worked; the owned row's reason showed on the status line under the cursor and read as a refusal. It now says "Owned".
- **Waiting screen** (ticket 2): GOALS and STATISTICS buttons open the same pixel windows.
- **Employer** (ticket 3): STATISTICS has an Employer row; test in `apps/client/test/classic/screens.test.ts`.
- **Vehicle walk speed** (ticket 6): the token always animates at walking pace.
- **Clothes prices** (ticket 5): no change; they are the original's ($73/$125/$295 at QT Clothing, $35/$90 at Z-Mart) times the economy index. Ask the player which price looked wrong.
- Not checked in a browser: the waiting screen's new buttons (needs a live online game).
- **The server was redeployed by accident on 2026-10-14** with these sim changes (a doc-writing shell command ran `npm run deploy -w @jones2/server`). From 23:20 UTC until the site was published straight after, Wheels & Whiskers games online charged the new pet prices on hand-in while the site showed the old ones.

## Music loops (DONE and published 2026-10-14)
Decision in the DESIGN.md log (2026-10-14, "Music loops").
- `apps/client/src/audio/loops.ts`: `MUSIC_LOOPS` (sound 9: 0–955 ticks; sound 10: 575–2016 ticks, at 60 ticks a second), read from the CD's sound resources with throwaway scripts (the loop marker sits on control channel 15, which `tools/sci` files under the non-GM device tracks).
- `apps/client/src/audio/webloop.ts`: a Web Audio `AudioLike` (gain node for volume, mute and fades; `AudioBufferSourceNode` looping [start, end)); decoded buffers cached per URL; the context wakes on the first click or key.
- `player.ts`: a stinger with a loop entry plays through it and never ends by itself; `finish(key)` fades it out and lets the rotation pick up (`leave()` now shares `endStinger`). `ClassicScreen` calls `finish('startTurn')` when the last card goes; the setup screen already stops all music when it closes.
- Tests: `apps/client/test/audio/loops.test.ts` (5). Listening previews of both seams, rendered with ffmpeg, in the gitignored `assets/sierra/source/loop-preview/`.
- The user listened and approved the loops (2026-10-14).

## Expansions: Life of Leisure (BUILT 2026-10-14, committed 2026-12-24, not yet published)
Decisions in the DESIGN.md log (2026-10-14, "Second expansion, Life of Leisure" and "Life of Leisure buildings"), with the same-day amendment: a step comes back per **two** whole weeks a kind is left alone, and a use restarts the count.
- **Sim content** (`content/classic/leisure.ts`): `VARIETY` (2 steps, 1 lost per use, 2 weeks per step regained, ×2 scale), `LEISURE_HAPPINESS_GOAL` 150, 11 `HAPPINESS_KINDS` (fast food, groceries, shows, sports, films, thrills, outdoors, scenery, shopping, relaxing, gambling) with the buildings each is earned at, `HAPPINESS_KIND_OF` (happiness-table id → kind), the nine `OUTINGS`, `freshPayout`, `freshnessFace`. `expansions.ts`: the `life_of_leisure` pack, the five buildings with greetings, `hasVariety`. `ids.ts`: the new ids.
- **Sim logic:** `effects.ts` `happy()` applies the rule. The pack is on when `ClassicPlayerState.variety` is present (set by `createClassicGame`). Every amount is doubled and capped at 200. A new job, a raise, a degree and a loan pay nothing (`LEISURE_NO_HAPPINESS`, decided after the balance lab; refusals still cost). A source with a kind pays once per turn per kind (`week.enjoyed`), by freshness (full / half / 0), and wears a step. `recoverVariety` (in `openWeek`) counts weeks of rest in `varietyRest`. `economy.ts` doubles its own happiness. `actions-leisure.ts`: the outings, using the `activity` action, with price indexed to the economy, hours charged like a shift, and Park also +3 Relaxation. `variety.ts`: `actionKind`, `actionFace`, `placeFaces`; `ActionOption.face` (smile / meh / frown: what the row would pay now, frown once its kind is used this turn). `classicDefaultGoals(expansions)` and `classicHappinessGoalMax(expansions)`.
- **Judgment calls not spelled out in the log:** QT Clothing's dress and business clothes are "shopping"; Monolith's food and drinks are one "fast food" kind (one pays per turn, like the merged tickets); the rent-extension +1 does not wear; the face shows a frown after a kind's use this turn.
- **Client:** Expansions window lists the pack (generic). `SetupScreen` moves the happiness goal to 150 when the pack is ticked (`retargetGoals`; a typed goal is kept, dial up to 200). `classic/faces.ts` and `FaceIcon.tsx`: one 7x7 smiley pattern painted in window rows (`PanelRow.face`, left of the hours) and as SVG in the map tooltip, one face per kind sold there (named when more than one). Art: five clerk portraits (usher, peanut vendor, ride operator, park keeper, telescope keeper). The Cinema marquee now reads MATINEE $15 (was ALL SEATS $2). `art/sheets/contact.png` and `town-strip.png` were regenerated.
- **Tests:** sim 171 (`test/classic-leisure.test.ts`, 20), client 394 (`test/classic/leisure.test.ts`, 9), pixelart 517; every workspace green, typecheck clean. Tests that listed the packs, the portraits, or used the Stadium as an example of a shut building were updated. Checked in headless Edge against the Vite dev server:
  - the picker moves the goal 50 → 150 and back (this caught a stale-ref bug, now fixed);
  - no CLOSED boards on the five buildings, and the new marquee shows;
  - the Lookout tooltip reads 16h with a green smiley;
  - the Cinema window shows the usher and gold "meh" rows; a matinee paid +3 (half of 6), $15 and 2h, after which both rows frown.
- **Balance (old runner, superseded by the balance lab section below and by the no-progress-happiness decision)** (`--expansions life_of_leisure`; the `varied` strategy takes the random player's seat and picks the most happiness per hour among kinds not yet frowning, travel included). Riverton, 40 games, 60 weeks, run with `npx tsx src/run.ts --ruleset classic --town riverton --expansions life_of_leisure --games 40 --weeks 60` inside `apps/balance`:
  - `varied` reaches 150 at **week 16 on average (37/40 games)** and plateaus near 178 (the cap is 200); it banks nothing.
  - `shopper` (the same tickets and relaxing every week) stalls near 80–94 and reaches 150 in only 2 of 40 games.
  - `student` wins 22/40 games at week 49 on average, meeting 150 at week 49.
  - Without the pack (same run, no `--expansions`): `shopper` meets 50 at week 19; `student` wins 39/40 at week 42.
  - So variety beats repetition clearly, but a player who does nothing except rotate fun reaches 150 sooner than the plain shopper reached 50. Worth a look before tuning: the scripted all-rounder never rotates, so its slower win does not prove 150 is too high.
- Measured under the two-week recovery rule.
- **Needs a server redeploy** (`npm run deploy -w @jones2/server`) before an online game can use the pack, because submit-turn runs the sim. Local games work as soon as the site is published.

## Balance lab (BUILT 2026-10-14, committed 2026-12-24)
Decision in the DESIGN.md log (2026-10-14, "Balance lab"). How to run it: `apps/balance/LAB.md`.
- **Code** (`apps/balance/src/lab/`):
  - `plan.ts`: 16 genes, archetypes, random/mutate/cross.
  - `bot.ts`: core rules plus the plan; goal-aware.
  - `game.ts`: 1–4 seats; real games go through `resolveOnlineWeek`; transcripts; purchase weeks; self-check counts of refused moves and lapses.
  - `evaluate.ts`, `search.ts` (random plans, then 10 bred generations, then finalists on fresh seeds; each gene value's average effect), `sweep.ts`, `match.ts` (seeded random draw of who plays and in which order).
  - `tuning.ts`: JSON paths into the content tables.
  - `pool.ts` / `worker.ts`: child processes, the worker bundled with esbuild. Node 22 here now and then segfaults or throws a bogus DataCloneError inside `structuredClone` under heavy parallel load; a failed job is re-run and the report counts re-runs. Results are deterministic, checked by identical reports from repeated runs.
  - `lab.ts`: the CLI (search, sweep, match, watch, compare). `esbuild` added as a devDependency (already installed).
  - `tuning/cheap-sports-car.json`: an example.
- **The core rules took three fixes, all caught by the self-check.** The old `eat()` bought fresh food without a fridge, which spoils, so players starved. A low wage could never cover rent in one week, so the bot now saves through the month. The bot let clothes run out, so it could not work (the clothes softlock). Now: 0 refused moves over every game; 0 lapses in all real games; 0–2 lapses per ~9,000-game search, except 70 (about 0.03% of weeks) in the both-packs search, from rare bred plans, not investigated. The old runner (`src/run.ts`, `classic-run.ts`) still has the fresh-food and Z-Mart-clothes bugs.
- **Tests:** `apps/balance/test/lab.test.ts` (9): plan helpers, tuning, a deterministic solo win, the core rules across all archetypes × 4 seeds plus 20 random plans, a 2-player online game, purchase weeks, gene effects.
- **Findings** (Riverton, goals 50/50/50/50, or happiness 150 with Life of Leisure; searches about 1,100 plans × 8 seeds in about 35 s; matches 400 games each):
  - **Fastest win:** about 22 weeks alone (fastest 18–19) in every pack mix: no packs 22.3, W&W 21.8, LoL 23.4, both 23.6. Education paces the game (six degrees); the best plans take no extra degrees, study first, skip raises, and buy happiness with relax, tickets, suits and loans.
  - **Real games:** the best plan wins 92–95% of 2-player games and 66–79% of 4-player games, at weeks 22–24. Among the archetypes, engineer and student win sometimes; shopper and varied rarely; careerist 0–9%; **grinder never** (8 work sessions leave no hours for degrees). Every game had a winner, the 4-player mean game length is 22–24 weeks, and seat order makes no difference (2,000 mirror games: 989 / 1,011).
  - **Vehicles (sweeps, 40 seeds):** the best plans hardly move (bicycle 22.4 against none 22.6; a used car costs about a week). Slow plans gain a lot: careerist 50 → 36 weeks with a bicycle (sports car 41, bought about week 27); shopper 35.8 → 28.7 with a bicycle bought week 6. The **skateboard barely beats walking** (careerist 49): on Riverton's short trips ×1.5 rounds to about the same whole hours as ×2. The sports car never helps the strong plans.
  - **Exploit probes:** job hopping (+3 happiness a hire) makes wins slower; the pawn-and-rebuy cycle is about neutral (it shows up in finalists only as noise); bank loans (+5 each) and business suits (+2 every purchase) are in every top plan but not dominant. No exploit beats the education pace.
- **Profile** (`lab.ts profile`): per plan, hours by activity, happiness by source, trips, and the week each goal is first met. Without packs:
  - Travel is about 30% of every plan's hours.
  - About 80% of the best plan's happiness came from degrees (+5) and new jobs (+3), with loans 7% (14% with Life of Leisure).
  - Career is met by about week 11 by everyone; strong play meets the other three around weeks 20–22, and weaker plans wait on education.
- **After "no happiness from progress"** (Life of Leisure only, 2026-10-14; new jobs, raises, degrees and loans pay nothing):
  - Best play wins at about 28 weeks with the pack (was 23) and about 27 with both packs (a bicycle and three to five pets around week 17).
  - Happiness comes from about ten sources, none over 13%: outings (day pass, view, matinee, fast pass), groceries, the lottery, shakes, suits, pets.
  - 2-player games (mean length 35.6 weeks): best1 98%, varied 73% (was 44%), shopper 50%, student 45%, engineer 25%, careerist 10%, grinder 0%.
  - 4-player games (mean 30.5 weeks): best1 80%, varied 30%, student 7%, the rest 0–3%.
  - The happiness goal is now met last by the studious and career-minded players: engineer about week 48, student 44.
  - The both-packs search again had 73 lapse weeks from rare bred plans (about 0.03%); every other run had 0.
- **Decided by the user:** game length is fine; pack changes only, the base game is settled; map tooling deferred.
- **Still open:** the skateboard's speed; vehicle prices (target payback times); the career goal being met by week 11.
- **Found in passing, not fixed:** fresh food and pet comfort happiness deltas carry raw ids ("buy_fresh_food_4_weeks", "own_pet") as their note, because the happiness table has no row with those ids (it uses buy_fresh_food_1/2/4). This is a base-game gap that predates the pack; players may see the raw id in the week's report.

## Readiness review (2026-11-03)
- Every workspace green (1,242 tests), typecheck clean, client builds. Live server bundle is from 2026-10-14 19:20 (the pet rebalance) and has no Life of Leisure code: online LoL needs commit, push and `npm run deploy -w @jones2/server`.
- Lab matches, Riverton, 400 games each, every game won, no seat advantage. Mean length: W&W 22.1 (4p) / 21.7 (5p); LoL 30.2 / 28.1; both packs 28.7 / 26.9. Archetypes only, 5p (closer to people): W&W 23.8 weeks, engineer 72% / student 28%; both packs 36.8 weeks, varied 98%.
- **5 players: BUILT 2026-11-03, committed 2026-12-24, not yet published** (DESIGN log 2026-11-03). Purple `token_5` (`TOKEN_COLORS` has five); client `MAX_PLAYERS` 5 and five name slots on the new game screen; `tokenOffset` centred on seat 3; host tool `MAX_PLAYERS` 5; migration `20261103000000_five_players.sql` replaces `host_create_game` with a one-to-five check (grants kept). Tests updated (pixelart 518, client 395, server and host green), typecheck clean. Checked in headless Edge: five name slots, five tokens at the starting door on Riverton and the ring with no overlap, the goals window lists all five and scrolls. Not checked: the weekly replay with five, a phone. **Before an online five-player game:** apply the migration (`npx supabase db push`, `docs/SUPABASE.md`) and publish the site. `art/sheets/ui-classic.png` was not regenerated.
- `host-link.txt` does not exist yet: run host-link once before hosting with host.bat.

## Computer opponents (BUILT 2026-12-24, not yet published)
Decision in the DESIGN.md log (2026-12-24). Games on one screen only.
- **`packages/bots`** (new workspace): `bot.ts` and `plan.ts` moved from the balance lab, `helpers.ts` from `classic-strategies.ts`; `rivals.ts` has the six rivals, `playRivalWeek` and `playRivals` (plays computer seats in turn order up to the next person). `PlayerSetup.rival` marks a computer seat; the sim ignores it.
- **Client:** a Person/Computer list beside each name on the new game screen (`game/seats.ts`); `store.ts` plays the computers after start, end of week and resolve. Choosing Online clears computer seats.
- **Strength**, weeks to win alone at default goals (30 seeds), ring / Riverton / Riverton with both packs: hard 20 / 23 / 27-28, medium 23 / 27-30 / 32-36, easy 33-37 / 50-52 / 44-55. In 900 two-player games between rivals, hard won 82-95%, medium 42-59%, easy 1-21%. No refused moves, hunger or missed rent.
- **Tests:** bots 8, client 400 (+5); every workspace green (1,257), typecheck clean. Checked in headless Edge: one person against Vera, Penny and Gus on the ring, start to finish (Vera won in week 20), the recap and report, a reload mid-game, the new game screen at phone width.
- **Not done:** computers in online games (the server would have to play them); a rival plays much the same way every game; no way to tell a computer from a person in the goals window. Nobody has played against them yet, so whether "easy" is easy for the family is untested.

## Rules bench and strategy league (BUILT 2026-12-24)
Guide: `apps/balance/LAB.md`. `lab.ts league` breeds strategies at five-seat tables; `lab.ts bench --file tuning/bench-rules.json` tries rule changes and scores the five-player games they make.
- **Code** (`apps/balance/src/lab/`): `league.ts`, `bench.ts`, `styles.ts` (seven playing styles that re-learn the game under each rule set), `tables.ts` (dealing, game facts, scoring), `constants.ts` (any plain rule number can be tuned: it is compiled into the workers). `playGame` can play like a game on one screen, about twice as fast as the online merge with the same result. 11 tests in `test/bench.test.ts`.
- **Best strategy** (league, Riverton, both packs, 800-game final): all ten finalists agree on the engineering degrees, no extra degrees, study first for 16 weeks, 4 work sessions a week, no raises, a fridge, a bicycle, cheap housing. The best won 35% (20% is even); Max (hard) won 31%, level with the finalists; Vera 9%; the easy and medium rivals won none of 1,000 seats.
- **Rules** (28 single changes, 240 tables each): none beat the game as it is. Clearly worse: wages x10 instead of x8 (-7), slower travel (-6), the used car at $750 (-6), education goal 60 (-5).
- **Career goal 90 instead of 50** did not lengthen the game and moved the first goal met from 42% to about 77% of the way in, in every run; its total score gain is within the noise. It is the best candidate for the "career is met by week 11" loose end.
- **What the numbers do not fix:** working long weeks (worker 0%) and studying past the goal (scholar 1%) never win. More pay does not help the worker, because money is not what a win waits for.
- **Limits:** the ± is still a little optimistic (dependability decay 4 scored +5 in one run, -4 in the next); the styles are bots, not people.

## Server pause (found 2026-12-24)
Supabase paused the project between 2026-11-01 and 2026-11-04: one keep-alive ping every three days is too few. `keepalive.yml` now pings four times a day. GitHub has also turned the schedule off (60 days without a commit). To do, in order: Resume the project in the dashboard, `npx supabase db push` (five players), `npm run deploy -w @jones2/server`, push `main` (publishes the site), re-enable the keep-alive workflow and run it once.

## Milestone 4 — art pass (NOT STARTED)
## Milestone 5 — sound + polish (NOT STARTED)

## Known gaps / TODO
- Economy-linked investment (DESIGN 6.8) not implemented; bank has savings + loan only.
- Storefront shares (DESIGN 6.9, maybe) not implemented.
- Achievement rewards are placeholders (cash instead of in-kind for most).
- Contested-job ranking uses degree count + track experience; refine once tracks are tuned.
- Sim performance: `applyAction` deep-clones only the acting player; `resolveWeek` clones everything except history. Fine for now.
