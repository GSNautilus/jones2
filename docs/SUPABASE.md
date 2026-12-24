# Supabase setup

The backend is one Supabase project (free plan: two active projects per account). Everything
that defines it is in the repo: `supabase/migrations/` (tables, access rules, the private bucket)
and `tools/host/` (scripts the host runs with the secret key). This page is the one-time setup.

## Keys: what is safe where

| Value | Where it comes from | Who may see it |
|---|---|---|
| Project URL `https://<ref>.supabase.co` | Project Settings → Data API | Anyone. It ships in the public site. |
| Publishable key `sb_publishable_...` | Project Settings → API Keys | Anyone. It ships in the public site; the access rules are what protect the data. |
| Secret key `sb_secret_...` | Project Settings → API Keys → Secret keys | Only you, only in a PowerShell window while running a host tool. Never in the repo, never in chat. |
| Database password | Set when creating the project | Only you. Keep it in a password manager. |

## 1. Create the project (dashboard)

1. <https://supabase.com/dashboard> → **New project**. Name `jones2`, a region near the family,
   generate a database password and save it.
2. **Authentication → Sign In / Providers → Allow anonymous sign-ins**: on. Players sign in
   anonymously; redeeming an invite link is what gives the session a seat.

## 2. Apply the migrations (PowerShell, repo root)

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2"
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
```

`login` opens the browser once. `link` and `db push` ask for the database password. `<ref>` is
the 20-letter id in the project URL. Re-run `db push` whenever a new migration lands.

## 3. Upload the original game's audio

Needs `assets/sierra/audio` on this machine (see `assets/README.md`).

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2"
$env:SUPABASE_URL="https://<ref>.supabase.co"
$env:SUPABASE_SECRET_KEY="sb_secret_..."
npm run upload-assets -w @jones2/host -- --dry-run
npm run upload-assets -w @jones2/host
$env:SUPABASE_SECRET_KEY=$null
```

The dry run reports what would go up (about 570 files, 19 MB, the first time). The script
refuses to upload into a public bucket. Re-running only sends new or resized files, plus the
JSON label files. `-- --prune` also deletes bucket files no longer on disk.

Check in the dashboard: **Storage → sierra** lists `audio/`, and the bucket is not marked Public.

## 4. Deploy the turn function

The `submit-turn` Edge Function takes each player's finished week, checks it, and resolves the
week when the last one lands. It needs the login and link from step 2, no keys.

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2"
npm run deploy -w @jones2/server
```

This rebuilds the bundle (`supabase/functions/_shared/server.js`, generated, not committed) and
uploads it; Supabase builds it on their side, so Docker is not needed. Re-run it whenever
`packages/server` or `packages/sim` changes, or the server runs old rules against new clients.
Check in the dashboard: **Edge Functions** lists `submit-turn`.

## 5. Host from the site (once: your host link)

Games are normally started from the site's new game screen. One console step makes your devices
host devices:

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2"
$env:SUPABASE_URL="https://adqanptxzjlxoiwhvvvk.supabase.co"; $env:SUPABASE_SECRET_KEY="sb_secret_..."
npm run host-link -w @jones2/host
$env:SUPABASE_SECRET_KEY=$null
```

It prints your host link (`…/jones2/#/hostkey/…`) and saves it to `host-link.txt` in the project
folder (git-ignored, never committed). **From then on, double-click `host.bat`**: it opens the saved
link, which signs the browser in as the host and opens the host panel. The link never expires and
works any number of times, in any browser, so a browser that forgot you (it clears its data on
close, a private window, a new device) is fixed by opening it again. To host from a phone, send
yourself the link from `host-link.txt`. Keep it private: whoever holds it can create games and see
every player link. Run the command again only to replace a link that leaked; that signs every
host device out until they open the new one.

On a host device, the new game screen has a **Where** choice. **Online** creates the game and
opens the **host panel** (`…/jones2/#/host`), which lists every online game and, per player:
**Send link** (the phone's share sheet, or copy on a computer), **Play as** (join that seat on
this device), **New link** (for a link that reached the wrong person), and whether this week is
handed in. It can also delete a game.

`host.bat` opens the published site, not the local dev server (`play.bat`): player links are
built from the page's address, so links made on `localhost` would not open on anyone else's
device.

## 5b. The same from the console

The commands below still work, for scripting or if the site is unavailable.

Needs the secret key in the window, as in step 3.

```powershell
cd "C:\Users\Nautilus\Projects\Jones 2"
$env:SUPABASE_URL="https://adqanptxzjlxoiwhvvvk.supabase.co"; $env:SUPABASE_SECRET_KEY="sb_secret_..."
npm run new-game -w @jones2/host -- --players "Ann,Bob,Cy"
$env:SUPABASE_SECRET_KEY=$null
```

It prints one link per player. Send each person their own link. **The link is their key to the
game**: it opens their seat on any of their devices, every time, for as long as the game lasts.
They keep it wherever it arrived (a text message is fine) and use it to get back in; a new phone
or a cleared browser just means opening the link again. Nobody needs an account or a password.

- `--map riverton` plays on the Jones 2 town instead of the original ring.
- `npm run list-games -w @jones2/host` shows every game, its week, and how many devices each
  player has opened their link on.
- `npm run reissue-seat -w @jones2/host -- --game <id> --player Ann` is only for a link that
  reached the wrong person: it makes a new link, the old one stops working, and every device the
  old one opened is signed out of that seat. The week in progress is kept.

How a week goes: everyone plays their week whenever they like; ending the week hands it in. When
the last player hands in, the week resolves and everyone sees the recap the next time they open
the game. Nobody sees what the others did until then.

## Free plan notes

- A project with low activity over a week is **paused**; Supabase's docs ask for a few database
  requests a day. Restore it from the dashboard (**Resume**), up to a year after the pause. The
  scheduled keep-alive (`.github/workflows/keepalive.yml`) pings four times a day. GitHub turns
  it off after 60 days without a commit: re-enable it from the repo's Actions tab.
- Limits that matter: 1 GB storage (we use ~20 MB), 5 GB egress a month (each device downloads the
  audio once, then keeps it in the browser), 500 MB database.

## Who can do what (enforced in the database, tested in `tools/host/test/schema.test.ts`)

- Signed out: nothing.
- Signed in anonymously without a seat: nothing either, including the audio bucket.
- Holding a seat (after redeeming its invite link): read that game, its seat names, its week
  snapshots and the audio; write only their own turn for the open week, until it is submitted;
  see rivals' turns only once the week has resolved.
- A player's link is their key: every device that opens it joins their seat (table
  `seat_devices`). Anyone holding the link can play as that player and hear the audio, so it is
  as private as a shared family password. Re-issuing the seat retires the link and signs all of
  its devices out.
- Games, seats, snapshots and submissions are written only with the secret key (host tools and
  the Edge Function), never from the public site. Any seat unlocks the audio, so the public site
  must never be able to mint one.
