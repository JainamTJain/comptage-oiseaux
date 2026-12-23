# Optimisation in the back office

`backend/optimize.py` adds three small decision tools to the learning run (Mondays and Thursdays), plus a written decision on reinforcement learning. Everything uses numpy, scipy and pandas only. Nothing calls a paid service or an AI service, and nothing leaves the GitHub runner.

Each part answers one question the project lead would otherwise answer by gut feeling:

1. **How big a share of a large flock should rangers dot?** (non-linear fitting, then a Lagrange allocation and a small integer programme)
2. **Which photos should a second person dot this week?** (a 0-1 integer programme)
3. **Where should the detector's score cut-off sit?** (a 1-D search, checked on held-out site-days)
4. **Would reinforcement learning help?** (a written answer: mostly no, and here is why)

Each part reads files the pipeline already makes (`photos.csv`, `points.csv`, `regions.csv`, `agreement.csv`, and later the detector's validation predictions). With little or no data, each part says so and falls back to a stated default instead of inventing an answer.

```bash
python backend/ramp.py optimize all data --plan dist/plan.json     # parts 1 and 2
python backend/ramp.py optimize cutoff data data/predictions_val.csv --out backend/state/cutoff.json   # part 3, after training
python backend/test_optimize.py                                     # the checks below, about 5 s
```

---

## 1. Grid share per flock size

### The idea in plain words

For a flock of thousands, a ranger draws an outline and the app lays 64 yellow squares over it, covering a share `f` of the outline (15% by default). The ranger dots only the birds inside the squares, and the app multiplies: estimate = dots in squares / f.

That estimate wobbles. Where the squares happen to land decides how many birds they catch. Bigger squares (bigger `f`) wobble less but take longer to dot. So there is a trade: minutes against accuracy.

We do not guess how much it wobbles. We measure it on photos where a ranger dotted **every** bird (the whole photo or a full outline). On such a photo we know the true count, so we can lay the 64 squares down at 120 random positions, for six shares (5%, 10%, 15%, 20%, 30%, 50%), and see how far off each estimate is. That gives, for every fully dotted photo, a measured error at each share.

Then we fit one curve through all of those measurements, and use it to plan.

### The maths, short

Relative error is measured as CV squared (the average squared relative miss). The curve is

`CV^2(f, N) = a * u^c * N^(-b)`, with `u = (1 - f) / f` and `N` the flock size.

- If birds were scattered at random (a Poisson flock), the count in the squares would behave like a coin toss per bird, and `a = b = c = 1`.
- If birds come in clumps of about `m`, whole clumps fall in or out together, and `a` rises to about `m + 1`.
- If clumps grow as the flock grows, or the squares meet the outline's edges unevenly, `b` falls below 1: big flocks fare worse than a random scatter would.

The curve is fitted with scipy's `least_squares` on the **Gamma deviance**, not on the log of CV squared. One photo's measured CV squared is itself a noisy number, and its noise grows with the flock size; averaging logs of noisy numbers comes out too low and made the size effect look stronger than it is. The Gamma deviance fits the average itself. A bootstrap over photos (re-fitting on photos drawn with replacement) gives a 90% range for `b`.

Dotting time comes from the same data: `seconds = overhead + sec_per_dot * dots`, fitted with a robust (Cauchy) loss so a phone left open over lunch does not distort it. If session times are missing or flat, it uses the gaps between taps (`t_ms`); with neither, a stated 1 s per dot.

**Planning.** For a day's big flocks (over 300 birds), the variance of flock `i` is `V_i(f) = N_i^2 * CV^2(f, N_i)` and its dotting time is `overhead + sec_per_dot * f * N_i`. The tool minimises the sum over site-days of each day's relative variance (variance of the day's total divided by the day's total squared, so every site-day counts equally) under a time budget. By default the budget is the time today's rule (15% everywhere) takes, so the question is "same minutes, less error?".

- *Any share per flock (continuous):* a Lagrange multiplier on the time budget turns this into one tiny 1-D problem per flock, with the multiplier found by bisection. With `c = 1` the answer is the classic Neyman allocation, `f_i` proportional to `N_i^((1 - b) / 2)`: equal shares when `b = 1`, bigger shares for bigger flocks when `b < 1`.
- *One share per size band (what the app could actually offer):* choose one of 10%, 15%, 20% or 30% for each band (300 to 1,000; 1,000 to 3,000; 3,000 to 10,000; over 10,000) with scipy's `milp`. A second run answers the mirror question: the fewest minutes that keep today's error.
- *A time and error table* for one share for all big flocks: minutes per site-day and the typical error of a day's total at 10%, 15%, 20% and 30%.

**Guard.** The plan tells the app to change shares (`"apply": true` in `plan.json`) only if all of these hold: the curve comes from at least 15 fully dotted photos of 60 or more birds; there are real big flocks in the data; the banded plan cuts the day error by at least 5%; and it beats 15% everywhere in at least 90% of bootstrap re-fits. Otherwise every band stays at 15% and the advice says which condition failed.

### What it writes

`plan.json` (for example `dist/plan.json`, so the app could read it later the way it reads `status.json`):
`{apply, grid_share_by_size: [{min, max, share, seen_in_data}], fitted: {a, b, c, b_90ci, n_photos, N_range, ...}, time: {sec_per_dot, overhead_sec, source}, tradeoff: [{share, minutes_per_site_day, day_error}], comparison: {...}, advice: {fr, en}}`.
The advice is a short paragraph in French and English for the project lead.

### What the tests showed (synthetic flocks with known answers)

Flocks of 150 to 3,000 birds, 60 photos per kind. "Theory" is the exact formula for that kind of flock (`CV^2 = u * E[s^2] / E[s] / N` for clumps of size `s`).

| Flock kind | Fitted `b` (90% range) | Error at 15%, 300 birds: fitted vs theory | 3,000 birds: fitted vs theory |
|---|---|---|---|
| Random scatter (Poisson) | 0.98 (0.93 to 1.03) | 13.7% vs 13.7% | 4.4% vs 4.3% |
| Clumps of about 4 (Neyman-Scott) | 0.94 (0.86 to 1.00) | 28.9% vs 30.7% | 9.8% vs 9.7% |
| Clumps that grow with the flock | 0.58 (0.52 to 0.65) | 84.1% vs 80.4% | 43.0% vs 46.0% |
| Random scatter, outline 2% wider than the flock | 0.80 (0.71 to 0.87) | 14.8% | 5.9% (worse than a random scatter's 4.3%: edge effects) |

Other checks: dotting speed recovered as 1.29 s per dot plus 48 s (planted 1.30 plus 45, with 10% of sessions left open for 5 to 15 minutes); the tap-gap fallback gave 0.99 s (planted 1.00). The Lagrange shares matched scipy's general SLSQP solver to three decimals, and grew as `N^0.250` against a theoretical 0.25. With Poisson flocks they were exactly equal (15.0% each). The banded integer programme matched brute force over all 256 combinations. The share used on saved grid photos was read back from the squares as 15%.

**The finding that matters most.** Even with a strong size effect (`b` near 0.6), choosing a different share per size band cut the error of a day's total by only 1.8%, and the best possible share per flock by only 3.4%. The reason: near the best plan, error changes only slowly with how time is shared out, and the biggest flocks dominate both the time and the error whatever you do. So the plan kept 15% and said why. What does matter is the overall share: in the same test, 10% took 64 minutes per site-day for a day error of 18.9%, 15% took 89 minutes for 15.0%, 20% took 114 for 12.6%, and 30% took 164 for 9.7%. That table is the real decision aid for the project lead, and it comes from their own rangers' photos.

### Limits

- The curve is fitted on fully dotted photos, which are mostly smaller flocks. Bands above the largest fitted flock are extrapolated; `plan.json` records the fitted range (`N_range`).
- A model with an extra error floor (a part that does not shrink with `N`) was tried and dropped: on test data its parameters traded off against each other and could not be pinned down. Edge effects show up as `b` below 1 instead.
- The squares' position in the simulation is uniform at random, as in the app's `makeGrid`. The outline for whole-photo dotting is the birds' bounding box plus 2%, standing in for the outline a ranger would draw.
- The app's settings offer 10%, 15% and 20% today. A 30% band, or reading `plan.json` at all, would need an app change (and the service worker would need to fetch `plan.json` from the network first, as it does for `status.json`).
- Density is checked, not modelled: the tool reports how much leftover error lines up with density (a Spearman correlation). On the tests it was near zero.

---

## 2. Which photos to double-dot next

### The idea in plain words

One photo in ten is dotted by two people. Their gap is the bar the model must beat, and their union is the best reference. But a second dotter's time is limited, and photos are not equally useful. A photo from a labeller nobody has checked yet teaches us more than the tenth photo from someone already well measured. A very large flock costs a lot of time but tells us only a little more than a medium one, because photo-to-photo differences soon matter more than the number of birds.

So we pick photos like packing a bag with a weight limit: each photo has a cost (expected minutes) and a value (expected information), and the value of adding another photo to the same group shrinks as that group fills up.

### The maths, short

- *Information from one photo of `n` birds* about the miss rate: `1 / (tau^2 + p (1 - p) / n)`. Here `p` is the average share of birds one person misses and `tau^2` is how much that share varies from photo to photo, both estimated from `agreement.csv` by the method of moments (priors 5% and 3 points until 3 double-dotted photos exist). It grows with `n` and then levels off, while minutes keep growing.
- *Groups (strata):* overall, labeller, site, flock size band, density band, and split (test photos weigh 1, validation 0.5, train 0.25, because double-dotted test photos feed the model gate directly).
- *Value:* the sum over groups of `w * log(1 + new information / information so far)`. The log gives diminishing returns, and a group with nothing yet starts as if it had one photo of 100 birds, so new groups are attractive but finite.
- *Solve:* the log is concave, so it is replaced by 10 straight pieces with falling slopes. That keeps the problem a mixed-integer linear programme: binary `x_p` per photo, a time budget `sum minutes_p x_p <= B`, solved by scipy's `milp` (HiGHS).
- *Only fair candidates:* photos dotted once, in labelling mode, whose promised area is the whole photo or an outline. Grid photos are left out on purpose: a second person's random squares would barely overlap the first person's, so the two could hardly be compared.

### What it writes

`review_double_dot.csv`: rank, image, photo, site, date, first labeller, who must **not** be the second dotter, dots, expected minutes, split, size band, density band, and a plain "why" (for example "labeller C: 0 done; site S2: 0 done"). It contains labeller names, so keep it out of the public repository (upload it as a workflow artifact instead).

### What the tests showed

- 6 photos already double-dotted (labellers A and B, site S1); 30 candidates; budget 25 minutes. It chose 9 photos in 24.6 minutes, including photos by labeller C and at site S2 (neither had any), never a grid photo, and nothing larger than 396 dots although flocks of up to 3,000 were available.
- On a small case with 14 candidates, the MILP's choice scored 4.2608, exactly the best of all 16,384 possible subsets found by brute force.
- With no data it writes an empty list with headers.

### Limits

- The weights per group are judgement calls, written at the top of `optimize.py` (`WEIGHTS`, `SPLIT_W`) so they are easy to change.
- It assumes a second dotter takes about as long per dot as the first. It does not choose who the second dotter is, only who it must not be.
- Choosing double-dotted photos by site, size and density is fine for honest scoring because it never looks at the model's errors. Choosing them by where the model looks wrong would bias the gate; the code never does that.

---

## 3. Detector score cut-off

### The idea in plain words

The detector gives each dot a score from 0 to 1. Keep only dots above a cut-off, and the count changes. The usual habit is to pick the cut-off with the best F1 (a balance of "dots that are birds" and "birds that got a dot"). But the census does not need perfect dots; it needs the right **count**, and no lean up or down. So we pick the cut-off that makes the count error small and the overall bias close to zero.

Dense rafts may need a different cut-off from scattered birds, because the model is less sure in a crowd. That is worth doing only if it holds up on site-days the cut-off never saw.

### The maths, short

- For validation photo `i` and cut-off `c`: model count `n_i(c)` inside the promised area; error `e_i(c) = n_i(c) / truth_i - 1`, with truth from `ramp.truth_counts` (the union of two dotters when there are two).
- Objective: `J(c) = median_i |e_i(c)| + lam * |sum n_i(c) / sum truth_i - 1|`, with `lam = 1`.
- `J` is a step function of `c`, so a gradient method would get stuck. Instead it is evaluated exactly at 300 candidate cut-offs (quantiles of the scores), which finds the global best; ties go to the middle of the flat best stretch, which is least sensitive to noise.
- *Per density band:* each photo's density is set from the model's own count at the single cut-off (`count * bird size^2 / promised area`), because that is all that is known when the model runs on a new photo. Bands are sparse (under 5%), medium (5% to 20%) and dense. A band with fewer than 5 photos uses the single cut-off.
- *Overfitting guard:* leave one site-day out. For each validation site-day, every rule is fitted on the other site-days and applied to this one. Per-band cut-offs are used only if they beat one cut-off on these held-out site-days by more than 1 point. With fewer than 4 validation site-days, one cut-off is used.
- *Never the test split.* Predictions on test or train photos are dropped and counted in the output, so it is visible that they were ignored. Matching for precision, recall and F1 uses `ramp.match` (Hungarian, within half a bird), the same as `ramp.py evaluate`.

### What it writes

`cutoff.json`: the single cut-off, per-band cut-offs, which to use, the cut-offs the two older rules would pick (counts match in total, as `train_detector.py` does today, and best F1), and the in-sample and held-out errors of all four.

### What the tests showed (planted score distributions)

Each photo's birds got scores from a Beta distribution, plus extra false dots worth 30% of the flock with lower scores. That fixes the count-unbiased cut-off exactly (solved with `brentq`).

| Case | Planted cut-off | Found | Held-out median error |
|---|---|---|---|
| Sparse and dense photos differ | sparse 0.441, dense 0.258 | sparse 0.436, dense 0.258 | per-band 2.1%, single 8.0%, best-F1 10.4% (bias +10.3%) |
| No real difference (control) | 0.441 | single 0.435, per-band not used | single 1.6%, best-F1 2.3% (bias +2.1%) |

1,556 test-split predictions (all with score 1, which would have wrecked the cut-off) were ignored. With fewer than 3 validation photos, it says so and picks nothing.

An honest note: the single cut-off landed in the same place as the existing "totals match" rule in both tests. Its value is in the per-band option, the held-out check, and avoiding F1's lean, not in beating the existing single rule.

### Limits and the one change it needs

`train_detector.py` today applies its own cut-off and does not save validation predictions with scores. To use this part, save `predict(m, data, "val", 0.05)` to `data/predictions_val.csv`, write test predictions at the low threshold, and filter them with the cut-off from `cutoff.json` before `ramp.py evaluate`. This file was not changed here.

---

## 4. Reinforcement learning: a decision

**Short answer: not now, and not as the core.** Supervised retraining in rounds stays the way the model improves (AGENTS.md, decision 12).

**Why it does not fit the core problem.** Reinforcement learning helps when actions change what happens next and the reward arrives later, as in games or robots. Here, the task is "put a dot on every bird", and the rangers' dots are the right answer for every photo. When you have the right answer, learning from it directly (supervised learning) is far more efficient than learning from a score. A reward like "the count was close" says much less than "here is every bird".

**Where a bandit could look tempting.** Once the model is allowed to suggest dots, someone could use a contextual bandit to decide which photos get model dots (say, sparse flocks, where it does well) and which stay dotted from scratch. That would save rangers time. But it would break the fair test. The plan in AGENTS.md shows model dots on a random half of new photos so the other half stays an honest, unanchored check. A bandit that sends the model only where it looks good would make the scored half easier than the real mix, and the model would look better than it is. It also mixes up who did the work: on photos with model dots, the "truth" is partly the model's own output (anchoring, iteration 7). Any bandit would need the random half kept untouched and off-policy corrections with logged probabilities, and the census numbers are official, so the gain is not worth the risk in the first seasons.

**What we do instead, and where it already uses the same ideas honestly.**
- Part 2 is a planned, not learned, version of "where to spend effort": it chooses the next double-dotted photos by expected information, with no feedback loop through the model's errors, so the gate stays unbiased.
- Part 3 tunes one knob (the cut-off) on validation only, checked on held-out site-days.

**When to revisit.** After the model gate has passed on the frozen test for at least a season, with the random half kept dotted from scratch, a bandit for choosing which photos get model suggestions could be tried with logged choice probabilities, judged only on the random half. Until then, it would add risk to official numbers for a small saving.

---

## How to run it in the learning workflow

After step 3 of `.github/workflows/learn.yml` (gates and status):

```yaml
      - name: 3b. Plans (grid share per flock size, double-dot list)
        run: python backend/ramp.py optimize all data --plan dist/plan.json | tee backend/state/optimize.txt
      - name: Keep the double-dot list private (it has labeller names)
        uses: actions/upload-artifact@v4
        with: { name: review-double-dot, path: data/review_double_dot.csv, retention-days: 30 }
```

Add `dist/plan.json` to the `git add` line of step 5. After training, once `train_detector.py` saves `data/predictions_val.csv`:

```bash
python backend/ramp.py optimize cutoff data data/predictions_val.csv --out backend/state/cutoff.json
```

## Files

| File | What it is |
|---|---|
| `backend/optimize.py` | The three parts and the command line (`grid`, `review`, `cutoff`, `all`) |
| `backend/ramp.py` | One forwarding hook: `ramp.py optimize ...` runs `optimize.py` |
| `backend/test_optimize.py` | Synthetic data with known answers; 29 checks; about 5 s. Other seeds: `OPT_TEST_SEED=3 python3 backend/test_optimize.py` |
| `docs/optimization.md` | This page |
