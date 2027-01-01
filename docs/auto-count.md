# Automatic count (January 2027)

## What it does

After the person taps **J'ai fini**, the check step shows **Comptage automatique**:

1. The tool takes the first birds the person dotted (up to 8, at least 2; a third of the dots on small photos) as examples.
2. It finds every blob of a bird's size on the photo (light and dark: difference of Gaussians on a reduced copy where a bird is about 7 px in radius).
3. It describes each blob by rings of colour around its centre (inner, middle, outer body, surroundings: mean and spread of R, G, B), so a bird facing another way looks the same.
4. It keeps a blob when it looks more like one of the example birds than like the background (distance to the nearest example, divided by the mean distance to the 3 nearest of 200 background samples, below 1).
5. It compares its birds with the person's: found by both, found only by the person, found only by the tool.

The birds only the tool found appear as **dashed pink rings**. The person taps the real ones (they become normal dots) and ignores the rest. With the false finds removed, **Chapman's two-observer estimate** (person = first observer, tool = second) gives the number of birds on the photo, including those that neither saw, with a 95 % interval.

After the learning period (assist mode), the same counter runs while dotting: the person dots 5 birds spread over the flock, taps **Recompter** and the tool adds the rest, which the person then corrects.

## Why it is shown only after "J'ai fini"

During the learning period every photo is training data and the person's count must be independent (settled decisions 1 and 4 in AGENTS.md). So the tool's birds are never shown while dotting. The count at the moment of the first "J'ai fini" (`self0`) is saved unchanged; the birds added from the rings are saved separately (`auto.added`), so the training pipeline can keep them apart.

## Saved with the photo

`meta.auto = {v, R, seeds, found, self0, both, onlyAuto, reviewed, confirmed, est, lo, hi, added}`. The Worker returns it in `GET /dots`, and the captain sees "comptage automatique N, estimation E" in the photo's facts. The official number in the IWC sheet stays the count of the person's dots.

## Measured (test/auto_count_test.js, test/auto_ui_test.py)

| Photo | Truth | Examples | Tool found | Of which real birds | Time (node) |
|---|---|---|---|---|---|
| Pelicans, drone, dense (`tutorial.jpg`) | 36 | 5 | 29 | 24 (83 %) | 66 ms |
| 3 species, drone, among trees (`tutorial2.jpg`) | 54 | 9 | 52 | 46 (88 %) | 160 ms |

With the person dotting 85 % of the birds and then checking the rings: estimate 38 [35, 47] for 36 pelicans; 53 [52, 58] for 54 birds (node test); 57 [54, 67] in the app test. The truth was inside the interval each time.

## Neural networks: what was tried

A generic pretrained detector (COCO-SSD, MobileNet v2, the "bird" class) was run on the same two photos, whole and in tiles of 320 and 200 px upscaled: it found **1 of 36** pelicans and **0 of 54** birds. Such networks learned birds from ground photos; drone and boat views of dense flocks are a different problem. The right network is one trained on aerial bird photos (DeepForest's bird model, MIT licence), fine-tuned on Djoudj photos dotted during the learning period: that is `backend/train_detector.py` and the gates in AGENTS.md. It is about 100 MB, too heavy for an offline phone app as it is; once it passes the model gate it would be shrunk and exported to ONNX.

## On real Djoudj photos (December 2026, sent over WhatsApp)

| Photo | Examples given | Result |
|---|---|---|
| Pelicans from a boat, side view | 6 | 8 found, all real, of about 14 visible; the far, smaller birds are missed (one bird size for the whole photo) |
| Same photo, near and far size boxes | 6 | 11 found, all real: `autoBirdsBanded` cuts the photo into bands where the bird size changes by at most a quarter and searches each with its own size |
| Backlit ducks and waders | 7 | 61 found of roughly 250 (by eye, not yet dotted), about 18 of them false finds on wet mud |
| Same photo | 18, counting area limited to the water | about 180 found |

Side views are much harder than drone views. What helps: the near and far size boxes (used by the counter since January 2027), drawing the counting area (Contour), and more examples. Tried and rejected: dropping background samples that look like the examples; it found more ducks but nearly tripled the false finds on mud. The photos had lost their time, position and compass direction on the way through WhatsApp: the park's photos must travel as original files.

## Limits

- Not yet tested on Djoudj photos. Side views from boats, with birds overlapping and of different sizes by distance, will be harder than these drone photos.
- The species guess of each found bird is not reliable enough, so the comparison counts all species together; species stay the person's.
- Chapman assumes the two observers miss birds independently. Both the person and the tool tend to miss the same hard birds (hidden, in shadow), so the estimate is best read as a minimum.
- Not used on grid samples (Échantillon) for now.
