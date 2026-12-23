/**
 * The project's inbox: receives each phone's photo sessions and saves them in a Google Drive folder.
 * Runs on Google's servers, free, under the account that owns the folder (ideally Wetlands International or the DPN).
 *
 * Set up once (10 minutes), see README "Set up the cloud":
 *   1. In Google Drive, make a folder, e.g. "Comptage Djoudj - donnees". Copy its id from the address bar.
 *   2. script.google.com > New project > paste this file > fill FOLDER_ID and TOKEN below > Save.
 *   3. Deploy > New deployment > type "Web app" > Execute as: Me > Who has access: Anyone > Deploy.
 *   4. Copy the web app address (ends in /exec) into config.json as upload_url, and TOKEN as token.
 */
const FOLDER_ID = "PASTE_THE_DRIVE_FOLDER_ID";
const TOKEN = "PASTE_A_LONG_RANDOM_WORD";      // a shared key; it keeps random strangers' posts out

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);                       // two phones at once must not create two folders for the same day
    const d = JSON.parse(e.postData.contents);
    if (d.token !== TOKEN) return out({ ok: false, error: "bad key" });
    delete d.token;
    const day = (d.visit && d.visit.date) || (d.record && d.record.v && d.record.v.date) || new Date().toISOString().slice(0, 10);
    const folder = child(DriveApp.getFolderById(FOLDER_ID), String(day).slice(0, 10));
    const name = d.kind === "session" ? "session_" + d.id : "record_" + d.record.id;
    replace(folder, name + ".json");            // the same upload sent twice replaces the first copy
    if (d.jpg) {
      replace(folder, name + ".jpg");
      folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.jpg), "image/jpeg", name + ".jpg"));
      delete d.jpg;
    }
    d.received = new Date().toISOString();
    folder.createFile(name + ".json", JSON.stringify(d), MimeType.PLAIN_TEXT);
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
function doGet() { return out({ ok: true, service: "flock-inbox" }); }   // open the address in a browser to check it is live
function child(root, name) { const it = root.getFoldersByName(name); return it.hasNext() ? it.next() : root.createFolder(name); }
function replace(folder, name) { const it = folder.getFilesByName(name); while (it.hasNext()) it.next().setTrashed(true); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
