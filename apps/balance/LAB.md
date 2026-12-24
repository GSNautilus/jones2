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
- **match** `--players 2` or `4` `--plans best1,student,shopper,grinder`: real games between plans, with seats and opponents drawn afresh each game. It reports each plan's win rate, its mean win week and wins by seat.
- **watch** `--plans best1,student --seed 7`: one game, written out turn by turn (`out\watch-….md`).
- **compare** `--tune <file>`: the same plans with and without a tuning file, side by side.

Options for every command:
- `--packs wheels_whiskers,life_of_leisure`
- `--town classic` (the ring; the default is Riverton)
- `--goals money:60,happiness:150`
- `--weeks 100` (cap)
- `--seeds N`
- `--games N`
- `--set vehicle=sports_car,jobHop=true`: changes those genes on every named plan.

## Tuning

A tuning file is JSON whose keys are paths into the sim's content tables:

```json
{ "EXPANSION_ITEMS.sports_car.price": 3000, "VARIETY.weeksPerStep": 3, "OUTINGS.view.happiness": 3 }
```

Example: `C:\Users\Nautilus\Projects\Jones 2\apps\balance\tuning\cheap-sports-car.json`. Pass it with `--tune` to any command, or use `compare` to see the change against the game as it is:

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2\apps\balance"; npx tsx "C:\Users\Nautilus\Projects\Jones 2\apps\balance\src\lab\lab.ts" compare --packs wheels_whiskers --tune "C:\Users\Nautilus\Projects\Jones 2\apps\balance\tuning\cheap-sports-car.json"
```

A misspelt path stops the run with its name. Plain constants (`START_CASH`, `DEPENDABILITY_WEEKLY_DECAY`…) are not reachable this way: change those in the game.

## Notes
- Results are deterministic: the same command gives the same report.
- Games run in child processes, one per core. Node 22 on this machine now and then crashes inside `structuredClone` under heavy parallel load. That isn't the game's fault: a crashed job is re-run, and the report says how many were.
- The older scripted runner (`src/run.ts`, `src/classic-run.ts`) still works, but its players starve and lose clothes in ways the lab players do not.
