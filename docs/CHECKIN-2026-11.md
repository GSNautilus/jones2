# Check-in, November 2026

Where Jones 2 stood when work picked up again after a break, and what has to happen before the
family can play. Written from STATUS.md and the working tree; nothing had been changed yet.

## What's live and what's only on this machine

**Live** (site and server last published 2026-10-14):
- The classic game on both maps (Riverton and the ring)
- Online async play
- The Wheels & Whiskers pack (vehicles and pets) and the pet rebalance
- Phone and touch play
- The music loops

**Built but not committed or published.** About 48 changed files plus several new ones, all
sitting uncommitted on `main`:
- **Life of Leisure pack.** Happiness from fun wears out with repeat use and comes back with
  rest. The happiness goal is 150, there are 5 new buildings, and progress (new jobs, raises,
  degrees, loans) gives no happiness.
- **5 players.** Needs a database migration (`20261103000000_five_players.sql`) that has not
  been applied yet.
- **Balance lab.** The headless tool that searches for the strongest strategies
  (`C:\Users\Nautilus\Projects\Jones 2\apps\balance\LAB.md`).
- **Readable online errors** and `host.bat`. (The fix for the frozen waiting page was already live.)

On 2026-11-03 every test passed (1,242) and the client built. None of the new work has been
playtested by a person.

## Why the server is down

The free Supabase plan paused the project between 2026-11-01 and 2026-11-04 (checked 2026-12-24
from the keep-alive's run history). The keep-alive ran, but one ping every three days is too few:
Supabase's docs ask for a few requests a day. Its docs also give a year to restore a paused
project from the dashboard.

## Getting it running again

1. **Restore the Supabase project** in the dashboard (the user does this).
2. **Check and commit.** Run `npm test` again, then commit and push the pending work. Pushing to
   `main` publishes the site through GitHub Pages.
3. **Update the server.** Apply the 5-player migration (`npx supabase db push`) and redeploy the
   turn function (`npm run deploy -w @jones2/server`). Online games need this to use Life of
   Leisure, because the server runs the sim.
4. **Host link.** Create `C:\Users\Nautilus\Projects\Jones 2\host-link.txt` once (see
   `C:\Users\Nautilus\Projects\Jones 2\docs\SUPABASE.md`, section 5) so
   `C:\Users\Nautilus\Projects\Jones 2\host.bat` works.
5. **Test game.** Play a short game before the family does. Check Life of Leisure, 5 seats, and
   the weekly replay with 5 players.
6. **Keep-alive.** Fixed 2026-12-24 (four times a day). GitHub has turned the schedule off after
   60 quiet days, so it must be re-enabled once the server is back.

## Loose ends from last time

- The skateboard is barely faster than walking, and vehicle prices aren't tuned yet.
- The career goal is met by about week 11 in nearly every game.
- The weekly report can show raw IDs like "buy_fresh_food_4_weeks" and "own_pet".
- The new clerks (Wheels & Whiskers and Life of Leisure) have no voice lines.
- On the ring map, the destination halos are too wide and run together on the top row.
- Not yet tried on a real phone. Things to watch: iOS audio unlock, Safari's `:has` and
  `100dvh`.
- `art/sheets/ui-classic.png` was not regenerated after the fifth token colour was added.

## Next topic

AI opponents to play against: decided and built 2026-12-24 for games on one screen (STATUS.md,
"Computer opponents").
