# Statistics: from dots to a count with a range

**Résumé.** Les points posés sur une photo ne sont pas encore un résultat de recensement. Cette couche transforme les points en un nombre, avec une fourchette honnête. Elle dit aussi quand deux photos se chevauchent, comment répartir un total entre espèces quand seulement une partie des oiseaux est nommée, et comment corriger une vue de côté avec quelques paires bateau–drone. Les fonctions sont dans `src/estimate.js` (téléphone) et `backend/estimate.py` (passage hebdomadaire). Les deux donnent les mêmes chiffres. Rien n'est encore branché sur les écrans.

This note is for a reader who can follow a formula but has not studied statistics. Each section answers one question that comes up at Djoudj, states the idea in plain words, gives the formula, works a small example, says what can go wrong, and reports the coverage measured in the tests.

**Coverage** means: we invent a world where the true count is known, repeat the whole procedure at least 1,000 times, and count how often the stated interval contains the truth. A 90% interval should contain the truth about 90% of the time. The tests accept a measured rate within 3 percentage points of the stated rate. The numbers below come from `python3 backend/test_estimate.py` and `node test/estimate_test.js`.

The same inputs give the same outputs in JavaScript and Python. Shared examples live in `test/fixtures/estimate.json`.

---

## 1. Matching two lists of dots

**Question at Djoudj.** Two people dotted the same photo, or the same bird appears on two photos. Which dot of the first list is the same bird as which dot of the second?

**Idea.** A pair is allowed only if the two dots are closer than a radius `r` (half a bird, as in the rest of the project). Among allowed pairs, each dot is used at most once. Nearby dots form small groups; inside a small group the pairing that minimises the total distance is chosen exactly. A huge group, where every bird touches every other, is paired greedily from the closest pair outward, because the exact method grows with the cube of the group size.

**Method.** Neighbours are found with a spatial grid of cell size `r`. Connected groups of the allowed-pair graph are then assigned: Hungarian algorithm when the larger side has at most 24 dots, greedy otherwise.

**Worked example.** Dots A at (0, 0), (10, 0), (20, 0). Dots B at (0.1, 0), (10, 0.2), (50, 0). Radius 2. The pairs are the first with the first and the second with the second. (20, 0) and (50, 0) stay unmatched.

**What can go wrong.** If `r` is wider than the gap between neighbouring birds, two different birds can be paired. If `r` is tighter than the scatter of two people's dots on the same head, true pairs are missed and the later capture-recapture count comes out too high. Dense clumps are the hard case: the tests include one.

**Tested.** Exact positions, positions with a small jitter, a clump of 8, and a group large enough to take the greedy path. JavaScript and Python return the same pairs on the shared fixture.

---

## 2. Two people, one photo: Chapman

**Question.** One person misses some birds, and so does the other. The union of their dots is still short of the true flock. How many birds were there, and how sure are we?

**Idea.** If person 1 dotted `n1` birds, person 2 dotted `n2`, and `m` of those dots match, then person 1 found about `m / n2` of the birds that person 2 found. Turning that rate around estimates the birds neither person dotted.

**Formula.** Chapman's form of the Lincoln–Petersen estimate, which stays defined when `m` is small:

```
N = (n1 + 1) (n2 + 1) / (m + 1) − 1
variance = (n1 + 1) (n2 + 1) (n1 − m) (n2 − m) / [ (m + 1)^2 (m + 2) ]
```

The 95% interval is Chao's log-normal interval. Let `nObs = n1 + n2 − m` be the birds seen by at least one person, and `f0 = N − nObs` the estimated number seen by neither. Then

```
C = exp( 1.96 × sqrt( log(1 + variance / f0²) ) )
low  = nObs + f0 / C
high = nObs + f0 × C
```

The lower end never falls below `nObs`. Detection rates returned are `m / n2` for person 1 and `m / n1` for person 2.

**Worked example.** `n1 = 40`, `n2 = 38`, `m = 30`. Then `N = 41 × 39 / 31 − 1 ≈ 50.6`. At least 48 birds were seen. The interval sits above 48 and around 51.

**What can go wrong.** The two people must dot independently. If the second sees the first person's dots, `m` is too high and `N` is too low. Birds that both people miss for the same reason (hidden behind a neighbour) break the model: the estimate stays too low. Matching mistakes change `m` and move `N` a lot when `m` is small.

**Tested coverage.** See the table at the end. The simulation draws a known flock, lets each person miss birds independently, matches nothing by hand (`m` is known), and checks the 95% interval.

---

## 3. Two overlapping photos: union count

**Question.** One group was photographed twice, from slightly different places. Adding the two counts would count the overlap twice. How many distinct birds are there?

**Idea.** Dots of photo B are moved into photo A's frame by a shift, a scale and a rotation. Only dots inside the overlap polygon can be the same bird. Each allowed pair receives a probability from a Gaussian of the distance: close dots are likely the same bird, dots a few registration-errors apart are not. The expected number of distinct birds is (dots on A) + (dots on B) − (expected matches). Because each pair is a yes/no with its own probability, the match count is a Poisson binomial: the variance is the sum of `p (1 − p)`.

**Formula.** After matching within radius `r`,

```
p = 1                                 if sigma is ~ 0
p = exp( −d² / (2 sigma²) )           otherwise
expected union = nA + nB − sum(p)
variance = sum( p (1 − p) )
90% interval = expected ± 1.645 × sqrt(variance)
```

clamped between `max(nA, nB)` and `nA + nB`. When `sigma` is near 0, every matched pair has `p = 1`, and the expected union equals the hard matching count `nA + nB − matched`.

**Worked example.** Photo A has dots at (0, 0) and (10, 0). Photo B has the same two dots. `sigma` near 0, radius 2. Two matches, hard union 2, expected union 2, variance 0.

**What can go wrong.** A wrong transform pairs the wrong birds. A polygon that is too large lets dots outside the true overlap be matched. If `sigma` is set much smaller than the real registration error, true pairs get a low probability and the union is too high. The coverage test draws the yes/no matches from the same probabilities the estimator uses, so it checks the interval, not whether a guessed `sigma` equals the field error.

**Tested coverage.** See the table.

---

## 4. Species mix when only some dots are named

**Question.** The ranger dotted every bird, then named only some of them. How many birds of each named species are in the flock?

**Idea.** The named birds are a sample of the flock. A species that was named more often is expected to own more of the unnamed birds. A Jeffreys prior (half a bird of each species, before seeing any name) keeps a species that was named zero times from being declared impossible. The posterior is Dirichlet. The mean total for a species is exact. The 90% interval is read from 4,000 simulated flocks, with a fixed seed so the phone and the pipeline agree.

**Formula.** Species `i` has `k_i` named birds, `K` named birds in all, `S` species, and `U = N − K` unnamed birds:

```
mean_i = k_i + U × (k_i + 1/2) / (K + S/2)
```

When every dot is named, `U = 0`, the mean is `k_i`, and the interval has zero width.

**Worked example.** 8 birds named A, 4 named B, total 20, so 8 unnamed. Mean A = `8 + 8 × 8.5 / 13 ≈ 13.23`. Mean B ≈ 6.77.

**What can go wrong.** The named birds must be a fair sample. If the ranger names only the easy birds of one species, the mix follows that bias. Species that nobody named do not appear: the function only splits the total among the codes it was given. Suggested names from the species sorter must not be fed in as if a person had named them.

**Tested coverage.** Each of 1,000 flocks contributes three species checks. The reported rate is the share of those checks whose 90% interval held the true species count.

---

## 5. Sample squares on a large flock

**Question.** A flock is too large to dot entirely. The app lays a systematic grid of squares and the ranger dots only those squares. What is the flock size, and how wide is the uncertainty?

**Idea.** If the squares hold a fraction `m / M` of all the squares, and birds are spread evenly enough, the flock is the count in the squares times `M / m`. Squares differ, so the estimate wobbles. The variance used here is the textbook variance for simple random sampling of squares, including the finite-population correction (once every square is dotted, the variance is zero). A systematic grid usually wobbles less than a random sample of the same size, so this variance is conservative: the interval is a bit wide, which is the safe direction for a census.

**Formula.** Counts `y_1 … y_m` in the sampled squares, `M` squares in all, `ȳ` their mean, `s²` their sample variance:

```
N = (sum y) × M / m
variance = M² × (1 − m/M) × s² / m
90% interval = N ± 1.645 × sqrt(variance)
coefficient of error = sqrt(variance) / N
```

The lower end is not allowed to fall below the birds already counted in the squares.

**Worked example.** Eight squares with counts 3, 5, 4, 6, 2, 5, 4, 3, and 40 squares in all. Sum = 32, `N = 32 × 40 / 8 = 160`.

**What can go wrong.** If birds sit in a tight clump that the grid can miss or hit as a block, the real error is larger than this variance. The coefficient of error is then the number to watch. One sampled square gives a count and no variance.

**Tested coverage.** Squares are drawn at random, without replacement, from a known population, which is the sampling model the variance assumes.

---

## 6. Combining several counts of the same flock

**Question.** The notebook, one person's dots, and later a model may each give a number for the same flock. How do we combine them?

**Idea.** Work on the log scale, so a 10% miss is the same size for a small flock and a large one. Subtract each method's lean (its usual bias against double-dotted photos). Then trust each method in proportion to how little it wobbles: weight `1 / sdLog²`. This is the combination already used by `backend/ramp.py` `reconcile`. It was ported, not redesigned. The 90% range uses the same factor 1.645.

**Formula.**

```
weight = 1 / sdLog²
mu = sum( weight × (log(value) − lean) ) / sum(weight)
sd = sqrt( 1 / sum(weight) )
combined = exp(mu)
low90 = exp(mu − 1.645 × sd)
high90 = exp(mu + 1.645 × sd)
```

**Worked example.** Eye count 200 with `sdLog = 0.10` and lean `−0.05`, dots 210 with `sdLog = 0.05` and lean 0. The dots get four times the weight of the eye count, so the combination sits near 210.

**What can go wrong.** A lean measured on too few double-dotted photos moves every later flock. A method whose `sdLog` is optimistic gets too much weight. Values of zero cannot go on the log scale and are skipped.

**Tested.** The Python test rebuilds the `ramp.py` arithmetic, including rounding to a whole bird, and checks that `combineLog` matches. Coverage uses three methods with known lean and wobble.

---

## 7. Boat counts and drone counts

**Question.** Side views from a boat miss birds hidden behind others. Where the same group was counted from a boat and from a drone, how should a later boat count be scaled?

**Idea.** The ratio `R = sum(drone) / sum(boat)` is the average number of drone birds per boat bird. A new boat count times `R` is the drone-equivalent count. The 90% interval comes from a bootstrap: resample the pairs with replacement 2,000 times, take the standard deviation of those ratios, and use a Student t critical value with `n − 1` degrees of freedom. Fewer than 5 pairs sets a warning: the ratio is then a hint, not a correction.

**Formula.**

```
R = sum(drone) / sum(boat)
value = R × boatCount
```

**Worked example.** Six pairs, boat counts around 50 and drone counts about 25% higher, give `R` near 1.25. A boat count of 50 becomes about 63.

**What can go wrong.** Pairs must be the same group, counted close together in time, or birds will have moved. A ratio from pelicans does not apply to small waders. With fewer than 5 pairs the warning is the result that matters.

**Tested coverage.** Sixteen pairs per case, drone = 1.25 × boat plus a small scatter, 1,000 cases.

---

## 8. Overlap from the camera heading

**Question.** Two photos in a series: how much of the view is shared, if we only know where the camera pointed?

**Idea.** A 35 mm-equivalent focal length tells the horizontal field of view. If the heading turns by less than that field of view, the two frames still share a strip. The shared fraction falls linearly to zero when the turn reaches the full field of view.

**Formula.** Headings in degrees, as EXIF stores them. Field of view in radians:

```
hfov = 2 × atan( 36 / (2 × focal35mm) )
overlap = max( 0, 1 − |heading difference| / hfov_in_degrees )
```

**Worked example.** Focal length 24 mm: `hfov = 2 × atan(36/48) ≈ 1.287` radians, about 73.7°. A turn of 20° leaves overlap `1 − 20/73.7 ≈ 0.73`.

**What can go wrong.** Phones without a heading, or a heading that jumped, give a useless overlap. The formula assumes the camera turned and did not also step sideways. Pitch is ignored. This estimate is independent of the pixels, which is why it can disagree with section 9.

---

## 9. Overlap from the pixels: phase correlation

**Question.** Two successive photos, no landmarks marked. By how many pixels did the scene shift?

**Idea.** The same texture appears in both images, displaced. In the Fourier domain a displacement is a phase ramp. Multiplying one transform by the conjugate of the other cancels the texture and leaves that ramp. Transforming back gives a surface with a peak at the shift. The peak height divided by the mean of the surface is the confidence: a sharp peak on a flat background means the shift is trustworthy.

**Method.** Images are padded to the next power of two, the mean is subtracted, a Hann window is applied, and a radix-2 FFT is written in the source (no library). The inverse transform of the normalised cross-power spectrum is searched for its peak. A shift past half the padded size is read as a negative shift.

**Worked example.** A 48 × 48 textured image, copied with a shift of (+4, −3) and a little noise. The recovered shift is within 1 pixel. A flat grey image gives confidence near 1.

**What can go wrong.** Water with no texture, glare, or birds that moved between shots flatten the peak. A repeating pattern (reeds, waves) can put the peak on the wrong repeat. Confidence below a few units should not be trusted; section 10 then leans on the heading.

---

## 10. Fusing the two overlap estimates

**Question.** The pixels say one overlap, the headings say another. Which do we use, and when do we ask the ranger?

**Idea.** Convert the pixel shift into an overlap fraction: `1 − |dx| / width`, kept between 0 and 1. If that fraction and the heading overlap differ by more than 0.15, raise a flag. The fused value trusts the pixels more when the correlation peak is sharp.

**Formula.**

```
imageOverlap = clamp( 1 − |dx| / width )
flag = |imageOverlap − headingOverlap| > 0.15
weight = clamp( (confidence − 2) / 8 )
overlap = weight × imageOverlap + (1 − weight) × headingOverlap
```

**Worked example.** Width 100, `dx = 10`, confidence 12, heading overlap 0.40. Image overlap is 0.90. The gap is 0.50, so the flag is raised.

**What can go wrong.** A confident but wrong pixel peak (repeating reeds) can disagree with a correct heading, which is exactly when the ranger should look. The 15% rule is a check, not a proof.

---

## What is not yet estimable

- **Occlusion from a boat, with no drone pairs.** A side view hides birds behind other birds. Without even a handful of groups counted from both a boat and a drone, there is no ratio to apply, and the boat count stays a lower bound of unknown depth. Chapman does not repair this: both people looking at the same side view miss the same hidden birds.
- **A species nobody named.** The mix only divides the total among codes that appear in the named counts.
- **Overlap with no heading and no texture.** Phase correlation needs texture; headings need a compass. If both are missing, the overlap has to be drawn by hand.
- **Independence of two dotters who shared a screen.** Capture-recapture assumes each person decides alone.
- **Real Djoudj coverage.** Every coverage figure below is from simulated flocks with known truth. Field photos from the park have not been run through this layer.

---

## Tested coverage

Filled from the test run. Target 95% for Chapman, 90% for the others. Accept within 3 points.

Python (`backend/test_estimate.py`) and JavaScript (`test/estimate_test.js`) use their own random draws, so the two rates differ a little. Both sit within 3 points of the stated rate.

| Estimator | Interval | Cases | Python | JavaScript |
|---|---|---|---|---|
| Chapman | 95% | 1,200 | 93.3% | 93.3% |
| Union count | 90% | 1,000 | 90.4% | 89.9% |
| Species mix | 90% | 1,000 flocks, 3 species each | 92.0% | 92.2% |
| Grid squares | 90% | 1,200 | 89.4% | 89.8% |
| Combine on the log scale | 90% | 1,200 | 90.8% | 90.4% |
| Boat–drone ratio | 90% | 1,000 | 89.2% | 89.1% |

Chapman's 93.3% is inside the accepted band around 95% (92% to 98%). The measured rate sits a little under 95%.

Not tested here: real photos from Djoudj, headings from real phones, and the screens that will later call these functions.
