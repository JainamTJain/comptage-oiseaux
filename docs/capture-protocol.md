# Taking photos that can be counted

The in-app guide ("Bien photographier") is the short version of this page. Here are the reasons behind each rule, and what the tool does to catch mistakes.

## 1. One photo from a phone

| Rule | Why |
|---|---|
| Stop the boat (or let it drift) and hold the phone level with both hands | Motion blur merges neighbouring birds; a tilted horizon makes series harder to join |
| No digital zoom; use 1× or an optical 2×/3× lens | Digital zoom crops and enlarges: it adds pixels but no detail. The tool can enlarge too, and shows the real pixels |
| Tap the group to focus; darken slightly if white birds are burnt out | A burnt-out white bird has no edges left to separate it from its neighbour |
| Three shots in a row; keep the sharpest | Cheap insurance against blur from the boat |
| Sun behind you; avoid full midday sun for side views | Hard overhead light flattens colours and species look alike (seen at Djoudj at 15:30 on 27 Dec 2026) |
| Photo first, notebook second; one photo = one group = one notebook line | Keeps the notebook count independent of the dots |

What the tool checks, from the photo file (EXIF), offline: digital zoom ratio (warns above ×1.05), shutter time (warns slower than 1/250 s on side views), the sun's height and bearing at the time and place of the photo, and whether the camera faced the sun.

## 2. A group too wide for one photo: a series

Stand at one point and turn; do not move the boat or walk. Start before the first bird, finish after the last, keep about a third shared between successive photos, keep the horizon level, and take the whole series in under 15 seconds. One notebook line for the series.

**Why one point.** Turning on the spot is a pure rotation: every object, near or far, moves by the same amount in the photo, so the shared part lines up exactly. If the camera moves sideways between shots, near birds shift more than far ones (parallax), and no single boundary can separate "already counted" from "new".

### Fixed landmarks, and how they mislead

A distant landmark in the shared part (a dead tree, a post, a bush, a bend of the bank) shows where the previous photo ends. It can mislead in three ways:

1. **Parallax.** If the boat drifted, near birds moved against the far landmark: birds at the boundary are counted twice or missed.
2. **Look-alikes.** Two dead trees, two bushes: the wrong one is picked.
3. **Landmarks that move.** A canoe, cattle, a resting bird.

So the tool does not rely on the landmark alone. After "Next photo of the same series" it estimates the shared part twice, independently:

- **From the pixels.** Both photos are reduced to grey images 192 px high. The tool compares them to find how far the scene moved. It uses phase correlation from the statistics layer (`EST.phaseShift`) when that layer is present. Otherwise it correlates column profiles of edge strength, which is enough for a level panorama. A score well above the background noise (a z-score over 3.5) is required.
- **From the compass.** When the phone records the direction of each photo (EXIF `GPSImgDirection`) and the lens's 35 mm focal length (`FocalLengthIn35mmFilm`), the horizontal field of view is `2·atan(36 / (2·f35))`. The shared fraction is then `1 − |turn| / field of view`.

The two estimates are fused as follows. When both exist and differ by more than 15% of the width, the ranger is warned and shown the end of the previous photo beside the start of the new one, with the estimated boundary dashed. The pixel estimate is more precise and is used when it is confident. The compass estimate is used when the photos are too plain to match. When neither works, the ranger greys the shared part by hand with "Part already counted".

The shared part is placed on the left of the new photo when the turn is to the right, and on the right otherwise. It goes through the existing overlap tool, so those birds cannot be dotted and do not count.

Tested in `test/series_test.py` on a synthetic panorama: the true shared fraction was 0.333 and the pixels found 0.333. The compass agreed; a compass 41° off was flagged; a blank photo fell back to the compass.

### Walking around the group

This is not a way to count. From a new side each bird looks different and cannot be matched to the earlier photos, so birds get counted twice. For a deep group where birds hide behind others, take a second series from another point at roughly a right angle and note it "view 2". The two views are not added. Their difference measures the hidden share. Pairs of boat and drone counts of the same group go further: they give a correction ratio with an interval (`ratioEstimate` in the statistics layer).

## 3. Drones

| Rule | Evidence |
|---|---|
| Camera straight down, full resolution, no digital zoom | One size for every bird, so no far size box is needed; the tool detects drone photos from the make and gimbal pitch and skips that step |
| Take off away from the colony, climb, then approach; stay at least 60 m above the birds; stop if birds flush | Mixed waterbird colonies in Texas showed no increase in colony-wide flight at 61 to 122 m, but a 53% higher disturbance score at 46 m (Barr et al. 2020, *Scientific Reports* 10:3781). Seabird guidance: take off, land and change altitude at least 50 m from the colony (Edney et al. 2023, Oxford best-practice review) |
| At 60 m a 48 MP drone sees about 1 cm per pixel | The tool computes the ground pixel size from the relative altitude (DJI XMP) and the 35 mm focal length: `GSD = altitude × 36 / (f35 × long side in px)`. It warns above 2.5 cm per pixel |
| Fly mid-morning to mid-afternoon, or under thin cloud; avoid a very low sun | With decoys of known number, human counts from drone photos were most accurate around midday, when shadows were least pronounced (Jones et al. 2023, *Ecosphere*). Long shadows touch in a packed colony and get dotted as birds; a long shadow can help name a single bird by its silhouette, but it hurts counting |
| Exposure −0.7, shutter 1/1000 s, hover two seconds per photo | Keeps white plumage from clipping and removes motion blur |
| Large colonies: photos that follow each other without overlap, or mark the shared part | Drone colony protocols fly about 70% overlap for mosaics and count by grid quadrats (Lyons et al., EcoEvoRxiv); the app's work grid is the same idea inside one photo |

The guide also shows today's best hours, computed offline from the sun's path at the site. For boats and side views it takes a sun between 8° and 35°; for drones looking down, a sun above 30°. At Djoudj in mid-January that gives about 08:20 to 10:30 and 16:00 to 18:10 for boats, and about 10:05 to 16:30 for drones.

## 4. On the phone: seeing dense flocks

- **Full resolution.** The working image is capped for memory (4,096 px in the learning period). When the original file is larger and the ranger zooms past the working pixels, the original is decoded once: up to 8,192 px with 8 GB of memory, 6,144 px with 4 GB, otherwise 4,096 px. The visible part is then drawn from it. Dots stay in working coordinates. The original stays on the phone (files up to 30 MB) so that a reopened photo keeps its detail; it is never uploaded.
- **Sharp pixels.** From three screen pixels per photo pixel upward, smoothing is turned off. Two touching birds stay two blocks of colour instead of one blur.
- **Display adjustments** (screen only): Auto stretches the 1st to 99th percentile of brightness in the visible part; White birds darkens highlights; Shadows lifts darks; Contrast; Grey. The saved photo, the counter and the species features always read the untouched pixels.
- **Marks.** A dot, a thin cross with an open centre (like the plus-sign counters the teams use today), or a ring. The size is adjustable. Holding the eye button (or the H key) hides every mark, to check the birds underneath.
- **Work grid.** The photo or outline is split into cells of a few dozen birds each. The ranger finishes cell by cell ("Cell done", "Next cell"), and finished cells are tinted. This is the same idea as the quadrats of drone colony counts.
- **100% zoom** (key 1): one photo pixel per screen pixel.
