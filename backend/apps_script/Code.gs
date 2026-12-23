/**
 * The project's inbox. Runs on Google's servers, free, under the Google account that owns the Drive folder.
 *
 * Two jobs:
 *   1. Phones POST each photo session here when they have signal. It is saved in the Drive folder,
 *      one sub-folder per count day: session_<id>.json and session_<id>.jpg (hand counts: record_<id>.json).
 *   2. The weekly GitHub run POSTs {action:"list"} and {action:"get"} with the READ KEY, to download everything.
 *
 * Phones need no key: the app is public, so any key inside it would be public too. Instead every upload
 * is checked for shape and size. Reading needs the read key, which this script makes for itself:
 * run setup() once, then copy the key it prints into GitHub > Settings > Secrets > Actions > INBOX_READ_KEY.
 */
const FOLDER_ID = "PASTE_THE_DRIVE_FOLDER_ID";
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;    // a 4,096 px JPEG is about 2 to 4 MB

function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty("READ_KEY")) p.setProperty("READ_KEY", Utilities.getUuid() + Utilities.getUuid().slice(0, 8));
  DriveApp.getFolderById(FOLDER_ID);       // fails here if the folder id is wrong
  Logger.log("Inbox ready. READ KEY for GitHub (secret INBOX_READ_KEY): " + p.getProperty("READ_KEY"));
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: "not json" }); }
  if (d.action) return read(d);
  const lock = LockService.getScriptLock();
  try {
    const bad = check(d); if (bad) return out({ ok: false, error: bad });
    lock.waitLock(20000);                     // two phones at once must not create two folders for the same day
    const day = String((d.visit && d.visit.date) || (d.record && d.record.v && d.record.v.date) || new Date().toISOString()).slice(0, 10);
    const folder = child(DriveApp.getFolderById(FOLDER_ID), day);
    const name = d.kind === "session" ? "session_" + d.id : "record_" + d.record.id;
    replace(folder, name + ".json");          // the same upload sent twice replaces the first copy
    if (d.jpg) {
      replace(folder, name + ".jpg");
      folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.jpg), "image/jpeg", name + ".jpg"));
      delete d.jpg;
    }
    delete d.token;
    d.received = new Date().toISOString();
    folder.createFile(name + ".json", JSON.stringify(d), MimeType.PLAIN_TEXT);
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* an upload must look like the app's own: anything else is refused */
function check(d) {
  if (d.app !== "flock-count") return "unknown app";
  const id = d.kind === "session" ? d.id : d.record && d.record.id;
  if (!/^[a-z0-9]{6,24}$/.test(String(id || ""))) return "bad id";
  if (d.kind === "session") {
    if (!d.meta || !Array.isArray(d.meta.pts) || typeof d.jpg !== "string") return "bad session";
    if (d.jpg.length * 0.75 > MAX_PHOTO_BYTES) return "photo too large";
    if (d.meta.pts.length > 100000) return "too many dots";
  } else if (d.kind === "record") {
    if (!d.record.v || typeof d.record.count !== "number") return "bad record";
  } else return "unknown kind";
  return "";
}

/* the weekly run: list every file, then fetch them one at a time */
function read(d) {
  const key = PropertiesService.getScriptProperties().getProperty("READ_KEY");
  if (!key || d.key !== key) return out({ ok: false, error: "bad read key" });
  const root = DriveApp.getFolderById(FOLDER_ID);
  if (d.action === "list") {
    const files = [], days = root.getFolders();
    while (days.hasNext()) {
      const day = days.next(), it = day.getFiles();
      while (it.hasNext()) { const f = it.next(); files.push({ day: day.getName(), name: f.getName(), id: f.getId(), size: f.getSize() }); }
    }
    return out({ ok: true, files: files });
  }
  if (d.action === "get") {
    const f = DriveApp.getFileById(d.id);
    return out({ ok: true, name: f.getName(), b64: Utilities.base64Encode(f.getBlob().getBytes()) });
  }
  return out({ ok: false, error: "unknown action" });
}

function doGet() { return out({ ok: true, service: "flock-inbox" }); }   // open the address in a browser to check it is live
function child(root, name) { const it = root.getFoldersByName(name); return it.hasNext() ? it.next() : root.createFolder(name); }
function replace(folder, name) { const it = folder.getFilesByName(name); while (it.hasNext()) it.next().setTrashed(true); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
