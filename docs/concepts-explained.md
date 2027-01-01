# The methods behind Comptage Djoudj, explained simply

Each section says what the idea is in plain words, why this project needs it, the actual code, and what was run and found. Numbers come from the tests in `test/` and `backend/`, which anyone can rerun.

---

## 1. Teaching the tool what a bird looks like from a few examples (few-shot counting)

**In plain words.** You show the tool five birds you dotted. It looks at the colours in rings around each of them (the middle of the bird, the edge, the water around it). Then it looks at every blob of the right size in the photo and asks one question: "does this look more like the five birds, or more like the background?" If more like the birds, it counts it.

**Why.** A ready-made neural network trained on everyday photos does not know what 3,000 pelicans from a drone look like. We tested one (COCO-SSD): it found **1 of 36** pelicans and **0 of 54** birds. The park's own birds have to be the teacher.

**The steps in the code** (`src/engine.js`, `autoBirds`):

1. *Blobs at bird size.* Blur the photo a little and a bit more, and subtract the two. What stays are spots about one bird wide, light or dark. This is called a **difference of Gaussians**; it is a cheap way of asking "where is there something bird-sized?"
   ```js
   const A = gauss(g, s1), B = gauss(g, s1 * 1.6), D = new Float32Array(n);
   for (let i = 0; i < n; i++) D[i] = A[i] - B[i];          // spots of about one bird stand out
   ```
2. *Rings of colour.* For each blob, the average colour and its spread in four rings (inner, middle, edge, surroundings): 24 numbers. Turning the bird around does not change rings, so a bird facing left and one facing right look the same to the tool. This is a **rotation-invariant descriptor**.
3. *The ratio test.* Distance to the nearest dotted bird, divided by the average distance to the three nearest background samples. Below 1: it is a bird.
   ```js
   if (dp / (mn + 1e-6) < q) pts.push([c[0], c[1], sp, +(dp / (mn + 1e-6)).toFixed(3)]);
   ```
   The ratio is kept with each find: it is the tool's **confidence**, used again in section 3.
4. *Near and far birds* (`autoBirdsBanded`). From a boat, far birds are smaller. With a box on a near bird and one on a far bird, the photo is cut into horizontal bands where the size changes by at most a quarter, and each band is searched with its own size.

**What we ran and found.**

| Photo | Found | Of which real | Truth |
|---|---|---|---|
| Pelicans, drone (example) | 29 | 24 (83 %) | 36 |
| Three species, drone (example) | 52 | 46 (88 %) | 54 |
| Pelicans from a boat at Djoudj, one size | 8 | 8 | about 14 |
| Same photo, near and far boxes | **11** | **11** | about 14 |
| Backlit ducks at Djoudj | 61 | about 43 | roughly 250 |

Side views are much harder. That is why people keep dotting in the first season and the tool only suggests.

---

## 2. Counting what nobody saw (capture-recapture, Chapman's estimator)

**In plain words.** Two people count the same flock without looking at each other's work. If both found almost the same birds, they probably missed few. If each found many birds the other missed, there are probably more birds that both missed. The overlap tells you how big the blind spot is.

Ecologists invented this to count fish in a lake: catch 100, mark them, release them, catch 100 again, and see how many are marked.

**Why.** The person and the automatic counter are two observers of the same photo. Comparing them gives an estimate of the whole flock, including birds nobody dotted.

**The formula.** `n1` birds found by the person, `n2` by the tool, `m` by both:

```
N = (n1 + 1)(n2 + 1) / (m + 1) - 1
```

The `+1`s (Chapman's correction) stop the estimate from exploding when `m` is small. The interval is log-normal around the birds nobody saw, so it is never below what was actually seen.

**A catch.** The tool also finds things that are not birds. So the estimate waits until the person has checked the tool's extra finds (the pink rings). With the false finds removed, the formula is honest.

**What we ran and found.** On simulated flocks with known truth, the 95 % interval contained the truth **93.3 %** of the time (`test/estimate_test.js`). On the two example photos, with the person dotting 85 % of the birds: estimate 38 [35, 47] for 36 pelicans, 53 [52, 58] for 54 birds.

---

## 3. Checking 30 rings instead of 300 (stratified sampling)

**In plain words.** If the tool finds 300 extra birds, nobody will check 300 rings. So you check 30, chosen at random, and from how many of those 30 are real birds you estimate how many of the 300 are. Like tasting a spoon of soup to know the whole pot.

But rings are not all alike: the tool is sure of some and doubtful of others. So we split them into three groups (sure, medium, doubtful) and taste each group separately. That is **stratified sampling**. It gives a tighter answer than one random spoonful from the whole pot.

**How many from each group (Neyman allocation).** More checks go to groups that are big and uncertain. A group where the answer is surely "yes, birds" needs few checks:

```js
const guess = [0.9, 0.7, 0.45];                              // guessed share of real birds, sure to doubtful
const w = strat.map((S, h) => S.length * Math.sqrt(guess[h] * (1 - guess[h])));   // size x uncertainty
```

**The estimate and its margin.**

```
real rings = sum over groups of N_h x p_h
variance   = sum over groups of N_h^2 x (1 - n_h / N_h) x p_h (1 - p_h) / (n_h - 1)
```

`(1 - n_h / N_h)` is the **finite population correction**: if you checked every ring in a group, there is no uncertainty left in that group. `p_h` is nudged slightly towards one half so that "3 of 3 were birds" does not become "certainly all birds".

**Putting it back into Chapman (delta method).** The tool's real finds are now an estimate with its own uncertainty. How much does that uncertainty move the final number? The formula's slope with respect to `n2` is `(n1 + 1) / (m + 1)`, so the sampling uncertainty is multiplied by that slope. The two uncertainties (birds nobody saw, and the sampling) are independent, so they are combined like the sides of a right triangle (`Math.hypot`).

**What we ran and found** (`test/ring_sample_test.js`, 600 simulated flocks of 300 to 700 birds, with 15 % false finds): checking a sample of 30 rings gave a mean error of **2.5 %**, and the 95 % interval contained the truth **97 %** of the time, with a mean width of 14 % of the flock. Checking every ring: 94.8 %. In the app, above 30 rings, "Vérifier un échantillon de 30 cercles" appears beside "Vérifier les N cercles".

---

## 4. Intervals you can trust without trusting the model (conformal prediction)

**In plain words.** Once the detector is trained, it will say "this photo has 1,240 birds". How far off might it be? Conformal prediction answers with a guarantee: take 100 photos where we know the truth (and that the model never trained on), see how wrong the model was on each, and find the size of mistake that covers 90 of them. For a new photo, draw that margin around the model's number. It will contain the truth 9 times out of 10, whatever the model is inside, as long as new photos are like the calibration photos.

**The code** (`src/estimate.js` and `backend/estimate.py`, identical numbers):

```python
s = [abs(math.log((y + 1) / (p + 1))) for p, y in zip(cal_pred, cal_truth)]   # how wrong, as a factor
k = math.ceil((n + 1) * (1 - alpha))                                           # the (n+1) makes the guarantee exact
q = sorted(s)[k - 1]
interval = ((pred + 1) * math.exp(-q) - 1, (pred + 1) * math.exp(q) - 1)
```

The error is measured as a factor (log ratio), because missing 10 birds of 50 is worse than missing 10 of 5,000.

**Mondrian: one margin per flock size.** Dense flocks are harder. One shared margin is too wide for small flocks and too narrow for dense ones. Giving each size band its own margin fixes both:

| | One shared margin | One margin per band |
|---|---|---|
| Small flocks: coverage | 99.9 % (wasted width 74 %) | **90.9 %** (width 32 %) |
| Dense flocks: coverage | **80.8 %** (promise broken) | **91.5 %** (width 97 %) |

(200 simulations, `backend/test_estimate.py`.) The weekly evaluation now fits the margins on validation site-days and reports their coverage on the test site-days; with fewer than 9 validation photos it says "not yet" instead of inventing a margin.

---

## 5. Sharing the water fairly between guards (balanced k-means, power diagram)

**In plain words.** Split a sector's water between 4 guards so each gets about the same amount and nobody's zone overlaps another's. Start with 4 centres. Each piece of water (a 50 m square) goes to its nearest centre. Centres move to the middle of their pieces. Repeat. That is **k-means**.

Plain k-means gives very unequal zones. So each centre gets a "pull" (a weight): a centre with too little water gets more pull, one with too much gets less, until the loads are even. A square goes to the centre with the smallest `distance² - weight`. Mathematically the zones form a **power diagram**: each zone is convex, so zones can never overlap.

```js
const d = (P[i][0] - C[j][0]) ** 2 + (P[i][1] - C[j][1]) ** 2 - W[j];      // distance squared minus pull
W[j] += (target - load[j]) / target * md * 0.5 * (1 - it / 160);            // short of water: more pull
```

Loads can be hectares of water, or expected birds (from last month's photos), so a guard facing a dense colony gets a smaller zone.

**What we ran and found** (`test/geo_test.js`, a 7 km by 4 km piece of the park): 4 zones of 123, 124, 125 and 126 ha of water (spread 2.2 %), 100 % of the water covered, at most 1.9 % shared at the edges, the same zones every time, 130 ms. With bird weights, loads of 2,055 and 2,111.

---

## 6. Matching dots fairly (the Hungarian algorithm)

**In plain words.** The model put 100 dots, a person put 98. Which model dot goes with which person's dot? Pair them so that the total distance is as small as possible, and never pair two dots further apart than half a bird. The Hungarian algorithm finds the best pairing exactly. Pairs are hits; leftover model dots are false finds; leftover person dots are misses.

**Why.** A lazy "nearest dot" rule can use one person's dot twice and flatter the model.

---

## 7. Not fooling ourselves (frozen splits, champion and challenger, gates)

**In plain words.** If you practise on the exam questions, your score means nothing. So photos are split into practice (train), quiz (validation) and exam (test), **by site and day**: photos from the same morning look alike, so they must all land in the same pile. The split is written down once and never changed (`backend/state/splits.json`).

A new model (challenger) replaces the current one (champion) only if it does better on the same exam. And a model enters the app only after passing **gates**: enough data (1,000 dots, 30 photos, 5 site-days, 3 sites), and an error no bigger than the gap between two people dotting the same photo.

**Bootstrap** (for the uncertainty of the score): redo the score many times on site-days drawn at random with replacement, and look at the spread. It tells you whether "5 % error" might really be 12 % on another day.

---

## 8. Decisions as optimisation problems (Lagrange and integer programming)

- **How much of a huge flock to dot.** Dotting more squares costs minutes and reduces error. The trade-off is solved with a **Lagrange multiplier** (the price of one minute in error). Finding: a different share per flock size helped by only 1.8 %, so one share is kept and the real trade-off is shown (10 %: 64 min and 18.9 % error per site-day; 30 %: 164 min and 9.7 %).
- **Which photos a second person dots.** Pick photos to cover as many sites, people and densities as possible under a weekly minutes budget: a **0-1 integer programme** (each photo is in or out). On a 14-photo case it matched the best of all 16,384 possible choices.

---

## 9. Finding where two photos overlap (phase correlation)

**In plain words.** Two photos of a wide flock share a strip. To find how far the second is shifted, the tool compares the two photos' patterns of stripes and waves (their **Fourier transforms**). A pure shift shows up as a single bright peak; its position is the shift. The phone's compass gives a second opinion; when the two disagree, the app asks the person to check.

---

## 10. What comes next in AI engineering

1. **Transfer learning.** Start from a detector already trained on aerial birds (DeepForest's bird model, MIT licence) and fine-tune it on the park's dotted photos, only inside the areas people promised were fully dotted.
2. **Active learning.** Ask people to dot the photos the model is least sure about, not random ones: each hour of dotting teaches the model more. The ring sampling of section 3 is already a small version of this idea.
3. **Calibrated intervals in the app.** When the model enters the app, each count will carry its conformal interval (section 4), per flock size.
4. **Domain shift checks.** Light, season and camera change. The usage and photo data (time, sun, drone or boat) let us check whether new photos still look like the ones the model learned from, before trusting its numbers.
