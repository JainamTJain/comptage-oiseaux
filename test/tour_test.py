"""Role tours after sign-in, in demo mode, at phone and laptop size.
Each tour is walked step by step; screenshots go to test/ui_tours/.
During a tour no request may reach the team server, and the page must raise no error.
Run: python3 test/tour_test.py
"""
import asyncio, json, os, shutil, subprocess, time, urllib.request, urllib.error, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
os.chdir(HERE)
APP = (HERE.parent / "dist" / "index.html").as_uri()
WR = os.environ.get("WRANGLER", "npx wrangler").split()
PORT = 8793
SRV = f"http://127.0.0.1:{PORT}"
STATE = str(HERE / "wr-tours")
OUT = HERE / "ui_tours"
FAILS = []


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
        return json.loads(urllib.request.urlopen(req, timeout=20).read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read())


def signin_new(code, temp, new):
    tok = call("POST", "/auth/login", {"code": code, "passcode": temp})["token"]
    call("POST", "/auth/change", {"old": temp, "new": new}, tok)
    return tok


async def run_tour(b, role, code, pw, w, h):
    ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    await ctx.add_init_script(
        """(() => { try {
          const p = JSON.parse(localStorage.getItem('flock.prefs') || '{}');
          localStorage.setItem('flock.prefs', JSON.stringify(Object.assign(p, { onboarded:true, name:%s, upload:%s, uploadSet:true })));
        } catch(e){} })()"""
        % (json.dumps(code), json.dumps(SRV))
    )
    pg = await ctx.new_page()
    errs, hits = [], []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(APP)
    await pg.wait_for_timeout(400)
    await pg.click("#tryBar")
    await pg.wait_for_timeout(250)
    await pg.fill("#aCode", code.lower())
    await pg.fill("#aPass", pw)
    await pg.click("#aGo")
    await pg.wait_for_timeout(900)
    check(await pg.locator("#tourOffer").count() == 1, f"{role} {w}: tour offered after first sign-in")
    async def on_req(req):
        if SRV not in req.url:
            return
        try:
            live = await pg.evaluate("!!(window.TEAM_TOUR && window.TEAM_TOUR.on())")
        except Exception:
            live = False
        if live:
            hits.append(req.method + " " + req.url)

    pg.on("request", on_req)
    await pg.click("#tourOfferGo")
    await pg.wait_for_timeout(500)
    rec0 = len(call("GET", "/data?from=2020-01-01&to=2030-12-31", token=signin_token(code, pw)).get("records") or [])
    steps = []
    for i in range(40):
        if await pg.locator("#tourRoot").count() == 0 or await pg.locator("#tourRoot").is_hidden():
            break
        title = (await pg.text_content("#tourH") or "").strip()
        steps.append(title)
        tag = f"{role}_{w}_{i+1:02d}"
        await pg.screenshot(path=str(OUT / f"{tag}.png"))
        print(f"    {tag}: {title}")
        await pg.click("#tourNext")
        await pg.wait_for_timeout(450)
    want = {
        "ranger": ["Le site du jour", "Mon poste", "Votre ligne sur la carte", "Pointer une photo", "Reporter le carnet", "Mon travail", "À corriger", "Corriger cette photo", "La file d'envoi"],
        "captain": ["Nouveautés", "À valider d'abord", "Les alertes", "Ouvrir une photo", "Valider, renvoyer ou refuser", "Valider d'un coup", "Équipe", "Résultats", "Doublons possibles", "Carnet et outil", "Les feuilles", "Validées seulement", "Lignes de visée", "La vérification", "Personnes", "Ajouter un écogarde", "Nouveau code provisoire", "Désactiver", "Vos propres photos"],
        "colonel": ["Le filtre de secteur", "Photos des capitaines", "Feuille par secteur", "Feuille du parc", "Transmettre la fiche", "Créer un capitaine", "Changer de secteur"],
        "admin": ["Le filtre de secteur", "Photos des capitaines", "Feuille par secteur", "Feuille du parc", "Transmettre la fiche", "Créer un capitaine", "Changer de secteur", "Secteurs", "Journal"],
    }[role]
    check(steps == want, f"{role} {w}: every tour step is shown ({steps})")
    check(not hits, f"{role} {w}: no request reached the server during the tour ({hits[:3]})")
    rec1 = len(call("GET", "/data?from=2020-01-01&to=2030-12-31", token=signin_token(code, pw)).get("records") or [])
    check(rec1 == rec0, f"{role} {w}: demo left the server unchanged")
    check(await pg.evaluate("__app.QUEUE().length") == 0, f"{role} {w}: nothing queued")
    check(not errs, f"{role} {w}: no page errors ({errs})")
    await ctx.close()
    return steps


TOKENS = {}


def signin_token(code, pw):
    if code not in TOKENS:
        TOKENS[code] = call("POST", "/auth/login", {"code": code, "passcode": pw})["token"]
    return TOKENS[code]


async def main():
    OUT.mkdir(exist_ok=True)
    shutil.rmtree(STATE, ignore_errors=True)
    subprocess.run(WR + ["d1", "execute", "comptage-db", "--local", "--persist-to", STATE, "--file=schema.sql"], cwd=str(HERE.parent / "backend" / "cloudflare"), check=True, capture_output=True)
    srv = subprocess.Popen(WR + ["dev", "--local", "--port", str(PORT), "--ip", "127.0.0.1", "--persist-to", STATE], cwd=str(HERE.parent / "backend" / "cloudflare"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(SRV, timeout=1)
                break
            except Exception:
                time.sleep(0.5)
        adm_tmp = json.loads(urllib.request.urlopen(SRV + "/setup-admin").read())["temporary_passcode"]
        adm = signin_new("ADM-01", adm_tmp, "482915")
        col_tmp = call("POST", "/people/create", {"code": "COL-1", "name": "Colonel", "role": "colonel"}, adm)["temporary_passcode"]
        signin_new("COL-1", col_tmp, "619384")
        cap_tmp = call("POST", "/people/create", {"code": "CAP-1", "name": "Capitaine", "role": "captain", "sector": "S1"}, adm)["temporary_passcode"]
        signin_new("CAP-1", cap_tmp, "550193")
        r_tmp = call("POST", "/people/create", {"code": "DJ-07", "name": "Agent", "role": "ranger", "sector": "S1"}, adm)["temporary_passcode"]
        signin_new("DJ-07", r_tmp, "913572")
        roles = [
            ("ranger", "DJ-07", "913572"),
            ("captain", "CAP-1", "550193"),
            ("colonel", "COL-1", "619384"),
            ("admin", "ADM-01", "482915"),
        ]
        async with async_playwright() as p:
            b = await p.chromium.launch()
            listed = {}
            for role, code, pw in roles:
                for w, h in ((412, 900), (1440, 900)):
                    print(role, w)
                    listed[f"{role}_{w}"] = await run_tour(b, role, code, pw, w, h)
            await b.close()
        pathlib.Path("ui_tours/steps.json").write_text(json.dumps(listed, ensure_ascii=False, indent=2))
    finally:
        try:
            os.killpg(srv.pid, 15)
        except Exception:
            srv.terminate()
        srv.wait()
        shutil.rmtree(STATE, ignore_errors=True)
    if FAILS:
        raise SystemExit("FAILED: " + "; ".join(FAILS))
    print("tour_test: all checks passed")


asyncio.run(main())
