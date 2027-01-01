# The census, from start to end: who does what, when, and what the app does at each step

Written for the 15 January 2027 census and the monthly counts after it. It follows each person through the days before, the day itself and the days after, and names the screen used at each step. During the transition the **notebook (hand count) stays official**; the app's dots are compared with it and become official only when the gates pass and the colonel and Wetlands International decide (`docs/field-methods.md`, section 5).

## The people

| Role | Who | Their screens |
|---|---|---|
| Admin | Gabin (Wetlands International Afrique), Jainam | Everything, plus Secteurs and Journal |
| Colonel | Park conservator (COL-1) | The whole park: Carte, Équipe, Résultats, Personnes, Transmettre la fiche |
| Captain | One per sector (seven sectors) | His sector: Carte (lines and zones), À valider, Résultats, Personnes, Nouveautés |
| Eco guard / DPN agent | Counts in the field | Accueil (Mon poste), Carte, Pointer une photo, Reporter le carnet, Mon travail, Envoyer, Nouveautés |

## Two weeks to one week before

1. **Admin:** pastes the latest `worker.js` into the Cloudflare dashboard and deploys; checks the app's address opens the new version (close and reopen the app once: the service worker updates it). Creates or checks the colonel and captain accounts.
2. **Colonel, Carte:** turns on **Satellite**, draws the seven sector areas on it (Dessiner la zone du secteur). The satellite shows channels and wetlands the plain map misses.
3. **Each captain, Personnes:** creates an account for every eco guard of his sector and hands each person their code and temporary passcode on paper.
4. **Each captain, Carte:** for every eco guard, adds a **line** (a route by boat or on foot, with the distance counted and the side), a **fixed post** (a mirador, with the fan it looks into), or a **zone** (an area drawn on the satellite), and assigns it. The checks under the map must end clean: no overlap between two guards, water left uncovered shown hatched, no line leaving the sector, no guard without a line.
5. **Each eco guard, on his phone, on Wi-Fi:**
   - opens the app, adds it to the home screen, signs in, chooses his passcode;
   - plays the guided example (**Plusieurs espèces**, about 5 minutes), then **Et ensuite ? Envoyer et valider**, which walks through sending, the captain's check, the colonel's sheet and the IWC file;
   - in Carte, turns on Satellite and taps **Garder le satellite pour le terrain**, so the map works with no signal;
   - opens **Mon poste** and reads his line and its rules.

## Three days before: the rehearsal

Each eco guard photographs two groups near the base, dots them, types the notebook number, saves and sends. Each captain validates one and returns one with a note; the guard sees it in **Nouveautés**, corrects it (Corriger) and resends. The colonel opens Résultats and downloads a test sheet. This finds every missing account, forgotten passcode and empty battery before the day that matters.

## The day before

Captains confirm who covers which line (Carte, list under the map). The colonel sets the count hour for every sector (all sectors count at the same time, so birds that move are not counted twice or missed). Phones charged, power banks, free storage for about 200 photos each.

## Census day, in the field (morning)

- The **notebook count is done exactly as usual**: it is the official number.
- For each group, the guard also takes a photo (or a series for a wide group, a second view from another point for a deep group; guide: Bien photographier). The phone records time, place and direction.
- Birds in flight are not photographed for counting; a group that lands in the guard's strip is. Roosts are counted in the evening as arrivals (Reporter le carnet, Arrivées au dortoir).
- **Carte, Où suis-je ?** says whether the guard is inside his strip or zone.
- Nothing needs signal in the field.

## Census day, at base (afternoon)

**Eco guard, Pointer une photo**, for each photo:
1. Species, bird size, the area counted.
2. Dot every bird (learning period: the tool shows nothing while you dot, so your count stays independent).
3. **J'ai fini.** The **Comptage automatique** appears: the tool's own count, learned from your first birds, with pink rings where it found birds you did not dot. Tap the real ones, then J'ai fini again: the estimate with its range appears. Your dots stay the number.
4. Type the **notebook number** in the Carnet column (this is what makes the comparison and the official sheet possible), choose where the birds were (water, trees, colony), tick the promise, save.
5. Groups with no usable photo: **Reporter le carnet** (the notebook number only).
6. **Envoyer** as soon as there is signal (base Wi-Fi). Everything waits safely on the phone until then; nothing is lost if the phone stays offline for days.

**Mon travail / Nouveautés** then shows each photo's status: En attente, Validée, Renvoyée (with the captain's reason and note), Refusée.

## Census day, evening: the captain checks

**Captain, Nouveautés:** "DJ-03 a envoyé 4 photos, 212 oiseaux", and the line "À valider : N photos" until the list is empty.

**À valider** (photos with warnings first): for each photo he sees the dots, the species, the notebook number against the dots, the tool's automatic count and estimate, the time spent, the light, and a small map of the guard's line with what the photo saw (a photo taken far from the line, or looking into a neighbour's strip, is flagged). He then:
- **Valide** when the dotting is right;
- **Renvoie à l'agent** with a reason (birds missed, wrong species, blurred, double count, other) and a note; the guard gets it in Nouveautés and corrects it;
- **Refuse** a photo that cannot be used (it leaves the sheets).

He also decides the **possible double counts** between neighbouring lines (same species, same day, photos that saw the same ground): the sheet keeps one.

## The days after: the colonel closes and hands over

**Colonel, Résultats:** the park sheet by species and by sector, the notebook against the dots per sector, and the transition panel.

**Transmettre la fiche** (January census, or a monthly count with its month):
1. A checklist, each line with a button to fix it: photos still waiting, photos returned and not corrected, double counts not decided, sectors with no data, photos without a notebook number. Each can be accepted with a short note.
2. For each sector, the official numbers: **Carnet** (the default while the sector is learning or comparing) or **Points** (only once the colonel and Wetlands have decided for that sector).
3. The app builds the **IWC sheet** (Wetlands International's own template, columns unchanged) for the park and for each sector, from validated photos only, downloads it, and records the hand-off (who, when, which numbers, totals, the file's fingerprint). Every captain sees "Fiche transmise" in Nouveautés.
4. **The last step stays human:** iwc.wetlands.org has no upload interface for apps, so the project lead signs in there, uploads the file and keeps the confirmation. For monthly counts, the file goes to the DPN as the colonel usually sends it.
5. Any change to a record after the hand-off is flagged "modifié après transmission" in the sheets and in Nouveautés, so the two files never silently disagree.

## Every month after January

The same chain, lighter: no new accounts, lines kept unless the water has moved (captains redraw on the satellite), a monthly count chosen in Transmettre la fiche. Each month the transition panel adds one point per sector; a sector passes gate C after three months in a row with 80 % of rows of 50 birds or more agreeing within 10 %. Nothing switches by itself.

## What the app cannot do, and the workaround

| Need | Limit | Workaround |
|---|---|---|
| A buzz on the phone when the app is closed | Push notifications need a push server; every free option adds an outside service | Nouveautés when the app opens and every 2 minutes while it is open; optional phone alerts while it is open; captains agree a check time each evening |
| Upload straight to iwc.wetlands.org | No interface for apps | One download, one upload by the project lead |
| The DPN's own sector maps | Not shared yet | Sectors, lines and zones drawn on the satellite; redraw when the DPN maps arrive |
| Counting birds in flight | Not from a photo | Notebook only |
