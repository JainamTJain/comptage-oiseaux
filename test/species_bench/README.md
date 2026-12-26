# Species suggestion bench (real birds, not Djoudj)

Measures `suggestSpecies` (src/engine.js) on mixed photos built from real birds of four studies: dark penguins,
white gulls, pale grey albatrosses and pied seabirds, cut from the annotated figure images of
[weecology/BirdDetector](https://github.com/weecology/BirdDetector) (aerial photos). Each photo is made twice:
from above, and as a side view (birds shrink towards the top and pack closer), the way Djoudj photographs from boats.

This is a stand-in. The birds are seen from above and pasted on another ground, so the numbers show how the rule
behaves, not how it will do at Djoudj. The real test is on Djoudj photos dotted by two people.

    git clone --depth 1 https://github.com/weecology/BirdDetector   # the figure images and their annotations
    BIRDDETECTOR_FIGURES=BirdDetector/Figures python3 build.py         # 32 photos into out/ (never committed)
    node run.js       # accuracy before and after accepting suggestions, by view and number of named birds
    node margin.js    # share of wrong suggestions against the confidence margin

Results on 26 December 2026 (5 named birds per species, "bulk" way: every bird dotted as the most common species):

| View | Bird size used | Wrong suggestions | Mislabelled dots fixed |
| --- | --- | --- | --- |
| From above | one size | 4.9% (margin 0.12), 1.1% (margin 0.3) | 63% / 35% |
| Side view | one size | 36% (margin 0.12) | unusable |
| Side view | size by height (near and far box) | 11.0% (margin 0.12), 1.8% (margin 0.3) | 56% / 29% |

So the app asks for a second size box on side views, and only suggestions with a margin of 0.3 or more are offered
for one-tap acceptance ("Sûres"); the rest are shown dashed, to check one by one.
