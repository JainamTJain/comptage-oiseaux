# Comptage Djoudj: a phone app and a self-running learning loop for the waterbird census

Rangers photograph each flock in the field, dot every bird on the phone back at base, and the app writes the official IWC "Count results data Form" (January 2026 version). Every dotted photo is sent, when there is signal, to the project's Google Drive. Every Monday a GitHub workflow collects the new photos, checks their quality, and, once there are enough, trains and scores a bird detector. Nobody's personal computer is involved after the one-time setup below.

## What is in this folder

| Path | What it is |
|---|---|
| `src/app.html` | The app's screens, words (French and English), touch handling, guided steps, sending queue, files. |
| `src/engine.js` | The counting maths (brightness counter, learning from taps, example photo) and the IWC sheet writer. Unchanged by the redesign; covered by the tests. |
| `config.json` | Where phones send their data: `upload_url` (the inbox address) and `token` (the shared key). Empty means "send by file only". |
| `build.py` | Builds `dist/` from `src/`: inlines the font, JSZip, the IWC form, the species list, the engine and the config. |
| `dist/` | The built app, served on GitHub Pages: `index.html`, `sw.js`, `manifest.json`, two icons, and `status.json` (rewritten every week by the pipeline). |
| `backend/apps_script/Code.gs` | The inbox. Runs on Google's servers and saves each upload in the project's Drive folder. |
| `backend/fetch_drive.py` | Downloads every upload from Drive and rebuilds the phone's own export format. |
| `backend/ramp.py` | The back office: merge, two-person agreement, frozen site/day split, honest scoring, reconciling eye, dots and model, gates, stop rule, status. |
| `backend/train_detector.py` | Fine-tunes the public DeepForest bird model on the rangers' dots. |
| `backend/state/` | What the pipeline must remember between weeks: the frozen test split, the champion model's report, the last gate. Small text files, no photos. |
| `.github/workflows/learn.yml` | The weekly learning run (Mondays 03:17 UTC, or by hand). |
| `.github/workflows/pages.yml` | Publishes `dist/` as the app's web address. |
| `test/` | `ui_walk.py` (a new ranger's first session, with a stand-in inbox), `iwc_check.py` (the official sheet), `sim_real.py` and `runner.py` (real expert-labelled photos), `transfer_test.py` (does learning carry across photos), `sampling_mc.py` (grid sampling on 25,259 real birds). |
| `backend/test_ramp.py` | Rehearses the whole back office on made-up data where the truth is known. |

## How it fits together

```
 phone (offline app)                 Google (project's account)          GitHub (project's account)
 ───────────────────                 ──────────────────────────          ──────────────────────────
 photo -> dots -> save  ──signal──▶  Apps Script inbox ──▶ Drive folder ◀── every Monday: learn.yml
 queue waits offline                 one folder per day                      fetch -> merge -> agree -> split
                                                                             -> gate -> (train -> score)
 Send screen shows progress ◀─────────────────────── status.json on GitHub Pages ◀── commit
```

## Set up once (about one hour, by the project owner)

Use accounts that belong to the project (Wetlands International Afrique or the DPN), not a personal one, so the data and the app stay with them.

**1. The code and the app's address (GitHub, free)**
1. Create a GitHub repository, for example `comptage-djoudj`, and upload this whole folder.
2. Settings > Pages > Source: **GitHub Actions**.
3. Actions > `publish-app` > Run workflow. After a minute the app is at `https://<account>.github.io/comptage-djoudj/`.

**2. The inbox (Google Drive and Apps Script, free)**
1. In Google Drive, create a folder, for example `Comptage Djoudj - données`. Its id is the last part of its address.
2. Go to script.google.com > New project. Paste `backend/apps_script/Code.gs`. Set `FOLDER_ID` and set `TOKEN` to a long random word. Save.
3. Deploy > New deployment > Web app. Execute as: **Me**. Who has access: **Anyone**. Deploy and allow access.
4. Open the address it gives (ending in `/exec`) in a browser: it should show `{"ok":true,"service":"flock-inbox"}`.
5. Put that address and the token in `config.json`, then run `python3 build.py` and upload the new `dist/` (or edit `config.json` on GitHub and run the build locally once). Phones can also be set by hand in Settings > For the project lead.

**3. Let the weekly run read the Drive folder (Google Cloud, free)**
1. console.cloud.google.com > create a project > enable the **Google Drive API**.
2. IAM > Service accounts > Create. Keys > Add key > JSON. Download the key file.
3. In Drive, share the folder with the service account's email address, as **Viewer**.
4. In GitHub: Settings > Secrets and variables > Actions > New secret: `GDRIVE_SA_JSON` = the whole key file's text; `DRIVE_FOLDER_ID` = the folder id.
5. Actions > `weekly-learning` > Run workflow. The first run should end green and update `dist/status.json`.

**4. Phones**
1. Make a QR code of the app's address, or send it by WhatsApp.
2. Each ranger opens it once **with internet**, then installs it: Android Chrome menu > Add to Home screen; iPhone Safari Share > Add to Home Screen.
3. Check in airplane mode: open from the home screen, do the guided example, save a photo. Turn signal back on: the Send screen should reach "Everything is sent", and a new folder appears in Drive.

## After setup: what runs by itself, and what a person decides

Runs by itself: phones send when they have signal and retry every five minutes. The pipeline runs every Monday, rebuilds the dataset from every upload, keeps the same frozen test photos forever, and trains only when the data gate passes and at least 500 new dots have arrived. A new model replaces the champion only if it scores better on the frozen test. The app shows the progress (dots so far, next stage) on its Send screen.

A person decides two things, on purpose, because each changes the official counts:
1. **Ending the learning period.** When `status.json` says `model_ready` (the model's count error on the frozen test is no larger than the gap between two people dotting the same photo, and its bias is within ±5%), the project lead decides with Wetlands International whether to switch off "Learning period" on some phones. Recommended: half of new photos with suggested dots, half still dotted from scratch, so the evaluation never relies on photos the model has influenced.
2. **Putting the model into the app.** The trained weights and an ONNX export are published as release assets. Running them on the phone needs ONNX Runtime Web added to the app, which should be written and tested against the first real model; it is not in the app yet.

## Updating the app

Edit `src/app.html` or `src/engine.js`, run `python3 build.py`, push. `pages.yml` republishes; the build stamps a new cache version into `sw.js`, so phones pick up the update the next time they open the app with signal.

## Building from source

Requirements: Python 3 with `openpyxl` and `Pillow`, and npm.

```bash
mkdir -p vendor && cd vendor
npm pack jszip@3.10.1 @fontsource/inter-tight@5
tar xzf jszip-3.10.1.tgz && mv package jszip
tar xzf fontsource-inter-tight-*.tgz && mv package font
cd ..
python3 extract_species.py      # rebuilds species.json from src/iwc_form.xlsx
python3 build.py
```

## Running the back office by hand (optional)

```bash
pip install numpy pandas scipy
python backend/ramp.py merge phone1.zip phone2.zip -o data   # zips from Send > Other formats > Photos and dots
python backend/ramp.py agree data
python backend/ramp.py split data
python backend/ramp.py gate data
python backend/ramp.py reconcile data
python backend/test_ramp.py                                    # rehearsal on made-up data
```

## What was measured (23 Dec 2026)

- Real drone photos with expert labels (BirdDetector open data): the brightness counter alone put 82% to 99% of its dots on pebbles or mud; learning from about 30 to 50 taps in the same photo brought correct dots to 82% to 99%. Most of that gain comes from the counter's own corrections.
- Dots from one photo did not help the phone's tap learner on another photo (1% to 2% of dots correct), and even with half a photo fully dotted, the other half reached only 40% correct. So the phone's learner is a correction aid; real learning happens in the weekly detector training.
- On birds 7 to 8 px wide, the spot finder reached only 20% to 28% of birds. Hence full resolution in the learning period, the bird-size box, and the stop rule.
- Grid sampling on 32 real drone frames (25,259 birds): one block covering 10% missed by a median of 73%; 64 squares covering 15% missed by 9% to 14%.
- Back-office rehearsal with planted errors: `ramp.py` recovered each counter's miss rate (2.1%, 5.4%, 9.8% for planted 3%, 6%, 10%) and the model's recall (86% for planted 88%).

Not yet tested: Djoudj photos, photos taken from the ground at count distance, the Apps Script inbox and Drive download against the real Google services, and `train_detector.py` (written against DeepForest's documented interface; no PyTorch in the workspace where it was written).
