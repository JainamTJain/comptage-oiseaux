# Comptage Djoudj

**An offline phone app for counting waterbirds from photos, and a cloud loop that learns to count from the people who use it. Free to run, forever.**

Built for the yearly waterbird census at Djoudj National Bird Park, Senegal (a Ramsar and UNESCO World Heritage wetland), with Wetlands International Afrique and the Direction des Parcs Nationaux. It works for any team that counts birds on photos and reports to the International Waterbird Census (IWC).

**Open the app: [jainamtjain.github.io/comptage-oiseaux](https://jainamtjain.github.io/comptage-oiseaux/)** (phone or laptop; it keeps working with no signal once opened)

| Phone | Laptop |
|---|---|
| <img src="docs/img/phone_home.jpg" width="240"> <img src="docs/img/phone_squares.jpg" width="240"> | <img src="docs/img/laptop_tutorial_end.jpg" width="560"> |

---

## Contents
1. [For bird counters: use it today](#1-for-bird-counters-use-it-today)
2. [For a project lead: set up your own copy in 30 minutes](#2-for-a-project-lead-set-up-your-own-copy-in-30-minutes)
3. [How it works](#3-how-it-works)
4. [Engineering notes](#4-engineering-notes)
5. [Repository map](#5-repository-map)
6. [What is tested, what is not](#6-what-is-tested-what-is-not)
7. [Credits and licence](#7-credits-and-licence)

---

## 1. For bird counters: use it today

No account, no install from a store, no cost.

1. **Open the link on your phone** and add it to the home screen (Chrome: menu, *Add to home screen*; iPhone Safari: share, *Add to Home Screen*). From then on it opens without signal.
2. **Do a guided example.** Pelicans (about two minutes) uses a real drone photo of 36 white pelicans: you dot them, remove one dot, use the magnifier where birds touch, and at the end the app rings every bird you missed. Several species (about five minutes) uses a drone photo looking straight down: count first, name three birds of each species, then sort.
3. **In the field:** photograph each flock. Write your eye count in the notebook as usual.
4. **Back at base:** *Pointer une photo*, then follow the steps on screen: species, box one bird, how many, dot each bird on its head, tick that the area is complete, save.
   - Big flocks: draw an outline, dot only the yellow squares (15% of the outline); the app multiplies up and marks the count as extrapolated.
   - No photo: *Compter à la main* is a +1 counter.
5. **Send:** with signal, everything goes by itself. Without an inbox, *Envoyer* shares the official IWC Excel sheet by WhatsApp or e-mail.

Languages: French, English, Wolof (switch on the home screen). Every screen has a help button.

## 2. For a project lead: set up your own copy in 30 minutes

You need a free GitHub account and a free Cloudflare account. No credit card anywhere: on these free plans, a request over a limit is refused, never billed.

**Step 1. Your copy of the app (GitHub, 5 minutes)**
1. Press **Fork** at the top of this page.
2. In your fork: *Settings > Pages > Source: GitHub Actions*.
3. *Actions > publish-app > Run workflow*. Your app is now at `https://<your-name>.github.io/comptage-oiseaux/`.
4. Optional: edit `species.json` or the frequent-species list (`DJOUDJ` in `src/app.html`) for your region; the build runs by itself on every change.

**Step 2. Your server (Cloudflare, 15 minutes, all in the dashboard)**
1. *Storage & databases > Workers KV > Create*: name it `comptage-inbox` (photos).
2. *Storage & databases > D1 > Create*: name it `comptage-db` (accounts and results). In its *Console*, run [`backend/cloudflare/schema.sql`](backend/cloudflare/schema.sql) (paste it as one line).
3. *Workers & Pages > Create > Start with Hello World*: name it `comptage-inbox`, *Deploy*.
4. *Settings > Bindings*: add a KV namespace binding `INBOX` to `comptage-inbox`, and a D1 database binding `DB` to `comptage-db`.
5. *Edit code*: replace everything with [`backend/cloudflare/worker.js`](backend/cloudflare/worker.js), *Deploy*.
6. Right away, open `https://comptage-inbox.<your-subdomain>.workers.dev/setup-admin` once. It creates the first administrator, `ADM-01`, and shows its temporary passcode, one time only. Sign in with it in the app and choose your own passcode. Then create the other accounts from the app (*Équipe > Personnes*).
7. Open `…/setup` once. It shows a **read key** for the learning run, one time only.

**Step 3. Connect them (5 minutes)**
1. In your fork: *Settings > Secrets and variables > Actions > New secret*, name `INBOX_READ_KEY`, paste the key.
2. Edit `config.json`: `{"upload_url": "https://comptage-inbox.<your-subdomain>.workers.dev"}`, then commit. The app rebuilds and phones pick up the address.
3. *Actions > weekly-learning > Run workflow* once. It should end green.

**Step 4. Phones**
Open your app link on each phone, add it to the home screen, do the guided example, sign in with the code and temporary passcode you created, and check one save in airplane mode: the *Envoyer* screen shows it waiting, then sent when signal returns. Without an account the app runs in try mode: everything works on the phone and nothing is sent. The field manual for Djoudj (French) walks through every step.

What it costs and where the limits are:

| Piece | Free allowance | What happens at the limit |
|---|---|---|
| GitHub Pages (the app) | public repositories | none in practice |
| GitHub Actions (weekly learning) | unlimited minutes on public repositories | none in practice |
| Cloudflare Worker (inbox) | 100,000 requests a day | refused; phones retry later |
| Workers KV (inbox storage) | 1 GB, 1,000 writes a day (about 500 photos a day) | refused; phones keep the item and retry the next day |

When the inbox passes 750 MB, the weekly run removes the oldest photos it has already copied, back to 600 MB. Dots, promises and counts are never removed. The *Envoyer* screen shows how full the inbox is and how many old photos were moved out.

## 3. How it works

```
 PHONE (offline web app)                 CLOUDFLARE (free)              GITHUB (free)
 photo ─▶ species ─▶ box one bird        Worker: checks shape and size   Mon + Thu 03:17 UTC: learn.yml
       ─▶ dot every bird ─▶ promise      KV: <day>/session_<id>.jpg      fetch ─▶ prune old photos
       ─▶ save ─▶ IWC sheet              KV: <day>/session_<id>.json     merge ─▶ agree ─▶ freeze split
 send queue ── signal ──▶ /photo + JSON ─┘                               gate ─▶ (train ─▶ score ─▶ promote)
 Send screen ◀──────────── status.json on GitHub Pages ◀───────────────── commit status + state
```

- **The phone app** is one self-contained HTML file (fonts, Excel writer, species list, the IWC template and the example photo are all inlined), cached by a service worker. Photos live in IndexedDB, records in localStorage. It never needs the network except to send.
- **The official sheet** is written into Wetlands International's own January 2026 template: Counts sheet only, 18 columns A to R in their order, one row per site, date and species, the least certain QUALITY kept.
- **The learning period.** For the first season nobody sees machine dots: rangers dot every bird themselves and tick which area they dotted completely. Those areas are the only pixels used to train and to score. A detector earns the right to suggest dots only by passing measured gates, and two decisions stay human: ending the learning period, and putting a model in the app.

## 4. Engineering notes

**Every design decision came from a measurement, not a guess.** The full log is in [`AGENTS.md`](AGENTS.md); the decisive ones:

| Question | What we measured | Decision |
|---|---|---|
| Can a brightness detector count real flocks? | On textured ground 82% to 99% of its dots were wrong; it split each pelican into about 10 dots | Kept only as an assist |
| Do dots on one photo teach the next photo? | 1% to 2% of dots correct on another photo; 40% even on the other half of the same photo | Rangers dot everything in season one; a real detector learns in the cloud |
| Correct machine dots or dot from scratch? | Correcting took more taps for flocks under 50 (28 vs 16) and anchors the counter | No machine dots during the learning period |
| How to sample big flocks? | On 25,259 real bird positions: one block covering 10% missed by a median 73%; 64 squares covering 15% missed by 9% to 14% | Systematic grid of 64 squares |
| Touching birds | A dot between two pelicans erased the neighbour | Press-and-hold magnifier, remove radius capped at half a bird, dot rule "on the head": heads at risk fell from 6 of 31 to 2 of 31 |

**Learning loop, built like a clinical trial.** Train, validation and test are split by site and day, never by photo, and the split is frozen in `backend/state/splits.json` so a test day can never leak into training. Model dots are matched to human dots with the Hungarian algorithm within half a bird. The bar a model must clear is not a fixed accuracy but the measured gap between two people dotting the same photo (one photo in ten is dotted twice). A challenger replaces the champion only if it wins on the same frozen test, with a bootstrap interval over site-days.

**Reconciling three counts.** The eye count, the dots and the model each get a measured bias and spread against double-dotted photos, are combined by inverse variance with a 90% range, and a log-log fit converts decades of eye-count history to photo-count terms.

**Optimisation layer** ([`backend/optimize.py`](backend/optimize.py), [`docs/optimization.md`](docs/optimization.md)): three decisions the pipeline now solves rather than guesses, each fitted on the project's own data and each tested on simulated data with planted answers.
- *How big a share of a flock to dot.* The grid estimate's error is fitted as a function of share and flock size (CV² = a·((1 − f)/f)^c·N^(−b), fitted on the Gamma deviance), dotting speed is fitted from tap times, and a Lagrange allocation minimises the error of a day's total under a time budget. Finding: a different share per flock size cut that error by only 1.8%, so the plan keeps one share and instead shows the project lead the real trade-off (10%: 64 min per site-day and 18.9% error; 15%: 89 min and 15.0%; 30%: 164 min and 9.7%). The app is told to change only when the data shows at least a 5% gain in 90% of bootstrap re-fits.
- *Which photos a second person should dot.* A 0-1 integer programme (scipy `milp`) maximises coverage of unseen sites, labellers and density bands under a weekly minutes budget. On a 14-photo case it matched the best of all 16,384 subsets.
- *The detector's score cut-off.* Chosen to minimise median count error with a bias penalty on validation site-days only, with a per-density cut-off kept only if it wins on held-out site-days. In the test with truly different densities: 2.1% median error against 8.0% for one cut-off and 10.4% for the usual best-F1 choice.
- *Why not reinforcement learning (yet).* There is no sequential decision with a reward to learn from; a bandit choosing which photos get model dots would make the scored photos easier than the real mix and flatter the model. Supervised retraining in champion-challenger rounds stays the core; the conditions for trying a bandit later are written down.

**Constraints that shaped the code.**
- Works offline on mid-range Android phones in sunlight: Atkinson Hyperlegible type (designed by the Braille Institute), 17 px body text, contrast about 6:1, 56 px buttons, one primary action per screen.
- Zero running cost and no card: the Worker streams photos as raw bytes, so it never decodes anything and stays inside the free plan's 10 ms of CPU per request.
- Nobody's laptop in the loop: phones queue and retry, the inbox validates, a scheduled workflow does the rest and reports back through a static `status.json`.

## 5. Repository map

| Path | What it is |
|---|---|
| `src/app.html`, `src/style.css` | Screens, words (FR, EN, WO), touch handling, guided steps, send queue, files |
| `src/engine.js` | Counting maths and the IWC sheet writer |
| `src/assets/` | The guided example's real photo, its 36 hand-placed bird positions, and how they were made |
| `i18n/` | The word tables as JSON, with notes on the Wolof translation |
| `build.py` | Builds `dist/` (one HTML file, service worker, manifest, icons) |
| `config.json` | The inbox address, built into the app |
| `backend/cloudflare/worker.js` | The inbox |
| `backend/fetch_inbox.py` | Weekly download and photo pruning |
| `backend/ramp.py` | Back office: merge, agree, split, evaluate, reconcile, gate, status |
| `backend/optimize.py` | Sample share, double-dotting plan, detector cut-off |
| `backend/train_detector.py` | DeepForest fine-tuning on promised areas |
| `.github/workflows/` | `learn.yml` (twice weekly), `pages.yml` (publishes the app) |
| `test/` | Browser tests (Playwright), the inbox tests, the pruning test |
| `AGENTS.md` | Full context for anyone changing the code: history, decisions, data formats, rules |

Build and test locally:

```bash
python3 build.py                                   # src/ -> dist/
pip install playwright openpyxl numpy pandas scipy && playwright install chromium
npm i -g wrangler                                  # runs the real inbox on your computer, no account needed
python3 test/ui_walk.py        # a new ranger's whole session; phone -> local inbox -> weekly download; 0 page errors
python3 test/desktop_shots.py  # laptop layout, tooltips, no page errors
python3 test/prune_test.py     # old photos pruned, dots never
python3 test/iwc_check.py      # the official sheet: 5 tabs, 18 columns, rows summed
python3 test/clump_test.py     # touching birds: every head lands at auto zoom
python3 test/loupe_test.py     # the magnifier places a dot and does not pan
(cd backend && python3 test_ramp.py)   # back office recovers planted error rates
python3 backend/test_optimize.py
```

## 6. What is tested, what is not

Tested: everything listed above passes, including the full path phone, inbox (the real Worker code under Cloudflare's own runtime) and weekly download, and the live inbox answering from the app's address.

Not yet tested: Djoudj photos from the ground at count distance; the detector training (`train_detector.py` is written against DeepForest's documented interface but has not run on real data, because there is none yet); the Wolof words, which are a cross-checked draft waiting for a native speaker's review (`i18n/wo_notes.md`).

## 7. Credits and licence

- Guided example and banner photo: *AWPE Pigeon Lake 2020*, a drone image of American white pelicans distributed with [DeepForest](https://github.com/weecology/DeepForest) (Weecology, MIT licence).
- Second guided example: Photo : EverWatch benchmark (Garner, Weinstein et al.), CC0. Zenodo record [11165946](https://zenodo.org/records/11165946).
- IWC Count results data Form: Wetlands International.
- Fonts: Fraunces, Atkinson Hyperlegible Next and JetBrains Mono, all SIL Open Font Licence. Excel writing: JSZip (MIT).

Code: MIT licence (see `LICENSE`), so any census team can use and adapt it.

Built by [Jainam Jain](https://github.com/JainamTJain) ([LinkedIn](https://linkedin.com/in/jainamtjain)), with Wetlands International Afrique and the DPN.
