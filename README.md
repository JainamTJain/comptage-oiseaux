# 🦩 Comptage Djoudj

**Counting vast waterbird flocks with the phones rangers already carry: an offline app, a team workflow and a learning loop, built with Wetlands International Afrique and Senegal's national parks service, and free to run.**

<img src="docs/img/field_colony_drone.jpg" width="100%" alt="A colony of great white pelicans at Djoudj, seen by drone">

<sub>A pelican colony at Djoudj National Bird Park, December 2026. Counting this by eye from a boat is the problem this project starts from.</sub>

📱 **[Open the app](https://jainamtjain.github.io/comptage-oiseaux/)** (phone or laptop, works offline once opened) &nbsp;|&nbsp; 🗓️ **[The census, start to end](docs/census-workflow.md)** &nbsp;|&nbsp; 🧠 **[Full engineering log](AGENTS.md)**

`offline-first PWA` `zero running cost` `French, English, Wolof` `IWC-compliant export` `MIT licence`

---

## 🧭 At a glance

| | |
|---|---|
| 🌍 **Problem** | Djoudj's yearly waterbird census is done by eye from boats, in seven sectors, written in notebooks and typed into Wetlands International's spreadsheet. Dense flocks, hidden birds, overlapping sectors and hand transcription all add error that nobody can measure afterwards. |
| 🔍 **Diagnosis** | Error enters at four points: seeing (dense, backlit, side-on flocks), coverage (two teams counting the same water, or nobody counting it), process (copying, adding, no audit trail) and adoption (no signal, mid-range phones, no budget, hand counts must stay official). |
| 🛠️ **Solution** | A phone app where each flock is photographed and every bird dotted; a team layer where captains draw who counts where and validate each photo; a hand-off that writes the official IWC sheet; and a cloud loop that trains a detector on the rangers' own dots, allowed into the app only after it passes measured gates. |
| 📐 **Methods** | Two-observer capture-recapture, systematic grid sampling, inverse-variance reconciliation, bootstrap intervals, frozen site-day splits with champion-challenger promotion, integer programming, Lagrangian allocation, few-shot computer vision, raster geometry on satellite imagery. |
| 💸 **Cost** | Zero. Every service is on a free plan with no card on file, so hitting a limit means a refusal and a retry, never a bill. |

---

## 1. 🌍 The problem

Djoudj National Bird Park sits in the Senegal River delta. It is a Ramsar wetland and a UNESCO World Heritage site, and each winter it holds very large gatherings of migratory waterbirds. Every January its teams count them for the **International Waterbird Census (IWC)**, the long-running survey coordinated by Wetlands International that conservation bodies use to estimate flyway populations and to judge which wetlands are internationally important.

**How the count works today**
- Sector teams go out by boat, vehicle and on foot with binoculars and a telescope.
- Each team has a counter, a recorder and an observer of the habitat. Numbers go into a notebook.
- At the office, sector notebooks are combined and typed into the IWC Excel form.

**Why that is hard to trust**

| Field reality | What it does to the number |
|---|---|
| Flocks of thousands packed edge to edge (photo above) | Estimated in blocks; the error is unknown |
| Boat-level side views, birds behind birds, birds in trees | Systematic undercount |
| Hard midday light and backlit silhouettes | Species confused |
| Sector boundaries and routes drawn from memory | Same birds counted twice, or water nobody covers |
| Notebook, then addition, then typing | Transcription and arithmetic errors, no audit trail |

| <img src="docs/img/field_pelicans_boat.jpg" width="100%"> | <img src="docs/img/field_ducks_backlit.jpg" width="100%"> | <img src="docs/img/field_backlit_colony.jpg" width="100%"> |
|---|---|---|
| Side view from a boat: birds near and far differ in size | Backlit ducks and waders: shape only, no colour | Against the light, a colony becomes a dark band |

---

## 2. 🔍 Assessing the problem

The work started with the people who count, not with the technology: an email thread with Wetlands International Afrique from 30 November 2026, a demo at the park service's office on 23 December, a planning meeting on 26 December and a day in the field at Djoudj on 27 December.

### Who needs what

| Stakeholder | What they need | What would make them reject the tool |
|---|---|---|
| 🧑‍🌾 Eco guards and park agents | Something that works on a boat with no signal, in French or Wolof, learnable in minutes | Extra work on census morning; a phone that dies |
| 🧭 Sector captains | To know who covers which water, and to check each photo quickly | Reviewing hundreds of photos blind |
| 🎖️ Park colonel | One park-wide sheet, double counts resolved, a clean hand-off | Numbers that change after submission |
| 🌐 Wetlands International | Data that drops straight into the official form, and more confidence in it | Any change to the official columns; hand counts replaced before they are proven |

### What was measured before anything was decided

Every design choice below came from a test, not a preference. The full log of 23 iterations is in [`AGENTS.md`](AGENTS.md).

| Question | Evidence | Decision |
|---|---|---|
| Can a classic brightness detector count real flocks? | On textured ground 82 % to 99 % of its dots were wrong; each pelican split into about 10 dots | Kept only as a helper |
| Does a generic neural network help? | A pretrained detector (COCO-SSD) found **1 of 36** pelicans and **0 of 54** birds on drone photos | Train on the park's own photos instead |
| Do dots on one photo teach the next one? | 1 % to 2 % of dots correct on another photo | People dot everything in season one; the detector learns in the cloud |
| Should people correct machine dots or start from scratch? | Correcting took more taps for flocks under 50 birds (28 against 16), and anchors the counter | No machine dots while the model is learning |
| How do you count a flock of 10,000? | On 25,259 real bird positions: one block covering 10 % missed by a median 73 %; 64 squares covering 15 % missed by 9 % to 14 % | A systematic grid of squares, with an interval |
| Touching birds | A dot between two pelicans erased its neighbour | A press-and-hold magnifier and a "dot on the head" rule: heads at risk fell from 6 of 31 to 2 of 31 |

### Design principles that followed
1. 📴 **Offline first.** Nothing in the field may need signal.
2. 📓 **The notebook stays official** until the tool proves itself, sector by sector, against explicit gates.
3. 🧮 **Every number carries its uncertainty**, and every human decision leaves a trace.
4. 🧑‍🏫 **Teach in the app**: guided examples, role tours, help on every screen, three languages.
5. 💸 **Zero running cost**, and nothing that depends on one person's laptop or account.

---

## 3. 🛠️ The solution

Three layers, each usable on its own.

### 📱 Layer 1: capture and count (the phone)

Photograph in the boat, dot at base. The app walks through one step at a time: species, the size of one bird, the area counted, dot every bird, check, save. Then:

- **🤖 Automatic count.** After the person taps *J'ai fini*, the tool learns what a bird looks like from the first birds they dotted and searches the whole photo on its own. Birds it found that the person missed appear as pink rings to confirm. Treating person and tool as two independent observers gives an estimate, with a 95 % interval, of the birds that both missed.
- **🔢 Big flocks**: dot only a systematic grid of squares; the app extrapolates and flags the row as extrapolated.
- **📸 Wide flocks** photographed as a series: the shared part between photos is found from pixels and from the compass, so nothing is counted twice.
- **🌤️ Each photo's context** read on the phone: time, place, direction, drone height, and the sun's position, which produces warnings such as "backlit" or "long shadows".
- **🐦 Several species per photo**, with species suggestions that only ever rename dots a person placed.

| <img src="docs/img/auto_rings_phone.jpg" width="230"> | <img src="docs/img/auto_check_phone.jpg" width="230"> | <img src="docs/img/ranger_map_phone.jpg" width="230"> |
|---|---|---|
| Pink rings: birds only the tool found | The tool's count beside the person's | An eco guard's own route and rules |

### 🧭 Layer 2: the team workflow (coverage, validation, hand-off)

- **Who counts where.** The colonel draws the seven sectors on a satellite image. Captains give each eco guard a route, a fixed post or a zone, and the map checks live for overlaps (in hectares), water nobody covers, and routes leaving their sector.
- **Every photo checked against its author's route**, using the photo's position, compass direction and lens.
- **Captain validation**: photos with warnings come first; each is validated, returned to the agent with a reason, or refused.
- **🔔 What's new**: each person sees what concerns them ("DJ-03 sent 4 photos, 212 birds", "your photo was returned: birds missed").
- **📤 Hand-off**: a checklist (photos still waiting, double counts not decided, sectors with no data), a choice per sector between notebook and dots as the official figure, then the IWC sheet, written into Wetlands International's own template with the columns unchanged, and recorded with a fingerprint.

<img src="docs/img/captain_lines_laptop.jpg" width="100%" alt="A captain's routes with an overlap flagged">

| <img src="docs/img/feed_captain_phone.jpg" width="230"> | <img src="docs/img/handoff_checklist_phone.jpg" width="230"> |
|---|---|
| A captain's *What's new* | The colonel's hand-off checklist |

### ☁️ Layer 3: the learning loop (the cloud)

Phones send photos and dots to a free Cloudflare server when they find signal. Twice a week a scheduled GitHub workflow downloads them, checks their quality, and, once there is enough data, fine-tunes a bird detector. A new model replaces the old one only if it does better on the same frozen test. Putting any model in front of rangers stays a human decision.

```
PHONE (offline)                     CLOUDFLARE (free)                  GITHUB (free)
photo > dots > check > save         Worker: accounts, roles, review    Mon + Thu: fetch > merge > agree
send queue waits for signal  ───▶   D1: sessions, lines, events        freeze split > gate > train > score
What's new, Mon poste   ◀───────    KV: photos                         promote only if better on the test
```

---

## 4. 📐 Technical lenses

<details open>
<summary><b>📊 Statistics and estimation</b></summary>

- **Capture-recapture (Chapman)**: the person and the automatic counter act as two observers of one photo; the estimate and its log-normal 95 % interval give the birds both missed. On simulated flocks with known truth the interval covered 93.3 %.
- **Systematic grid sampling** for large flocks, with its error modelled as CV² = a × ((1 − f)/f)^c × N^(−b), fitted on the Gamma deviance.
- **Reconciling three counts**: eye, dots and model each get a measured bias and spread against photos dotted by two people, and are combined by inverse variance with a 90 % range. A log-log fit links decades of eye-count history to photo counts.
- **Second views** of a hidden group keep the larger view, never the sum; the gap measures the hidden share.
- Every estimator exists in both JavaScript (phone) and Python (pipeline) and the two agree on shared fixtures. See [`docs/statistics.md`](docs/statistics.md).
</details>

<details open>
<summary><b>🧪 Experimental design and model evaluation</b></summary>

- Train, validation and test split by **site and day, never by photo**, frozen in version control so a test day can never leak into training.
- Model dots matched to human dots with the **Hungarian algorithm** within half a bird.
- The bar is not a fixed accuracy but the **measured gap between two people** dotting the same photo (one photo in ten is dotted twice).
- **Champion and challenger**: a new model wins only on the same frozen test, with a bootstrap interval over site-days.
- **Gates**: a data gate (1,000 dots, 30 photos, 5 site-days, 3 sites), a model gate (median error within the two-person gap, bias within ±5 %), and a stop rule when birds are too small to learn from.
- Switching a sector from notebook to tool needs three monthly counts in a row with 80 % of rows agreeing within 10 %, and then a human decision.
</details>

<details open>
<summary><b>⚙️ Optimisation</b></summary>

- **How much of a flock to dot**: a Lagrangian allocation minimises the error of a day's total under a time budget. Finding: a different share per flock size cut that error by only 1.8 %, so the plan keeps one share and shows the real trade-off instead (10 %: 64 min and 18.9 % error per site-day; 15 %: 89 min and 15.0 %; 30 %: 164 min and 9.7 %).
- **Which photos a second person dots**: a 0-1 integer programme (SciPy `milp`) maximises coverage of sites, people and densities under a weekly minutes budget; on a 14-photo case it matched the best of all 16,384 subsets.
- **The detector's score cut-off** is tuned on validation site-days only: 2.1 % median error against 8.0 % for a single cut-off and 10.4 % for the usual best-F1 choice, in a test with truly different densities.
- **Why not reinforcement learning yet**: there is no sequential decision with a reward; a bandit choosing which photos get model dots would make scored photos easier than the real mix. The conditions for trying one later are written down. See [`docs/optimization.md`](docs/optimization.md).
</details>

<details open>
<summary><b>👁️ Computer vision</b></summary>

- **Few-shot counter**, fully on the phone: difference-of-Gaussians blobs at the bird's size, rotation-invariant colour-ring descriptors, and a ratio test against background samples. 29 found for 36 pelicans (83 % real birds) and 52 for 54 birds of three species (88 %), in under 0.2 s.
- **Species suggestions** from each bird's colour, brightness and shape, with a confidence margin: on side views, sizing birds by their height in the photo brought wrong suggestions from 36 % to 11 %, and to 1.8 % above the margin.
- **Series overlap** by phase correlation, fused with the compass angle (field of view 2 × atan(36 / 2f₃₅)); a warning when the two disagree.
- **EXIF and XMP** read offline, plus the sun's height and bearing for a light verdict per photo. See [`docs/auto-count.md`](docs/auto-count.md) and [`docs/capture-protocol.md`](docs/capture-protocol.md).
</details>

<details open>
<summary><b>🗺️ Geospatial</b></summary>

- Routes modelled as strips (a path with a side and a reach), fixed posts as fans, zones as polygons; overlaps and uncovered water computed on a 25 m raster in hectares against OpenStreetMap water.
- Each photo's ground footprint as a wedge from position, compass and lens, used to flag photos taken off-route and double counts between neighbouring routes.
- Sentinel-2 satellite imagery as a background, aligned with the park's lakes and boundary and kept on the phone for the field.
</details>

<details open>
<summary><b>🏗️ Systems and security</b></summary>

- One self-contained HTML file (fonts, spreadsheet writer, species list, official template and examples inlined) cached by a service worker; photos in IndexedDB.
- A send queue that deletes nothing until the server answers `ok`; retries on signal.
- Cloudflare Worker with D1 and KV on the free plan; photos streamed as raw bytes to stay within 10 ms of CPU per request; the schema upgrades itself, so deploying is a paste.
- Four roles with scoped reads and writes; PBKDF2-SHA256 passcodes, lockout after 5 tries, hashed 30-day tokens; every decision logged.
</details>

<details open>
<summary><b>🤝 Product and change management</b></summary>

- A learning period that keeps the hand count official while the data builds up, and a per-sector transition panel for the colonel.
- Guided examples on real photos, a walk-through of what happens after dotting (send, captain, colonel, IWC file), and a tour for each role.
- Accessibility for sun and boats: Atkinson Hyperlegible type, 17 px body text, 56 px buttons, one primary action per screen; French, English and Wolof.
- A written census plan, role by role, from two weeks before to the monthly counts after: [`docs/census-workflow.md`](docs/census-workflow.md).
</details>

---

## 5. 🧪 Evidence and honest limits

**On real Djoudj photos** (December 2026, the photos in this README):

| Photo | Tool | What happened |
|---|---|---|
| Pelicans from a boat | 6 examples, one bird size | 8 found, all real, of about 14 visible: the far, smaller birds are missed |
| Same photo | 6 examples, a near and a far size box | **11 found, all real**: the photo is searched in bands, each with its own bird size |
| Backlit ducks and waders | 7 examples | 61 found of roughly 250, and about 18 false finds on wet mud |
| Same photo | 18 examples, counting area limited to the water | About 180 found |

<img src="docs/img/auto_real_pelicans.jpg" width="49%"> <img src="docs/img/auto_real_ducks.jpg" width="49%">

What these tell us, and what changed:
- **Side views are much harder than drone views.** This confirms why people dot every bird in the first season and the tool only suggests. It also led to a fix: with a near and a far size box, the counter now searches the photo in bands of bird size (8 to 11 of 14 pelicans, no false finds). Drawing the counting area keeps it off the mud.
- **Photos sent over WhatsApp lose their time, place and compass direction.** The park's photos must travel as original files (or be dotted on the phone that took them), or route checks and light warnings cannot work.
- **Backlight turns birds into silhouettes.** The app warns about it from the sun's position, and species are judged by shape and size rather than colour.

**Automated tests**: more than 20 suites, all passing before each merge, including a ranger's whole session through the real server code, every role's tour, the IWC sheet's 18 columns, and the statistics' interval coverage.

**Not yet tested**: training the detector on real data (there is none yet; it starts with the 15 January census), and the Wolof words, a draft waiting for a native speaker.

---

## 6. 🛣️ Roadmap

1. **15 January 2027 census**: first real season; notebook official, photos dotted and compared.
2. **Monthly counts**: each month adds one point per sector to the transition panel.
3. **First detector round** once the data gate passes: fine-tuned on promised areas only, scored on frozen site-days.
4. **Model in the app** only after the model gate and a human decision, shown on half of new photos so the other half keeps scoring it honestly.

---

## 7. 🚀 Use it or set up your own copy

**Try it now**: open the [app](https://jainamtjain.github.io/comptage-oiseaux/), add it to the home screen, and play the guided example *Plusieurs espèces*. Without an account it runs in try mode: everything works and nothing is sent.

<details>
<summary><b>Set up your own copy for your park (about 30 minutes, free, no card)</b></summary>

**GitHub (the app)**
1. Fork this repository. In the fork: *Settings > Pages > Source: GitHub Actions*.
2. *Actions > publish-app > Run workflow*. The app is at `https://<you>.github.io/comptage-oiseaux/`.

**Cloudflare (the team server)**
1. Create a KV namespace `comptage-inbox` and a D1 database `comptage-db`.
2. Create a Worker `comptage-inbox`; bind KV as `INBOX` and D1 as `DB`; paste [`backend/cloudflare/worker.js`](backend/cloudflare/worker.js) and deploy. The Worker creates its own tables.
3. Open `<worker address>/setup-admin` once: it creates `ADM-01` and shows a temporary passcode one time. Then `<worker address>/setup` once for the learning run's read key.

**Connect them**
1. In the fork, add the secret `INBOX_READ_KEY`.
2. Put the Worker address in `config.json` and commit. Phones pick it up on their next open.
3. Create the colonel, captains and eco guards from the app (*Équipe > Personnes*).

| Piece | Free allowance | At the limit |
|---|---|---|
| GitHub Pages and Actions | public repositories | none in practice |
| Cloudflare Worker | 100,000 requests a day | refused; phones retry later |
| Workers KV | 1 GB, 1,000 writes a day (about 500 photos) | refused; phones keep the item |
| Satellite tiles (EOX) | free | kept on the phone after one download |

When storage passes 750 MB, the weekly run removes the oldest photos it has already copied. Dots and counts are never removed.
</details>

<details>
<summary><b>Repository map and tests</b></summary>

| Path | What it is |
|---|---|
| `src/app.html`, `src/style.css` | Screens, words (FR, EN, WO), touch handling, the photo flow, send queue |
| `src/engine.js` | Counting maths, automatic count, species suggestions, the IWC sheet writer |
| `src/estimate.js` | Estimators with uncertainty (same numbers as `backend/estimate.py`) |
| `src/geo.js`, `src/sectors.js` | Routes, posts, zones, overlaps, coverage, the map and satellite |
| `src/team.js` | Accounts, roles, validation, What's new, hand-off, tours |
| `backend/cloudflare/worker.js` | The team server |
| `backend/ramp.py`, `optimize.py`, `train_detector.py` | Back office, optimisation, detector training |
| `.github/workflows/` | The twice-weekly learning run and the app's publication |
| `docs/` | Census workflow, field methods, capture protocol, statistics, optimisation, automatic count |
| `AGENTS.md` | Everything a new developer (human or AI) needs: history, decisions, formats, rules |

```bash
python3 build.py                          # src/ -> dist/ (one HTML file, service worker, manifest)
pip install playwright openpyxl numpy pandas scipy && playwright install chromium
npm i -g wrangler                         # runs the real server code locally, no account needed
python3 test/ui_walk.py                   # a ranger's whole session, phone -> local server -> weekly download
node test/auto_count_test.js              # the automatic count on the example photos
python3 test/team_test.py                 # roles, passcodes, scopes, events, submissions
# the full list of suites is in AGENTS.md, section 10
```
</details>

---

## 🙏 Credits and licence

- **Partners**: Wetlands International Afrique and the Direction des Parcs Nationaux du Sénégal (DPN), whose teams shaped every screen.
- **Field photos**: Djoudj National Bird Park, December 2026.
- **Guided examples**: *AWPE Pigeon Lake 2020* from [DeepForest](https://github.com/weecology/DeepForest) (Weecology, MIT); EverWatch benchmark (Garner, Weinstein et al., CC0, Zenodo [11165946](https://zenodo.org/records/11165946)).
- **Maps**: © OpenStreetMap contributors (ODbL); Sentinel-2 cloudless 2016 by EOX (CC BY 4.0, contains modified Copernicus Sentinel data).
- **IWC Count results data Form**: Wetlands International. **Fonts**: Atkinson Hyperlegible Next, Archivo (SIL Open Font Licence). **Spreadsheet writing**: JSZip (MIT).

Code under the MIT licence, so any census team can use and adapt it.

Built by [Jainam Jain](https://github.com/JainamTJain) ([LinkedIn](https://linkedin.com/in/jainamtjain)) with Wetlands International Afrique and the DPN.
