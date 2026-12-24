# Balance lab

Plays the classic ruleset with bots that follow the core rules and try many different plans, to find the best way to win, how long it takes, what each choice is worth, and whether a change to the numbers moves win rates. Code: `src/lab/`. Reports land in `out/` (gitignored).

## The players

Every lab player follows the **core rules**, the same in every plan:
- eats every week (fresh food only with a fridge, else Monolith);
- pays rent, saving toward it through the month;
- pays a loan before it defaults;
- keeps clothes good enough for its job;
- holds a job;
- never spends its rent-and-food reserve.

It is **goal-aware**: it stops studying, buying fun or investing once that goal is met.

A **plan** decides everything else:
- degree path and how many extra degrees;
- how long study comes first;
- work sessions a week;
- jobs chosen by wage or by career;
- raises;
- food and housing;
- which ways to buy happiness (relax, tickets, Monolith, lottery, suits, outings, appliances, pets, loans) and the cash kept back;
- vehicle and the cash margin wanted before buying it;
- pet;
- stocks;
- two exploit probes: hopping jobs every week, and pawning an appliance to buy it again.

`C:\Users\Nautilus\Projects\Jones 2\packages\bots\src\plan.ts` lists every gene and its values (the players live in `packages\bots`, which the game client shares for its computer opponents: a change there changes both). The archetypes are grinder, student, shopper, engineer, careerist and varied.

Each game plays like an online game. Every seat plays its week alone from the week-start snapshot, then the server's own merge and resolve run. Every game counts refused moves and weeks started hungry or owing rent; both should be 0, and the reports print them.

## Commands (PowerShell)

Run them from the balance app's folder:

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2\apps\balance"; npx tsx "C:\Users\Nautilus\Projects\Jones 2\apps\balance\src\lab\lab.ts" search
```

- **search**: about 1,100 plans over 8 seeds (random plans, then 10 generations bred from the best), then the 10 finalists re-played on 40 fresh seeds. It writes `out\search-<map>.md`, which holds the finalists and a table of what each gene value is worth. It also saves the finalists as `best1`…`best10` for the other commands. Takes about 35 s on this machine.
- **sweep** `--gene vehicle,vehicleMargin`: holds plans fixed and tries every combination of those genes. It reports win rate, win weeks, and when each good was bought. Plans default to `best1,best2,best3`.
- **match** `--players 2` to `5` `--plans best1,student,shopper,grinder`: real games between plans, with seats and opponents drawn afresh each game. It reports each plan's win rate, its mean win week and wins by seat.
- **watch** `--plans best1,student --seed 7`: one game, written out turn by turn (`out\watch-….md`).
- **compare** `--tune <file>`: the same plans with and without a tuning file, side by side.

Options for every command except bench (its file sets these):
- `--packs wheels_whiskers,life_of_leisure`
- `--town classic` (the ring; the default is Riverton)
- `--goals money:60,happiness:150`
- `--weeks 100` (cap)
- `--seeds N`
- `--games N`
- `--workers N`: processes to use (all cores but two unless set; bench too)
- `--set vehicle=sports_car,jobHop=true`: changes those genes on every named plan.

## Five-player strategies: `league`

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2\apps\balance"; npx tsx "C:\Users\Nautilus\Projects\Jones 2\apps\balance\src\lab\lab.ts" league --packs wheels_whiskers,life_of_leisure
```

`search` finds the plan that wins fastest alone; the league finds what wins with company. 300 random plans are tried alone, the best 45 sit down at five-seat tables, earn points for where they finish, and breed for eight generations. The last ten play 800 games on fresh seeds against each other and the six computer rivals. The report gives each one's win rate (20% is even), its plan, and what the finalists agree on. It takes about a minute and saves the winners as `champ1`…`champ10` for the other commands. `--no-exploits` leaves out the two exploit probes; `--tune <file>` runs it under changed rules.

## Best rules: `bench`

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2\apps\balance"; npx tsx "C:\Users\Nautilus\Projects\Jones 2\apps\balance\src\lab\lab.ts" bench --file "C:\Users\Nautilus\Projects\Jones 2\apps\balance\tuning\bench-rules.json"
```

The bench file lists the rules to try ("knobs") and the values for each, plus the map, packs, players (5) and tables per rule set (240). For every rule set:

1. **The styles re-learn the game.** `src/lab/styles.ts` has seven ways a person might play: scholar, worker, climber, investor, socialite, homebody, motorist. Each is a commitment it never breaks; everything else about its plan is tuned for the rules in play.
2. **They meet at five-seat tables**, the same tables for every rule set.
3. **The games are scored**, 0 to 100:

| part | weight | full marks |
| --- | --- | --- |
| variety | 3 | every style wins equally often |
| comeback | 2 | the halfway leader loses 40-65% of the time |
| close | 2 | the losers are nearly done when the game ends |
| length | 2 | within 10% of the target weeks (the game as it is, unless `targetWeeks` is set) |
| goals | 1 | no goal is met before 70% of the winner's game |

The weights are a matter of taste. Change them with `"weights": { "variety": 5 }` in the bench file.

Each change is tried alone; the ones that clearly help are stacked one by one; the result is checked on fresh seeds. The `±` counts the luck of the games and of how well the styles happen to learn (the unchanged rules are run several times to measure it). **Treat a change smaller than twice its ± as nothing.** With thirty changes, one or two will pass that bar by luck, so trust the fresh-seed check over the list. The variety mark is the jumpiest part: in development, one change scored +5 in one run and -4 in the next. A finding worth acting on is one that repeats with other seeds. Allow about 20 seconds per change.

The report is `out\<file>.md`; rules that hold up on fresh seeds land in `out\<file>-best.json`, ready for `--tune`. Nothing in the game changes until someone edits the numbers.

Limits: the styles are bots that never slip up, so this measures the rules, not the family. A change that needs new behaviour (say, a new building) needs the bot taught to use it first; a knob the bots or the game never touch is reported as "no effect".

## Tuning

A tuning file is JSON whose keys are paths into the sim's content tables:

```json
{ "EXPANSION_ITEMS.sports_car.price": 3000, "VARIETY.weeksPerStep": 3, "OUTINGS.view.happiness": 3 }
```

Example: `C:\Users\Nautilus\Projects\Jones 2\apps\balance\tuning\cheap-sports-car.json`. Pass it with `--tune` to any command, or use `compare` to see the change against the game as it is:

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2\apps\balance"; npx tsx "C:\Users\Nautilus\Projects\Jones 2\apps\balance\src\lab\lab.ts" compare --packs wheels_whiskers --tune "C:\Users\Nautilus\Projects\Jones 2\apps\balance\tuning\cheap-sports-car.json"
```

The keys can be:
- a path into a content table: `EXPANSION_ITEMS.sports_car.price`;
- any plain number the rules define, by name: `START_CASH`, `LESSONS_PER_DEGREE`, `DEPENDABILITY_WEEKLY_DECAY`;
- a map's own number: `TOWNS.riverton.travelHourMultiplier`;
- a goal dial: `goals.career`.

A misspelt path stops the run with its name.

## Notes
- Results are deterministic: the same command gives the same report.
- Games run in child processes, one per core. Node 22 on this machine now and then crashes inside `structuredClone` under heavy parallel load. That isn't the game's fault: a crashed job is re-run, and the report says how many were.
- The older scripted runner (`src/run.ts`, `src/classic-run.ts`) still works, but its players starve and lose clothes in ways the lab players do not.
