# Team version: specification (v2, December 2026)

This is the contract for the team version of Comptage Djoudj. Read `AGENTS.md` first for the project's history,
settled decisions and rules. Everything below adds to it and does not replace any rule there.

Two builders work in parallel from this file:
- **Server, accounts, team views, combined export**: branch `team-accounts`.
- **Multi-species marking on one photo**: branch `team-multispecies` (Cursor agent).

Each reviews the other's branch before merging into `team-version`, then `main`.

---

## 0. Why this version exists (from the meeting with Wetlands International and the DPN, 24 December 2026)

What the team said, in their words or close to it:
1. They want more confidence in the tool's results before relying on it.
2. The demo went too fast. They want a slow, step by step walkthrough, including installation, in French.
3. **One photo usually holds several species** (2 to 5), flying and foraging. Djoudj has more than 60 waterbird
   species. The tool must let a ranger mark several species on the same photo.
4. Birds move; flocks float and drift. Overlapping photos of the same flock are a double-count risk. Fixed markers
   (trees) help; later, GPS on each photo (version 2 later: geocoordinates of the 7 sectors).
5. Djoudj is counted in **7 sectors** for sampling, some with more than 10,000 birds. Teams are set before census
   day; each sector knows who goes where; some sectors need a boat, some a vehicle, some both.
6. Each counting team has **three roles**: one person counts, one writes the numbers, one watches the habitat.
7. At the office, each sector's numbers are put together (averaged by species, judging visibility). A combined sheet
   by sector and for the whole park, with possible double counts flagged for a person to decide, is wanted.
8. They have photos from activity reports but no counts on them. They will try to count some, so we get photo,
   number and species together.
9. They will apply the tool gradually. Hand counts stay official during the transition.

What the owner asked for:
- Multi-species marking with **a different colour per species**.
- **Different views** for the Colonel, the Captains, Gabin (and the owner), and the rangers.
- **Everything protected by a passcode.** Managers assign initial codes and can reset passcodes.
- The public link stays **try only**: anyone can try the app, but only accounts can save to the team's server.
- Running cost stays **zero**. **No AI service** (Claude or other) inside the app, server or workflows.
- **No personal details** of the owner in public files.

---

## 1. Roles

| Role (code) | French label | Who | Sees | Can manage |
|---|---|---|---|---|
| `admin` | Administrateur | Gabin (Wetlands), the project owner | Everything: all sectors, all people, storage, audit log | Everyone, including other admins; sectors list |
| `colonel` | Colonel | The park conservator / commanding officer | All sectors, all people below him | Create, disable, reset passcode for captains and rangers |
| `captain` | Capitaine | Leader of one sector team | His sector only: his team's work, photos, sheet | Reset passcodes of rangers in his sector (no create) |
| `ranger` | Agent | DPN agent or eco-guard | His own work only | Change his own passcode |

Every role can change its own passcode. Nobody can manage someone at their own level or above, except admins.

## 2. Accounts and passcodes

- **Code**: the person's login, short and printable, e.g. `DJ-07`, `CAP-3`, `COL-1`, `ADM-01`. Uppercase letters,
  digits and dashes, 3 to 12 characters. Codes are not secret; passcodes are.
- **Passcode**: 6 to 12 digits (easy on a phone keypad, in the sun).
- A manager creating or resetting an account gets a **temporary passcode** (6 random digits) shown once. The
  person must choose their own passcode at first sign-in (`must_change = 1`).
- **Lockout**: 5 wrong passcodes in a row lock the code for 15 minutes.
- Passcodes are stored as PBKDF2-SHA-256 with a random 16-byte salt (iterations kept low enough for the free
  plan's 10 ms of CPU; the lockout does the heavy lifting against guessing).
- **Sessions**: sign-in returns a random token, stored on the phone. Valid 30 days (phones are offline for days).
  The server keeps only a SHA-256 of the token. Disabling a person ends all their sessions.
- **First admin**: one time only, `GET /setup-admin` creates `ADM-01` and shows its temporary passcode once.
- **Audit log**: every create, reset, disable, enable, sector change and sign-in failure lockout is recorded.

## 3. Try mode (no account)

- The app works fully offline without signing in: guided example, dotting, hand counts, IWC sheet on the phone.
- Nothing is sent. The Send screen says: saving to a team server needs an account; to use the tool for another
  site, open an issue on the project's GitHub page. (No personal email anywhere.)
- The server refuses every upload without a valid token.

## 4. Storage (free plan, no card)

- **Cloudflare D1** (database `comptage-db`, binding `DB`): accounts, sessions, sectors, results, audit.
  Free: 5 GB, 100,000 rows written per day, 5 million rows read per day.
- **Workers KV** (namespace `comptage-inbox`, binding `INBOX`): photo bytes only. Free: 1 GB, 1,000 writes per day,
  so one write per photo gives about 1,000 photos a day.
- Photo key: `photos/<day>/<sector>/<code>/session_<id>.jpg`. Old photos are pruned above 750 MB after the
  learning run has copied them; their dots and counts stay in D1 for good.

### D1 schema (`backend/cloudflare/schema.sql`)

```sql
users    (code PK, name, role, sector, pass_hash, salt, must_change, active, fail_count, locked_until,
          created_by, created_at, updated_at)
tokens   (token_hash PK, code, created_at, expires_at)
sectors  (id PK, name, site_code, notes, active, sort)
sessions (id PK, code, sector, day, at, received, species, counts, total, secs, mode, eye, complete, dots, meta,
          photo_key, photo_bytes, photo_pruned)
records  (id PK, code, sector, day, at, received, sp, count, quality, source, photo_id, eye, visit)
audit    (id INTEGER PK AUTOINCREMENT, at, actor, action, target, detail)
```

## 5. Server API (Cloudflare Worker, `backend/cloudflare/worker.js`)

All answers are JSON `{ok:true, ...}` or `{ok:false, error:"..."}`. The token travels in the `X-Token` header.

| Method and path | Who | Does |
|---|---|---|
| `GET /` | anyone | `{ok, service:"comptage-server", version:2}` |
| `GET /setup-admin` | once | creates `ADM-01`, returns its temporary passcode once |
| `POST /auth/login` `{code, passcode}` | anyone | token + user; lockout rules |
| `POST /auth/change` `{old, new}` | signed in | sets own passcode, clears `must_change` |
| `POST /auth/logout` | signed in | ends this token |
| `GET /me` | signed in | own account |
| `POST /photo?name=session_<id>&day=&sector=` (raw JPEG) | signed in, `must_change=0` | stores photo in KV |
| `POST /upload` (JSON session or record) | signed in, `must_change=0` | stores in D1 |
| `GET /sectors` | signed in | list |
| `POST /sectors` `{sectors:[...]}` | admin | replace list |
| `GET /people` | captain and up | people in scope |
| `POST /people/create` `{code,name,role,sector}` | colonel and up | temp passcode |
| `POST /people/reset` `{code}` | captain and up (scope) | temp passcode |
| `POST /people/active` `{code, active}` | colonel and up | disable or enable |
| `GET /team?from=&to=&sector=` | captain and up | per person: photos, birds dotted, minutes per photo, hand counts, last sent |
| `GET /data?from=&to=&sector=` | ranger (own) and up (scope) | sessions (without dots) + records, for sheets |
| `GET /dots?id=` | scope | one session's dots |
| `GET /img?id=` | scope | one session's photo (stream) |
| `GET /storage` | admin | KV bytes used, photos pruned |
| `GET /audit` | admin | last 500 audit lines |
| `POST /` `{action, key}` | read key | machine access for the learning run: `list`, `get`, `delete` (photos only), `export` |

Scope: rangers see their own rows; captains see rows whose `sector` is theirs; colonels and admins see all.

## 6. Data contract between the phone and the server (version 4)

**One dotting session = one photo, one or more species.** (Version 3 was one photo + one species.)

The photo's local record (IndexedDB `photos`, key = session id) and its upload `meta`:

```js
{
  w, h,                    // image size in px (after resizing)
  species: ["PELON","PHORU"],   // species marked on this photo, in the order they were first used
  colors:  {"PELON":"#ff4b2b","PHORU":"#2f80ed"},   // colour shown for each species (display only)
  pts: [[x, y, "PELON"], ...],  // one dot per bird; x,y in image px rounded to 0.1; third item = species code
  counts: {"PELON":412,"PHORU":38},   // per species: dots, or the grid estimate when squares are used
  labels, eye, zone, sample, at, site, date, sector, mode, labeller, complete, srcHash,
  origW, origH, secs, birdArea
}
```

- `records`: **one record per species** in the photo, all with the same `photoId`, `source:"photo"` (or `"block"`
  with QUALITY −2 when squares are used). These are what the IWC sheet uses.
- The server accepts version 3 uploads too (`species` as a single string).
- A session may hold at most 50,000 dots (D1 row limit). Above that the phone asks to split the photo.

### Multi-species marking (front end, branch `team-multispecies`)

- On the photo screen, a **species bar** shows the species in this photo as chips, each with its colour and live
  count. Tapping a chip makes it the active species; new dots take its colour. A "+ espèce" chip opens the existing
  species picker and adds a species to this photo.
- **Colours**: a fixed palette of 10 colours chosen to be told apart in bright sun and by colour-blind users,
  each also with a **shape or letter** in the chip so colour is never the only cue (e.g. 1, 2, 3 on the dot at high
  zoom). First species = the current coral `--dot`.
- Tapping a dot removes it **only if it belongs to the active species** (so a ranger never erases another
  species' dot by accident). Undo works across species.
- Grid squares (big flocks): the estimate is computed per species from the dots in squares.
- The check-and-save step lists every species with its count; one save writes one photo and one record per species.
- The "promise" tick covers all species marked: every bird of every listed species is dotted in the promised area.
- The guided example stays single species.
- Exports: `dots.csv` keeps one row per dot with its species; the IWC sheet gets one row per species.
- Keep everything else as is: magnifier, undo, keyboard shortcuts, tooltips, two-pane layout, three languages
  (add new strings to `fr`, `en` and `i18n/wo.json`; Wolof falls back to French).

## 7. Team views (front end, branch `team-accounts`)

- **Sign in** sheet: code + passcode, then "choose your passcode" if `must_change`.
- **Home** shows who is signed in and their role; a **Team** tile appears for captain and up.
- **Ranger**: "My work": photos and hand counts sent, waiting, last sent.
- **Captain**: his sector for a chosen day: one row per person (photos, birds dotted, minutes per photo, hand counts,
  last sent), tap to see their photos with dots; reset a ranger's passcode; download the sector sheet.
- **Colonel**: all sectors side by side, totals per species per sector; people management.
- **Admin**: all of the above, plus sectors list (names and IWC site codes), storage, audit log.
- **Combined IWC sheet**: one sheet for the chosen day(s): rows by sector and species, with a park total per
  species, built with the same IWC template writer the app already uses. A column-free check list (a second file,
  `verifier.csv`) flags **possible double counts**: same species, same sector, same day, from different people
  within 60 minutes. The sheet never adds flagged rows twice silently: the reviewer decides.

## 8. Tests that must pass before merging

- Existing: `test/ui_walk.py`, `test/desktop_shots.py`, `test/prune_test.py`, `iwc_check`, `clump_test`,
  `loupe_test`, `backend/test_ramp.py`, `backend/test_optimize.py`.
- New: `test/team_test.py` (server under `wrangler dev` with a local D1): admin setup, create colonel, colonel
  creates captain and rangers, captain cannot create, captain resets only his sector's rangers, lockout after 5
  failures, must-change flow, upload refused without token, ranger sees only own rows, captain only his sector,
  combined sheet totals and double-count flags.
- New: `test/multispecies_test.py`: three species on one photo, colours, remove only active species, per-species
  counts and grid estimates, one record per species, IWC rows.
