# AGENTS.md: full context for anyone (human or AI) changing this code

Read this before changing anything. It explains why the project exists, who it is for, what was tried, what was decided and why, how the code is laid out, and the rules that must not be broken.

---

## 1. The project in one paragraph

**Comptage Djoudj** is an offline phone web app (a PWA) for the yearly waterbird census at Djoudj National Bird Park, Senegal (a Ramsar and UNESCO site). Rangers (DPN agents and eco-guards) photograph each flock in the field. Back at base they dot every bird on the phone, and the app writes the official **IWC "Count results data Form"** (Wetlands International, January 2026 version) column for column. During the first season every dotted photo is also training data. When there is signal, phones send it to the project's Google Drive. Every Monday a GitHub Actions workflow checks its quality and, once there is enough, trains a bird detector. No one's personal computer is involved after the one-time setup.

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
phone (offline PWA)                Google (project's account)          GitHub (project's account)
photo -> dots -> save  --signal--> Apps Script inbox -> Drive folder <-- Mondays 03:17 UTC: learn.yml
queue waits offline                one folder per day                   fetch -> merge -> agree -> split
Send screen shows progress <---------------- status.json on GitHub Pages <-- gate -> (train -> score)
```

### Repository layout

| Path | Role | Edit? |
|---|---|---|
| `src/app.html` | Screens, words (FR and EN), touch handling, guided flow, tutorial, send queue, files, settings | Yes |
| `src/engine.js` | Counting maths (`detect`, `morph`, `candidates`, `features`, `learnCount`, `mergeFragments`, `kmeans`, `clampRect`), example photo (`makeDemo`), IWC writer (`HEAD`, `countRows`, `siteRows`, `buildXlsx`) | Rarely; covered by tests |
| `src/iwc_form.xlsx` | Wetlands International's own template, January 2026 version | Only when they publish a new one |
| `species.json` | 987 species from the form's "Codes & Species" tab; rebuild with `extract_species.py` | Generated |
| `config.json` | `upload_url` (the inbox address); baked in at build. No sending key: the app is public, so the inbox validates shape and size instead | Yes |
| `build.py` | Inlines fonts, JSZip, template, species, engine and config into `dist/index.html`; writes `sw.js` with a new cache name each build, `manifest.json`, icons, and `status.json` if missing | Yes |
| `dist/` | The built app that GitHub Pages serves | **Never by hand**, except `status.json`, which the pipeline writes |
| `backend/ramp.py` | Back office: `merge`, `agree`, `split`, `evaluate`, `reconcile`, `gate`, `status` | Yes |
| `backend/fetch_drive.py` | Downloads every upload through the inbox (`{action: list}` then `{action: get}`, with the `INBOX_READ_KEY` secret) and rebuilds the phone's export format | Yes |
| `backend/train_detector.py` | DeepForest fine-tuning: crops of promised areas, dot to box by bird size, cut-off tuned on validation, test predictions, ONNX export attempt | Yes (**not yet run**) |
| `backend/apps_script/Code.gs` | The inbox: validates each upload's shape and size, saves `session_<id>.json` and `.jpg` (or `record_<id>.json`) into a per-day Drive folder; `setup()` creates the read key; `{action: list or get, key}` serves files to the weekly run | Yes |
| `backend/state/` | What the pipeline must remember: `splits.json`, `champion.json`, `champion_report.json`, `gate.txt`. Keep the folder in git (add an empty `.gitkeep`) | Pipeline writes |
| `.github/workflows/learn.yml` | The weekly run | Yes |
| `.github/workflows/pages.yml` | Publishes `dist/` | Yes |
| `test/` | Browser tests (Playwright); see section 10 | Yes |
| `backend/test_ramp.py` | Rehearsal of the back office on made-up data with planted errors | Yes |

## 7. The app in detail (`src/app.html`)

### Screens and navigation

- `go(name)` shows one `<section class="screen" id="s-NAME">`: `home`, `photo`, `tally`, `list`, `send`, `settings`. Each push adds a history entry, so the phone's back button works. `[data-go]`, `[data-back]`, `[data-help]` and `[data-close]` are handled by one document click listener.
- Sheets (bottom panels): `#spSheet` (species), `#visitSheet` (today's count), `#editSheet` (edit a record), `#toolsSheet` (photo tools), `#helpSheet`. Use `openSheet(sel)` and `closeSheets()`.
- First run: `#intro` overlay, four pages (`renderIntro`, `IP` index). It asks for the ranger's name, then offers the guided example (`startTutorial`). It shows again from Settings.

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
- `dotRadius()` is a third of a bird, between 2.5 and 7 screen px. `zoomToBirds()` targets about 36 screen px per bird, centred on the outline or the boxed bird.
- `savePhoto()` checks, in order:
  1. a site is chosen;
  2. a name is set (learning period);
  3. the promise is ticked (learning period).

  It then writes:
  - one record with `addRecord`, using QUALITY −2 and source `block` when the grid is used, otherwise QUALITY 0 and source `photo`;
  - the photo session in IndexedDB (see section 8).

  It adds the session id to `QUEUE` and calls `sendQueue()`.
- `loadImage` keeps up to 4,096 px in the learning period and 1,600 px otherwise.
- Guided example: `makeDemo({small:true})` draws about 25 to 31 birds. Its stages are tap 5, remove 1, then the rest using the magnifier; it **saves nothing**.

### Other screens

- **Tally:** a +1 counter with −1, +5, +10 and +100, and an "estimate" tick (QUALITY −1).
- **Records:** grouped by site and day; a tap edits species, count or quality.
- **Send:** status (not set up, waiting, sending, all sent), a learning-progress card from `status.json`, the IWC sheet, and "other formats" (CSV, photos and dots zip, JSON backup, import).
- **Settings:** name, language, learning period, and, for the project lead, upload address and key, grid share, intro replay and erase.

### Words

Every visible string lives in `T.fr` and `T.en`, read with `t(key, vars)`; `{name}` placeholders are replaced. Elements use `data-t` (text) and `data-tp` (placeholder). **Add both languages for every new string.** Help content is `T[lang].help[screen]` as question and answer pairs.

### Design rules (keep them)

- Outdoor phones: body text 17 px and nothing under 15 px; grey text `#55615b` on `#f5f3ec`, about 6:1 contrast.
- Primary buttons 56 px tall, secondary 48 px. **One primary action per screen.**
- Colours: one action colour (`--brand #0b5d4f`), one dot colour (`--dot #ff5a36`), one sample colour (`--sun #f2b705`, the squares only), warnings `--warn #a4471a`. Nothing else competes.
- Spacing in steps of 4 (8, 12, 16, 24, 32). Font: Inter Tight, bundled, no network.
- Pop-ups (toasts) sit below the top bar and never cover buttons.
- No middle dots (·) as separators anywhere.
- Every new screen gets a back arrow, a help entry, and an empty state that says what to do next.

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

**Record:**
`{id, at, sp, count, quality, source: photo|block|tally, photoId, eye, by, v: {site, code, date, parent, region, isNew, lat, lon, method, countType, coverage, water, ice, tidal, weather, disturbed, part}}`

**Photo session** (IndexedDB database `flock`, store `photos`, key = session id; one session = one photo + one species):
`{blob (JPEG), w, h, pts: [[x, y, code]], labels, eye, zone, sample, at, site, date, mode: label|assist, labeller, complete: {type: grid|zone|image, rects}, srcHash (SHA-256 of the original file), origW, origH, secs, birdArea, species}`. Coordinates are in working pixels; multiply by `origW / w` for original pixels (`ramp.py` does this).

**Upload body** (POST, `Content-Type: text/plain`, so the browser skips the CORS pre-check):
`{kind: "session", id, meta, records, visit, jpg (base64), app: "flock-count", version, phone, sent}` or `{kind: "record", record, ...}`. The inbox must answer `{"ok": true}`, or the item stays in the queue.

**Export zip and Drive conversion:**
- `photos.csv`: image, site, date, labeller, mode, complete, src_sha256, eye_count, dots, seconds, width, height, orig_width, orig_height, bird_px (plus phone)
- `points.csv`: image, x, y, species_code, species_name, labeller, mode, t_ms
- `regions_complete.csv`: image, x, y, w, h
- `records.csv`, from Drive only: hand counts

**IWC Counts columns** (`HEAD`, exact order; never add, remove or reorder):
SITECODE\*\*, SITENAME\*\*, DAY\*, MONTH\*, YEAR\*, SPECIESCODE\*\*, SPECIESNAME\*\*, COUNT\*, COUNTTYPE, COVERAGE, QUALITY, METHOD, WATER, ICE, TIDAL, WEATHER, DISTURBED, PARTICIPANTS.
- One row per site + date + species, with counts summed and the least certain QUALITY kept (0 count, −1 estimate, −2 extrapolated, −3 unknown).
- New sites go to the Sites sheet with code NEW.

**`status.json`** (written by the pipeline, read by the Send screen):
`{updated, stage: collecting|training|model_ready|stop, dots, photos, site_days, sites, double_dotted, next: {fr, en}, model?: {median_error, bias, photos}}`

## 9. Back office and pipeline

- `ramp.py merge` reads zips (from phones or `fetch_drive.py`). Session id = `sha256(photo bytes + labeller + record image name)[:16]`. Merging the same zip twice adds nothing; two people dotting the same photo stay two sessions, paired by `photo_key = src_sha256`.
- `agree` compares two dotters only where **both** promised completeness, using Hungarian matching within half a bird. It writes `agreement.csv`, `review_disputed_dots.csv` and `agreement_summary.json`.
- `truth_counts` uses the union of two dotters (people mostly miss birds), else one dotter.
- `split` hashes the site-day name (or site with `--by site`) into train, val or test. Groups already assigned never move.
- `evaluate` scores model points against dots inside promised areas, on one split: median and 90th-percentile absolute error, bias, precision, recall, per flock size, a bootstrap 90% interval over site-days, and promotion against a champion report. **Caveat it prints:** a reference of one person's dots flatters the model's recall.
- `reconcile` measures each method's lean (log bias) and wobble (log spread) against double-dotted photos, combines eye, dots and model by inverse variance with a 90% range, flags gaps over 3 combined wobbles, and fits `log(dots) = a + b·log(eye)` on whole-flock photos.
- `gate` checks the data gate, the stop rule, and, with `--report`, the model gate. `--github-output` writes `data_ready`, `model_ready` and `stop`.
- `status` writes `status.json`.
- `learn.yml`:
  1. cache `incoming/` and fetch through the inbox (secret `INBOX_READ_KEY`; the address comes from `config.json`). With no inbox or key yet, it fetches nothing and still writes a "collecting" status;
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
python3 test/ui_walk.py      # a new ranger's session: intro, guided example (saves nothing), outline and squares,
                             # the promise check, tally, send queue against a stand-in inbox (expects 0 page errors)
python3 test/iwc_check.py    # the official sheet: 5 tabs, 18 columns, same-day same-species rows summed
python3 test/clump_test.py   # touching birds: every head tapped at auto zoom must land
python3 test/loupe_test.py   # press-and-hold magnifier places a dot and does not pan
python3 backend/test_ramp.py # back office on planted errors; must recover the miss rates
```

`test/sim_real.py`, `test/runner.py`, `test/transfer_test.py` and `test/sampling_mc.py` need the BirdDetector and MDBA labelled data, which is not in the repository. Run them from a folder that holds `gt.json`, `clean/` and `real/`.

**Before any pull request:** rebuild, then run `ui_walk.py`, `iwc_check.py`, `clump_test.py`, `loupe_test.py` and `backend/test_ramp.py`. All must pass with no page errors.

## 11. Rules that must not be broken

1. **Never change the IWC column order or content mapping**, or write into any tab other than Counts and Sites.
2. **The app must work fully offline.** No CDN, no external fonts, no runtime network calls except `status.json` and the inbox POST. Bundle everything through `build.py`.
3. **Never edit `dist/` by hand** (except `status.json`). Edit `src/`, then run `build.py`; it stamps a new service-worker cache so phones update.
4. **Never show tool dots while `PREFS.lab` is true**, and never let a labelling-mode save skip the promise, the name or the site.
5. **Never delete a queued item before the inbox answers `{"ok": true}`.**
6. **Never commit photos or dots.** They belong to the project's Drive; `.gitignore` covers `incoming/`, `data/`, `models/` and test output.
7. **Never change `splits.json` assignments** once written, and never train or tune on test site-days.
8. **Every visible string in both languages.** Plain French first, short sentences, no jargon on ranger screens (IWC codes belong only under "Conditions et codes IWC").
9. **Keep `engine.js` changes measurable.** Rerun the real-photo tests and report precision, recall and count error before and after.
10. **Honesty in status and docs:** say what was tested and what was not. Never claim the model counts until the model gate passes on the frozen test.

## 12. Known limits and open work

- Not yet tested on Djoudj photos, or on photos taken from the ground at count distance.
- Not yet run: `train_detector.py` (written against DeepForest 1.4+'s documented interface).
- The ONNX export can fail for detection models; the fallback is exporting torchvision's RetinaNet with a fixed input size.
- Next code steps, in order:
  1. Add ONNX Runtime Web to the app (bundled, offline) to run the champion model when the learning period is switched off. Show its dots only on half of new photos (the other half stays dotted from scratch for honest scoring), and record the model version on every record.
  2. Add a "whole flock in photo" tick, so the eye-to-dots conversion uses only photos that cover the whole flock (it currently uses `complete == image` as a stand-in).
  3. Report two-person disagreement by flock density, since clumps are where it concentrates.
  4. Build a combined IWC sheet across phones from the Drive data (today a sector lead imports JSON backups).
  5. Add a species-mix field per flock (the ranger's field estimate), so a photo total can be split by species.

## 13. Glossary

- **Top-hat filter:** the image minus its morphological opening; keeps objects smaller than a chosen size.
- **Promised area:** the rectangles a ranger ticked as fully dotted; the only pixels used for training and scoring.
- **Learning period:** labelling mode (`PREFS.lab`); no tool dots.
- **Double-dotted photo:** the same original photo (same `src_sha256`) dotted by two people separately.
- **Lean and wobble:** a method's log bias and log spread against double-dotted photos.
- **Gate:** a pass-or-wait check before the next stage. **Stop rule:** birds too small to learn from.
- **Champion and challenger:** the current best model, and a new one that must beat it on the frozen test.
- **QUALITY codes:** 0 count, −1 estimate, −2 extrapolated, −3 unknown.
