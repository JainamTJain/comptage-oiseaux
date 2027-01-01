"""Usage analytics in the browser, against the real Worker (wrangler dev).

A signed-in ranger opens a photo, leaves it at the size step, opens help, triggers an error, then sends.
The administrator opens Utilisation and sees the person, the abandoned step in the funnel, the help question,
the error, and the finding lines.
Run: python3 test/usage_ui_test.py
"""
import asyncio, json, os, shutil, subprocess, sys, time, urllib.request, urllib.error, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
os.chdir(HERE)
APP = (HERE.parent / "dist" / "index.html").as_uri()
WR = os.environ.get("WRANGLER", "npx wrangler").split()
PORT = 8795
SRV = f"http://127.0.0.1:{PORT}"
STATE = str(HERE / "wr-usage")
OUT = HERE / "ui_usage"
FAILS = []
JPEG = bytes([0xff, 0xd8, 0xff, 0xe0]) + b"\0" * 2000


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        FAILS.append(msg)


def call(method, path, body=None, token=None):
    req = urllib.request.Request(SRV + path, data=json.dumps(body).encode() if body is not None else None, method=method)
    req.add_header("Content-Type", "text/plain")
    if token:
        req.add_header("X-Token", token)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def signin_new(code, temp, new):
    s, j = call("POST", "/auth/login", {"code": code, "passcode": temp})
    tok = j["token"]
    call("POST", "/auth/change", {"old": temp, "new": new}, tok)
    return tok


INIT = """(srv => { try {
  const p = JSON.parse(localStorage.getItem('flock.prefs') || '{}');
  localStorage.setItem('flock.prefs', JSON.stringify(Object.assign(p, { onboarded:true, name:'Agent', upload:srv, uploadSet:true, tourSeen:true })));
} catch(e){} })(%s)""" % json.dumps(SRV)


async def sign_in(pg, code, pw):
    await pg.click("#tryBar")
    await pg.wait_for_timeout(300)
    await pg.fill("#aCode", code.lower())
    await pg.fill("#aPass", pw)
    await pg.click("#aGo")
    await pg.wait_for_timeout(1200)
    if await pg.query_selector("#tourOfferLater"):
        await pg.click("#tourOfferLater")
        await pg.wait_for_timeout(200)


async def run():
    OUT.mkdir(exist_ok=True)
    s, j = call("GET", "/setup-admin")
    adm = signin_new("ADM-01", j["temporary_passcode"], "482915")
    s, j = call("POST", "/people/create", {"code": "DJ-01", "name": "Agent 1", "role": "ranger", "sector": "S1"}, adm)
    r1 = signin_new("DJ-01", j["temporary_passcode"], "913572")

    jpg = HERE.parent / "src" / "assets" / "tutorial.jpg"

    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 412, "height": 900}, device_scale_factor=1)
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP)
        await pg.wait_for_timeout(400)
        await sign_in(pg, "DJ-01", "913572")
        await pg.wait_for_timeout(600)

        print("ranger: photo left at the size step, help, error, send")
        await pg.set_input_files("#fileIn", str(jpg))
        await pg.wait_for_selector("#stNext", timeout=8000)
        await pg.click("#stNext")
        await pg.wait_for_selector("#stSkip", timeout=5000)
        check(await pg.evaluate("__app.F.step") == "size", "the ranger reached the size step")
        await pg.click("#s-photo [data-back]")
        await pg.wait_for_timeout(400)
        ulog = await pg.evaluate("JSON.parse(localStorage.getItem('flock.ulog') || '[]')")
        check(any(e.get("k") == "abandon" and (e.get("d") or {}).get("step") == "size" for e in ulog),
              "leaving the photo at the size step is written to the usage log")

        await pg.click("[data-help='home']")
        await pg.wait_for_timeout(300)
        await pg.click("#helpBody details.qa summary")
        await pg.wait_for_timeout(200)
        await pg.click("#helpSheet [data-close]")
        q = await pg.evaluate("((window.__app && true), (JSON.parse(localStorage.getItem('flock.ulog')||'[]').filter(e => e.k==='help' && e.d && e.d.q).map(e => e.d.q)[0] || ''))")
        check(bool(q), f"opening a help question is logged ({q})")

        await pg.evaluate("setTimeout(() => { throw new Error('usage-test-boom'); }, 0)")
        await pg.wait_for_timeout(300)
        ulog = await pg.evaluate("JSON.parse(localStorage.getItem('flock.ulog') || '[]')")
        check(any(e.get("k") == "error" and "usage-test-boom" in str((e.get("d") or {}).get("m")) for e in ulog),
              "the error is written to the usage log")

        await pg.evaluate("__app.sendQueue()")
        await pg.wait_for_timeout(1500)
        left = await pg.evaluate("JSON.parse(localStorage.getItem('flock.ulog') || '[]').length")
        check(left == 0, f"the usage log is kept until the server answers ok, then cleared ({left} left)")
        await pg.screenshot(path=str(OUT / "01_ranger_sent.png"))

        s, summary = call("GET", "/usage/summary", token=r1)
        check(s == 403, "the ranger still cannot read the summary")
        s, summary = call("GET", "/usage/summary", token=adm)
        check(s == 200 and any(p["code"] == "DJ-01" for p in summary.get("people") or []), "the server has the ranger's usage")

        print("administrator: usage tab")
        ctx2 = await b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        await ctx2.add_init_script(INIT)
        pa = await ctx2.new_page()
        aerr = []
        pa.on("pageerror", lambda e: aerr.append(str(e)))
        await pa.goto(APP)
        await pa.wait_for_timeout(400)
        await sign_in(pa, "ADM-01", "482915")
        await pa.click("#teamTile")
        await pa.wait_for_timeout(800)
        check(await pa.locator("[data-tab='usage']").count() == 1, "the administrator sees the Usage tab")
        await pa.click("[data-tab='usage']")
        await pa.wait_for_timeout(1500)
        await pa.screenshot(path=str(OUT / "02_admin_usage.png"))
        body = await pa.text_content("#tmBody") or ""
        check("DJ-01" in body, "the administrator sees the person")
        funnel = await pa.text_content("#usFunnel") or ""
        check("Taille" in funnel or "Size" in funnel, "the funnel shows the size step")
        left_txt = funnel
        check("Quittées ici" in left_txt or "Left here" in left_txt, "the funnel shows where photos were left")
        help_txt = await pa.text_content("#usHelp") or body
        check(q[:20] in help_txt or "Par où commencer" in help_txt, "the help question is listed")
        check("usage-test-boom" in body, "the error is listed")
        finds = await pa.locator("#usFind li").count()
        check(finds >= 1, f"finding lines are shown ({finds})")
        await pa.click("[data-uperson='DJ-01']")
        await pa.wait_for_timeout(800)
        person = await pa.text_content("#tmBody") or ""
        check("DJ-01" in person and ("Photo quittée" in person or "Photo left" in person or "abandon" in person),
              "tapping the person shows the timeline")
        await pa.screenshot(path=str(OUT / "03_admin_person.png"))

        page_errs = [e for e in errs if "usage-test-boom" not in e]
        check(not page_errs, f"no unexpected page errors ({page_errs})")
        check(not aerr, f"no admin page errors ({aerr})")
        await b.close()


def main():
    shutil.rmtree(STATE, ignore_errors=True)
    cf = HERE.parent / "backend" / "cloudflare"
    subprocess.run(WR + ["d1", "execute", "comptage-db", "--local", "--persist-to", STATE, "--file=schema.sql"], cwd=cf, check=True, capture_output=True)
    srv = subprocess.Popen(WR + ["dev", "--local", "--port", str(PORT), "--ip", "127.0.0.1", "--persist-to", STATE],
                           cwd=cf, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(SRV, timeout=1)
                break
            except Exception:
                time.sleep(0.5)
        asyncio.run(run())
    finally:
        srv.terminate()
        srv.wait()
        shutil.rmtree(STATE, ignore_errors=True)
    print("\n" + ("ALL PASSED" if not FAILS else f"{len(FAILS)} FAILED"))
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
