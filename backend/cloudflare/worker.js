/**
 * Comptage Djoudj inbox: a Cloudflare Worker with one Workers KV namespace bound as INBOX.
 * Free plan only: no card on the account, so nothing can ever be billed. Past a free limit, Cloudflare
 * refuses the request, the phone keeps the item in its queue and sends it again later.
 *
 * Jobs:
 *   1. Phones POST each photo session here in two parts: the JPEG as raw bytes to /photo, then its dots as JSON
 *      (a hand count is JSON only). Raw bytes keep the Worker inside the free plan's 10 ms of CPU per request:
 *      nothing is decoded, the photo streams straight into storage. Each part is checked for shape and size:
 *        <day>/session_<id>.json   dots, labels, promise, counts (small, kept for good)
 *        <day>/session_<id>.jpg    the photo (large; may be pruned once fetched, see 3)
 *        <day>/record_<id>.json    a hand count
 *   2. The weekly GitHub run POSTs {action:"list"} and {action:"get"} with the read key, to download everything.
 *   3. When the inbox nears its 1 GB free storage, the weekly run POSTs {action:"delete"} for the oldest photos it
 *      already holds. Their dots and counts stay here. The app's Send screen says how full the inbox is.
 *
 * Phones carry no key (the app is public, so a key inside it would be public too). Reads and deletes need
 * the read key, which the inbox creates itself: open <address>/setup once; it shows the key one time only.
 */
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;              // a 4,096 px JPEG is about 2 to 4 MB
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...CORS } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (req.method === "GET" && url.pathname === "/setup") return setup(env);
    if (req.method === "GET") return out({ ok: true, service: "flock-inbox" });
    if (req.method === "POST" && url.pathname === "/photo") return photo(req, url, env);   // open the address in a browser to check it is live
    if (req.method !== "POST") return out({ ok: false, error: "method" }, 405);
    let d;
    try { d = JSON.parse(await req.text()); } catch (e) { return out({ ok: false, error: "not json" }, 400); }
    try { return d.action ? await read(d, env) : await save(d, env); }
    catch (e) { return out({ ok: false, error: String(e && e.message || e) }, 500); }
  }
};

/* the read key: made once, shown once */
async function setup(env) {
  if (await env.INBOX.get("_cfg/readkey")) return out({ ok: false, error: "already set up: the read key was shown once and is not shown again" });
  const key = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  await env.INBOX.put("_cfg/readkey", key);
  return out({ ok: true, read_key: key, next: "Copy this into GitHub > Settings > Secrets and variables > Actions > New secret, name INBOX_READ_KEY. It will not be shown again." });
}

/* an upload must look like the app's own: anything else is refused */
function check(d) {
  if (d.app !== "flock-count") return "unknown app";
  const id = d.kind === "session" ? d.id : d.record && d.record.id;
  if (!/^[a-z0-9]{6,24}$/.test(String(id || ""))) return "bad id";
  if (d.kind === "session") {
    if (!d.meta || !Array.isArray(d.meta.pts)) return "bad session";
    if (d.meta.pts.length > 100000) return "too many dots";
  } else if (d.kind === "record") {
    if (!d.record.v || typeof d.record.count !== "number") return "bad record";
  } else return "unknown kind";
  return "";
}

const dayOf = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) ? String(s) : new Date().toISOString().slice(0, 10);

/* part 1 of a photo session: the JPEG itself, as raw bytes */
async function photo(req, url, env) {
  const name = url.searchParams.get("name") || "", day = dayOf(url.searchParams.get("day"));
  if (url.searchParams.get("app") !== "flock-count") return out({ ok: false, error: "unknown app" }, 400);
  if (!/^session_[a-z0-9]{6,24}$/.test(name)) return out({ ok: false, error: "bad id" }, 400);
  const size = Number(req.headers.get("content-length") || 0);
  if (!size || size > MAX_PHOTO_BYTES) return out({ ok: false, error: "photo size" }, 400);
  const buf = await req.arrayBuffer(), head = new Uint8Array(buf, 0, 3);
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return out({ ok: false, error: "not a jpeg" }, 400);
  await env.INBOX.put(`${day}/${name}.jpg`, buf, { metadata: { size: buf.byteLength, at: Date.now() } });
  return out({ ok: true });
}

/* part 2 (or a hand count): the dots, promise and counts, as JSON */
async function save(d, env) {
  const bad = check(d); if (bad) return out({ ok: false, error: bad }, 400);
  const day = dayOf((d.visit && d.visit.date) || (d.record && d.record.v && d.record.v.date));
  const name = d.kind === "session" ? "session_" + d.id : "record_" + d.record.id;
  delete d.jpg; delete d.token; d.received = new Date().toISOString();
  const text = JSON.stringify(d);
  await env.INBOX.put(`${day}/${name}.json`, text, { metadata: { size: text.length, at: Date.now() } });   // the same upload twice replaces the first
  return out({ ok: true });
}

async function read(d, env) {
  const key = await env.INBOX.get("_cfg/readkey");
  if (!key || d.key !== key) return out({ ok: false, error: "bad read key" }, 403);
  if (d.action === "list") {   // every file, with its size, oldest day first
    const files = []; let cursor;
    do {
      const r = await env.INBOX.list({ cursor, limit: 1000 });
      for (const k of r.keys) if (!k.name.startsWith("_cfg/")) {
        const i = k.name.indexOf("/");
        files.push({ day: k.name.slice(0, i), name: k.name.slice(i + 1), id: k.name, size: (k.metadata && k.metadata.size) || 0 });
      }
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor);
    return out({ ok: true, files, limit_bytes: 1e9 });
  }
  if (d.action === "get") {   // the raw file, streamed (no decoding, so no CPU spent)
    const v = await env.INBOX.get(String(d.id), { type: "stream" });
    if (!v) return out({ ok: false, error: "not found" }, 404);
    return new Response(v, { headers: { "Content-Type": "application/octet-stream", ...CORS } });
  }
  if (d.action === "delete") {   // only photos: dots and counts are never deleted here
    const ids = (d.ids || []).filter(x => typeof x === "string" && x.endsWith(".jpg")).slice(0, 500);
    for (const x of ids) await env.INBOX.delete(x);
    return out({ ok: true, deleted: ids.length });
  }
  return out({ ok: false, error: "unknown action" }, 400);
}
