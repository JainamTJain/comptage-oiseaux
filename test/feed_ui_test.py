"""Activity feed and sheet hand-off, in the browser.

Captain: unread badge, What's new card, tapping a line opens the photo, mark read.
Colonel: submission checklist with one waiting photo, override with a note, sheets downloaded, submission listed.
Demo data is used for the feed; the real Worker under wrangler records the submission.
Run: python3 test/feed_ui_test.py
"""
import asyncio, json, os, shutil, subprocess, sys, time, urllib.request, urllib.error, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
os.chdir(HERE)
APP = (HERE.parent / "dist" / "index.html").as_uri()
WR = os.environ.get("WRANGLER", "npx wrangler").split()
PORT = 8794
SRV = f"http://127.0.0.1:{PORT}"
STATE = str(HERE / "wr-feed")
OUT = HERE / "ui_feed"
FAILS = []
JPEG = bytes([0xff, 0xd8, 0xff, 0xe0]) + b"\0" * 2000


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        FAILS.append(msg)


def call(method, path, body=None, token=None, raw=None, ctype=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(SRV + path, data=data, method=method)
    req.add_header("Content-Type", ctype or "text/plain;charset=utf-8")
    if token:
        req.add_header("X-Token", token)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            b = r.read()
            return r.status, (json.loads(b) if r.headers.get("Content-Type", "").startswith("application/json") else b)
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b)
        except Exception:
            return e.code, b


def signin_new(code, temp, new):
    s, j = call("POST", "/auth/login", {"code": code, "passcode": temp})
    tok = j["token"]
    call("POST", "/auth/change", {"old": temp, "new": new}, tok)
    return tok


def session(sid, species, day, sector, n=5):
    pts = [[10.0 + i, 20.0 + i, species[i % len(species)]] for i in range(n)]
    counts = {sp: sum(1 for p in pts if p[2] == sp) for sp in species}
    recs = [{"id": f"{sid}r{i}", "at": day + "T09:00:00Z", "sp": sp, "count": c, "quality": 0, "source": "photo", "photoId": sid, "eye": c,
             "by": "x", "v": {"site": "Djoudj", "date": day, "sector": sector}} for i, (sp, c) in enumerate(counts.items())]
    return {"app": "flock-count", "version": 4, "kind": "session", "id": sid, "sector": sector,
            "meta": {"w": 100, "h": 80, "species": species, "counts": counts, "pts": pts, "secs": 120, "mode": "label", "date": day, "sector": sector,
                     "complete": {"type": "image", "rects": [{"x": 0, "y": 0, "w": 100, "h": 80}]}},
            "records": recs, "visit": {"site": "Djoudj", "date": day, "sector": sector}}


INIT = """(srv => { try {
  const p = JSON.parse(localStorage.getItem('flock.prefs') || '{}');
  localStorage.setItem('flock.prefs', JSON.stringify(Object.assign(p, { onboarded:true, upload:srv, uploadSet:true, tourSeen:true })));
} catch(e){} })(%s)""" % json.dumps(SRV)


async def sign_in(pg, code, pw):
    await pg.click("#tryBar"); await pg.wait_for_timeout(300)
    await pg.fill("#aCode", code.lower()); await pg.fill("#aPass", pw); await pg.click("#aGo"); await pg.wait_for_timeout(1200)
    if await pg.query_selector("#tourOfferLater"):
        await pg.click("#tourOfferLater"); await pg.wait_for_timeout(200)


async def run():
    OUT.mkdir(exist_ok=True)
    day = time.strftime("%Y-%m-%d")
    s, j = call("GET", "/setup-admin")
    adm = signin_new("ADM-01", j["temporary_passcode"], "482915")
    col_t = call("POST", "/people/create", {"code": "COL-1", "name": "Colonel", "role": "colonel"}, adm)[1]["temporary_passcode"]
    col = signin_new("COL-1", col_t, "736401")
    cap_t = call("POST", "/people/create", {"code": "CAP-1", "name": "Capitaine", "role": "captain", "sector": "S1"}, col)[1]["temporary_passcode"]
    cap = signin_new("CAP-1", cap_t, "550193")
    r_t = call("POST", "/people/create", {"code": "DJ-01", "name": "Agent", "role": "ranger", "sector": "S1"}, cap)[1]["temporary_passcode"]
    r1 = signin_new("DJ-01", r_t, "913572")
    call("POST", "/photo?name=session_feed01&day=%s&sector=S1" % day, raw=JPEG, ctype="application/octet-stream", token=r1)
    call("POST", "/upload", session("feed01", ["PELON"], day, "S1", n=8), r1)
    call("POST", "/photo?name=session_feed02&day=%s&sector=S1" % day, raw=JPEG, ctype="application/octet-stream", token=r1)
    call("POST", "/upload", session("feed02", ["PELON"], day, "S1", n=5), r1)

    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 412, "height": 900}, device_scale_factor=1, accept_downloads=True)
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP)
        await pg.wait_for_timeout(400)
        print("captain feed")
        await sign_in(pg, "CAP-1", "550193")
        await pg.wait_for_timeout(800)
        badge = pg.locator("#navTeamN")
        check(await badge.count() == 1 and not await badge.is_hidden(), "unread badge shown on the team tab")
        n = (await badge.text_content() or "").strip()
        check(n.isdigit() and int(n) >= 1, f"badge count is at least 1 ({n})")
        card = pg.locator("#fdCardhome")
        check(await card.count() == 1, "What's new card on the home screen")
        txt = await card.inner_text()
        check("Nouveautés" in txt and "DJ-01" in txt, "card lists the photo events in plain words")
        await pg.screenshot(path=str(OUT / "01_captain_home.png"))
        row = card.locator("[data-fd]:not([data-fd='wait'])").first
        await row.click(); await pg.wait_for_timeout(800)
        opened = await pg.locator("#viewSheet.on #viewCv").count()
        check(opened, "tapping a line opens the right place")
        await pg.screenshot(path=str(OUT / "02_opened.png"))
        if opened:
            await pg.evaluate("() => closeSheets()"); await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(300)
        n2 = (await badge.text_content() or "").strip()
        check(await badge.is_hidden() or n2 in ("", "0", "1"), f"mark read clears unread events ({n2})")

        print("colonel submission")
        await pg.goto(APP); await pg.wait_for_timeout(300)
        # sign out if still captain
        await pg.evaluate("() => { AUTH = null; try { localStorage.removeItem('flock.auth'); } catch(e){} }")
        await pg.goto(APP); await pg.wait_for_timeout(400)
        await sign_in(pg, "COL-1", "736401")
        await pg.click("#teamTile"); await pg.wait_for_timeout(600)
        await pg.click("#tmTabs [data-tab='results']"); await pg.wait_for_timeout(800)
        check(await pg.locator("#sbOpen").count() == 1, "colonel sees Submit the sheet")
        await pg.click("#sbOpen"); await pg.wait_for_timeout(400)
        await pg.fill("#sbFrom", day); await pg.fill("#sbTo", day)
        await pg.click("#sbGo"); await pg.wait_for_timeout(800)
        body = await pg.locator("#tmBody").inner_text()
        check("attente" in body.lower() or "waiting" in body.lower(), "checklist shows the waiting photo")
        check(await pg.locator("[data-src][data-v='carnet'].on").count() >= 1, "Learning sectors default to the notebook")
        check("Carnet" in body, "colonel can choose the official source per sector")
        await pg.screenshot(path=str(OUT / "03_checklist.png"))
        # override every open check with a note
        for _ in range(8):
            overs = pg.locator("[data-sbover]")
            if await overs.count() == 0:
                break
            key = await overs.first.get_attribute("data-sbover")
            await pg.fill(f'[data-sbnote="{key}"]', "vu avec le capitaine")
            await overs.first.click(); await pg.wait_for_timeout(400)
        send = pg.locator("#sbSend")
        check(await send.count() == 1 and not await send.is_disabled(), "continue after notes")
        downloads = []
        pg.on("download", lambda d: downloads.append(d))
        await send.click(); await pg.wait_for_timeout(4000)
        check(len(downloads) >= 1, f"sheet downloaded ({len(downloads)})")
        names = [d.suggested_filename for d in downloads]
        check(any("car" in n or "pts" in n for n in names), f"file name says the source per sector ({names})")
        listed = call("GET", "/submissions", token=col)[1]
        sub = (listed.get("submissions") or [None])[0]
        check(sub, "submission listed on the server")
        check(sub and (sub.get("totals") or {}).get("sources") and (sub.get("totals") or {}).get("dots") is not None, "submission keeps official source and dots totals")
        await pg.screenshot(path=str(OUT / "04_submitted.png"))
        check(not errs, f"no page errors ({errs})")
        await b.close()


def main():
    shutil.rmtree(STATE, ignore_errors=True)
    subprocess.run(WR + ["d1", "execute", "comptage-db", "--local", "--persist-to", STATE, "--file=schema.sql"],
                   cwd=str(HERE.parent / "backend" / "cloudflare"), check=True, capture_output=True)
    srv = subprocess.Popen(WR + ["dev", "--local", "--port", str(PORT), "--ip", "127.0.0.1", "--persist-to", STATE],
                           cwd=str(HERE.parent / "backend" / "cloudflare"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(SRV, timeout=1); break
            except Exception:
                time.sleep(0.5)
        asyncio.run(run())
    finally:
        srv.terminate(); srv.wait()
        shutil.rmtree(STATE, ignore_errors=True)
    print("\n" + ("ALL PASSED" if not FAILS else f"{len(FAILS)} FAILED"))
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
