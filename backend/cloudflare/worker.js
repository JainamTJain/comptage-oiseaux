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
      await ensureSchema(env);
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
        case "POST /sectors/geo": return sectorGeo(me, await body(req), env);
        case "GET /lines": return linesList(me, env);
        case "POST /lines": return linesSave(me, await body(req), env);
        case "GET /lines/history": return linesHistory(me, url, env);
        case "POST /lines/restore": return linesRestore(me, await body(req), env);
        case "POST /assign": return assign(me, await body(req), env);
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
        case "GET /events": return eventsList(me, url, env);
        case "POST /submissions": return submissionSave(me, await body(req), env);
        case "GET /submissions": return submissionsList(me, env);
        case "POST /usage": return usageSave(me, await body(req), env);
        case "GET /usage/summary": return usageSummary(me, url, env);
        case "GET /usage/person": return usagePerson(me, url, env);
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
const pub = u => ({ code: u.code, name: u.name, role: u.role, sector: u.sector, line: u.line || "", must_change: !!u.must_change, active: !!u.active });

/* The database brings itself up to date: columns and tables added after the first setup are created here, once per
   Worker instance, so no manual ALTER TABLE is needed when this file is pasted over an older version. It never drops
   or changes existing data. A database that was never set up (no users table) still needs schema.sql once. */
let SCHEMA_OK = false;
async function ensureSchema(env) {
  if (SCHEMA_OK || !env.DB) return;
  const cols = async t => new Set(((await env.DB.prepare(`PRAGMA table_info(${t})`).all()).results || []).map(r => r.name));
  const u = await cols("users");
  if (!u.size) { SCHEMA_OK = true; return; }
  const s = await cols("sessions"), r = await cols("records"), sec = await cols("sectors"), q = [];
  if (!u.has("line")) q.push("ALTER TABLE users ADD COLUMN line TEXT NOT NULL DEFAULT ''");
  if (!sec.has("geo")) q.push("ALTER TABLE sectors ADD COLUMN geo TEXT NOT NULL DEFAULT ''");
  if (!sec.has("lines_ver")) q.push("ALTER TABLE sectors ADD COLUMN lines_ver INTEGER NOT NULL DEFAULT 0");
  for (const c of ["review", "review_by", "review_at", "review_reason", "review_note"]) if (!s.has(c)) q.push(`ALTER TABLE sessions ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`);
  if (!r.has("excluded")) q.push("ALTER TABLE records ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0");
  if (!r.has("excluded_by")) q.push("ALTER TABLE records ADD COLUMN excluded_by TEXT NOT NULL DEFAULT ''");
  q.push(LINES_SQL, LINES_HIST_SQL, LINES_HIST_SEC, EVENTS_SQL, EVENTS_AT, EVENTS_SEC, EVENTS_TO, SUBS_SQL, SUBS_AT, USAGE_SQL, USAGE_CODE);
  for (const x of q) await env.DB.prepare(x).run();
  SCHEMA_OK = true;
}
const LINES_SQL = `CREATE TABLE IF NOT EXISTS lines (
  id TEXT PRIMARY KEY, sector TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', path TEXT NOT NULL DEFAULT '[]',
  side TEXT NOT NULL DEFAULT 'both', reach INTEGER NOT NULL DEFAULT 200, fan TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')`;
const LINES_HIST_SQL = `CREATE TABLE IF NOT EXISTS lines_history (
  id TEXT PRIMARY KEY, sector TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL,
  version INTEGER NOT NULL, lines TEXT NOT NULL DEFAULT '[]')`;
const LINES_HIST_SEC = `CREATE INDEX IF NOT EXISTS lines_history_sec ON lines_history(sector, at)`;
const EVENTS_SQL = `CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, at TEXT NOT NULL, sector TEXT NOT NULL DEFAULT '', code_from TEXT NOT NULL DEFAULT '',
  code_to TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}')`;
const EVENTS_AT = `CREATE INDEX IF NOT EXISTS events_at ON events(at)`;
const EVENTS_SEC = `CREATE INDEX IF NOT EXISTS events_sector ON events(sector, at)`;
const EVENTS_TO = `CREATE INDEX IF NOT EXISTS events_to ON events(code_to, at)`;
const SUBS_SQL = `CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, period TEXT NOT NULL, from_day TEXT NOT NULL, to_day TEXT NOT NULL,
  by TEXT NOT NULL, at TEXT NOT NULL, totals TEXT NOT NULL DEFAULT '{}', rows INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '', sheet_sha256 TEXT NOT NULL DEFAULT '')`;
const SUBS_AT = `CREATE INDEX IF NOT EXISTS submissions_at ON submissions(at)`;
const USAGE_SQL = `CREATE TABLE IF NOT EXISTS usage (
  id TEXT PRIMARY KEY, code TEXT NOT NULL, sector TEXT NOT NULL DEFAULT '', at TEXT NOT NULL,
  kind TEXT NOT NULL, screen TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',
  version TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '')`;
const USAGE_CODE = `CREATE INDEX IF NOT EXISTS usage_code ON usage(code, at)`;
const evStmt = (env, at, sector, from, to, kind, ref, data) => env.DB.prepare(
  "INSERT INTO events (id, at, sector, code_from, code_to, kind, ref, data) VALUES (?,?,?,?,?,?,?,?)"
).bind(randHex(8), at, sector || "", from || "", to || "", kind, ref || "", JSON.stringify(data || {}));
function photoFlags(m, total, recs) {
  let n = 0;
  const eyes = (recs || []).filter(r => r && Number.isFinite(r.eye));
  if (eyes.length) {
    const eye = eyes.reduce((a, r) => a + r.eye, 0), d = total - eye;
    if (eye < 50 ? Math.abs(d) > 5 : Math.abs(d / eye) > 0.10) n++;
  }
  const secs = Math.max(0, Math.round(+((m && m.secs) || 0))), dots = Array.isArray(m && m.pts) ? m.pts.length : 0;
  if ((m && m.mode) === "label" && dots >= 30 && secs > 0 && secs / dots < 0.5) n++;
  if ((m && m.mode) === "label" && !(m && m.complete)) n++;
  return n;
}
async function submittedCover(env, day) {
  return env.DB.prepare("SELECT id, at, kind, period FROM submissions WHERE from_day <= ? AND to_day >= ? ORDER BY at DESC LIMIT 1").bind(day, day).first();
}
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
  const when = iso();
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
      const rec = await env.DB.prepare("SELECT sector, day FROM records WHERE id = ?").bind(String(d.id)).first();
      const batch = [env.DB.prepare("UPDATE records SET excluded = 1, excluded_by = ? WHERE id = ?").bind(me.code, String(d.id))];
      const sub = rec && (await submittedCover(env, rec.day));
      if (sub) batch.push(evStmt(env, iso(), rec.sector, me.code, "", "changed", String(d.id), { submission: sub.id, period: sub.period }));
      await env.DB.batch(batch);
      await log(env, me.code, "delete", String(d.id));
      return out({ ok: true });
    }
    if (d.kind === "record") {
      stmts.push(recStmt(d.record));
      const rec = d.record;
      stmts.push(evStmt(env, when, sector, me.code, "", "hand", rec.id, { n: Math.max(0, Math.round(rec.count)), sp: rec.sp }));
      const sub = await submittedCover(env, dayOf((rec.v && rec.v.date) || day));
      if (sub) stmts.push(evStmt(env, when, sector, me.code, "", "changed", rec.id, { submission: sub.id, period: sub.period }));
    }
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
      const flags = photoFlags(m, total, d.records);
      stmts.push(evStmt(env, when, sector, me.code, "", "photo", d.id, { n: total, species: species.length, flags }));
      const sub = await submittedCover(env, day);
      if (sub) stmts.push(evStmt(env, when, sector, me.code, "", "changed", d.id, { submission: sub.id, period: sub.period }));
    } else return fail("unknown kind");
  } catch (e) { return fail(String(e.message || e)); }
  await env.DB.batch(stmts);
  return out({ ok: true });
}

/* ---------- sectors ---------- */
async function sectorsList(env) {
  const r = await env.DB.prepare("SELECT id, name, site_code, notes, active, geo FROM sectors ORDER BY sort, id").all();
  return out({ ok: true, sectors: r.results.map(x => ({ ...x, geo: x.geo ? JSON.parse(x.geo) : null })) });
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
/* ---------- sectors on the map, lines of sight, who follows which line ----------
   A sector's area is drawn by the colonel or an administrator. Each captain draws his sector's lines of sight (the path
   an eco guard moves along, or a fixed post with a fan of view) and gives each eco guard one line. The phone checks
   the lines against each other (overlaps, water left uncovered) and each photo against its author's line (src/geo.js). */
const okLonLat = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] > -18.5 && p[0] < -11 && p[1] > 12 && p[1] < 17;
const r5 = v => Math.round(v * 1e5) / 1e5;
async function sectorGeo(me, d, env) {
  if (RANK[me.role] < RANK.colonel) return fail("not allowed", 403);
  const id = String(d && d.id || "").trim().toUpperCase(), area = d && d.area;
  if (!(await sectorExists(env, id))) return fail("choose a sector");
  if (area !== null && (!Array.isArray(area) || area.length < 3 || area.length > 400 || !area.every(okLonLat))) return fail("bad area");
  const geo = area ? JSON.stringify({ area: area.map(p => [r5(p[0]), r5(p[1])]) }) : "";
  const at = iso();
  await env.DB.batch([
    env.DB.prepare("UPDATE sectors SET geo = ? WHERE id = ?").bind(geo, id),
    evStmt(env, at, id, me.code, "", "sector", id, { points: area ? area.length : 0, removed: !area })
  ]);
  await log(env, me.code, "sector area", id, area ? `${area.length} points` : "removed");
  return sectorsList(env);
}
async function sectorLines(env, sector) {
  const l = await env.DB.prepare("SELECT id, sector, name, path, side, reach, fan, notes, updated_by, updated_at FROM lines WHERE active = 1 AND sector = ? ORDER BY sort, id").bind(sector).all();
  return (l.results || []).map(x => ({ ...x, path: JSON.parse(x.path || "[]"), fan: x.fan ? JSON.parse(x.fan) : null }));
}
async function sectorVer(env, sector) {
  const r = await env.DB.prepare("SELECT lines_ver FROM sectors WHERE id = ?").bind(sector).first();
  return r && r.lines_ver ? r.lines_ver : 0;
}
async function linesList(me, env) {
  const l = await env.DB.prepare("SELECT id, sector, name, path, side, reach, fan, notes, updated_by, updated_at FROM lines WHERE active = 1 ORDER BY sector, sort, id").all();
  const s = scope(me);
  const a = await env.DB.prepare(`SELECT code, line FROM users WHERE line <> '' AND active = 1 AND ${s.sql}`).bind(...s.args).all();
  const vers = await env.DB.prepare("SELECT id, lines_ver FROM sectors").all();
  const versions = Object.fromEntries((vers.results || []).map(x => [x.id, x.lines_ver || 0]));
  return out({ ok: true, lines: l.results.map(x => ({ ...x, path: JSON.parse(x.path || "[]"), fan: x.fan ? JSON.parse(x.fan) : null })),
    assign: Object.fromEntries(a.results.map(x => [x.code, x.line])), versions,
    version: me.role === "captain" ? (versions[me.sector] || 0) : undefined });
}
function cleanLines(list) {
  if (!Array.isArray(list) || list.length > 60) return { error: "bad list" };
  const clean = [];
  for (const x of list) {
    const id = String(x.id || "").trim().toUpperCase(), path = x.path;
    if (!/^[A-Z0-9-]{1,16}$/.test(id)) return { error: "bad line id" };
    if (!Array.isArray(path) || !path.length || path.length > 400 || !path.every(okLonLat)) return { error: "bad path" };
    const side = ["both", "left", "right", "area"].includes(x.side) ? x.side : "both";
    if (side === "area" && path.length < 3) return { error: "a zone needs at least 3 points" };
    const fan = Array.isArray(x.fan) && x.fan.length === 2 && x.fan.every(v => Number.isFinite(v) && v >= 0 && v <= 360) ? x.fan.map(v => Math.round(v)) : null;
    if (side !== "area" && !fan && path.length < 2) return { error: "a path needs at least 2 points" };
    const reach = Math.round(Number(x.reach)); if (!(reach >= 20 && reach <= 3000) && side !== "area") return { error: "bad reach" };
    clean.push({ id, name: String(x.name || "").trim().slice(0, 60), path: path.map(p => [r5(p[0]), r5(p[1])]), side, reach: side === "area" ? (reach >= 20 ? reach : 20) : reach, fan, notes: String(x.notes || "").slice(0, 300) });
  }
  if (new Set(clean.map(x => x.id)).size !== clean.length) return { error: "two lines have the same id" };
  return { clean };
}
async function writeLines(me, env, sector, clean, expectVer) {
  const cur = await sectorVer(env, sector);
  if (expectVer != null && Number(expectVer) !== cur) {
    const s = scope(me);
    const a = await env.DB.prepare(`SELECT code, line FROM users WHERE line <> '' AND active = 1 AND ${s.sql}`).bind(...s.args).all();
    return out({ ok: false, error: "lines changed", lines: await sectorLines(env, sector), version: cur,
      assign: Object.fromEntries((a.results || []).map(x => [x.code, x.line])) }, 409);
  }
  if (clean.length) {
    const other = await env.DB.prepare(`SELECT id FROM lines WHERE sector <> ? AND id IN (${clean.map(() => "?").join(",")})`).bind(sector, ...clean.map(x => x.id)).first();
    if (other) return fail("this line id belongs to another sector", 409);
  }
  const prev = await sectorLines(env, sector), t = iso();
  const stmts = [
    env.DB.prepare("INSERT INTO lines_history (id, sector, at, by, version, lines) VALUES (?,?,?,?,?,?)")
      .bind(randHex(8), sector, t, me.code, cur, JSON.stringify(prev.map(x => ({ id: x.id, name: x.name, path: x.path, side: x.side, reach: x.reach, fan: x.fan, notes: x.notes })))),
    env.DB.prepare("UPDATE lines SET active = 0 WHERE sector = ?").bind(sector)
  ];
  clean.forEach((x, i) => stmts.push(env.DB.prepare(`INSERT INTO lines (id, sector, name, path, side, reach, fan, notes, active, sort, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,1,?,?,?)
      ON CONFLICT(id) DO UPDATE SET sector = excluded.sector, name = excluded.name, path = excluded.path, side = excluded.side, reach = excluded.reach, fan = excluded.fan,
      notes = excluded.notes, active = 1, sort = excluded.sort, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
    .bind(x.id, sector, x.name, JSON.stringify(x.path), x.side, x.reach, x.fan ? JSON.stringify(x.fan) : "", x.notes, i + 1, me.code, t)));
  stmts.push(env.DB.prepare("UPDATE users SET line = '' WHERE sector = ? AND line <> '' AND line NOT IN (SELECT id FROM lines WHERE active = 1)").bind(sector));
  stmts.push(env.DB.prepare("UPDATE sectors SET lines_ver = ? WHERE id = ?").bind(cur + 1, sector));
  stmts.push(evStmt(env, t, sector, me.code, "", "line", sector, { n: clean.length, ids: clean.map(x => x.id) }));
  await env.DB.batch(stmts);
  await log(env, me.code, "lines", sector, clean.map(x => x.id).join(","));
  return linesList(me, env);
}
async function linesSave(me, d, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const sector = me.role === "captain" ? me.sector : String(d && d.sector || "").trim().toUpperCase();
  if (!(await sectorExists(env, sector))) return fail("choose a sector");
  const got = cleanLines(d && d.lines); if (got.error) return fail(got.error);
  return writeLines(me, env, sector, got.clean, d && d.version != null ? d.version : null);
}
async function linesHistory(me, url, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const sector = me.role === "captain" ? me.sector : String(url.searchParams.get("sector") || "").trim().toUpperCase();
  if (!(await sectorExists(env, sector))) return fail("choose a sector");
  const r = await env.DB.prepare("SELECT id, sector, at, by, version, lines FROM lines_history WHERE sector = ? ORDER BY at DESC LIMIT 40").bind(sector).all();
  return out({ ok: true, sector, version: await sectorVer(env, sector),
    history: (r.results || []).map(x => ({ id: x.id, sector: x.sector, at: x.at, by: x.by, version: x.version, n: JSON.parse(x.lines || "[]").length, lines: JSON.parse(x.lines || "[]") })) });
}
async function linesRestore(me, d, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const sector = me.role === "captain" ? me.sector : String(d && d.sector || "").trim().toUpperCase();
  if (!(await sectorExists(env, sector))) return fail("choose a sector");
  const row = await env.DB.prepare("SELECT id, sector, lines FROM lines_history WHERE id = ?").bind(String(d && d.id || "")).first();
  if (!row || row.sector !== sector) return fail("not found", 404);
  const got = cleanLines(JSON.parse(row.lines || "[]")); if (got.error) return fail(got.error);
  return writeLines(me, env, sector, got.clean, d && d.version != null ? d.version : null);
}
async function assign(me, d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), line = String(d && d.line || "").trim().toUpperCase(), u = await user(env, code);
  if (!u || !["captain", "ranger"].includes(u.role)) return fail("not found", 404);
  const may = me.role === "admin" || me.role === "colonel" || (me.role === "captain" && u.sector === me.sector && (u.role === "ranger" || u.code === me.code));
  if (!may) return fail("not allowed", 403);
  if (line) {
    const l = await env.DB.prepare("SELECT sector FROM lines WHERE id = ? AND active = 1").bind(line).first();
    if (!l) return fail("unknown line");
    if (l.sector !== u.sector) return fail("this line is in another sector");
  }
  const at = iso();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET line = ?, updated_at = ? WHERE code = ?").bind(line, at, code),
    evStmt(env, at, u.sector, me.code, code, "assign", line, { line, code })
  ]);
  await log(env, me.code, "assign", code, line || "none");
  return out({ ok: true, code, line });
}

async function people(me, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  let q = "SELECT code, name, role, sector, line, must_change, active, locked_until, created_by, created_at FROM users";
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
  const sec = role === "captain" || role === "ranger" ? sector : "";
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (code, name, role, sector, pass_hash, salt, must_change, active, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,1,1,?,?,?)")
      .bind(code, name, role, sec, await hashPass(pass, salt), salt, me.code, t, t),
    evStmt(env, t, sec, me.code, code, "account", code, { action: "create", role, by: me.code })
  ]);
  await log(env, me.code, "create", code, `${role} ${sector}`.trim());
  return out({ ok: true, code, temporary_passcode: pass });
}
async function peopleReset(me, d, env) {
  const code = String(d && d.code || "").trim().toUpperCase(), u = await user(env, code);
  if (!u) return fail("unknown code", 404);
  if (u.code === me.code) return fail("use Change my passcode");
  if (!canManage(me, u, "reset")) return fail("not allowed", 403);
  const pass = tempPass(), salt = randHex(16), at = iso();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pass_hash = ?, salt = ?, must_change = 1, fail_count = 0, locked_until = 0, updated_at = ? WHERE code = ?").bind(await hashPass(pass, salt), salt, at, code),
    env.DB.prepare("DELETE FROM tokens WHERE code = ?").bind(code),
    evStmt(env, at, u.sector, me.code, code, "account", code, { action: "reset", by: me.code })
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
  if (!on) {
    stmts.push(env.DB.prepare("DELETE FROM tokens WHERE code = ?").bind(code));
    stmts.push(env.DB.prepare("UPDATE users SET line = '' WHERE code = ?").bind(code));
  }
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
  const rec = await env.DB.prepare("SELECT sector, day FROM records WHERE id = ?").bind(id).first();
  const at = iso();
  const batch = [env.DB.prepare("UPDATE records SET excluded = ?, excluded_by = ? WHERE id = ?").bind(on ? 1 : 0, on ? me.code : "", id)];
  const sub = rec && (await submittedCover(env, rec.day));
  if (sub) batch.push(evStmt(env, at, rec.sector, me.code, "", "changed", id, { submission: sub.id, period: sub.period, excluded: on }));
  await env.DB.batch(batch);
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
  const at = iso();
  const batch = [
    env.DB.prepare("UPDATE sessions SET review = ?, review_by = ?, review_at = ?, review_reason = ?, review_note = ? WHERE id = ?")
      .bind(decision, decision ? me.code : "", decision ? at : "", decision ? reason : "", decision ? note : "", id),
    evStmt(env, at, s.sector, me.code, s.code, "review", id, { decision, reason, note, to: s.code })
  ];
  const sub = await submittedCover(env, s.day);
  if (sub) batch.push(evStmt(env, at, s.sector, me.code, s.code, "changed", id, { submission: sub.id, period: sub.period, review: decision }));
  await env.DB.batch(batch);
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
    env.DB.prepare("UPDATE users SET sector = ?, line = '', updated_at = ? WHERE code = ?").bind(sector, iso(), code),   // a line belongs to a sector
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
        review, review_by, review_at, review_reason, review_note, json_extract(meta, '$.photo') AS photo, json_extract(meta, '$.line') AS line
      FROM sessions WHERE day BETWEEN ? AND ? AND ${s.sql}${sec} AND species <> '[]' ORDER BY day, sector, code LIMIT ?`).bind(from, to, ...s.args, ...sa, SMAX + 1).all();
  const rs = scope(me, "r"), rsec = sector ? " AND r.sector = ?" : "";
  const rec = await env.DB.prepare(`SELECT r.id, r.code, r.sector, r.day, r.at, r.received, r.sp, r.count, r.quality, r.source, r.photo_id, r.eye, r.visit, r.excluded, r.excluded_by,
        COALESCE(s.review, '') AS review
      FROM records r LEFT JOIN sessions s ON s.id = r.photo_id WHERE r.day BETWEEN ? AND ? AND ${rs.sql}${rsec} ORDER BY r.day, r.sector, r.sp LIMIT ?`).bind(from, to, ...rs.args, ...sa, RMAX + 1).all();
  const truncated = ses.results.length > SMAX || rec.results.length > RMAX;
  ses.results = ses.results.slice(0, SMAX); rec.results = rec.results.slice(0, RMAX);
  return out({ ok: true, from, to, truncated,
    sessions: ses.results.map(r => ({ ...r, species: JSON.parse(r.species), counts: JSON.parse(r.counts), complete: JSON.parse(r.complete || "null"), has_photo: !!r.has_photo, photo_pruned: !!r.photo_pruned, photo: r.photo ? JSON.parse(r.photo) : null, line: r.line || "" })),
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
    review: r.review || "", review_by: r.review_by || "", review_at: r.review_at || "", review_reason: r.review_reason || "", review_note: r.review_note || "", photo: m.photo || null, auto: m.auto || null });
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

/* ---------- activity feed and the hand-off to Wetlands ---------- */
function eventScope(me) {
  if (me.role === "ranger") return { sql: "(code_to = ? OR (kind = 'review' AND ref IN (SELECT id FROM sessions WHERE code = ?)) OR (kind IN ('account','assign') AND code_to = ?))", args: [me.code, me.code, me.code] };
  if (me.role === "captain") return { sql: "(sector = ? OR code_to = ?)", args: [me.sector, me.code] };
  return { sql: "1 = 1", args: [] };
}
async function eventsList(me, url, env) {
  const since = String(url.searchParams.get("since") || "");
  const limit = Math.min(100, Math.max(1, +url.searchParams.get("limit") || 100));
  const s = eventScope(me);
  const extra = since && !Number.isNaN(Date.parse(since)) ? " AND at > ?" : "";
  const args = extra ? [...s.args, since, limit] : [...s.args, limit];
  const r = await env.DB.prepare(`SELECT id, at, sector, code_from, code_to, kind, ref, data FROM events WHERE ${s.sql}${extra} ORDER BY at DESC LIMIT ?`).bind(...args).all();
  return out({ ok: true, events: r.results.map(x => ({ ...x, data: JSON.parse(x.data || "{}") })) });
}
async function submissionsList(me, env) {
  if (RANK[me.role] < RANK.captain) return fail("not allowed", 403);
  const r = await env.DB.prepare("SELECT id, kind, period, from_day, to_day, by, at, totals, rows, notes, sheet_sha256 FROM submissions ORDER BY at DESC LIMIT 50").all();
  return out({ ok: true, submissions: r.results.map(x => ({ ...x, totals: JSON.parse(x.totals || "{}") })) });
}
async function submissionSave(me, d, env) {
  if (RANK[me.role] < RANK.colonel) return fail("not allowed", 403);
  const kind = String(d && d.kind || ""), period = String(d && d.period || "").slice(0, 16);
  const from_day = dayOf(d && d.from_day), to_day = dayOf(d && d.to_day);
  if (kind !== "jan" && kind !== "month") return fail("bad kind");
  if (!/^\d{4}-\d{2}$/.test(period)) return fail("bad period");
  if (to_day < from_day) return fail("bad dates");
  const totals = d && d.totals && typeof d.totals === "object" ? d.totals : {};
  const notes = typeof (d && d.notes) === "string" ? d.notes.slice(0, 2000) : JSON.stringify(d && d.notes || {}).slice(0, 2000);
  const rows = Math.max(0, Math.round(+((d && d.rows) || 0)));
  const sha = String(d && d.sheet_sha256 || "").slice(0, 64);
  const id = randHex(8), at = iso();
  const caps = await env.DB.prepare("SELECT code, sector FROM users WHERE role = 'captain' AND active = 1").all();
  const stmts = [env.DB.prepare("INSERT INTO submissions (id, kind, period, from_day, to_day, by, at, totals, rows, notes, sheet_sha256) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, kind, period, from_day, to_day, me.code, at, JSON.stringify(totals), rows, notes, sha)];
  for (const c of caps.results) stmts.push(evStmt(env, at, c.sector, me.code, c.code, "submission", id, { kind, period, from_day, to_day, by: me.code }));
  await env.DB.batch(stmts);
  await log(env, me.code, "submission", id, `${kind} ${period}`);
  return out({ ok: true, id, at, kind, period, from_day, to_day });
}

/* ---------- usage: screens, steps, errors. Never photo content or typed text. Admin reads; anyone signed in writes under their own code. ---------- */
const USAGE_KINDS = new Set(["device", "screen", "open", "step", "abandon", "save", "done", "auto", "rings", "sort", "tut", "chain", "help", "guide", "tour", "tally", "send", "error"]);
const USAGE_KEEP_MS = 120 * 864e5;
const USAGE_BATCH = 200;
function usageDay(s, fallback) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) ? String(s) : fallback;
}
function usageRange(url) {
  const today = iso().slice(0, 10);
  const to = usageDay(url.searchParams.get("to"), today);
  let from = usageDay(url.searchParams.get("from"), "");
  if (!from) {
    const d = new Date(to + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 13);
    from = d.toISOString().slice(0, 10);
  }
  if (from > to) from = to;
  return { from, to, fromAt: from + "T00:00:00.000Z", toAt: to + "T23:59:59.999Z" };
}
function usageData(raw) {
  if (raw == null) return {};
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch (e) { return {}; } }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k !== "string" || k.length > 24) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 180);
    else if (v && typeof v === "object" && !Array.isArray(v)) {
      const inner = {};
      for (const [ik, iv] of Object.entries(v)) {
        if (typeof ik !== "string" || ik.length > 24) continue;
        if (typeof iv === "number" && Number.isFinite(iv)) inner[ik] = iv;
        else if (typeof iv === "string") inner[ik] = iv.slice(0, 40);
      }
      out[k] = inner;
    }
  }
  return out;
}
function median(arr) {
  const a = arr.filter(x => Number.isFinite(x)).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
async function usageSave(me, d, env) {
  const events = d && d.events;
  if (!Array.isArray(events)) return fail("bad batch");
  if (events.length > USAGE_BATCH) return fail("batch too large");
  const cut = new Date(now() - USAGE_KEEP_MS).toISOString();
  await env.DB.prepare("DELETE FROM usage WHERE at < ?").bind(cut).run();
  const ver0 = String((d && d.version) || "").slice(0, 16);
  const phone0 = String((d && d.phone) || "").slice(0, 40);
  const stmts = [];
  for (const e of events) {
    if (!e || typeof e !== "object") continue;
    const kind = String(e.k || e.kind || "").slice(0, 24);
    if (!USAGE_KINDS.has(kind)) continue;
    const id = /^[a-z0-9]{6,24}$/.test(String(e.id || "")) ? String(e.id) : randHex(8);
    let at = String(e.at || "");
    if (!/^\d{4}-\d{2}-\d{2}T/.test(at) || at < cut) at = iso();
    const screen = String(e.s || e.screen || "").slice(0, 24);
    const data = JSON.stringify(usageData(e.d || e.data)).slice(0, 1500);
    const version = String(e.v || e.version || ver0).slice(0, 16);
    const phone = String(e.p || e.phone || phone0).slice(0, 40);
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO usage (id, code, sector, at, kind, screen, data, version, phone) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(id, me.code, me.sector || "", at, kind, screen, data, version, phone));
  }
  for (let i = 0; i < stmts.length; i += 40) await env.DB.batch(stmts.slice(i, i + 40));
  return out({ ok: true, n: stmts.length });
}
async function usageSummary(me, url, env) {
  if (me.role !== "admin") return fail("administrators only", 403);
  const { from, to, fromAt, toAt } = usageRange(url);
  const users = (await env.DB.prepare("SELECT code, name, role, sector FROM users WHERE active = 1 ORDER BY code").all()).results || [];
  const rows = (await env.DB.prepare("SELECT code, sector, at, kind, screen, data, version, phone FROM usage WHERE at >= ? AND at <= ? ORDER BY at LIMIT 40000").bind(fromAt, toAt).all()).results || [];
  const backs = (await env.DB.prepare("SELECT code, review_reason FROM sessions WHERE review = 'back' AND day >= ? AND day <= ?").bind(from, to).all()).results || [];
  const today = iso().slice(0, 10);
  const peopleMap = {};
  for (const u of users) {
    peopleMap[u.code] = {
      code: u.code, name: u.name || "", role: u.role, sector: u.sector || "",
      last: "", days: new Set(), screen_s: 0, started: 0, saved: 0, abandoned: 0, left: {},
      photo_s: [], per100: [], undo: 0, added: 0, loupe: 0, auto: 0, rings_checked: 0, rings_ok: 0,
      help: 0, errors: 0, send_fail: 0, version: "", tut: false, back: {}
    };
  }
  const funnel = {};
  for (const st of ["species", "size", "extent", "zone", "dot", "check", "saved"]) funnel[st] = { step: st, reached: 0, left: 0, times: [] };
  const helpN = {}, errN = {}, verN = {}, daily = {};
  for (const r of rows) {
    const p = peopleMap[r.code] || (peopleMap[r.code] = {
      code: r.code, name: "", role: "", sector: r.sector || "", last: "", days: new Set(), screen_s: 0, started: 0, saved: 0, abandoned: 0, left: {},
      photo_s: [], per100: [], undo: 0, added: 0, loupe: 0, auto: 0, rings_checked: 0, rings_ok: 0,
      help: 0, errors: 0, send_fail: 0, version: "", tut: false, back: {}
    });
    const d = usageData(r.data);
    const day = String(r.at || "").slice(0, 10);
    p.days.add(day); if (!p.last || r.at > p.last) p.last = r.at;
    if (r.version) p.version = r.version;
    daily[day] = daily[day] || new Set(); daily[day].add(r.code);
    if (r.kind === "screen") p.screen_s += Math.max(0, +d.s || 0);
    if (r.kind === "open") p.started++;
    if (r.kind === "save") {
      p.saved++;
      const secs = Math.max(0, +d.secs || 0), dots = Math.max(0, +d.dots || 0);
      if (secs) p.photo_s.push(secs);
      if (dots) p.per100.push(secs / dots * 100);
      p.undo += Math.max(0, +d.undo || 0); p.added += Math.max(0, +d.added || 0); p.loupe += Math.max(0, +d.loupe || 0);
    }
    if (r.kind === "abandon") {
      p.abandoned++;
      const st = String(d.step || r.screen || "");
      if (st) p.left[st] = (p.left[st] || 0) + 1;
      p.undo += Math.max(0, +d.undo || 0); p.added += Math.max(0, +d.added || 0); p.loupe += Math.max(0, +d.loupe || 0);
      if (funnel[st]) funnel[st].left++;
    }
    if (r.kind === "step") {
      const st = String(d.step || r.screen || "");
      if (funnel[st]) {
        if (d.reach) funnel[st].reached++;
        else if (Number.isFinite(+d.s)) funnel[st].times.push(+d.s);
      }
    }
    if (r.kind === "auto") p.auto++;
    if (r.kind === "rings") { if (d.checked) p.rings_checked++; if (d.ok) p.rings_ok++; }
    if (r.kind === "help") {
      p.help++;
      const key = String(d.q || "");
      if (key) { const h = helpN[key] || (helpN[key] = { q: key, screen: String(d.screen || r.screen || ""), n: 0 }); h.n++; }
    }
    if (r.kind === "error") {
      p.errors++;
      const msg = String(d.m || "error").slice(0, 120);
      const e = errN[msg] || (errN[msg] = { msg, n: 0, last: "", version: "", screen: "", people: new Set() });
      e.n++; if (!e.last || r.at > e.last) e.last = r.at; e.version = r.version || e.version; e.screen = r.screen || e.screen; e.people.add(r.code);
    }
    if (r.kind === "send" && d.ok === false) p.send_fail++;
    if (r.kind === "tut" && d.done) p.tut = true;
    if (r.kind === "device" && r.version) {
      const v = verN[r.version] || (verN[r.version] = { version: r.version, n: 0, codes: [] });
    }
  }
  for (const b of backs) {
    const p = peopleMap[b.code]; if (!p) continue;
    const reason = b.review_reason || "other";
    p.back[reason] = (p.back[reason] || 0) + 1;
  }
  const lastVer = {};
  for (const r of rows) if (r.kind === "device" && r.version) lastVer[r.code] = r.version;
  for (const p of Object.values(peopleMap)) if (!p.version && lastVer[p.code]) p.version = lastVer[p.code];
  const versions = {};
  for (const p of Object.values(peopleMap)) {
    const v = p.version || lastVer[p.code] || "";
    if (!v) continue;
    const row = versions[v] || (versions[v] = { version: v, n: 0, codes: [] });
    row.n++; row.codes.push(p.code);
  }
  const newest = Object.values(versions).sort((a, b) => b.n - a.n || b.version.localeCompare(a.version))[0];
  const newestV = newest ? newest.version : "";
  let oldN = 0;
  for (const p of Object.values(peopleMap)) if (p.version && newestV && p.version !== newestV) oldN++;
  const people = Object.values(peopleMap).map(p => {
    const leftStep = Object.entries(p.left).sort((a, b) => b[1] - a[1])[0];
    return {
      code: p.code, name: p.name, role: p.role, sector: p.sector, last: p.last, days: p.days.size,
      screen_s: Math.round(p.screen_s), started: p.started, saved: p.saved, abandoned: p.abandoned,
      left_step: leftStep ? leftStep[0] : "", left_n: leftStep ? leftStep[1] : 0,
      median_photo_s: median(p.photo_s), median_100: median(p.per100),
      undo_rate: p.added ? p.undo / p.added : 0, loupe: p.loupe,
      auto: p.auto, confirm_rate: p.rings_checked ? p.rings_ok / p.rings_checked : null,
      help: p.help, errors: p.errors, send_fail: p.send_fail, version: p.version, tut: p.tut, back: p.back
    };
  }).filter(p => p.last || p.saved || p.abandoned || Object.keys(p.back).length);
  const activeToday = new Set(rows.filter(r => String(r.at).slice(0, 10) === today).map(r => r.code)).size;
  const activeRange = new Set(rows.map(r => r.code)).size;
  return out({
    ok: true, from, to,
    cards: {
      active_today: activeToday, active_range: activeRange,
      saved: people.reduce((a, p) => a + p.saved, 0),
      abandoned: people.reduce((a, p) => a + p.abandoned, 0),
      errors: people.reduce((a, p) => a + p.errors, 0),
      old_version: oldN
    },
    people,
    funnel: Object.values(funnel).map(f => ({ step: f.step, reached: f.reached, left: f.left, median_s: median(f.times) })),
    help: Object.values(helpN).sort((a, b) => b.n - a.n).slice(0, 12),
    errors: Object.values(errN).sort((a, b) => b.n - a.n).slice(0, 12).map(e => ({ msg: e.msg, n: e.n, last: e.last, version: e.version, screen: e.screen, people: e.people.size })),
    versions: Object.values(versions).sort((a, b) => b.n - a.n),
    daily: Object.keys(daily).sort().map(day => ({ day, n: daily[day].size })),
    newest: newestV
  });
}
async function usagePerson(me, url, env) {
  if (me.role !== "admin") return fail("administrators only", 403);
  const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
  if (!CODE_RE.test(code)) return fail("bad code");
  const { fromAt, toAt, from, to } = usageRange(url);
  const u = await user(env, code);
  const rows = (await env.DB.prepare("SELECT id, at, kind, screen, data, version, phone FROM usage WHERE code = ? AND at >= ? AND at <= ? ORDER BY at DESC LIMIT 300").bind(code, fromAt, toAt).all()).results || [];
  return out({
    ok: true, from, to, code, name: u ? u.name : "", role: u ? u.role : "", sector: u ? u.sector : "",
    events: rows.map(r => ({ id: r.id, at: r.at, kind: r.kind, screen: r.screen, data: usageData(r.data), version: r.version, phone: r.phone }))
  });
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
