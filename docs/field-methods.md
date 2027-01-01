# Field methods: sectors, lines of sight, hidden birds, shadows, and the gradual move

Written January 2027, after the Djoudj visit (27 December 2026). A captain said the breeding grounds are where counts
go most wrong; drones remain possible there. The owner asked how to make each eco guard's line of sight geographically
exact with no overlap, how to photograph around a group so that no bird hides behind another, how to avoid shadows,
how to count birds hidden in trees, and how to move to the tool over time. The DPN promised its sector maps and lines
of sight; until they arrive, the park map comes from OpenStreetMap and sectors and lines are drawn in the app.

## 1. Sectors and lines of sight

**Why.** Large sites are split into count units that one person can cover, with fixed boundaries, all counted at the
same time. Synchronised counts reduce the chance of birds being counted twice or missed (BTO WeBS Core Counts).
Wetlands International's guidance on digitising count units says the boundaries should be the area actually covered.
Senegal's census covers 37 sites split into about 219 counting sectors (Ministry, 15 January 2026).

**What the app stores** (D1, `backend/cloudflare/schema.sql`):
- `sectors.geo`: `{area: [[lon, lat], ...]}`, drawn by the colonel or an administrator (`POST /sectors/geo`).
- `lines`: one row per line of sight: `path` (the points followed, by boat or on foot; one point for a fixed post),
  `side` (`both`, `left` or `right` of the direction of travel, or `area` for a zone), `reach` (metres counted from the path), `fan`
  (fixed post only: `[from, to]` bearings, clockwise from north). A captain saves his sector's lines in one call
  (`POST /lines` with the sector's `version`); colonels and administrators may save any sector's. If the version is
  stale, the Worker answers 409 with the current lines. Each save keeps the previous lines in `lines_history`.
- `users.line`: the line an eco guard follows (`POST /assign`). Moving someone to another sector, or disabling the
  account, clears it; removing a line unassigns whoever followed it. A person follows at most one line: assigning
  moves them.
- **Drawing from the office.** A captain or the colonel often draws far from the park. Adding a line, post, zone or
  sector area scrolls the map into view and asks for taps on the map. Precise mode places a point under a fixed
  crosshair. "Ajouter ma position" is for the field, and says when location cannot be used. Coordinates can be
  pasted; a GPX, KML or GeoJSON file can be imported. "Partager l'eau du secteur" splits the water into zones that
  do not overlap. Without signal, edits stay as a local draft until they can be sent.
- Every record (`v.line`) and photo session (`meta.line`) keeps the line its author followed that day.

The Worker adds these columns and the table itself when it starts (`ensureSchema`), so pasting the new `worker.js`
over the old one is enough. It also adds the review and exclusion columns of December, if they are missing.

**Geometry** (`src/geo.js`, tested by `test/geo_test.js`):
- Positions are projected to a flat local grid in metres around the park centre (equirectangular). At Djoudj's size,
  the error is under 0.1 %, far below a phone's GPS error of 5 to 15 m.
- A line's *strip* is the ground within `reach` of its path, on the chosen side, or, for a fixed post, within `reach`
  and inside its fan.
- Areas are measured on a raster of square cells (25 m; 50 m for sector coverage). A cell counts when its centre is
  inside the shape. This is robust with any shape and fast enough on a phone.
- **Overlap** between two lines: the area of the cells both strips cover, in hectares. Two strips covering the same
  water means the same birds counted twice. The test case (two parallel lines 300 m apart, reach 200 m) gives 22 ha:
  the expected 20 ha plus the rounded ends.
- **Coverage**: water cells inside the sector's area that no strip reaches. They are drawn hatched in red: birds
  there will be missing. "Water" is OpenStreetMap lakes and wetlands, plus channels given a 40 m width. Water bodies
  at Djoudj change with the flood and the sluices, so trust the field too.
- **Lines leaving their sector**: the share of a strip outside the sector's area.

**Photos.** When the camera records position and direction (EXIF GPS and `GPSImgDirection`, already read on the phone),
each photo gets a *wedge*: from its position, along its direction, as wide as its lens (field of view from the 35 mm
focal length: 26 mm gives about 69°), up to 400 m. Without a direction, only the ground within 150 m around is used.
- In **À valider**, a photo taken more than 150 m from its author's line, or whose wedge falls at least 15 % into
  another line's strip, is flagged. The photo view shows a small map of the line and the wedge. These are hints, not
  blocks: boats drift, and GPS errs.
- **Possible double counts** now consider place as well as time: two entries of the same species, same day, within
  60 minutes, by two people, are grouped if they are in the same sector, or in two sectors when both photos look at
  the same ground (boundary cases). Each group says what the photos show: same place (share of overlap), or different
  places ("probably not a double count"). The reviewer still decides.

**Limits.** Untested on real Djoudj photos and real phone compasses. Phone compasses can be off by 10° or more near
metal (a boat's engine), so a wedge can point slightly wrong; the 15 % threshold and the 150 m tolerance are starting
values to tune with field data. The OpenStreetMap water is a snapshot of 1 January 2027.

## 2. Around the group, and birds hidden behind others

Walking around a group does not work for counting: each bird is seen from a new angle and cannot be matched from one
photo to the next, so birds get counted twice. Instead, a **second view** of the same group from another fixed point,
roughly at a right angle, taken within minutes ("Autre angle du même groupe", offered after saving a photo):
- The second view's records carry `v.grp` = the first photo's id. `mergeViews` (engine.js) keeps, for each group and
  species, **the larger view, never the sum**. It is applied in the IWC writer and in the team's species table.
- The check step shows both numbers and the hidden share in the weaker view, `(larger − smaller) / larger`.
- Ground counts from vantage points can miss many roosting birds in "blind zones", which drones can see (Aalborg
  University study of Wadden Sea high-tide roosts). For dense groups and colonies, the guide points to the drone.

## 3. Birds in trees

Herons, egrets, cormorants and darters perch in acacias and tamarisks, and some stay hidden in the leaves whatever the
angle. Three tools:
- **"Dans les arbres"** at the check step (`v.where = trees`): the count is a minimum, and the guide asks for a second
  view. `where` can also be `colony` or `flight`; each shows a short instruction.
- **Roost arrivals** in the notebook entry screen ("Arrivées au dortoir"): birds counted as they fly in to roost trees
  in the evening, saved with `v.where = roost` and QUALITY −1 (an estimate). Flight-line counts were evaluated on 13
  mixed heronries: totals for all colonies were within 10 % of nest numbers, but single colonies varied more, so the
  method suits regional totals better than one colony (Erwin 1981). Repeated flight-line surveys of Reddish Egrets
  varied by 61 % for 1-hour surveys, 18 % for 2 hours and 14 % for 3 hours, so the guide asks for two to three hours.
- **Drone from above** for tree colonies, at 60 m or more. UAS counts and flush counts gave lower pair estimates than nest
  counts and flight-line surveys in a mixed egret colony, but took far less time (6 and 8 minutes against 84 and 90)
  (Prosser et al. 2023). Visual occlusion by the nesting substrate biases aerial counts of tree-nesting waders
  (Williams et al. 2008), so a drone count of a tree colony is also a minimum.

## 4. Shadows

- Boats: sun behind the observer, otherwise silhouettes (already in the light verdict, `back`).
- Drones: sun at least 30° high or thin cloud; accuracy on decoys was highest around midday, when shadows were shortest
  (Jones et al. 2023). The photo warns under 30° (`longshadow`), the guide's drone hours use the same 30°.
- Never dot a shadow; the "Ombres" display setting lightens dark areas on screen only.

## 5. Moving to the tool over time

The steps in the guide ("Passer peu à peu à l'outil") and the colonel's panel in **Résultats** ("Passage progressif,
par secteur"):
1. **Learning**: fewer than 10 photo rows with a notebook count in the sector. The notebook is official.
2. **Comparison**: each month, rows of 50 birds or more are compared with the notebook (agreement within 10 %; 15 %
   for grid squares).
3. **Gate C reached**: three consecutive months at 80 % or more, with at least 5 such rows each month.
4. **Decision**: nothing switches by itself. The colonel and Wetlands International decide per sector.

## 6. The interface (design system v4)

A tab bar on phones (Accueil, Carte, Relevés, Équipe or Mon travail, Envoyer) and a dark rail on laptops; the bar hides
while a photo is dotted, a notebook count typed or the guide read. The live map of the park replaces the stock photo as
the home's signature: the "Mon poste" card on phones, the left half of the home on laptops. The rules of v3 stand.
The design review used the MIT-licensed `ui-ux-pro-max-skill` tables (touch targets of 48 dp, 8 px spacing between
targets, 4.5:1 contrast, inline errors) as a checklist, read as data; none of its code is in the app.

## Sources

- British Trust for Ornithology, WeBS Core Counts methods: synchronised counts at large sites divided into sectors
  reduce double counting and missed birds. bto.org/node/67610
- Wetlands International South Asia, "How to digitize site (counting unit) boundaries for the International Waterbird
  Census sites": boundaries should reflect the area actually covered.
- Wetlands International (2010), *Guidance on waterbird monitoring methodology: Field protocol for waterbird counting*.
- AllAfrica, 16 January 2026 (fr.allafrica.com/stories/202601160474.html): 37 sites and 219 counting sectors in Senegal's census.
- Erwin, R.M. (1981). Censusing wading bird colonies: an update on the "flight-line" count method. *Colonial
  Waterbirds* 4. doi:10.2307/1521120
- Development of a survey protocol for monitoring Reddish Egrets, *Waterbirds* 40(4), doi:10.1675/063.040.0405
  (variance of repeated flight-line surveys by duration).
- Prosser, D.J. et al. (2023). A comparison of survey methods for a mixed-species egret colony (UAS, flush counts,
  flight-line surveys, in-colony nest counts). USGS publication 70240637.
- Williams, K.A. et al. (2008). Visual bias in aerial estimates of colonially nesting wading birds. (Everglades;
  occlusion by nesting substrate.)
- Aalborg University: *Monitoring roosting waterbirds: the use of drones to overcome the challenge of hidden
  individuals in blind zones on intertidal flats*.
- Jones, et al. (2023), *Ecosphere*: decoy count accuracy highest around midday with short shadows.
- OpenStreetMap contributors, ODbL 1.0: park boundary (relation 5344007), lakes, wetlands and channels, extracted
  1 January 2027 (`src/assets/djoudj_map.json`).
