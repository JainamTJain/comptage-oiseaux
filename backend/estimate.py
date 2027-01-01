"""estimate.py: dots to counts, with honest uncertainty.

Same functions and the same numbers as src/estimate.js. No numpy, no scipy:
the weekly pipeline and the phone must agree.

    python3 backend/estimate.py     prints nothing; import the module.
"""
from __future__ import annotations

import math

Z90 = 1.6448536269514722
Z95 = 1.959963984540054
HUNGARIAN_MAX = 24
SPECIES_SIMS = 4000
RATIO_BOOT = 2000


def _hypot(dx, dy):
    return math.sqrt(dx * dx + dy * dy)


def _u32(x):
    return x & 0xFFFFFFFF


def _imul(a, b):
    return _u32(_u32(a) * _u32(b))


def mulberry32(seed):
    a = [_u32(seed)]

    def rng():
        a[0] = _u32(a[0] + 0x6D2B79F5)
        t = a[0]
        t = _imul(t ^ (t >> 15), 1 | t)
        t = _u32(t + _imul(t ^ (t >> 7), 61 | t)) ^ t
        t = _u32(t)
        return _u32(t ^ (t >> 14)) / 4294967296.0

    return rng


def _rand_norm(rng):
    u, v = rng(), rng()
    if u < 1e-12:
        u = 1e-12
    return math.sqrt(-2 * math.log(u)) * math.cos(2 * math.pi * v)


def _rand_gamma(rng, shape):
    if shape < 1:
        return _rand_gamma(rng, shape + 1) * (rng() ** (1 / shape))
    d = shape - 1 / 3
    c = 1 / math.sqrt(9 * d)
    while True:
        x = _rand_norm(rng)
        v = (1 + c * x) ** 3
        if v <= 0:
            continue
        u = rng()
        if u < 1 - 0.0331 * (x * x) * (x * x):
            return d * v
        if math.log(u) < 0.5 * x * x + d * (1 - v + math.log(v)):
            return d * v


def _percentile(sorted_vals, p):
    if not sorted_vals:
        return None
    i = min(len(sorted_vals) - 1, max(0, int(round(p * (len(sorted_vals) - 1)))))
    return sorted_vals[i]


# two-sided 90% Student t critical values, df 1..30; beyond that, close to 1.645
T90 = [0, 6.314, 2.920, 2.353, 2.132, 2.015, 1.943, 1.895, 1.860, 1.833, 1.812,
       1.796, 1.782, 1.771, 1.761, 1.753, 1.746, 1.740, 1.734, 1.729, 1.725,
       1.721, 1.717, 1.714, 1.711, 1.708, 1.706, 1.703, 1.701, 1.699, 1.697]


def tCrit90(df):
    if df <= 1:
        return T90[1]
    if df >= 30:
        return Z90 if df >= 120 else T90[30] + (Z90 - T90[30]) * min(1.0, (df - 30) / 90)
    lo, hi = math.floor(df), math.ceil(df)
    if lo == hi:
        return T90[lo]
    return T90[lo] + (T90[hi] - T90[lo]) * (df - lo)


def _dist2(a, b):
    dx, dy = a[0] - b[0], a[1] - b[1]
    return dx * dx + dy * dy


def _hungarian(cost):
    n = len(cost)
    u = [0.0] * (n + 1)
    v = [0.0] * (n + 1)
    p = [0] * (n + 1)
    way = [0] * (n + 1)
    for i in range(1, n + 1):
        p[0] = i
        j0 = 0
        minv = [math.inf] * (n + 1)
        used = [False] * (n + 1)
        while True:
            used[j0] = True
            i0 = p[j0]
            delta = math.inf
            j1 = 0
            for j in range(1, n + 1):
                if not used[j]:
                    cur = cost[i0 - 1][j - 1] - u[i0] - v[j]
                    if cur < minv[j]:
                        minv[j] = cur
                        way[j] = j0
                    if minv[j] < delta:
                        delta = minv[j]
                        j1 = j
            for j in range(n + 1):
                if used[j]:
                    u[p[j]] += delta
                    v[j] -= delta
                else:
                    minv[j] -= delta
            j0 = j1
            if p[j0] == 0:
                break
        while True:
            j1 = way[j0]
            p[j0] = p[j1]
            j0 = j1
            if j0 == 0:
                break
    ans = [-1] * n
    for j in range(1, n + 1):
        if p[j]:
            ans[p[j] - 1] = j - 1
    return ans


def _assign_component(ia, ib, a, b, r2):
    na, nb = len(ia), len(ib)
    pairs = []
    if not na or not nb:
        return pairs
    if max(na, nb) > HUNGARIAN_MAX:
        cand = []
        for i in range(na):
            for j in range(nb):
                d2 = _dist2(a[ia[i]], b[ib[j]])
                if d2 <= r2:
                    cand.append((math.sqrt(d2), ia[i], ib[j]))
        cand.sort()
        ua, ub = set(), set()
        for _, i, j in cand:
            if i in ua or j in ub:
                continue
            ua.add(i)
            ub.add(j)
            pairs.append([i, j])
        return pairs
    n = max(na, nb)
    UNMATCH, FORBID = 1e9, 1e12
    cost = [[0.0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            if i < na and j < nb:
                d2 = _dist2(a[ia[i]], b[ib[j]])
                cost[i][j] = math.sqrt(d2) if d2 <= r2 else FORBID
            elif i < na or j < nb:
                cost[i][j] = UNMATCH
            else:
                cost[i][j] = 0.0
    ans = _hungarian(cost)
    for i in range(na):
        j = ans[i]
        if 0 <= j < nb and cost[i][j] < UNMATCH:
            pairs.append([ia[i], ib[j]])
    return pairs


def matchDots(a, b, r):
    a = a or []
    b = b or []
    nA, nB = len(a), len(b)
    r2 = r * r
    cell = r if r > 0 else 1e-9
    grid = {}
    for j in range(nB):
        k = (math.floor(b[j][0] / cell), math.floor(b[j][1] / cell))
        grid.setdefault(k, []).append(j)
    neigh = []
    for i in range(nA):
        cx, cy = math.floor(a[i][0] / cell), math.floor(a[i][1] / cell)
        lst = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in grid.get((cx + dx, cy + dy), []):
                    if _dist2(a[i], b[j]) <= r2:
                        lst.append(j)
        lst.sort()
        neigh.append(lst)
    parent = list(range(nA + nB))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def uni(x, y):
        x, y = find(x), find(y)
        if x != y:
            parent[y] = x

    for i in range(nA):
        for j in neigh[i]:
            uni(i, nA + j)
    comps = {}
    for i in range(nA):
        c = find(i)
        comps.setdefault(c, {"a": [], "b": []})["a"].append(i)
    for j in range(nB):
        c = find(nA + j)
        comps.setdefault(c, {"a": [], "b": []})["b"].append(j)
    pairs = []
    for c in sorted(comps):
        C = comps[c]
        C["a"].sort()
        C["b"].sort()
        pairs.extend(_assign_component(C["a"], C["b"], a, b, r2))
    pairs.sort(key=lambda p: (p[0], p[1]))
    usedA = {p[0] for p in pairs}
    usedB = {p[1] for p in pairs}
    unmatchedA = [i for i in range(nA) if i not in usedA]
    unmatchedB = [j for j in range(nB) if j not in usedB]
    return {"pairs": pairs, "unmatchedA": unmatchedA, "unmatchedB": unmatchedB}


def chapman(n1, n2, m):
    n1, n2, m = float(n1), float(n2), float(m)
    N = (n1 + 1) * (n2 + 1) / (m + 1) - 1
    variance = (n1 + 1) * (n2 + 1) * (n1 - m) * (n2 - m) / ((m + 1) * (m + 1) * (m + 2))
    nObs = n1 + n2 - m
    f0 = max(0.0, N - nObs)
    if f0 <= 0 or variance <= 0:
        low95, high95 = nObs, max(nObs, N)
    else:
        C = math.exp(Z95 * math.sqrt(math.log(1 + variance / (f0 * f0))))
        low95 = nObs + f0 / C
        high95 = nObs + f0 * C
    return {
        "N": N,
        "variance": variance,
        "low95": low95,
        "high95": high95,
        "detect1": (m / n2) if n2 > 0 else None,
        "detect2": (m / n1) if n1 > 0 else None,
        "nObs": nObs,
    }


def _apply_transform(pt, t):
    t = t or {}
    sc = 1 if t.get("scale") is None else t.get("scale")
    rot = t.get("rotation") or 0
    dx, dy = t.get("dx") or 0, t.get("dy") or 0
    c, s = math.cos(rot), math.sin(rot)
    x, y = pt[0], pt[1]
    code = pt[2] if len(pt) > 2 else None
    return [sc * (x * c - y * s) + dx, sc * (x * s + y * c) + dy, code]


def _in_poly(x, y, poly):
    if not poly or len(poly) < 3:
        return True
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i][0], poly[i][1]
        xj, yj = poly[j][0], poly[j][1]
        hit = ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-18) + xi)
        if hit:
            inside = not inside
        j = i
    return inside


def _gauss_p(d, sigma):
    if sigma <= 1e-12:
        return 1.0
    return math.exp(-(d * d) / (2 * sigma * sigma))


def unionCount(dotsA, dotsB, transform, overlapPolygon, r, sigma):
    dotsA = dotsA or []
    dotsB = dotsB or []
    A = [[p[0], p[1], p[2] if len(p) > 2 else None] for p in dotsA]
    B = [_apply_transform(p, transform) for p in dotsB]
    Ain, Aidx, Bin, Bidx = [], [], [], []
    for i, p in enumerate(A):
        if _in_poly(p[0], p[1], overlapPolygon):
            Ain.append(p)
            Aidx.append(i)
    for j, p in enumerate(B):
        if _in_poly(p[0], p[1], overlapPolygon):
            Bin.append(p)
            Bidx.append(j)
    M = matchDots(Ain, Bin, r)
    ps = []
    for ia, jb in M["pairs"]:
        d = _hypot(Ain[ia][0] - Bin[jb][0], Ain[ia][1] - Bin[jb][1])
        ps.append(_gauss_p(d, sigma))
    eM = sum(ps)
    vM = sum(p * (1 - p) for p in ps)
    nA, nB = len(A), len(B)
    hard = nA + nB - len(M["pairs"])
    expected = nA + nB - eM
    sd = math.sqrt(vM)
    loBound, hiBound = max(nA, nB), nA + nB
    low90 = max(loBound, expected - Z90 * sd)
    high90 = min(hiBound, expected + Z90 * sd)
    return {
        "expected": expected,
        "variance": vM,
        "low90": low90,
        "high90": high90,
        "hard": hard,
        "matched": len(M["pairs"]),
        "pairs": [[Aidx[ia], Bidx[jb]] for ia, jb in M["pairs"]],
        "probs": ps,
    }


def _binom(rng, n, p):
    if n <= 0 or p <= 0:
        return 0
    if p >= 1:
        return n
    x = 0
    for _ in range(n):
        if rng() < p:
            x += 1
    return x


def speciesMix(namedCounts, total, seed=1):
    namedCounts = namedCounts or {}
    codes = sorted(namedCounts)
    k = [float(namedCounts[c] or 0) for c in codes]
    K = sum(k)
    N = float(total)
    unnamed = max(0.0, N - K)
    S = len(codes)
    out = {"species": {}, "exact": unnamed == 0, "unnamed": unnamed, "named": K, "total": N}
    if not S:
        return out
    if unnamed == 0:
        for i, c in enumerate(codes):
            out["species"][c] = {"mean": k[i], "low90": k[i], "high90": k[i]}
        return out
    alpha = [x + 0.5 for x in k]
    alphaSum = sum(alpha)
    for i, c in enumerate(codes):
        mean = k[i] + unnamed * (alpha[i] / alphaSum)
        out["species"][c] = {"mean": mean, "low90": None, "high90": None}
    rng = mulberry32(1 if seed is None else seed)
    draws = [[] for _ in codes]
    for _ in range(SPECIES_SIMS):
        g = [_rand_gamma(rng, a) for a in alpha]
        gs = sum(g) or 1.0
        p = [x / gs for x in g]
        left = int(round(unnamed))
        pLeft = 1.0
        add = [0] * S
        for i in range(S):
            if i == S - 1:
                add[i] = left
                break
            pi = (p[i] / pLeft) if pLeft > 0 else 0.0
            x = _binom(rng, int(left), min(1.0, max(0.0, pi)))
            add[i] = x
            left -= x
            pLeft -= p[i]
        for i in range(S):
            draws[i].append(k[i] + add[i])
    for i, c in enumerate(codes):
        draws[i].sort()
        out["species"][c]["low90"] = _percentile(draws[i], 0.05)
        out["species"][c]["high90"] = _percentile(draws[i], 0.95)
    return out


def gridEstimate(countsInSquares, squaresTotal):
    y = [float(v) for v in (countsInSquares or [])]
    m, M = len(y), float(squaresTotal)
    if not m or not (M > 0):
        return {"N": None, "variance": None, "low90": None, "high90": None, "ce": None, "m": m, "M": M}
    sm = sum(y)
    N = sm * M / m
    if m == 1:
        return {"N": N, "variance": None, "low90": None, "high90": None, "ce": None, "m": m, "M": M, "sum": sm}
    mean = sm / m
    ss = sum((v - mean) ** 2 for v in y)
    s2 = ss / (m - 1)
    fpc = max(0.0, 1 - m / M)
    variance = M * M * fpc * s2 / m
    sd = math.sqrt(variance)
    return {
        "N": N,
        "variance": variance,
        "low90": max(sm, N - Z90 * sd),
        "high90": N + Z90 * sd,
        "ce": (sd / N) if N > 0 else None,
        "m": m,
        "M": M,
        "sum": sm,
        "s2": s2,
    }


def combineLog(estimates):
    num = den = 0.0
    used = []
    for i, e in enumerate(estimates or []):
        if not e:
            continue
        val, sdLog = e.get("value"), e.get("sdLog")
        lean = e.get("lean") or 0
        if not (val and val > 0 and sdLog and sdLog > 0):
            continue
        w = 1 / (sdLog * sdLog)
        num += w * (math.log(val) - lean)
        den += w
        used.append(i)
    if not den:
        return {"value": None, "low90": None, "high90": None, "sdLog": None, "mu": None, "used": used}
    mu, sd = num / den, math.sqrt(1 / den)
    return {
        "value": math.exp(mu),
        "low90": math.exp(mu - 1.645 * sd),
        "high90": math.exp(mu + 1.645 * sd),
        "sdLog": sd,
        "mu": mu,
        "used": used,
    }


def ratioEstimate(pairs, boatCount, seed=1):
    pairs = [p for p in (pairs or []) if p and p.get("boat", 0) > 0 and p.get("drone", -1) >= 0]
    n = len(pairs)
    warn = n < 5
    if not n:
        return {"R": None, "value": None, "low90": None, "high90": None, "warning": True, "nPairs": 0}
    sb = sum(p["boat"] for p in pairs)
    sd = sum(p["drone"] for p in pairs)
    R = sd / sb
    value = R * boatCount
    rng = mulberry32(1 if seed is None else seed)
    boots = []
    for _ in range(RATIO_BOOT):
        bb = dd = 0.0
        for _i in range(n):
            p = pairs[int(math.floor(rng() * n))]
            bb += p["boat"]
            dd += p["drone"]
        boots.append((dd / bb) * boatCount if bb > 0 else value)
    # percentile bootstrap under-covers a little; the bootstrap standard error
    # with a Student t critical value (n-1 degrees of freedom) stays near 90%
    mean = sum(boots) / len(boots)
    ss = sum((v - mean) ** 2 for v in boots)
    se = math.sqrt(ss / max(1, len(boots) - 1))
    crit = tCrit90(max(1, n - 1))
    return {
        "R": R,
        "value": value,
        "low90": value - crit * se,
        "high90": value + crit * se,
        "se": se,
        "warning": warn,
        "nPairs": n,
    }


def hfovFromExif(focal35mm):
    f = float(focal35mm) if focal35mm is not None else 0
    if not (f > 0):
        return None
    return 2 * math.atan(36 / (2 * f))


def overlapFromHeadings(h1, h2, hfov):
    if hfov is None or not (hfov > 0):
        return 0.0
    hfovDeg = hfov * 180 / math.pi

    def wrap(d):
        d = ((d % 360) + 360) % 360
        return d - 360 if d > 180 else d

    diff = abs(wrap(h1 - h2))
    return max(0.0, 1 - diff / hfovDeg)


def _next_pow2(n):
    p = 1
    while p < n:
        p <<= 1
    return p


def _fft1d(re, im, inv):
    n = len(re)
    j = 0
    for i in range(1, n):
        bit = n >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j ^= bit
        if i < j:
            re[i], re[j] = re[j], re[i]
            im[i], im[j] = im[j], im[i]
    length = 2
    while length <= n:
        ang = (2 if inv else -2) * math.pi / length
        wlenRe, wlenIm = math.cos(ang), math.sin(ang)
        for i in range(0, n, length):
            wRe, wIm = 1.0, 0.0
            half = length >> 1
            for j in range(half):
                i0, i1 = i + j, i + j + half
                vRe = re[i1] * wRe - im[i1] * wIm
                vIm = re[i1] * wIm + im[i1] * wRe
                uRe, uIm = re[i0], im[i0]
                re[i0], im[i0] = uRe + vRe, uIm + vIm
                re[i1], im[i1] = uRe - vRe, uIm - vIm
                nWRe = wRe * wlenRe - wIm * wlenIm
                wIm = wRe * wlenIm + wIm * wlenRe
                wRe = nWRe
        length <<= 1
    if inv:
        for i in range(n):
            re[i] /= n
            im[i] /= n


def _fft2d(re, im, W, H, inv):
    for y in range(H):
        rowR = re[y * W:(y + 1) * W]
        rowI = im[y * W:(y + 1) * W]
        _fft1d(rowR, rowI, inv)
        re[y * W:(y + 1) * W] = rowR
        im[y * W:(y + 1) * W] = rowI
    for x in range(W):
        colR = [re[y * W + x] for y in range(H)]
        colI = [im[y * W + x] for y in range(H)]
        _fft1d(colR, colI, inv)
        for y in range(H):
            re[y * W + x] = colR[y]
            im[y * W + x] = colI[y]


def _hann(i, n):
    return 1.0 if n <= 1 else 0.5 * (1 - math.cos(2 * math.pi * i / (n - 1)))


def phaseShift(grayA, grayB, w, h):
    w, h = int(w), int(h)
    W, H = _next_pow2(w), _next_pow2(h)
    Ar = [0.0] * (W * H)
    Ai = [0.0] * (W * H)
    Br = [0.0] * (W * H)
    Bi = [0.0] * (W * H)
    n = w * h
    meanA = sum(grayA[i] for i in range(n)) / (n or 1)
    meanB = sum(grayB[i] for i in range(n)) / (n or 1)
    eA = eB = 0.0
    for y in range(h):
        for x in range(w):
            win = _hann(x, w) * _hann(y, h)
            va = (grayA[y * w + x] - meanA) * win
            vb = (grayB[y * w + x] - meanB) * win
            Ar[y * W + x] = va
            Br[y * W + x] = vb
            eA += va * va
            eB += vb * vb
    if eA < 1e-8 or eB < 1e-8:
        return {"dx": 0, "dy": 0, "conf": 1}
    _fft2d(Ar, Ai, W, H, False)
    _fft2d(Br, Bi, W, H, False)
    Rr = [0.0] * (W * H)
    Ri = [0.0] * (W * H)
    for i in range(W * H):
        re = Ar[i] * Br[i] + Ai[i] * Bi[i]
        im = Ai[i] * Br[i] - Ar[i] * Bi[i]
        mag = math.sqrt(re * re + im * im) or 1.0
        Rr[i] = re / mag
        Ri[i] = im / mag
    _fft2d(Rr, Ri, W, H, True)
    peak, px, py, sm = -math.inf, 0, 0, 0.0
    for y in range(H):
        for x in range(W):
            v = Rr[y * W + x]
            sm += v
            if v > peak:
                peak, px, py = v, x, y
    mean = sm / (W * H)
    dx = px - W if px > W / 2 else px
    dy = py - H if py > H / 2 else py
    dx, dy = -dx, -dy
    if dx == 0:
        dx = 0
    if dy == 0:
        dy = 0
    conf = peak / (abs(mean) + 1e-12)
    return {"dx": dx, "dy": dy, "conf": conf}


def fuseOverlap(imageEstimate, headingEstimate, width):
    imageEstimate = imageEstimate or {}
    headingEstimate = headingEstimate or {}
    dx = imageEstimate.get("dx") or 0
    conf = 0 if imageEstimate.get("conf") is None else imageEstimate.get("conf")
    W = width if width and width > 0 else 1
    imageOverlap = max(0.0, min(1.0, 1 - abs(dx) / W))
    headingOverlap = imageOverlap if headingEstimate.get("overlap") is None else headingEstimate.get("overlap")
    disagree = abs(imageOverlap - headingOverlap) > 0.15
    wImg = max(0.0, min(1.0, (conf - 2) / 8))
    overlap = wImg * imageOverlap + (1 - wImg) * headingOverlap
    return {
        "overlap": overlap,
        "imageOverlap": imageOverlap,
        "headingOverlap": headingOverlap,
        "flag": disagree,
        "weightImage": wImg,
    }


# ---------------------------------------------------------------------------------------------------------------
# Split conformal prediction for counts (used for the detector once it exists, and for any count with a reference).
# Idea: on calibration photos (validation site-days, never test) we know the reference count y and the model's
# count yhat. The score s = |log((y + 1) / (yhat + 1))| says how wrong the model was, as a factor. With n scores,
# the ceil((n + 1)(1 - alpha))-th smallest, q, gives for any NEW photo the interval (yhat + 1) e^-q - 1 to
# (yhat + 1) e^q - 1, which contains the truth with probability at least 1 - alpha, whatever the model is,
# as long as new photos are exchangeable with the calibration photos (Vovk et al. 2005; Lei et al. 2018).
# "Mondrian": a separate q per group (density band), because errors on dense flocks are larger; a group with
# fewer than min_group calibration photos falls back to the pooled q.
# ---------------------------------------------------------------------------------------------------------------
def conformalFit(cal_pred, cal_truth, alpha=0.1, groups=None, min_group=20):
    import math
    def q_of(scores):
        n = len(scores)
        if n == 0:
            return None
        k = math.ceil((n + 1) * (1 - alpha))
        if k > n:
            return float("inf")
        return sorted(scores)[k - 1]
    s = [abs(math.log((y + 1.0) / (p + 1.0))) for p, y in zip(cal_pred, cal_truth)]
    fit = {"alpha": alpha, "n": len(s), "q": q_of(s), "groups": {}}
    if groups is not None:
        by = {}
        for g, sc in zip(groups, s):
            by.setdefault(g, []).append(sc)
        for g, sc in by.items():
            fit["groups"][g] = {"n": len(sc), "q": q_of(sc) if len(sc) >= min_group else fit["q"], "pooled": len(sc) < min_group}
    return fit


def conformalInterval(pred, fit, group=None):
    import math
    q = fit["q"]
    if group is not None and group in fit.get("groups", {}):
        q = fit["groups"][group]["q"]
    if q is None or q == float("inf"):
        return {"low": 0.0, "high": float("inf"), "q": q}
    return {"low": max(0.0, (pred + 1) * math.exp(-q) - 1), "high": (pred + 1) * math.exp(q) - 1, "q": q}
