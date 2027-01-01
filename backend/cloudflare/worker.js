/**
 * Comptage Djoudj server, team version (v2). One Cloudflare Worker on the free plan (no card, so nothing can be
 * billed; past a free limit Cloudflare refuses and phones keep the item queued).
 *
 * Bindings:
 *   DB     Cloudflare D1 (comptage-db): accounts, sectors, results, audit. Schema in schema.sql.
 *   INBOX  Workers KV (comptage-inbox): photo bytes only, plus _cfg/readkey for the learning run.
 *
 * Who may do what is set out in docs/team-version-spec.md (roles: admin, colonel, captain, ranger).
 * The public app can be tried by anyone, but only a signed-in account can save: every write needs a token.
 *
 * CPU: the free plan allows about 10 ms of CPU per request. Photos stream into KV undecoded; passcodes use
 * PBKDF2 with a modest iteration count, and five wrong passcodes lock a code for 15 minutes.
 */
const VERSION = 2;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const MAX_DOTS = 50000;                    // keeps a session row under D1's 2 MB row limit
const TOKEN_DAYS = 30;
const LOCK_AFTER = 5, LOCK_MS = 15 * 60 * 1000;
const PBKDF2_ITER = 10000;
const ROLES = ["ranger", "captain", "colonel", "admin"];          // low to high
const RANK = Object.fromEntries(ROLES.map((r, i) => [r, i]));
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
               "Access-Control-Allow-Headers": "Content-Type, X-Token", "Access-Control-Max-Age": "86400" };
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...CORS } });
const fail = (error, status = 400) => out({ ok: false, error }, status);
const now = () => Date.now();
const iso = () => new Date().toISOString();
const dayOf = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) ? String(s) : iso().slice(0, 10);
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,11}$/;
const PASS_RE = /^\d{6,12}$/;
const ID_RE = /^[a-z0-9]{6,24}$/;
const SP_RE = /^[A-Za-z0-9_.-]{1,16}$/;

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url), p = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (req.method === "GET" && p === "/") return out({ ok: true, service: "comptage-server", version: VERSION });
      if (req.method === "GET" && p === "/setup-admin") return setupAdmin(env);
      if (req.method === "GET" && p === "/setup") return setupReadKey(env);
      if (req.method === "POST" && p === "/auth/login") return login(await body(req), env);
      if (req.method === "POST" && p === "/") {              // machine access (read key) for the learning run
        const d = await body(req);
        if (d && d.action) return machine(d, env);
        return fail("sign in to save", 401);                 // version 3 uploads without an account
      }
      const me = await who(req, env);
      if (!me) return fail("not signed in", 401);
      if (req.method === "POST" && p === "/auth/change") return changePass(me, await body(req), env);
      if (req.method === "POST" && p === "/auth/logout") return logout(req, env);
      if (req.method === "GET" && p === "/me") return out({ ok: true, user: pub(me) });
      if (me.must_change) return fail("choose your passcode first", 403);
      switch (`${req.method} ${p}`) {
        case "POST /photo": return photo(me, req, url, env);
        case "POST /upload": return upload(me, await body(req), env);
        case "GET /sectors": return sectorsList(env);
        case "POST /sectors": return sectorsSave(me, await body(req), env);
        case "GET /people": return people(me, env);
        case "POST /people/create": return peopleCreate(me, await body(req), env);
        case "POST /people/reset": return peopleReset(me, await body(req), env);
        case "POST /people/active": return peopleActive(me, await body(req), env);
        case "GET /team": return team(me, url, env);
        case "GET /data": return data(me, url, env);
        case "GET /dots": return dots(me, url, env);
        case "GET /img": return img(me, url, env);
        case "GET /storage": return storage(me, env);
        case "GET /audit": return audit(me, env);
        case "POST /records/exclude": return exclude(me, await body(req), env);
        case "POST /people/move": return peopleMove(me, await body(req), env);
        case "POST /review": return review(me, await body(req), env);
      }
      return fail("not found", 404);
    } catch (e) {
      return fail(String(e && e.message || e), 500);
    }
  }
};

/* ---------- helpers ---------- */
async function body(req) { try { return JSON.parse(await req.text()); } catch (e) { return null; } }
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const randHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
function tempPass() {        // 6 digits, no modulo bias
  const lim = Math.floor(0x100000000 / 1e6) * 1e6;
  for (;;) { const a = crypto.getRandomValues(new Uint32Array(1))[0]; if (a < lim) return String(a % 1e6).padStart(6, "0"); }
}
async function hashPass(pass, saltHex) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITER }, key, 256));
}
function same(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
const pub = u => ({ code: u.code, name: u.name, role: u.role, sector: u.sector, must_change: !!u.must_change, active: !!u.active });
async function log(env, actor, action, target = "", detail = "") {
  await env.DB.prepare("INSERT INTO audit (at, actor, action, target, detail) VALUES (?,?,?,?,?)").bind(iso(), actor, action, target, detail).run();
}
async function user(env, code) { return env.DB.prepare("SELECT * FROM users WHERE code = ?").bind(code).first(); }
async function sectorExists(env, id) { return !!(await env.DB.prepare("SELECT id FROM sectors WHERE id = ? AND active = 1").bind(id).first()); }

async function who(req, env) {
  const tok = req.headers.get("X-Token") || "";
  if (!/^[a-f0-9]{64}$/.test(tok)) return null;
  const th = await sha256(tok);
  const row = await env.DB.prepare("SELECT u.* FROM tokens t JOIN users u ON u.code = t.code WHERE t.token_hash = ? AND t.expires_at > ? AND u.active = 1")
    .bind(th, now()).first();
  return row ? { ...row, token_hash: th } : null;
}
/* the rows a person may see: own (ranger), own sector (captain), everything (colonel, admin) */
function scope(me, alias = "") {
  const a = alias ? alias + "." : "";
  if (me.role === "ranger") return { sql: `${a}code = ?`, args: [me.code] };
  if (me.role === "captain") return { sql: `${a}sector = ?`, args: [me.sector] };
  return { sql: "1 = 1", args: [] };
}
/* may `me` manage `target` (an existing user row, or a new {role, sector})? action: create | reset | active */
function canManage(me, target, action) {
  if (!target || !RANK.hasOwnProperty(target.role)) return false;
  if (me.role === "admin") return true;
  if (me.role === "colonel") return RANK[target.role] < RANK.colonel;
  // a captain builds and keeps his own team: he creates, resets and disables eco guards (rangers) of his sector only
  if (me.role === "captain") return ["create", "reset", "active"].includes(action) && target.role === "ranger" && target.sector === me.sector;
  return false;
}

/* ---------- one-time setup ---------- */
async function setupAdmin(env) {
  const any = await env.DB.prepare("SELECT code FROM users WHERE role = 'admin' LIMIT 1").first();
  if (any) return fail("already set up: the first administrator exists. Ask an administrator to create or reset accounts.");
  const pass = tempPass(), salt = randHex(16), t = iso();
  await env.DB.prepare("INSERT INTO users (code, name, role, sector, pass_hash, salt, must_change, active, created_by, created_at, updated_at) VALUES ('ADM-01','Administrateur','admin','',?,?,1,1,'setup',?,?)")
    .bind(await hashPass(pass, salt), salt, t, t).run();
  await log(env, "setup", "create", "ADM-01", "first administrator");
  return out({ ok: true, code: "ADM-01", temporary_passcode: pass,
    next: "Sign in to the app with this code and passcode, then choose your own passcode. This page will not show it again." });
}
async function setupReadKey(env) {
  if (await env.INBOX.get("_cfg/readkey")) return fail("already set up: the read key was shown once and is not shown again");
  const key = randHex(20);
  await env.INBOX.put("_cfg/readkey", key);
  return out({ ok: true, read_key: key, next: "Copy this into GitHub > Settings > Secrets and variables > Actions > New secret, name INBOX_READ_KEY. It will not be shown again." });
}

/* ---------- sign in ---------- */
async function login(d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), pass = String(d && d.passcode || "");
  if (!CODE_RE.test(code) || !PASS_RE.test(pass)) return fail("wrong code or passcode", 401);
  const u = await user(env, code);
  if (!u || !u.active) { await hashPass(pass, "00".repeat(16)); return fail("wrong code or passcode", 401); }
  if (u.locked_until > now()) return out({ ok: false, error: "locked", minutes: Math.ceil((u.locked_until - now()) / 60000) }, 429);
  if (!same(await hashPass(pass, u.salt), u.pass_hash)) {
    const n = u.fail_count + 1, lock = n >= LOCK_AFTER ? now() + LOCK_MS : 0;
    await env.DB.prepare("UPDATE users SET fail_count = ?, locked_until = ? WHERE code = ?").bind(lock ? 0 : n, lock, code).run();
    if (lock) { await log(env, code, "locked", code, `${LOCK_AFTER} wrong passcodes`); return out({ ok: false, error: "locked", minutes: LOCK_MS / 60000 }, 429); }
    return out({ ok: false, error: "wrong code or passcode", left: LOCK_AFTER - n }, 401);
  }
  const tok = randHex(32);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET fail_count = 0, locked_until = 0 WHERE code = ?").bind(code),
    env.DB.prepare("INSERT INTO tokens (token_hash, code, created_at, expires_at) VALUES (?,?,?,?)").bind(await sha256(tok), code, now(), now() + TOKEN_DAYS * 864e5),
    env.DB.prepare("DELETE FROM tokens WHERE expires_at < ?").bind(now())
  ]);
  return out({ ok: true, token: tok, user: pub(u) });
}
async function changePass(me, d, env) {
  const old = String(d && d.old || ""), nw = String(d && d.new || "");
  if (!PASS_RE.test(nw)) return fail("passcode: 6 to 12 digits");
  if (/^(\d)\1+$/.test(nw) || "0123456789012".includes(nw) || "9876543210987".includes(nw)) return fail("passcode too easy");
  if (!same(await hashPass(old, me.salt), me.pass_hash)) return fail("old passcode wrong", 401);
  if (old === nw) return fail("choose a new passcode");
  const salt = randHex(16);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pass_hash = ?, salt = ?, must_change = 0, updated_at = ? WHERE code = ?").bind(await hashPass(nw, salt), salt, iso(), me.code),
    env.DB.prepare("DELETE FROM tokens WHERE code = ? AND token_hash <> ?").bind(me.code, me.token_hash)      // every other phone signs in again
  ]);
  await log(env, me.code, "change_passcode", me.code);
  return out({ ok: true, user: pub({ ...me, must_change: 0 }) });
}
async function logout(req, env) {
  await env.DB.prepare("DELETE FROM tokens WHERE token_hash = ?").bind(await sha256(req.headers.get("X-Token") || "")).run();
  return out({ ok: true });
}

/* ---------- saving: photo bytes, then the session or record ---------- */
/* the sector a write goes to: rangers and captains always their own (the phone cannot choose another);
   colonels and administrators may name any active sector */
async function writeSector(me, asked, env) {
  if (me.role === "ranger" || me.role === "captain") return { sector: me.sector || "" };
  const s = String(asked || "");
  if (s && !(await sectorExists(env, s))) return { error: "unknown sector" };
  return { sector: s };
}
async function photo(me, req, url, env) {
  const name = url.searchParams.get("name") || "", day = dayOf(url.searchParams.get("day"));
  if (!/^session_[a-z0-9]{6,24}$/.test(name)) return fail("bad id");
  const ws = await writeSector(me, url.searchParams.get("sector"), env); if (ws.error) return fail(ws.error);
  const sector = ws.sector, id = name.slice(8);
  const owner = await env.DB.prepare("SELECT code FROM sessions WHERE id = ?").bind(id).first();
  if (owner && owner.code !== me.code) return fail("id taken", 409);
  const size = Number(req.headers.get("content-length") || 0);
  if (size > MAX_PHOTO_BYTES) return fail("photo size");
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_PHOTO_BYTES) return fail("photo size");
  const head = new Uint8Array(buf, 0, 3);
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return fail("not a jpeg");
  const key = `photos/${day}/${sector || "none"}/${me.code}/${name}.jpg`;
  await env.INBOX.put(key, buf, { metadata: { size: buf.byteLength, at: now(), code: me.code } });
  // the session row may not exist yet (photo is sent first): keep the key so the upload can attach it
  await env.DB.prepare(`INSERT INTO sessions (id, code, sector, day, received, photo_key, photo_bytes) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET photo_key = excluded.photo_key, photo_bytes = excluded.photo_bytes, photo_pruned = 0 WHERE sessions.code = excluded.code`)
    .bind(id, me.code, sector, day, iso(), key, buf.byteLength).run();
  return out({ ok: true });
}

function cleanSpecies(s) { return (Array.isArray(s) ? s : [s]).map(String).filter(x => SP_RE.test(x)).slice(0, 40); }
async function upload(me, d, env) {
  if (!d || d.app !== "flock-count") return fail("unknown app");
  const visit = d.visit || (d.record && d.record.v) || {};
  const ws = await writeSector(me, d.sector || (d.meta && d.meta.sector) || visit.sector, env); if (ws.error) return fail(ws.error);
  const sector = ws.sector;
  const day = dayOf(visit.date || (d.meta && d.meta.date));
  // ids belong to the person who first saved them: never let an upload land silently on someone else's row
  const ids = d.kind === "record" ? [String(d.record && d.record.id || "")] : (d.records || []).map(r => String(r && r.id || ""));
  if (d.kind === "session") {
    const own = await env.DB.prepare("SELECT code FROM sessions WHERE id = ?").bind(String(d.id || "")).first();
    if (own && own.code !== me.code) return fail("id taken", 409);
  }
  if (ids.length) {
    const taken = await env.DB.prepare(`SELECT id FROM records WHERE code <> ? AND id IN (${ids.map(() => "?").join(",")})`).bind(me.code, ...ids).first();
    if (taken) return fail("id taken", 409);
  }
  const stmts = [];
  const recStmt = r => {
    if (!r || !ID_RE.test(String(r.id || "")) || typeof r.count !== "number" || !SP_RE.test(String(r.sp || ""))) throw new Error("bad record");
    // a photo record must belong to the session it came with; a hand count has no photo
    if (d.kind === "record" ? r.photoId : r.photoId !== d.id) throw new Error("bad record photo");
    return env.DB.prepare(`INSERT INTO records (id, code, sector, day, at, received, sp, count, quality, source, photo_id, eye, visit) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET sp = excluded.sp, count = excluded.count, quality = excluded.quality, eye = excluded.eye, at = excluded.at, sector = excluded.sector, day = excluded.day, received = excluded.received
        WHERE records.code = excluded.code`)
      .bind(r.id, me.code, sector, dayOf((r.v && r.v.date) || day), String(r.at || ""), iso(), r.sp, Math.max(0, Math.round(r.count)),
            [0, -1, -2, -3].includes(r.quality) ? r.quality : 0, String(r.source || ""), r.photoId || null,
            Number.isFinite(r.eye) ? r.eye : null, JSON.stringify(r.v || visit));
  };
  try {
    if (d.kind === "delete") {
      // the author deleted an entry on the phone after it was sent: it leaves every sheet but stays in the log
      if (!ID_RE.test(String(d.id || ""))) return fail("bad id");
      const r = await env.DB.prepare("SELECT code FROM records WHERE id = ?").bind(String(d.id)).first();
      if (!r) return out({ ok: true, gone: true });
      if (r.code !== me.code) return fail("id taken", 409);
      await env.DB.prepare("UPDATE records SET excluded = 1, excluded_by = ? WHERE id = ?").bind(me.code, String(d.id)).run();
      await log(env, me.code, "delete", String(d.id));
      return out({ ok: true });
    }
    if (d.kind === "record") stmts.push(recStmt(d.record));
    else if (d.kind === "session") {
      const m = d.meta || {};
      if (!ID_RE.test(String(d.id || "")) || !Array.isArray(m.pts)) return fail("bad session");
      if (m.pts.length > MAX_DOTS) return fail("too many dots: split the photo");
      const species = cleanSpecies(m.species && m.species.length ? m.species : [...new Set(m.pts.map(p => p[2]))]);
      const counts = {};
      if (m.counts && typeof m.counts === "object") for (const k of species) counts[k] = Math.max(0, Math.round(+m.counts[k] || 0));
      else for (const k of species) counts[k] = m.pts.filter(p => p[2] === k).length;
      for (const r of d.records || []) if (r.photoId === d.id && counts[r.sp] == null) counts[r.sp] = r.count;
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      const { pts, labels, complete, ...rest } = m;
      // keep each dot's tap time (the optimiser models dotting time); the raw tap list itself is not stored
      const key = (x, y) => Math.round(x * 10) / 10 + "," + Math.round(y * 10) / 10, tmap = new Map();
      for (const l of labels || []) if (l && l.pos && Number.isFinite(l.x)) tmap.set(key(l.x, l.y), Number.isFinite(l.t) ? l.t : null);
      rest.pt_t = pts.map(p => tmap.has(key(p[0], p[1])) ? tmap.get(key(p[0], p[1])) : null);
      stmts.push(env.DB.prepare(`INSERT INTO sessions (id, code, sector, day, at, received, species, counts, total, dots_n, secs, mode, eye, complete, dots, meta)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET sector = excluded.sector, day = excluded.day, at = excluded.at, received = excluded.received, species = excluded.species,
            counts = excluded.counts, total = excluded.total, eye = excluded.eye,
            -- a resend without dots (photo unreadable on the phone) never erases dots the server already holds
            dots_n = CASE WHEN excluded.dots_n = 0 THEN sessions.dots_n ELSE excluded.dots_n END,
            secs = CASE WHEN excluded.dots_n = 0 THEN sessions.secs ELSE excluded.secs END,
            mode = CASE WHEN excluded.dots_n = 0 THEN sessions.mode ELSE excluded.mode END,
            complete = CASE WHEN excluded.dots_n = 0 THEN sessions.complete ELSE excluded.complete END,
            dots = CASE WHEN excluded.dots_n = 0 THEN sessions.dots ELSE excluded.dots END,
            meta = CASE WHEN excluded.dots_n = 0 THEN sessions.meta ELSE excluded.meta END,
            -- a photo returned to its author, or whose counts changed after a decision, waits for a new decision
            review = CASE WHEN sessions.review = 'back' OR excluded.counts <> sessions.counts THEN '' ELSE sessions.review END
          WHERE sessions.code = excluded.code`)
        .bind(d.id, me.code, sector, day, String(m.at || ""), iso(), JSON.stringify(species), JSON.stringify(counts), total, pts.length,
              Math.max(0, Math.round(+m.secs || 0)), String(m.mode || ""), Number.isFinite(m.eye) ? m.eye : null,
              JSON.stringify(complete || null), JSON.stringify(pts), JSON.stringify({ ...rest, labels_n: (labels || []).length, version: d.version || 3, phone: d.phone || "" })));
      for (const r of d.records || []) stmts.push(recStmt(r));
    } else return fail("unknown kind");
  } catch (e) { return fail(String(e.message || e)); }
  await env.DB.batch(stmts);
  return out({ ok: true });
}

/* ---------- sectors ---------- */
async function sectorsList(env) {
  const r = await env.DB.prepare("SELECT id, name, site_code, notes, active FROM sectors ORDER BY sort, id").all();
  return out({ ok: true, sectors: r.results });
}
async function sectorsSave(me, d, env) {
  if (me.role !== "admin") return fail("administrators only", 403);
  const list = (d && d.sectors) || [];
  if (!Array.isArray(list) || !list.length || list.length > 30) return fail("bad list");
  const stmts = [env.DB.prepare("UPDATE sectors SET active = 0")];
  list.forEach((s, i) => {
    const id = String(s.id || "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,10}$/.test(id) || !String(s.name || "").trim()) throw new Error("bad sector");
    stmts.push(env.DB.prepare(`INSERT INTO sectors (id, name, site_code, notes, active, sort) VALUES (?,?,?,?,1,?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name, site_code = excluded.site_code, notes = excluded.notes, active = 1, sort = excluded.sort`)
      .bind(id, String(s.name).trim().slice(0, 60), String(s.site_code || "").trim().slice(0, 20), String(s.notes || "").slice(0, 200), i + 1));
  });
  await env.DB.batch(stmts);
  await log(env, me.code, "sectors", "", list.map(s => s.id).join(","));
  return sectorsList(env);
}

/* ---------- people ---------- */
async function people(me, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  let q = "SELECT code, name, role, sector, must_change, active, locked_until, created_by, created_at FROM users";
  const args = [];
  if (me.role === "captain") { q += " WHERE sector = ? AND role = 'ranger'"; args.push(me.sector); }
  else if (me.role === "colonel") q += " WHERE role IN ('captain','ranger') OR code = ?", args.push(me.code);
  q += " ORDER BY role DESC, sector, code";
  const r = await env.DB.prepare(q).bind(...args).all();
  return out({ ok: true, people: r.results.map(u => ({ ...u, must_change: !!u.must_change, active: !!u.active, locked: u.locked_until > now() })) });
}
async function peopleCreate(me, d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), role = String(d && d.role || "");
  // a captain's new eco guard always joins the captain's own sector, whatever the phone sent
  const sector = me.role === "captain" ? me.sector : String(d && d.sector || "").trim().toUpperCase();
  const name = String(d && d.name || "").trim().slice(0, 60);
  if (!CODE_RE.test(code)) return fail("code: 3 to 12 letters, digits or dashes");
  if (!RANK.hasOwnProperty(role)) return fail("bad role");
  if (!canManage(me, { role, sector }, "create")) return fail("not allowed", 403);
  if ((role === "captain" || role === "ranger") && !(await sectorExists(env, sector))) return fail("choose a sector");
  if (await user(env, code)) return fail("this code already exists");
  const pass = tempPass(), salt = randHex(16), t = iso();
  await env.DB.prepare("INSERT INTO users (code, name, role, sector, pass_hash, salt, must_change, active, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,1,1,?,?,?)")
    .bind(code, name, role, role === "captain" || role === "ranger" ? sector : "", await hashPass(pass, salt), salt, me.code, t, t).run();
  await log(env, me.code, "create", code, `${role} ${sector}`.trim());
  return out({ ok: true, code, temporary_passcode: pass });
}
async function peopleReset(me, d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), u = await user(env, code);
  if (!u) return fail("unknown code", 404);
  if (u.code === me.code) return fail("use Change my passcode");
  if (!canManage(me, u, "reset")) return fail("not allowed", 403);
  const pass = tempPass(), salt = randHex(16);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pass_hash = ?, salt = ?, must_change = 1, fail_count = 0, locked_until = 0, updated_at = ? WHERE code = ?").bind(await hashPass(pass, salt), salt, iso(), code),
    env.DB.prepare("DELETE FROM tokens WHERE code = ?").bind(code)
  ]);
  await log(env, me.code, "reset", code);
  return out({ ok: true, code, temporary_passcode: pass });
}
async function peopleActive(me, d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), u = await user(env, code), on = !!(d && d.active);
  if (!u) return fail("unknown code", 404);
  if (u.code === me.code) return fail("you cannot disable yourself");
  if (!canManage(me, u, "active")) return fail("not allowed", 403);
  const stmts = [env.DB.prepare("UPDATE users SET active = ?, updated_at = ? WHERE code = ?").bind(on ? 1 : 0, iso(), code)];
  if (!on) stmts.push(env.DB.prepare("DELETE FROM tokens WHERE code = ?").bind(code));
  await env.DB.batch(stmts);
  await log(env, me.code, on ? "enable" : "disable", code);
  return out({ ok: true });
}

/* a reviewer's decision on a possible double count: kept in the database, so every manager sees the same sheet */
async function exclude(me, d, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const id = String(d && d.id || ""), on = !!(d && d.excluded), s = scope(me);
  const r = await env.DB.prepare(`SELECT id FROM records WHERE id = ? AND ${s.sql}`).bind(id, ...s.args).first();
  if (!r) return fail("not found", 404);
  await env.DB.prepare("UPDATE records SET excluded = ?, excluded_by = ? WHERE id = ?").bind(on ? 1 : 0, on ? me.code : "", id).run();
  await log(env, me.code, on ? "exclude" : "include", id);
  return out({ ok: true });
}
/* a manager's judgement on one dotted photo: ok (its counts go into the sheets), no (left out, with a reason),
   back (returned to its author with a note; the author's next send puts it back in the queue), or "" (undo).
   Captains judge their sector's photos; the colonel and administrators judge any. Nobody judges their own photo:
   a captain's own photos go to the colonel. */
const REVIEW = ["", "ok", "no", "back"], REASONS = ["", "missed", "species", "blurry", "double", "other"];
async function review(me, d, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const id = String(d && d.id || ""), decision = String(d && d.decision || ""), reason = String(d && d.reason || ""), note = String(d && d.note || "").trim().slice(0, 300);
  if (!REVIEW.includes(decision) || !REASONS.includes(reason)) return fail("bad decision");
  if ((decision === "no" || decision === "back") && !reason && !note) return fail("give a reason or a note");
  const s = await sessionInScope(me, id, env);
  if (!s) return fail("not found", 404);
  if (s.code === me.code) return fail("you cannot judge your own photo", 403);
  await env.DB.prepare("UPDATE sessions SET review = ?, review_by = ?, review_at = ?, review_reason = ?, review_note = ? WHERE id = ?")
    .bind(decision, decision ? me.code : "", decision ? iso() : "", decision ? reason : "", decision ? note : "", id).run();
  await log(env, me.code, "review", id, [decision || "undo", reason, note].filter(Boolean).join(" "));
  return out({ ok: true });
}
/* move a captain or ranger to another sector (before census day, teams change) */
async function peopleMove(me, d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), sector = String(d && d.sector || "").trim().toUpperCase(), u = await user(env, code);
  if (!u) return fail("unknown code", 404);
  if (!(u.role === "captain" || u.role === "ranger") || !canManage(me, u, "active") || RANK[me.role] < RANK.colonel) return fail("not allowed", 403);
  if (!(await sectorExists(env, sector))) return fail("choose a sector");
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET sector = ?, updated_at = ? WHERE code = ?").bind(sector, iso(), code),
    env.DB.prepare("DELETE FROM tokens WHERE code = ?").bind(code)          // signs in again, so the phone learns its new sector
  ]);
  await log(env, me.code, "move", code, `${u.sector} -> ${sector}`);
  return out({ ok: true });
}

/* ---------- reading results ---------- */
function range(url) {
  const from = dayOf(url.searchParams.get("from") || "2000-01-01"), to = dayOf(url.searchParams.get("to") || "2999-12-31");
  const sector = url.searchParams.get("sector") || "";
  return { from, to, sector };
}
async function team(me, url, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const { from, to, sector } = range(url), s = scope(me);
  const sec = sector ? " AND sector = ?" : "", sa = sector ? [sector] : [];
  const ses = await env.DB.prepare(`SELECT code, sector, COUNT(*) AS photos, SUM(dots_n) AS dots, SUM(total) AS birds, SUM(secs) AS secs, MAX(received) AS last
      FROM sessions WHERE day BETWEEN ? AND ? AND ${s.sql}${sec} AND species <> '[]' GROUP BY code, sector`).bind(from, to, ...s.args, ...sa).all();
  const rec = await env.DB.prepare(`SELECT code, sector, COUNT(*) AS hand, MAX(received) AS last
      FROM records WHERE day BETWEEN ? AND ? AND ${s.sql}${sec} AND source = 'tally' GROUP BY code, sector`).bind(from, to, ...s.args, ...sa).all();
  const ppl = await env.DB.prepare(`SELECT code, name, role, sector, active FROM users WHERE ${me.role === "captain" ? "sector = ?" : "1 = 1"}`).bind(...(me.role === "captain" ? [me.sector] : [])).all();
  const rows = {};
  for (const u of ppl.results) if (u.role === "ranger" || u.role === "captain") rows[u.code] = { code: u.code, name: u.name, role: u.role, sector: u.sector, active: !!u.active, photos: 0, dots: 0, birds: 0, minutes_per_photo: null, hand: 0, last: "" };
  for (const r of ses.results) { const o = rows[r.code] || (rows[r.code] = { code: r.code, name: "", sector: r.sector, photos: 0, dots: 0, birds: 0, hand: 0, last: "" });
    o.photos += r.photos; o.dots += r.dots || 0; o.birds += r.birds || 0; o.minutes_per_photo = r.photos ? Math.round(10 * (r.secs || 0) / 60 / r.photos) / 10 : null; if (r.last > o.last) o.last = r.last; }
  for (const r of rec.results) { const o = rows[r.code] || (rows[r.code] = { code: r.code, name: "", sector: r.sector, photos: 0, dots: 0, birds: 0, hand: 0, last: "" });
    o.hand += r.hand; if (r.last > o.last) o.last = r.last; }
  let list = Object.values(rows);
  if (sector) list = list.filter(r => r.sector === sector);
  return out({ ok: true, from, to, people: list.sort((a, b) => (a.sector || "").localeCompare(b.sector || "") || a.code.localeCompare(b.code)) });
}
async function data(me, url, env) {
  const { from, to, sector } = range(url), s = scope(me);
  const sec = sector ? " AND sector = ?" : "", sa = sector ? [sector] : [];
  const SMAX = 10000, RMAX = 40000;
  const ses = await env.DB.prepare(`SELECT id, code, sector, day, at, received, species, counts, total, dots_n, secs, mode, eye, complete, photo_key <> '' AS has_photo, photo_pruned,
        review, review_by, review_at, review_reason, review_note
      FROM sessions WHERE day BETWEEN ? AND ? AND ${s.sql}${sec} AND species <> '[]' ORDER BY day, sector, code LIMIT ?`).bind(from, to, ...s.args, ...sa, SMAX + 1).all();
  const rs = scope(me, "r"), rsec = sector ? " AND r.sector = ?" : "";
  const rec = await env.DB.prepare(`SELECT r.id, r.code, r.sector, r.day, r.at, r.received, r.sp, r.count, r.quality, r.source, r.photo_id, r.eye, r.visit, r.excluded, r.excluded_by,
        COALESCE(s.review, '') AS review
      FROM records r LEFT JOIN sessions s ON s.id = r.photo_id WHERE r.day BETWEEN ? AND ? AND ${rs.sql}${rsec} ORDER BY r.day, r.sector, r.sp LIMIT ?`).bind(from, to, ...rs.args, ...sa, RMAX + 1).all();
  const truncated = ses.results.length > SMAX || rec.results.length > RMAX;
  ses.results = ses.results.slice(0, SMAX); rec.results = rec.results.slice(0, RMAX);
  return out({ ok: true, from, to, truncated,
    sessions: ses.results.map(r => ({ ...r, species: JSON.parse(r.species), counts: JSON.parse(r.counts), complete: JSON.parse(r.complete || "null"), has_photo: !!r.has_photo, photo_pruned: !!r.photo_pruned })),
    records: rec.results.map(r => ({ ...r, excluded: !!r.excluded, visit: JSON.parse(r.visit || "{}") })) });
}
async function sessionInScope(me, id, env) {
  if (!ID_RE.test(String(id || ""))) return null;
  const s = scope(me);
  return env.DB.prepare(`SELECT * FROM sessions WHERE id = ? AND ${s.sql}`).bind(id, ...s.args).first();
}
async function dots(me, url, env) {
  const r = await sessionInScope(me, url.searchParams.get("id"), env);
  if (!r) return fail("not found", 404);
  const m = JSON.parse(r.meta || "{}");
  return out({ ok: true, id: r.id, code: r.code, sector: r.sector, day: r.day, species: JSON.parse(r.species), counts: JSON.parse(r.counts),
    dots: JSON.parse(r.dots), complete: JSON.parse(r.complete || "null"), w: m.w, h: m.h, colors: m.colors || null, eye: r.eye, total: r.total, secs: r.secs,
    review: r.review || "", review_by: r.review_by || "", review_at: r.review_at || "", review_reason: r.review_reason || "", review_note: r.review_note || "", photo: m.photo || null });
}
async function img(me, url, env) {
  const r = await sessionInScope(me, url.searchParams.get("id"), env);
  if (!r || !r.photo_key) return fail("not found", 404);
  const v = await env.INBOX.get(r.photo_key, { type: "stream" });
  if (!v) return fail("photo removed to save space; its dots are kept", 410);
  return new Response(v, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", ...CORS } });
}
async function storage(me, env) {
  if (me.role !== "admin") return fail("administrators only", 403);
  const r = await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN photo_pruned = 0 THEN photo_bytes END), 0) AS used, SUM(photo_pruned) AS pruned, COUNT(*) AS sessions FROM sessions").first();
  return out({ ok: true, used_bytes: r.used, limit_bytes: 1e9, prune_at_bytes: 750e6, pruned_photos: r.pruned || 0, sessions: r.sessions });
}
async function audit(me, env) {
  if (me.role !== "admin") return fail("administrators only", 403);
  const r = await env.DB.prepare("SELECT at, actor, action, target, detail FROM audit ORDER BY id DESC LIMIT 500").all();
  return out({ ok: true, audit: r.results });
}

/* ---------- machine access for the learning run (read key) ---------- */
async function machine(d, env) {
  const key = await env.INBOX.get("_cfg/readkey");
  if (!key || !same(String(d.key || ""), key)) return fail("bad read key", 403);
  if (d.action === "list") {          // every photo file in KV, with its size, oldest first
    const files = []; let cursor;
    do {
      const r = await env.INBOX.list({ cursor, limit: 1000 });
      for (const k of r.keys) if (!k.name.startsWith("_cfg/")) {
        const parts = k.name.split("/");
        files.push({ day: parts[0] === "photos" ? parts[1] : parts[0], name: parts[parts.length - 1], id: k.name, size: (k.metadata && k.metadata.size) || 0 });
      }
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor);
    return out({ ok: true, files, limit_bytes: 1e9 });
  }
  if (d.action === "get") {
    const v = await env.INBOX.get(String(d.id), { type: "stream" });
    if (!v) return fail("not found", 404);
    return new Response(v, { headers: { "Content-Type": "application/octet-stream", ...CORS } });
  }
  if (d.action === "delete") {        // photos only; their dots and counts stay in D1
    const ids = (d.ids || []).filter(x => typeof x === "string" && x.endsWith(".jpg")).slice(0, 500);
    for (const x of ids) {
      await env.INBOX.delete(x);
      await env.DB.prepare("UPDATE sessions SET photo_pruned = 1 WHERE photo_key = ?").bind(x).run();
    }
    return out({ ok: true, deleted: ids.length });
  }
  if (d.action === "export") {        // sessions with dots, and records, received after `since`, in pages
    const since = String(d.since || ""), limit = Math.min(500, Math.max(1, +d.limit || 200));
    const ses = await env.DB.prepare("SELECT * FROM sessions WHERE received > ? ORDER BY received LIMIT ?").bind(since, limit).all();
    const rec = await env.DB.prepare("SELECT * FROM records WHERE received > ? ORDER BY received LIMIT ?").bind(since, limit * 4).all();
    return out({ ok: true, sessions: ses.results, records: rec.results });
  }
  return fail("unknown action");
}
