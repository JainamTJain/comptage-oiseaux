# AGENTS.md: full context for anyone (human or AI) changing this code

Read this before changing anything. It explains why the project exists, who it is for, what was tried, what was decided and why, how the code is laid out, and the rules that must not be broken.

---

## 1. The project in one paragraph

**Comptage Djoudj** is an offline phone web app (a PWA) for the yearly waterbird census at Djoudj National Bird Park, Senegal (a Ramsar and UNESCO site). Rangers (DPN agents and eco-guards) photograph each flock in the field. Back at base they dot every bird on the phone, and the app writes the official **IWC "Count results data Form"** (Wetlands International, January 2026 version) column for column. During the first season every dotted photo is also training data. When there is signal, phones send it to the project's free Cloudflare inbox (a Worker and a Workers KV namespace). Every Monday and Thursday a GitHub Actions workflow downloads it, checks its quality and, once there is enough, trains a bird detector. No one's personal computer, and no personal Google account, is involved after the one-time setup. Running cost is zero: every service is on a free plan with no card, so a request over a limit is refused, never billed.

## 2. How it started, and who it is for

- **Origin.** Jainam Jain, a USC student, was in Senegal in December 2026 and offered Wetlands International Afrique a free tool for the census. The email thread started 30 November 2026 with Gabin Agblonon (Programme Manager, Wetlands International Afrique), with DPN staff in copy.
- **What was promised in those emails:**
  - an offline phone tool that counts a flock from a photo;
  - counters can add or remove birds;
  - the export matches their sheet "column for column" and "drops straight into the form";
  - free, and theirs to keep;
  - a working version for the team to try on a few photos;
  - changes from their feedback before the census.
- **Key dates:** demo meeting at the DPN office on 23 December 2026; field visit to Djoudj on 27 December; census on 15 January 2027; monthly counts follow.
- **How Djoudj counts today.** By eye, from boats, vehicles and on foot, in sector teams (a lead, observers, recorders) with binoculars and a telescope. A drone was trialled in 2021 but is not routine. Hand counts are the official numbers and must stay so until the gates below say otherwise.
- **Users.**
  - Field rangers, often new to the app, working in sun, on boats, with poor or no signal. French is the main language; English is a switch.
  - The project lead (Wetlands International or DPN), who uploads the IWC sheet to iwc.wetlands.org.

## 3. Objective and what "done" means

1. Every count ends in a correct IWC sheet that their own upload process accepts unchanged.
2. The tool works with no signal, on mid-range Android phones, for a ranger who has never seen it.
3. During the first season, rangers' dots build a clean, complete, labelled dataset of Djoudj flocks.
4. A detector trained on those dots earns the right to suggest dots, through measured gates, not assumptions.
5. Nothing depends on Jainam's laptop. The project's accounts own the code, the data and the app address.

## 4. How we got here: the iterations

Each step was driven by a test result, not by taste. Keep this history in mind before reversing a decision.

| # | What we built or tested | What we found | What changed |
|---|---|---|---|
| 1 | Read their IWC form (5 tabs; Counts has 18 columns A to R; no dropdowns) | Their Help tab warns that extra columns are ignored without warning and columns must not be moved | The export writes **into their own template**, Counts sheet only, other tabs untouched |
| 2 | Brightness counter (`detect`): top-hat filter, threshold, blobs, one dot per bird | Synthetic flock of 400: 86% of birds found, 96% of dots correct | Kept as the "assist" engine |
| 3 | Tested on real expert-labelled drone photos (BirdDetector open data: penguins, albatrosses, seabirds) | On textured ground, 82% to 99% of dots were wrong. On a pelican colony it split each bird into about 10 dots | Added learning from taps |
| 4 | Three learners: logistic regression, extra-trees forest, nearest neighbour | LR mis-calibrated (it believed half of all spots were birds); the forest memorised the 3 taps; nearest neighbour worked | `learnCount` uses nearest neighbour against tapped birds versus removed dots |
| 5 | Sampling on 25,259 real bird positions (32 frames) | One block covering 10% missed by a median of 73%; 64 squares covering 15% missed by 9% to 14% | Échantillon became a CountEm-style systematic grid |
| 6 | **Core assumption test:** do dots from one photo help the learner on another? | No: 1% to 2% of dots correct on the other photo. Even with one half of a photo fully dotted, the other half got only 40% to 41% correct. On birds 7 to 8 px wide the spot finder reached only 20% to 28% of birds | **Decision: for the first season counters dot every bird themselves; a real detector learns from those dots in the cloud.** The phone learner is only a per-photo correction aid |
| 7 | Labelling mode | Partial dots poison training; pre-placed dots cause anchoring; correcting took more taps than dotting for flocks under 50 (28 vs 16, 38 vs 33) | Learning period on by default: no tool dots, a "promise" tick, full resolution, timed taps, bird-size box |
| 8 | Back office (`ramp.py`) rehearsed on made-up data with planted errors | It recovered each dotter's miss rate (2.1%, 5.4%, 9.8% for planted 3%, 6%, 10%) and the model's recall (86% for planted 88%). It caught two merge bugs (two dotters collapsed into one; re-merging doubled dots) | Fixed; session id = hash(photo bytes + labeller + record name) |
| 9 | Interface critique of v1 | Nine equally weighted controls under the photo, jargon ("Échantillon", "QUALITY −1"), the required site hidden in a corner chip, pop-ups covering the save button | **Redesign:** home menu, first-run pages, guided example, one step at a time, help on every screen |
| 10 | Scripted walkthrough of a new ranger | Photo drawing went out of sync when the step card changed height; taps near a dot at low zoom erased neighbours | `ResizeObserver` and `fit()`; auto-zoom when dotting starts |
| 11 | Touching birds (a dot landed between two pelicans) | The finger hides the bird; the remove area (one bird radius) reached the neighbour; no rule for where to dot | Press-and-hold magnifier; remove only within half a bird (never more than one); **one dot per bird, on the head**. Heads at risk fell from 6 of 31 to 2 of 31; 9 of 9 taps landed at auto zoom |
| 12 | Self-running back end | The requirement: nothing on a personal computer | Phone send queue, then a Google Apps Script inbox and Drive, then a weekly GitHub Actions run, then `status.json` shown in the app |
| 13 | Owner's review of the inbox | A Drive script runs under one person's Google account and can read that whole Drive; handing over means handing over an account | **Cloudflare Worker + Workers KV** on a project account: free with hard limits, no card, members can be invited. Photos sent as raw bytes (the free plan allows 10 ms of CPU per request, too little to decode base64), dots as JSON. Above 750 MB the learning run prunes the oldest photos it holds a copy of; dots are never pruned. Tested with the real Worker under `wrangler dev` |
| 14 | Owner's design review (first) | Default-looking type and colours, icon-only tools, a phone column stretched on laptops, a drawn example flock | New design system (Fraunces, Atkinson Hyperlegible Next, JetBrains Mono; lagoon ink, coral, sun), labelled photo tools with tooltips, a two-pane layout from 900 px with keyboard shortcuts, a real pelican photo with 36 hand-placed positions as the guided example, missed birds ringed at the end, and Wolof as a third language |
| 15 | Owner's design review (second): "looks default" | Serif headlines, monospace capitals and identical shadowed cards read as a template; on a phone the banner photo pushed the work below the fold | Design system v3: Atkinson + condensed Archivo, silt and lagoon palette, grouped rows, masthead instead of a banner on phones, underline tabs, ruled tables |
| 16 | Owner's review: "Count by hand is done in a notebook" | A +1 clicker duplicated the notebook and invited double counts (notebook and app) | The clicker became "Reporter le carnet": type the notebook number of a flock with no usable photo |
| 18 | Owner's notes after the Djoudj visit (27 Dec): captains must add eco guards themselves and judge each photo; "Pointer une photo" opened the example; side views from boats at 15:30 in hard sun made species hard to tell apart; drones may be used | A captain could only reset passcodes; nothing told a manager which photos to look at; the picker fix had missed PR 16; light and view were unknown to the app | Captains create, reset and disable rangers of their own sector (logged, `created_by` shown). **Captain validation:** *À valider* tab, photos with warnings first (notebook gap, dotting faster than tapping allows, no counted area), Valider / Renvoyer à l'agent (reason and note) / Refuser; the ranger reopens a returned photo with its dots (`reopenPhoto`) and saves it under the same id; refused photos leave the sheets, with a "Validées seulement" option. The phone reads EXIF/XMP offline (`readExif`, `photoContext`): time, GPS, camera direction, drone and gimbal pitch; sun height and bearing (`sunPosition`) give a light verdict (good, hard above 35°, against the light within 60° of the sun, low); drone photos looking down skip the far size box |
| 21 | Owner's notes (31 Dec): pixelation when zooming on dense colonies; poor cameras; the teams' current counter uses a thin plus sign; drones for breeding colonies; how to photograph a wide group with overlapping frames on fixed landmarks, and landmarks can be wrong | The working image was capped at 4,096 px (a 48 MP drone photo lost half its linear detail) and always smoothed; nothing checked digital zoom, shutter, drone height or overlap | Full-resolution layer (`HR`, original decoded once up to the memory budget, drawn over the visible area); sharp pixels from 3× up; display adjustments on screen only (`ENH`, Auto stretch of the visible part); marks: dot, thin cross, ring, size; hold to hide marks; work grid (`V.cells`); 100% zoom. EXIF: 35 mm focal, digital zoom, shutter, pixel size; drone ground pixel size (`gsd`); aerial light verdict `longshadow` under 30° (the guide's drone hours use the same 30°). **Series:** "Photo suivante de la même série", shared part placed from pixels (`seriesShift`, phase correlation when `EST` is present) and compass (`2·atan(36/2f35)`), fused, with a check strip and a warning on disagreement. In-app guide "Bien photographier" with today's best hours from the sun's path. Rationale and sources: `docs/capture-protocol.md` |
| 22 | Owner's notes (1 Jan): captains must set which sector and line of sight each eco guard follows, with no overlap; breeding grounds are the least accurate; photograph around a group so no bird hides; no shadows; birds hidden in trees; a gradual move; "the UI is shabby" | Nothing knew where anyone counted; double counts were judged on time alone; walking around a group double-counts; tree roosts are invisible by day; the home screen doubled as a menu | **Sectors and lines of sight** (`src/geo.js`, `src/sectors.js`, D1 `lines`, `sectors.geo`, `users.line`): the park map from OpenStreetMap, sector areas drawn by the colonel, lines drawn and assigned by captains, live overlap (ha), water left uncovered (hatched), lines leaving their sector; each photo checked against its author's line; possible double counts grouped by place as well as time. **Second view** of a group (`v.grp`, `mergeViews`: the larger view, never the sum); "où sont les oiseaux" (`v.where`); roost arrivals in the notebook screen (QUALITY −1). Guide sections on lines, trees, shadows and the move; the colonel's per-sector transition panel (gate C). **Design system v4**: tab bar on phones, dark rail on laptops, the live map as the home's signature. The Worker adds missing columns itself (`ensureSchema`). Rationale and sources: `docs/field-methods.md` |
| 23 | Owner's ask (1 Jan): "Dot a photo must also give the visual CNN/DNN count, not just ask me to dot" | A generic pretrained neural detector (COCO-SSD) found 1 of 36 and 0 of 54 birds on the two example photos; the old brightness counter scattered 346 and 5,304 dots | **Automatic count** (`autoBirds`, `autoCompare` in engine.js): learns from the person's first birds (rings of colour, nearest example against background), 29 found for 36 pelicans (83 % real), 52 for 54 birds (88 %), under 0.2 s. Shown only after "J'ai fini" (learning period kept clean; `self0` saved), birds only the tool found as pink rings to check, then Chapman's two-observer estimate with a 95 % interval (truth inside on both photos). Assist mode: 5 dots, then the tool adds the rest. Saved as `meta.auto`, shown to the captain. See `docs/auto-count.md` |
| 24 | Owner's ask (1 Jan, night): more rigour in AI engineering and quant; drawing lines and zones must work from an office | Checking 300 rings is not realistic; a detector count needs an honest margin; splitting water by hand invites overlap | **Stratified ring sampling** (`sampleRings`, `ringEstimate`, `chapmanPlug`): 30 rings by confidence stratum, Neyman allocation, finite-population variance, delta method into Chapman; 600 simulated flocks: 2.5 % mean error, 97 % coverage. **Conformal prediction** (`conformalFit`, `conformalInterval`, Mondrian by flock size) in both estimator libraries and in `ramp.py evaluate`; simulated: 90.9 % and 91.5 % coverage per band where one shared margin gave 80.8 % on dense flocks. **`GEO.partition`**: balanced k-means (power diagram) split of a sector's water, 2.2 % load spread, no overlap. See `docs/concepts-explained.md` |
| 17 | Owner's ask: suggest species automatically; photos at Djoudj are side views from boats, not aerial | On mixed photos of real birds (test/species_bench), a per-photo species rule left 5% of suggestions wrong from above but 36% on side views with one bird size; sizing birds by their height (a near and a far size box) brought it to 11%, and to 1.8% above a 0.3 confidence margin | `suggestSpecies` in engine.js; a far size box; a tap on another species' dot renames it; "Trier les espèces" with sure (solid ring, one tap) and to-check (dashed) suggestions; `species_from` provenance; a cloud species model with its own gate (`backend/train_species.py`) |
| 19 | Guided examples and first-run help after the team version | A new ranger still met only the pelican example; captains and the colonel had no walk-through of À valider, the sheets, or accounts | A chooser offers the pelican example (unchanged) and a second example on an EverWatch drone crop with three species: count first, name three birds of each, sort, then an end card with found, missed, extra and wrong-species rings. After the first successful sign-in, a role tour ("Visite guidée") walks the real screens on canned demo data with no server call; Help and the account card can play it again |
| 20 | Statistics layer: dots to a count with an interval, no screen yet | Simulated flocks with known truth: Chapman 95% interval covered 93.3%; grid, species mix, log combination, boat–drone ratio and photo-union 90% intervals covered 89% to 92%. JavaScript and Python agreed on shared fixtures | `src/estimate.js` and `backend/estimate.py`: match dots, Chapman, overlap union, species mix, grid, combine logs, boat–drone ratio, heading overlap, phase correlation. Inlined after `engine.js`. See `docs/statistics.md` |

## 4b. The team version (December 2026)

Gabin's meeting on 26 December 2026 asked for: more confidence in results, several species per photo (2 to 5 typical, more than 60 species in the park), seven sectors with teams per sector, a different view for the colonel, captains and Wetlands, passcodes managed by the hierarchy, and a gradual move from hand counts. The full spec is [`docs/team-version-spec.md`](docs/team-version-spec.md). What was built:

- **Accounts in Cloudflare D1** (`comptage-db`, binding `DB`; schema `backend/cloudflare/schema.sql`). Four roles: `admin` (Gabin, Jainam), `colonel` (whole park), `captain` (one sector), `ranger` (own work). Codes are managed down the chain: admin creates anyone; colonel creates, resets, disables and moves captains and rangers; a captain creates, resets and disables rangers (agents and eco guards) of his own sector only, and a captain's new account always joins his sector; he cannot move people.
- **Passcodes:** PBKDF2-SHA256, 10,000 iterations, 16-byte salt; a temporary 6-digit passcode (no modulo bias) with `must_change`; 5 wrong tries lock the code for 15 minutes; 30-day tokens stored as SHA-256 and sent as `X-Token`. A passcode change or reset ends the person's other sessions. `GET /setup-admin` creates `ADM-01` once.
- **Try mode:** without a token nothing is accepted; the public app works fully on the phone and sends nothing.
- **Writes stay in the writer's sector:** rangers and captains always write into their own sector whatever the phone sends (`writeSector`); colonels and admins may name any active sector. An id already owned by another code returns 409; the phone keeps that item and moves on.
- **Several species per photo** (Cursor, PR #4): species bar, Okabe-Ito colours plus a number mark, erase only the active species, one record per species with the same `photoId`, `DOT_MAX` 50,000, at most 10 species.
- **Team views** (`src/team.js`): ranger *Mon travail*; captain and colonel *Équipe*, *Résultats*, *Personnes*; admin adds *Secteurs*, *Journal* and *Utilisation*. Possible double counts (same sector, species, day, different people, within 60 minutes of the group's first entry) are reviewed once and stored in D1 (`records.excluded`), so every manager sees the same sheets. IWC sheets by sector (site = park site + sector name, code = sector site code, new site when it has none) or for the park.
- **Captain validation** (`POST /review`, columns `sessions.review`, `review_by`, `review_at`, `review_reason`, `review_note`): `ok`, `no` (left out of the sheets), `back` (returned with a reason or note), or `""` to undo. Captains judge their sector; colonel and admins judge any; nobody judges their own photo (a captain's go to the colonel). A resend of a returned photo, or a resend with changed counts, puts it back to waiting; a resend with the same counts keeps the decision. `/data` carries the review on sessions and on each record (joined from its photo). Reasons: `missed`, `species`, `blurry`, `double`, `other`.
- **Deleting on the phone** after sending sends `{kind: "delete", id}`; the server excludes the record (author only, logged).
- **A resend without dots** (photo unreadable on the phone) never erases dots already stored; the phone keeps the item and retries the photo up to 10 times.
- **Cross-check:** Cursor reviewed the server and UI twice (5 must-fix, then 1 more); all fixed with tests.
- **Sectors on the map and lines of sight (January 2027):** `GET /sectors` returns each sector's `geo`; `POST /sectors/geo {id, area}` (colonel, admin); `GET /lines` returns every active line, the assignments in the caller's scope, and `versions` (each sector's `lines_ver`); `POST /lines {sector, lines, version}` replaces a sector's lines (a captain always writes his own sector; ids are unique across sectors, 409 otherwise). If `version` is sent and no longer matches, the Worker answers 409 with the current lines so two managers can keep theirs or take the server's. Each save writes the previous lines to `lines_history` (who, when, version) and bumps `lines_ver`. `GET /lines/history?sector=` lists those versions; `POST /lines/restore {id, sector, version}` puts one back. `POST /assign {code, line}` (captain: rangers of his sector or himself; colonel, admin: anyone; the line must be in the person's sector). Moving or disabling a person clears `users.line`. `/auth/login` and `/me` return the person's `line`; `/data` sessions carry `photo` (position, direction, lens) and `line`. See `docs/field-methods.md`.
- **Map editor (January 2027):** drawing a line, post, zone or sector area scrolls the map into view and shows a banner, "Touchez la carte pour poser les points", with Cancel, Remove the last point and Done. Precise mode puts a crosshair in the centre and a "Poser ici" button. "Ajouter ma position" is for the field only and says when location is refused, missing, worse than 50 m, or more than 20 km from the park. Location is requested only from that button or "Où suis-je ?". Vertices can be dragged; a tap on a vertex then "Supprimer ce point" removes it; a handle in the middle of a side inserts a point; undo and redo cover every edit; deleting a line shows "Ligne supprimée" with Annuler for 8 seconds. A single tap never both pans and adds a point. Coordinates can be pasted; GPX, KML and GeoJSON can be imported and previewed; the sector can be exported as GeoJSON or KML. "Partager l'eau du secteur entre…" calls `GEO.partition`. Unsent edits stay in `localStorage` as `flock.linesDraft.<sector>` and are sent when the signal returns.
- **Usage analytics (January 2027):** signed-in phones keep `flock.ulog` and flush it with the send queue. Table `usage` (id, code, sector, at, kind, screen, data, version, phone), index on `(code, at)`. `POST /usage {events}` for any signed-in account, written only under the caller's code, at most 200 events. `GET /usage/summary?from&to` and `GET /usage/person?code&from&to` for administrators only. Usage older than 120 days is pruned on write. Try mode, the demo tour and the guided example chain write nothing. The Worker adds the table in `ensureSchema`.
- **Activity feed and sheet hand-off (January 2027):** table `events` (id, at, sector, code_from, code_to, kind, ref, data), written in the same D1 batch as the action. `GET /events?since=&limit=100` is scoped: a ranger sees events addressed to him and decisions on his photos; a captain sees his sector; colonel and admin see the park. The phone groups consecutive photos from the same person within 30 minutes. Table `submissions` (id, kind jan|month, period, from_day, to_day, by, at, totals JSON, rows, notes, sheet_sha256). `POST /submissions` (colonel, admin) and `GET /submissions` (captain and above). During Learning and Comparison the notebook stays official (`docs/field-methods.md` section 5): the colonel chooses Carnet or Points per sector; with Carnet, photo rows use `eye` when it was entered.
- **Field manual (French):** "Comptage Djoudj : guide de terrain et d'intégration", kept by the project leads, covering installation, accounts, each role's view, a census day minute by minute, error checks, cross-checking against hand counts, and the four-phase adoption plan with gates.

## 5. Decisions that are settled (change only with new evidence)

1. **Learning period on by default.** No tool dots shown; the ranger dots every bird. Reason: anchoring, plus complete labels (iteration 6 and 7).
2. **Every saved labelling photo promises a fully dotted area:** the whole photo, the outline, or the grid squares. That area is saved as `complete.rects` and exported as `regions_complete.csv`. Training and scoring use only those areas.
3. **Dot rule:** one dot per bird, on the head; the middle of the body if the head is hidden; one dot per visible head in a mass.
4. **Eye count:** kept, as the number written in the field notebook before dotting. Never ask rangers to re-count after dotting, or it stops being independent. It links decades of eye counts to photo counts through a fitted conversion (`ramp.py reconcile`).
5. **Photograph in the boat, dot at base in the afternoon.** Census mornings are time-critical.
6. **Who dots:** DPN agents and eco-guards for now.
7. **One photo in ten dotted by two people.** It gives the reference (the union of both) and the person-to-person gap the model must match.
8. **Big flocks:** 64 squares covering 15% of the outline (10% or 20% in settings); estimate = dots in squares ÷ share covered; QUALITY −2.
9. **Species:** count first, name second. The species comes from the field, with IWC group codes when unsure. The model learns one class, "bird", first; a species class needs about 200 clean examples and two-person agreement.
10. **Fair test:**
    - split by site and day, never by photo;
    - the split is frozen in `backend/state/splits.json`;
    - score only inside promised areas;
    - the bar is the two-person gap;
    - champion and challenger: a new model replaces the old only if it does better on the same test.
11. **Gates (`ramp.py RULES`):**
    - **Data gate:** 1,000 dots, 30 photos, 5 site-days, 3 sites, and 10% of photos double-dotted.
    - **Model gate:** median count error no larger than the two-person gap, and bias within ±5%.
    - **Stop rule:** more than half the photos show birds under 10 px wide.
12. **Improvement is supervised retraining in rounds**, not reinforcement learning. Each Monday with 500 or more new dots: fine-tune from the champion on all data so far, choose the score cut-off on validation, score on the frozen test, keep the better model.
13. **Two decisions stay human:** switching off the learning period, and putting the model into the app. Both change official census numbers.

## 6. Architecture

```
phone (offline PWA)                  Cloudflare (project account, free)     GitHub (project account, free)
photo -> dots -> save  --signal-->  POST /photo (raw JPEG)  -> KV          <-- Mon + Thu 03:17 UTC: learn.yml
queue waits offline                 POST / (dots JSON)      -> KV          fetch -> prune -> merge -> agree -> split
Send screen shows progress <---------------- status.json on GitHub Pages <-- gate -> (train -> score -> promote)
```

### Repository layout

| Path | Role | Edit? |
|---|---|---|
| `src/app.html` | Screens, words (FR and EN inline, WO from `i18n/wo.json`), touch handling, guided flow, tutorial, send queue, files, settings | Yes |
| `src/style.css` | The design system and both layouts (phone; two panes from 900 px) | Yes |
| `src/assets/` | `tutorial.jpg` + `tutorial.json` (36 hand-placed pelican positions, bird radius), `tutorial2.jpg` + `tutorial2.json` (EverWatch drone crop, three species, box centres), `make_tutorial2.py` (rebuilds the second example with HTTP range requests), `hero.jpg`, and `make_assets.py` that made the pelican files from DeepForest's MIT-licensed AWPE photo | Rarely |
| `src/team.js` | Accounts, sign-in, team views, and the role tours (demo data, coach marks) | Yes |
| `i18n/` | `fr.json`, `en.json` (exports), `wo.json` (Wolof, inlined at build), `wo_notes.md` (sources, doubtful terms for a native speaker) | Yes |
| `src/engine.js` | Counting maths (`detect`, `morph`, `candidates`, `features`, `learnCount`, `mergeFragments`, `kmeans`, `clampRect`), example photo (`makeDemo`), IWC writer (`HEAD`, `countRows`, `siteRows`, `buildXlsx`) | Rarely; covered by tests |
| `src/geo.js` | Sectors and lines of sight: projection, strips (path with side and reach, or fixed post with a fan), overlaps in hectares, water coverage against the park map, lines leaving their sector, photo wedges from position, compass and lens, photo checks, `partition` (balanced split of a sector's water), `selfCross`, `hull`, `inPark`. Pure, runs under node (`test/geo_test.js`) | Yes |
| `src/sectors.js` | The map view (SVG, offline; optional satellite background `SAT`: Sentinel-2 cloudless 2016 by EOX, CC BY 4.0, kept for the field with one button), zones (`side: "area"`, a polygon a captain draws for an eco guard), the home card "Mon poste", the Carte screen, the captain's line editor (draw from the map, precise crosshair, vertex edits, paste, GPX/KML/GeoJSON, water split, drafts, versions), live checks, sector areas, photos of the day on the map, and the hooks used by team.js (photo flags, mini map, same ground) | Yes |
| `src/assets/djoudj_map.json` | Park boundary, lakes, wetlands and channels from OpenStreetMap (ODbL; keep the attribution), simplified to about 30 m; inlined at build as `{{DJMAP}}` | Rarely |
| `docs/census-workflow.md` | The census from start to end: who does what before, on and after the day, which screen, what stays human | Yes |
| `docs/concepts-explained.md` | Every method in plain words, with the code and the measured results (few-shot counting, Chapman, stratified ring sampling, conformal prediction, balanced partition, Hungarian matching, splits and gates, optimisation, phase correlation) | Yes |
| `docs/auto-count.md` | The automatic count: method, measurements, what neural detectors did, limits | Yes |
| `docs/field-methods.md` | Why and how: sectors, lines, photo checks, second views, trees, shadows, the gradual move, with sources | Yes |
| `src/estimate.js` | Dots to counts with uncertainty (`EST.matchDots`, `chapman`, `unionCount`, `speciesMix`, `gridEstimate`, `combineLog`, `ratioEstimate`, `hfovFromExif`, `overlapFromHeadings`, `phaseShift`, `fuseOverlap`). Same numbers as `backend/estimate.py`. See `docs/statistics.md` | Yes; no screen uses it yet |
| `src/iwc_form.xlsx` | Wetlands International's own template, January 2026 version | Only when they publish a new one |
| `species.json` | 987 species from the form's "Codes & Species" tab; rebuild with `extract_species.py` | Generated |
| `config.json` | `upload_url` (the inbox address, `https://comptage-inbox.comptage-djoudj.workers.dev`); baked in at build. No sending key: the app is public, so the inbox validates shape and size instead | Yes |
| `build.py` | Inlines the stylesheet, fonts, banner and tutorial photos, JSZip, template, species, Wolof words, engine, estimate.js and config into `dist/index.html`; writes `sw.js` with a new cache name each build, `manifest.json`, icons, and `status.json` if missing | Yes |
| `dist/` | The built app that GitHub Pages serves | **Never by hand**, except `status.json`, which the pipeline writes |
| `backend/ramp.py` | Back office: `merge`, `agree`, `split`, `evaluate`, `reconcile`, `gate`, `status` | Yes |
| `backend/fetch_inbox.py` | Downloads every upload through the inbox (`{action: list}`, then `{action: get}` which streams raw bytes, with the `INBOX_READ_KEY` secret), prunes old photos above `PRUNE_AT_MB` (750) down to `PRUNE_TO_MB` (600), writes `backend/state/pruned.json` and `storage.json`, and rebuilds the phone's export format | Yes |
| `backend/train_detector.py` | DeepForest fine-tuning: crops of promised areas, dot to box by bird size, cut-off tuned on validation, test predictions, ONNX export attempt | Yes (**not yet run**) |
| `backend/cloudflare/worker.js` | The team server: accounts, uploads, validation, lines (`GET /lines` with versions, `POST /lines` with 409, `GET /lines/history`, `POST /lines/restore`), `GET /events`, `GET/POST /submissions`, `POST /usage`, `GET /usage/summary`, `GET /usage/person`. `ensureSchema` adds missing tables and columns, including `sectors.lines_ver` and `lines_history`, when the file is pasted in the dashboard. `POST /photo` stores a JPEG; machine access uses the read key. `wrangler.toml` is for local tests only | Yes |
| `backend/optimize.py` | Sample share by flock size, the double-dotting plan, the detector cut-off (see `docs/optimization.md`) | Yes |
| `backend/estimate.py` | The same statistics functions as `src/estimate.js`, for the weekly pipeline | Yes |
| `docs/statistics.md` | What each estimator answers, the formula, a worked example, and the tested coverage | Yes |
| `backend/state/` | What the pipeline must remember: `splits.json`, `champion.json`, `champion_report.json`, `gate.txt`. Keep the folder in git (add an empty `.gitkeep`) | Pipeline writes |
| `.github/workflows/learn.yml` | The weekly run | Yes |
| `.github/workflows/pages.yml` | Publishes `dist/` | Yes |
| `test/` | Browser tests (Playwright); see section 10 | Yes |
| `backend/test_ramp.py` | Rehearsal of the back office on made-up data with planted errors | Yes |
| `backend/test_estimate.py` | Statistics layer: exact cases, interval coverage, agreement with `ramp.py` and with the JavaScript fixtures | Yes |
| `test/estimate_test.js` | The same statistics checks under node | Yes |
| `test/fixtures/estimate.json` | Shared inputs and expected numbers for the JavaScript and Python statistics tests | Yes |

## 7. The app in detail (`src/app.html`)

### Screens and navigation

- `go(name)` shows one `<section class="screen" id="s-NAME">`: `home`, `photo`, `guide`, `tally`, `list`, `send`, `settings`, plus `team` (team.js) and `map` (sectors.js). Home and the team screen show a **Nouveautés** card when signed in. Colonel and admin **Résultats** has **Transmettre la fiche**. Administrators have a **Utilisation** tab: cards, findings, people, funnel, errors, help. The tab bar (`#tabbar`, first child of `.app`; `#teamTile` is its team button) shows on `TAB_SCREENS` and hides while working (`body.tabs-off`); on laptops it is the left rail. Rail-only buttons use `data-nav`, so `[data-go=…]` always finds a visible button first. Each push adds a history entry, so the phone's back button works. `[data-go]`, `[data-back]`, `[data-help]` and `[data-close]` are handled by one document click listener.
- Sheets (bottom panels): `#spSheet` (species), `#visitSheet` (today's count), `#editSheet` (edit a record), `#toolsSheet` (photo tools), `#viewSheetP` (display: image adjustment, marks, sharp pixels, work grid, 100% zoom), `#helpSheet`. Use `openSheet(sel)` and `closeSheets()`.
- First run: `#intro` overlay, four pages (`renderIntro`, `IP` index). It asks for the ranger's name, then offers the guided example chooser (`openTutChooser`). Several species is first and recommended; Pelicans stays the short option. It shows again from Settings.

### The guided photo flow

- State: `V` holds the photo, its pixels, `pts` (dots `[x, y, speciesCode]`), `labels` (taps, `{x, y, c, pos, t}`), `zone`, `sample`, `birdArea`, `sizeBox`, zoom (`s`, `tx`, `ty`, `userZoom`), `undo`, `photoId`, `t0`, `srcHash`, `origW` and `origH`. `F` holds the flow: `step`, `many`, `promise`, `tut`, `savedN`.
- Steps: `STEPS()` returns species, size, extent, (zone if more than 300 birds), dot, check, then "saved". `setStep(s)` sets `V.mode` (`size`, `zone`, `edit`, `view`), runs `autoCount()` (assist mode only) and `zoomToBirds()` when dotting starts, then `renderStep()` draws the step card.
- Touch:
  - one finger taps or drags (pan, or draw a rectangle in size or zone mode);
  - two fingers pinch-zoom;
  - **holding still for 250 ms in edit mode opens the magnifier** (`showLoupe`); moving then aims instead of panning, and lifting places the dot at the crosshair.
- `tapAt`:
  - removes a dot only if the tap is within `min(14 screen px, birdR, max(0.5 × birdR, 6 screen px))`;
  - otherwise adds a dot, plus a positive label with its time `t`;
  - removing a tool-placed dot records a negative label.
- `dotRadius()` is about a fifth of a bird (0.22 of its radius), between 3 and 5 screen px, times the Affichage size. The species number shows beside the dot (never inside) only when the photo has two or more species and a bird is at least 12 screen px in radius (January 2027: larger dots hid small birds' heads, and every dot of a one-species photo read "1"). `zoomToBirds()` targets about 36 screen px per bird, centred on the outline or the boxed bird.
- `savePhoto()` checks, in order:
  1. a site is chosen;
  2. a name is set (learning period);
  3. the promise is ticked (learning period).

  It then writes:
  - one record with `addRecord`, using QUALITY −2 and source `block` when the grid is used, otherwise QUALITY 0 and source `photo`;
  - the photo session in IndexedDB (see section 8).

  It adds the session id to `QUEUE` and calls `sendQueue()`.
- `loadImage` keeps up to 4,096 px in the learning period and 1,600 px otherwise.
- Guided example: the chooser offers several species first (`TUT2`, recommended) and pelicans (`TUT`, 956 x 760 px, 36 birds placed by hand) as the short option. Both **save nothing**. `tutFinish()` rings missed, extra and wrong-species birds, then offers "Et ensuite ? Envoyer et valider": a chained walkthrough (record, send queue, captain validation, colonel sheets, IWC export) on the TEAM demo, with no sign-in, nothing written to `QUEUE` or IndexedDB, and real state restored after. `makeDemo()` is still used by the tests for big synthetic flocks.

### Other screens

- **Species sorting (count first, name second):** dot every bird, name a few of each species (a tap on a dot of another species renames it to the chosen species; it never adds a second dot), then "Trier les espèces". `suggestSpecies` (engine.js) proposes a species for each dot from the bird's own colour, brightness and shape, one robust centre per species, a confidence margin and two refinement rounds. It needs 3 named birds per species. Margin 0.3 or more = "sûre" (solid ring, accepted in one tap); 0.12 to 0.3 = "à vérifier" (dashed ring). It only renames dots a person placed, so it is allowed in the learning period. Accepted dots carry `p[3] = "s"` and the session saves `sp_from`, so suggestions never train the models.
- **Side views:** after the size box, the size step offers a second box on a far bird (`V.sizeBox2`); `birdRAt(x, y)` then interpolates the bird radius by height, used for taps and species features. The guided example (top-down photo) skips this question.
- **Tally ("Reporter le carnet"):** the eye count lives in the field notebook, so the app never counts by hand. This screen only types in the notebook number of a flock with no usable photo (lone bird, in flight, too far, blurred), so it reaches the IWC sheet; an "estimate" tick gives QUALITY −1. A photographed flock's notebook number goes in the Carnet column of the check step, never here. Source stays `tally`; screens label it "carnet" / "Sans photo".
- **Records:** grouped by site and day; a tap edits species, count or quality.
- **Send:** status (not set up, waiting, sending, all sent), a learning-progress card from `status.json`, the IWC sheet, and "other formats" (CSV, photos and dots zip, JSON backup, import).
- **Settings:** name, language, learning period, and, for the project lead, upload address and key, grid share, intro replay and erase.

### Words

Every visible string lives in `T.fr` and `T.en` (in `app.html`) and `T.wo` (from `i18n/wo.json`), read with `t(key, vars)`, which falls back to French; `{name}` placeholders are replaced. Elements use `data-t` (text), `data-tp` (placeholder) and `data-tip-t` (tooltip). **Add French and English for every new string, and a Wolof draft marked in `i18n/wo_notes.md`.** In Wolof, species names, IWC labels and date formats stay French (`FRISH()`). Help content is `T[lang].help[screen]` as question and answer pairs.

### Design rules (keep them)

Design system v3 (26 December 2026), "an instrument, not an app". The full rationale sits at the top of `src/style.css`.

- **Type.** Atkinson Hyperlegible Next 400/700 for every word that is read: drawn for legibility, its figures and letters are hard to confuse, so codes like DJ-07 need no monospace. Archivo (variable, condensed to about 72 to 80% width, bold) for screen titles and counts only. Both bundled through `build.py` (`{{AH400}}`, `{{AH700}}`, `{{ARC}}`). Sentence case everywhere: no tracked capitals, no monospace labels.
- **Colour.** Silt paper `--bg #eef2ee`, reed-black ink `--ink #142620`, grey text `--mute #4b5c56` (about 7:1). One action colour, lagoon teal `--brand #0e5160`. Flamingo `--flam #d93a72` only for what needs attention (site missing, items waiting, double counts). Dots keep the tested species palette; `--sun` is only the sample squares and try mode.
- **Shape.** Controls 10 px radius, panels 16 px, sheets 22 px. A group of choices is one panel split by hairlines (`.rows`), not a pile of cards. Shadows only on what floats (sheets, photo tools, toasts).
- **Size.** Body 17 px and nothing read under 15 px; primary buttons 56 px tall, secondary 48 px. **One primary action per screen.** Spacing in steps of 4.
- **Home.** Phones: a compact masthead (flock mark, name, one line of purpose), today's site, one big band for "Pointer une photo", then the other actions as rows. Laptops: the pelican photo as the left pane.
- **Tables** (team screens): sentence-case headers, a 2 px ink rule under the header, hairlines between rows, figures in tabular numbers. Tabs are underlined words, like a ledger.
- Every icon button has words or a tooltip: set `data-tip-t="<key>"` (both languages); `applyLang` fills `data-tip` and `aria-label`. Photo tools show their name on the button.
- Two layouts: one column on phones; from 900 px the home, photo and first-run screens become two panes and sheets become dialogs. Laptop extras: zoom buttons and keys Z, F, +, −, space-drag, Escape.
- Pop-ups (toasts) sit below the top bar and never cover buttons.
- No middle dots (·) as separators anywhere. Avoid plurals built as "{n} lignes"; write "Lignes : {n}".
- Every new screen gets a back arrow, a help entry, and an empty state that says what to do next.
- **v4 (January 2027):** tab bar on phones, dark lagoon rail on laptops (240 px), the live park map as the home's signature ("Mon poste" card; left half of the home on laptops). Map colours: land `--m-land`, water `--m-water` with `--m-edge`, wetland `--m-wet`; strips take their line's colour at 20 % (selected 32 %); uncovered water is flamingo hatching; a flagged photo wedge is flamingo. Each map has its own pattern id (duplicate ids inside a hidden screen render nothing).

## 8. Data formats (do not break these)

**localStorage keys:**

| Key | Holds |
|---|---|
| `flock.visit` | Today's IWC visit fields |
| `flock.records` | Records |
| `flock.recent` | Recent species |
| `flock.active` | Current species |
| `flock.prefs` | `name`, `lab`, `onboarded`, `upload`, `gridF`, `lastSent` |
| `flock.queue` | Unsent session ids and `r:<recordId>` |
| `flock.phone` | Phone id |
| `flock.status` | Last `status.json` |
| `flock.lang` | Language |
| `flock.dateKept` | Set when the visit date is deliberately kept off today |
| `flock.feedSeen.<code>` | Last-seen time of the activity feed, per account |
| `flock.alerts` | `1` when this phone may show a notification while the app is open |
| `flock.ulog` | Usage log of a signed-in account: screens, steps, errors. Never photo content or typed text. Capped at 800 entries. Sent with the queue (`POST /usage`) and kept until the server answers `{"ok": true}` |

**Record:**
`{id, at, sp, count, quality, source: photo|block|tally, photoId, eye, by, v: {site, code, date, parent, region, isNew, lat, lon, method, countType, coverage, water, ice, tidal, weather, disturbed, part}}`

**Record extras (January 2027):** `v.line` (the line followed), `v.grp` (a second view: the first photo's id), `v.where` (`water`, `trees`, `colony`, `flight`, or `roost` for notebook roost arrivals). They travel in the visit JSON, so the server keeps them with no schema change.

**Photo session** (IndexedDB database `flock`, store `photos`, key = session id; one session = one photo, one or more species):
`{blob (JPEG), w, h, species: [code, ...], sp_from: [h|s, ...] or null (who named each dot's species: a person, or an accepted suggestion), sizeBox2 (far size box, side views), colors: {code: "#rrggbb"}, counts: {code: n}, pts: [[x, y, code]], labels, eye, zone, sample, at, site, date, mode: label|assist, labeller, complete: {type: grid|zone|image, rects}, srcHash (SHA-256 of the original file), origW, origH, secs, birdArea, orig (the original file when larger than the working image and at most 30 MB; kept on the phone, never uploaded), cells ({cols, rows, done} of the work grid), series ({id, idx, prev, overlap: {frac, how: pixels|compass|both, agree, img, head}}), view ({grp, prev}: a second view of a group), where, line (added at upload from the record's `v.line`), photo: {f35, focal, dzoom, exposure, gsd, taken, lat, lon, dir, alt, make, model, drone, pitch, relAlt, view: side|aerial, sunEl, sunAz, sunFrom: photo|place, light: good|hard|back|low|dark} or null}` (a reopened photo keeps its id, and each species keeps its record id; a species removed on correction is sent as a deletion). Coordinates are in working pixels; multiply by `origW / w` for original pixels (`ramp.py` does this). One record is saved per species, all with the same `photoId`.

**Upload** (version 4, team server; every request carries `X-Token`): for a session, first `POST <server>/photo?name=session_<id>&day=<YYYY-MM-DD>&sector=<id>` with the JPEG as an untyped blob (stored in KV at `photos/<day>/<sector>/<code>/session_<id>.jpg`), then `POST <server>/upload` with `Content-Type: text/plain` and `{kind: "session", id, meta, records, visit, sector, app: "flock-count", version: 4, phone, sent}`; a hand count is only the second request with `{kind: "record", record, ...}`; a deletion is `{kind: "delete", id}`. Sessions and records go to D1 (`sessions`, `records`); each dot's tap time is kept as `meta.pt_t`. Each must answer `{"ok": true}`, or the item stays in the queue (401 signs the phone out and keeps the queue; 409 keeps the item and moves on). Version 3 payloads are still accepted. The learning run reads with the read key: `{action: list|get|delete|export, key}` on `POST /`.

**Export zip and inbox conversion (`fetch_inbox.py`):**
- `photos.csv`: image, site, date, labeller, mode, complete, src_sha256, eye_count, dots, seconds, width, height, orig_width, orig_height, bird_px (plus phone)
- `points.csv`: image, x, y, species_code, species_name, labeller, mode, t_ms, species_from (h or s)
- `regions_complete.csv`: image, x, y, w, h
- `records.csv`, from the inbox only: hand counts

**IWC Counts columns** (`HEAD`, exact order; never add, remove or reorder):
SITECODE\*\*, SITENAME\*\*, DAY\*, MONTH\*, YEAR\*, SPECIESCODE\*\*, SPECIESNAME\*\*, COUNT\*, COUNTTYPE, COVERAGE, QUALITY, METHOD, WATER, ICE, TIDAL, WEATHER, DISTURBED, PARTICIPANTS.
- One row per site + date + species, with counts summed and the least certain QUALITY kept (0 count, −1 estimate, −2 extrapolated, −3 unknown).
- New sites go to the Sites sheet with code NEW.

**`status.json`** (written by the pipeline, read by the Send screen):
`{updated, stage: collecting|training|model_ready|stop, dots, photos, site_days, sites, double_dotted, next: {fr, en}, model?: {median_error, bias, photos}, storage?: {used_mb, limit_mb, pruned_photos}}`

## 9. Back office and pipeline

- `ramp.py merge` reads zips (from phones or `fetch_drive.py`). Session id = `sha256(photo bytes + labeller + record image name)[:16]`. Merging the same zip twice adds nothing; two people dotting the same photo stay two sessions, paired by `photo_key = src_sha256`.
- `agree` compares two dotters only where **both** promised completeness, using Hungarian matching within half a bird. It writes `agreement.csv`, `review_disputed_dots.csv` and `agreement_summary.json`.
- `truth_counts` uses the union of two dotters (people mostly miss birds), else one dotter.
- `split` hashes the site-day name (or site with `--by site`) into train, val or test. Groups already assigned never move.
- `evaluate` scores model points against dots inside promised areas, on one split: median and 90th-percentile absolute error, bias, precision, recall, per flock size, a bootstrap 90% interval over site-days, and promotion against a champion report. **Caveat it prints:** a reference of one person's dots flatters the model's recall.
- `reconcile` measures each method's lean (log bias) and wobble (log spread) against double-dotted photos, combines eye, dots and model by inverse variance with a 90% range, flags gaps over 3 combined wobbles, and fits `log(dots) = a + b·log(eye)` on whole-flock photos.
- `gate` checks the data gate, the stop rule, and, with `--report`, the model gate. `--github-output` writes `data_ready`, `model_ready` and `stop`.
- `status` writes `status.json` (with inbox storage from `backend/state/storage.json`).
- `optimize` (`backend/optimize.py`, see `docs/optimization.md`): `grid` fits the grid estimate's error against share and flock size on fully dotted photos and solves the share-versus-time allocation; `review` picks next week's double-dotted photos with an integer programme under a minutes budget (the list names labellers, so it is a workflow artifact, never a commit); `cutoff` tunes the detector's score cut-off on validation only, per density band only when it wins on held-out site-days. `all` runs the first two and writes `dist/plan.json`.
- `train_species.py` trains a linear species model on the phone's own features (computed by `species_features.js`, which runs engine.js under node) from dots a person named only (`species_from = h`). It scores on the frozen test site-days and picks, on validation, the confidence giving at least 95% precision per species. A species is ready only with 200 named training dots from 5 photos and 95% precision on 50 test dots. Writes `dist/species_model.json` (a few kilobytes) and `backend/state/species_report.json`. Putting it on the phones stays a human decision; the app does not load it yet.
- `learn.yml` (Mondays and Thursdays 03:17 UTC; twice a week keeps the `incoming/` cache in use, since GitHub drops caches unused for 7 days):
  1. restore `incoming/`, fetch through the inbox (secret `INBOX_READ_KEY`; the address comes from `config.json`) and prune old photos if the inbox is nearly full. With no inbox or key yet, it fetches nothing and still writes a "collecting" status;
  2. merge, agree, split (persist `splits.json`);
  3. gate and status;
  4. if the data gate passes and at least 500 new dots arrived: install DeepForest, train (from the champion in the GitHub release `models` if present), evaluate, and promote if better (release assets `champion.pt` and `roundN.pt`);
  5. commit `dist/status.json` and `backend/state/`, then call `pages.yml`.

  Commits made with `GITHUB_TOKEN` do not trigger other workflows, which is why `pages.yml` is called as a reusable workflow.

## 10. Build, run, test

```bash
python3 build.py                                  # src/ -> dist/ ; run after every change to src/ or config.json
python3 -m http.server -d dist 8080               # local check; the service worker needs https or localhost
pip install playwright openpyxl && playwright install chromium
npm i -g wrangler            # Cloudflare's runtime, to run the real inbox locally (no account needed)
python3 test/ui_walk.py      # a new ranger's session: intro, guided example on the real photo (saves nothing, rings 4 missed),
                             # outline and squares, the promise check, notebook entry, send queue -> the real Worker (wrangler dev)
                             # -> fetch_inbox.py; wrong key and foreign uploads refused (expects 0 page errors)
python3 test/desktop_shots.py # laptop layout at 1440 x 900, tooltip on hover, dialogs, 0 page errors
python3 test/prune_test.py   # pruning: oldest copied photos removed, dots never
python3 test/iwc_check.py    # the official sheet: 5 tabs, 18 columns, same-day same-species rows summed
python3 test/clump_test.py   # touching birds: every head tapped at auto zoom must land
python3 test/loupe_test.py   # press-and-hold magnifier places a dot and does not pan
(cd backend && python3 test_ramp.py)  # back office on planted errors; must recover the miss rates (run from backend/)
python3 backend/test_optimize.py # optimisation layer: 29 checks on planted answers, about 5 s
python3 test/team_test.py     # team server under wrangler dev: roles, passcodes, lockout, sectors, 409s, exclusions, deletions (all must pass)
python3 test/team_ui_test.py  # ranger phone, captain and admin laptop: sign-in, team views, double counts, absolute sheet totals
python3 test/multispecies_test.py # several species on one photo, IWC rows per species
python3 test/mask_test.py     # overlap tool: greyed part refuses dots and leaves the total
python3 test/species_suggest_test.py # side view, three species: far size box, tap renames, sure suggestions right, provenance saved
python3 test/photo_context_test.py # EXIF time, GPS, direction, drone; sun height at Djoudj; light verdicts; drone photo in the app
python3 test/series_test.py   # a series: shared part found from pixels (0.333 of 0.333) and compass; wrong compass flagged; blank photo falls back
python3 backend/test_species.py # species model on made-up photos: named dots only, frozen test, rare species never ready
node test/estimate_test.js   # statistics layer in JavaScript: matching, intervals, coverage, fixtures
python3 backend/test_estimate.py # the same checks in Python, plus agreement with ramp.py reconcile
python3 test/tutorial2_test.py # second guided example: tap, name, sort, end-card numbers
python3 test/guided_chain_test.py # multi-species example, then the send and validate chain; QUEUE, records and lines unchanged
python3 test/tour_test.py     # each role tour in demo mode at 412 and 1440, screenshots in test/ui_tours/, no server call
node test/ring_sample_test.js  # stratified sample of the tool's rings: coverage of the 95 % interval over 600 simulated flocks
node test/auto_count_test.js   # automatic count on both example photos: count within 25 %, precision, estimate interval holds truth; bands of bird size on a side view
python3 test/auto_ui_test.py   # in the app: nothing while dotting, count after I'm done, pink rings, estimate, saved with the photo, assist mode
node test/geo_test.js          # lines of sight: sides, fixed posts, overlaps in ha, coverage, the real park map, photo wedges (30 checks)
python3 test/sectors_test.py   # demo mode: captain draws an overlapping line and saves, phone drawing with no location prompt, crosshair, vertex drag, insert, delete, undo, toast restore, pasted coordinates, GPX and KML import, water split, offline draft, 409 conflict, photo flags and mini map, double counts by place,
                               # colonel draws a sector, eco guard's home and map, second view kept as the larger view, "in trees" saved
python3 test/feed_ui_test.py   # What's new badge and card, tap opens the photo, mark read; colonel checklist, override, sheet download, submission listed
python3 test/usage_ui_test.py  # signed-in ranger leaves a photo at the size step, opens help, triggers an error, sends; admin sees the person, funnel, help, error and findings
# test/species_bench/ measures suggestSpecies on real birds of four studies (needs weecology/BirdDetector figures; see its README)
# SHOT_LANG=en before ui_walk, team_ui_test, multispecies_test or mask_test writes English screenshots to ui_en/ and ui_team_en/
# (used for the English copy of the field guide; team_ui_test then reports its French-wording checks as failures, which is expected)
```

**Before any pull request:** rebuild, then run `team_test.py`, `team_ui_test.py`, `multispecies_test.py`, `ui_walk.py`, `desktop_shots.py`, `prune_test.py`, `iwc_check.py`, `clump_test.py`, `loupe_test.py`, `species_suggest_test.py`, `photo_context_test.py`, `series_test.py`, `tutorial2_test.py`, `guided_chain_test.py`, `tour_test.py`, `sectors_test.py`, `feed_ui_test.py`, `auto_ui_test.py`, `usage_ui_test.py`, `test/geo_test.js`, `backend/test_ramp.py`, `backend/test_optimize.py`, `backend/test_species.py`, `test/estimate_test.js` and `backend/test_estimate.py`. All must pass with no page errors.

## 11. Rules that must not be broken

1. **Never change the IWC column order or content mapping**, or write into any tab other than Counts and Sites.
2. **The app must work fully offline.** No CDN, no external fonts, no runtime network calls except `status.json`, the inbox, and the optional satellite background (Sentinel-2 cloudless tiles from EOX, fetched only when the person turns the layer on or keeps it for the field, then served by the service worker's `sat-1` cache). Bundle everything through `build.py`.
3. **Never edit `dist/` by hand** (except `status.json` and `plan.json`, which the pipeline writes). Edit `src/`, then run `build.py`; it stamps a new service-worker cache so phones update.
4. **Never show tool dots while `PREFS.lab` is true** (the automatic count appears only after "J'ai fini", as rings the person confirms by tapping; the independent count `auto.self0` and the confirmed positions `auto.added` are saved apart), and never let a labelling-mode save skip the promise, the name or the site.
5. **Never delete a queued item before the inbox answers `{"ok": true}`.**
6. **Never commit photos or dots.** They belong to the project's inbox and the pipeline's cache; `.gitignore` covers `incoming/`, `data/`, `models/` and test output.
11. **Zero cost, no AI services.** Keep every piece on a free plan with no payment method; never add a paid API, and never call Claude or any other AI service from the app, the inbox or the workflows.
12. **No personal details in the public app or repository** (no personal e-mail, no personal account names in addresses).
13. **Keep the OpenStreetMap attribution** (ODbL) and, when the satellite is on, the EOX Sentinel-2 cloudless credit (CC BY 4.0) wherever the park map shows (the map legend) and in `djoudj_map.json`.
7. **Never change `splits.json` assignments** once written, and never train or tune on test site-days.
8. **Every visible string in both languages.** Plain French first, short sentences, no jargon on ranger screens (IWC codes belong only under "Conditions et codes IWC").
9. **Keep `engine.js` changes measurable.** Rerun the real-photo tests and report precision, recall and count error before and after.
10. **Honesty in status and docs:** say what was tested and what was not. Never claim the model counts until the model gate passes on the frozen test.
14. **Usage logging never records photo content, typed text, or anything in try mode.** Signed-in accounts only; never during the demo tour or the guided example chain.

## 12. Known limits and open work

- First check on real Djoudj photos (December 2026, sent over WhatsApp, so no EXIF): the automatic count found 8 of about 14 pelicans from a boat with one bird size, 11 with near and far boxes (`autoBirdsBanded`), all real; on backlit ducks, 61 of roughly 250 with about 18 false finds on mud. Photos must travel as original files to keep time, position and direction. Not yet dotted by two people, so no measured error yet.
- Not yet run: `train_detector.py` (written against DeepForest 1.4+'s documented interface).
- The ONNX export can fail for detection models; the fallback is exporting torchvision's RetinaNet with a fixed input size.
- Next code steps, in order:
  1. Add ONNX Runtime Web to the app (bundled, offline) to run the champion model when the learning period is switched off. Show its dots only on half of new photos (the other half stays dotted from scratch for honest scoring), and record the model version on every record.
  2. Add a "whole flock in photo" tick, so the eye-to-dots conversion uses only photos that cover the whole flock (it currently uses `complete == image` as a stand-in).
  3. Report two-person disagreement by flock density, since clumps are where it concentrates.
  4. Done (team version): combined IWC sheets by sector or for the park, from the server.
  5. Add a species-mix field per flock (the ranger's field estimate), so a photo total can be split by species.
  6. Species suggestions on real Djoudj side views: measure on photos dotted by two people before trusting the 0.3 margin; then, once `species_model.json` has ready species and a human agrees, use it to pre-sort photos where fewer than 3 birds per species are named.
  7. A stronger cloud species model for side views: BioCLIP embeddings of bird crops (runs on CPU in the workflow), kept server-side as a second opinion in review until it beats the linear model on the frozen test.

## 13. Glossary

- **Top-hat filter:** the image minus its morphological opening; keeps objects smaller than a chosen size.
- **Promised area:** the rectangles a ranger ticked as fully dotted; the only pixels used for training and scoring.
- **Learning period:** labelling mode (`PREFS.lab`); no tool dots.
- **Double-dotted photo:** the same original photo (same `src_sha256`) dotted by two people separately.
- **Lean and wobble:** a method's log bias and log spread against double-dotted photos.
- **Gate:** a pass-or-wait check before the next stage. **Stop rule:** birds too small to learn from.
- **Champion and challenger:** the current best model, and a new one that must beat it on the frozen test.
- **QUALITY codes:** 0 count, −1 estimate, −2 extrapolated, −3 unknown.
