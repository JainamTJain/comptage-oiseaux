/* =========================================================
   TEAM: accounts, sign-in and the team views (docs/team-version-spec.md, sections 1 to 3 and 7).
   Loaded after the main script, before start. Without an account the app is in try mode: everything works
   on the phone, nothing is sent. Roles: admin, colonel, captain, ranger. The server enforces every rule;
   this file only shows what the signed-in person may do.
   ========================================================= */
const TEAM = (() => {
  const L = {
    fr: {
      tmTryShort:"Rien n'est envoyé sans compte.", tmOthersShort:"{n} en attente pour un autre compte", tmOthers:"{n} en attente pour {c} : ce compte doit se connecter sur ce téléphone pour les envoyer.",
      tmCmpH:"Carnet et outil", tmCmpD:"Pour chaque espèce et chaque secteur, le chiffre du carnet comparé aux points, sur les photos où le chiffre du carnet a été saisi. Concordant : écart de 5 oiseaux au plus sous 50 oiseaux, 10 % au plus au-delà, 15 % pour les carrés.",
      tmCmpNone:"Aucune photo de cette période n'a de chiffre du carnet. Saisissez-le à l'étape Vérifiez et enregistrez.", tmCmpSum:"Lignes concordantes : {a} sur {b}", tmCmpBig:"Lignes de 50 oiseaux ou plus concordantes : {a} sur {b} ({p} %). La porte C demande 80 % sur trois comptages mensuels de suite.",
      tmCmpCarnet:"Carnet", tmCmpPhoto1:"1 photo", tmCmpPhotos:"{n} photos", tmCmpTool:"Outil", tmCmpGap:"Écart", tmCmpOk:"Concordant", tmCmpLook:"À examiner", tmCmpCsv:"Carnet et outil", tmCmpCsvD:"Le tableau de comparaison, prêt à transmettre",
      tmReady:"{n} comptes : {a} prêts, {b} doivent encore choisir leur code, {c} bloqués, {d} désactivés.",
      tmSignIn:"Se connecter", tmSignOut:"Se déconnecter", tmCode:"Votre code", tmCodeD:"Donné par votre capitaine ou le colonel, par exemple DJ-07.",
      tmPass:"Code secret", tmPassD:"6 à 12 chiffres.", tmNewPass:"Choisissez votre code secret", tmNewPassD:"6 à 12 chiffres, que vous seul connaissez. Évitez 123456 ou votre date de naissance.",
      tmNewPass2:"Retapez-le", tmOldPass:"Code secret actuel", tmChange:"Changer mon code secret", tmSave:"Enregistrer",
      tmFirstH:"Première connexion", tmFirstP:"Le code reçu était provisoire. Choisissez maintenant votre propre code secret.",
      tmWelcome:"Bienvenue {c}", tmChanged:"Code secret changé", tmSignedOut:"Session terminée : reconnectez-vous pour envoyer. Rien n'est perdu.",
      tmTry:"Mode essai", tmTryD:"Tout marche sur ce téléphone, mais rien n'est envoyé. Pour enregistrer pour l'équipe, connectez-vous avec votre code.",
      tmTryOther:"Pour utiliser l'outil sur un autre site, ouvrez une demande sur la page GitHub du projet.",
      tmTile:"Équipe", tmTileD:"Suivi des agents, résultats, comptes", tmMine:"Mon travail", tmMineD:"Mes photos et comptages envoyés",
      tmTileOff:"Se connecter", tmTileOffD:"Mode essai : rien n'est envoyé",
      tmAccount:"Compte", tmAs:"Connecté : {c}", tmSendNeed:"Se connecter pour envoyer", tmQueueKept:"En attente sur ce téléphone : {n}. Tout partira après la prochaine connexion.",tmSrcHand:"à la main", tmSrcPhoto:"photo", tmSrcBlock:"photo, carrés",
      tmRole_admin:"Administrateur", tmRole_colonel:"Colonel", tmRole_captain:"Capitaine", tmRole_ranger:"Agent",
      tmSector:"Secteur", tmSectorD:"Le secteur où vous comptez aujourd'hui.", tmAllSectors:"Tous les secteurs", tmNoSector:"Aucun",
      tmFrom:"Du", tmTo:"au", tmAll:"Tout", tmToday:"Aujourd'hui", tmRefresh:"Actualiser",
      tabTeam:"Équipe", tabResults:"Résultats", tabPeople:"Personnes", tabSectors:"Secteurs", tabLog:"Journal",
      tmPerson:"Personne", tmPhotos:"Photos", tmBirds:"Oiseaux", tmMinPhoto:"Min par photo", tmHand:"À la main", tmLast:"Dernier envoi", tmNothing:"Rien d'envoyé sur cette période.",
      tmSessions:"Photos pointées", tmSee:"Voir", tmPhotoGone:"Photo retirée pour garder de la place ; ses points sont conservés.",
      tmSpecies:"Espèce", tmTotal:"Total parc", tmSheetSector:"Feuille IWC par secteur", tmSheetSectorD:"Une ligne par secteur et par espèce",
      tmSheetPark:"Feuille IWC du parc", tmSheetParkD:"Une ligne par espèce, tous secteurs ensemble", tmCheckCsv:"Liste à vérifier", tmCheckCsvD:"Doublons possibles et décisions",
      tmMatrix:"Tableau espèces par secteur", tmMatrixD:"Pour le rapport", tmDoubles:"Doublons possibles", tmDoublesD:"Même espèce, même secteur, même jour, plusieurs personnes, à moins de 60 minutes d'écart. Pour chaque groupe, décochez ce qui compte les mêmes oiseaux une deuxième fois. Les feuilles suivent vos choix.",
      tmNoDoubles:"Aucun doublon possible sur cette période.", tmShow:"Afficher", tmHide:"Masquer", tmMove:"Changer de secteur", tmMoved:"Secteur changé. La personne doit se reconnecter.", tmTruncated:"Trop de données pour une seule page : choisissez moins de jours ou un secteur. Les totaux ci-dessous sont incomplets.", tmKeep:"Compter", tmExcluded:"Lignes exclues des feuilles : {n}",
      tmCreate:"Créer un compte", tmName:"Nom (facultatif)", tmRole:"Rôle", tmReset:"Nouveau code provisoire", tmDisable:"Désactiver", tmEnable:"Réactiver",
      tmStActive:"Actif", tmStOff:"Désactivé", tmStLocked:"Bloqué 15 min", tmStNew:"Doit choisir son code",
      tmTempH:"Code secret provisoire", tmCodeOf:"Code de la personne", tmTempP:"Donnez-le à la personne, de vive voix ou sur papier. À sa première connexion, elle choisira son propre code. Ce code ne sera plus affiché.",
      tmNoted:"C'est noté", tmSectorsH:"Secteurs de comptage", tmSectorsD:"Nom et code de site IWC de chaque secteur. Le code de site va dans la feuille IWC par secteur.",
      tmSiteCode:"Code de site IWC", tmAddSector:"Ajouter un secteur", tmStorage:"Stockage des photos", tmStorageP:"{u} Mo utilisés sur {l} Mo gratuits. Au-delà de 750 Mo, les plus anciennes photos déjà copiées sont retirées ; leurs points et comptages restent.",
      tmPruned:"{p} photos retirées à ce jour.", tmAudit:"Journal des actions", tmLoading:"Chargement…", tmOffline:"Pas de connexion. Réessayez quand le téléphone a du réseau.",
      tmMyPhone:"Sur ce téléphone : {n} en attente d'envoi.", tmConfirmOut:"Se déconnecter ? Ce qui attend sur ce téléphone y reste et partira après la prochaine connexion.",
      tmErrWrong:"Code ou code secret incorrect.", tmErrLeft:"Encore {n} essais avant blocage.", tmErrLocked:"Trop d'essais. Réessayez dans {m} minutes.", tmErrNotAllowed:"Votre rôle ne permet pas cette action.",
      tmErrNet:"Pas de connexion au serveur.", tmErrPassFmt:"Le code secret doit avoir 6 à 12 chiffres.", tmErrEasy:"Code trop facile. Choisissez des chiffres moins évidents.",
      tmErrOld:"Le code secret actuel est incorrect.", tmErrSame:"Les deux codes ne sont pas identiques.", tmErrExists:"Ce code existe déjà.", tmErrSector:"Choisissez un secteur.",
      tmErrCode:"Le code : 3 à 12 lettres, chiffres ou tirets.", tmErrNew:"Choisissez un code différent du provisoire.",
      help_team:[["Qui voit quoi ?","Un agent voit son travail. Un capitaine voit son secteur. Le colonel et les administrateurs voient tout le parc."],
        ["Comment créer un compte ?","Onglet Personnes, Créer un compte. Donnez le code et le code secret provisoire à la personne. Elle choisira son propre code à la première connexion."],
        ["Quelqu'un a oublié son code secret","Onglet Personnes, Nouveau code provisoire. Un capitaine peut le faire pour les agents de son secteur."],
        ["Doublons possibles","Deux personnes du même secteur ont noté la même espèce à moins d'une heure d'intervalle. Regardez les photos et décochez la ligne qui compte le même groupe une deuxième fois. Les feuilles suivent vos choix."],
        ["Les comptages au carnet restent-ils officiels ?","Oui. Pendant les premiers mois, comparez la feuille de l'outil avec la feuille du carnet, secteur par secteur."]]
    },
    en: {
      tmTryShort:"Nothing is sent without an account.", tmOthersShort:"{n} waiting for another account", tmOthers:"{n} waiting for {c}: that account must sign in on this phone to send them.",
      tmCmpH:"Notebook and tool", tmCmpD:"For each species and sector, the notebook count against the dots, on photos where the notebook count was entered. In agreement: within 5 birds under 50 birds, within 10 % above, 15 % for squares.",
      tmCmpNone:"No photo in this period has a notebook count. Enter it at the Check and save step.", tmCmpSum:"Rows in agreement: {a} of {b}", tmCmpBig:"Rows of 50 birds or more in agreement: {a} of {b} ({p} %). Gate C asks for 80 % over three monthly counts in a row.",
      tmCmpCarnet:"Notebook", tmCmpPhoto1:"1 photo", tmCmpPhotos:"{n} photos", tmCmpTool:"Tool", tmCmpGap:"Gap", tmCmpOk:"In agreement", tmCmpLook:"To examine", tmCmpCsv:"Notebook and tool", tmCmpCsvD:"The comparison table, ready to pass on",
      tmReady:"{n} accounts: {a} ready, {b} still to choose their passcode, {c} locked, {d} disabled.",
      tmSignIn:"Sign in", tmSignOut:"Sign out", tmCode:"Your code", tmCodeD:"Given by your captain or the colonel, for example DJ-07.",
      tmPass:"Passcode", tmPassD:"6 to 12 digits.", tmNewPass:"Choose your passcode", tmNewPassD:"6 to 12 digits that only you know. Avoid 123456 or your birth date.",
      tmNewPass2:"Type it again", tmOldPass:"Current passcode", tmChange:"Change my passcode", tmSave:"Save",
      tmFirstH:"First sign-in", tmFirstP:"The code you received was temporary. Choose your own passcode now.",
      tmWelcome:"Welcome {c}", tmChanged:"Passcode changed", tmSignedOut:"Session ended: sign in again to send. Nothing is lost.",
      tmTry:"Try mode", tmTryD:"Everything works on this phone, but nothing is sent. To save for the team, sign in with your code.",
      tmTryOther:"To use the tool for another site, open a request on the project's GitHub page.",
      tmTile:"Team", tmTileD:"Rangers, results, accounts", tmMine:"My work", tmMineD:"My photos and counts sent",
      tmTileOff:"Sign in", tmTileOffD:"Try mode: nothing is sent",
      tmAccount:"Account", tmAs:"Signed in: {c}", tmSendNeed:"Sign in to send", tmQueueKept:"Waiting on this phone: {n}. All of it goes after the next sign-in.",tmSrcHand:"by hand", tmSrcPhoto:"photo", tmSrcBlock:"photo, squares",
      tmRole_admin:"Administrator", tmRole_colonel:"Colonel", tmRole_captain:"Captain", tmRole_ranger:"Ranger",
      tmSector:"Sector", tmSectorD:"The sector you count in today.", tmAllSectors:"All sectors", tmNoSector:"None",
      tmFrom:"From", tmTo:"to", tmAll:"All", tmToday:"Today", tmRefresh:"Refresh",
      tabTeam:"Team", tabResults:"Results", tabPeople:"People", tabSectors:"Sectors", tabLog:"Log",
      tmPerson:"Person", tmPhotos:"Photos", tmBirds:"Birds", tmMinPhoto:"Min per photo", tmHand:"By hand", tmLast:"Last sent", tmNothing:"Nothing sent in this period.",
      tmSessions:"Dotted photos", tmSee:"See", tmPhotoGone:"Photo removed to save space; its dots are kept.",
      tmSpecies:"Species", tmTotal:"Park total", tmSheetSector:"IWC sheet by sector", tmSheetSectorD:"One row per sector and species",
      tmSheetPark:"IWC sheet for the park", tmSheetParkD:"One row per species, all sectors together", tmCheckCsv:"Check list", tmCheckCsvD:"Possible double counts and decisions",
      tmMatrix:"Species by sector table", tmMatrixD:"For the report", tmDoubles:"Possible double counts", tmDoublesD:"Same species, sector and day, several people, under 60 minutes apart. In each group, untick what counts the same birds a second time. The sheets follow your choices.",
      tmNoDoubles:"No possible double counts in this period.", tmShow:"Show", tmHide:"Hide", tmMove:"Change sector", tmMoved:"Sector changed. The person must sign in again.", tmTruncated:"Too much data for one page: choose fewer days or one sector. The totals below are incomplete.", tmKeep:"Count", tmExcluded:"Rows left out of the sheets: {n}",
      tmCreate:"Create an account", tmName:"Name (optional)", tmRole:"Role", tmReset:"New temporary passcode", tmDisable:"Disable", tmEnable:"Enable",
      tmStActive:"Active", tmStOff:"Disabled", tmStLocked:"Locked 15 min", tmStNew:"Must choose a passcode",
      tmTempH:"Temporary passcode", tmCodeOf:"Their code", tmTempP:"Give it to the person, in person or on paper. At first sign-in they choose their own. It will not be shown again.",
      tmNoted:"Noted", tmSectorsH:"Counting sectors", tmSectorsD:"Name and IWC site code of each sector. The site code goes into the IWC sheet by sector.",
      tmSiteCode:"IWC site code", tmAddSector:"Add a sector", tmStorage:"Photo storage", tmStorageP:"{u} MB used of {l} MB free. Above 750 MB the oldest photos already copied are removed; their dots and counts stay.",
      tmPruned:"{p} photos removed so far.", tmAudit:"Action log", tmLoading:"Loading…", tmOffline:"No connection. Try again when the phone has signal.",
      tmMyPhone:"On this phone: {n} waiting to send.", tmConfirmOut:"Sign out? What waits on this phone stays there and goes after the next sign-in.",
      tmErrWrong:"Wrong code or passcode.", tmErrLeft:"{n} tries left before a lock.", tmErrLocked:"Too many tries. Try again in {m} minutes.", tmErrNotAllowed:"Your role does not allow this.",
      tmErrNet:"No connection to the server.", tmErrPassFmt:"The passcode must be 6 to 12 digits.", tmErrEasy:"Too easy. Choose less obvious digits.",
      tmErrOld:"The current passcode is wrong.", tmErrSame:"The two passcodes differ.", tmErrExists:"This code already exists.", tmErrSector:"Choose a sector.",
      tmErrCode:"Code: 3 to 12 letters, digits or dashes.", tmErrNew:"Choose a passcode different from the temporary one.",
      help_team:[["Who sees what?","A ranger sees their own work. A captain sees their sector. The colonel and administrators see the whole park."],
        ["How do I create an account?","People tab, Create an account. Give the code and temporary passcode to the person. They choose their own at first sign-in."],
        ["Someone forgot their passcode","People tab, New temporary passcode. A captain can do it for rangers of their sector."],
        ["Possible double counts","Two people in the same sector logged the same species less than an hour apart. Look at the photos and untick the row that counts the same flock again. The sheets follow your choices."],
        ["Do notebook counts stay official?","Yes. In the first months, compare the tool's sheet with the notebook sheet, sector by sector."]]
    }
  };
  for (const k of ["fr", "en"]) { const { help_team, ...words } = L[k]; Object.assign(T[k], words); T[k].help = Object.assign({}, T[k].help, { team:help_team }); }
  const PAL = ["#ff4b2b","#2f6fd6","#f5b400","#18a37a","#9b4dca","#e0679a","#0aa5c2","#8a5a2b","#5a6b00","#1b2b6b"];
  const RANKS = ["ranger","captain","colonel","admin"];
  const rank = r => RANKS.indexOf(r);
  let SECTORS = JSON.parse(ls("flock.sectors") || "[]");
  const S = { tab:null, from:new Date().toISOString().slice(0, 10), to:new Date().toISOString().slice(0, 10), sector:"", data:null, team:null, people:null, person:null };
  const me = () => AUTH && AUTH.user;
  const base = () => (PREFS.upload || "").replace(/\/+$/, "");
  const roleName = r => t("tmRole_" + r);
  const secName = id => (SECTORS.find(s => s.id === id) || {}).name || id || t("tmNoSector");
  const srcName = s => s === "tally" ? t("tmSrcHand") : s === "block" ? t("tmSrcBlock") : t("tmSrcPhoto");
  const spLabel = c => { try { return spName(c); } catch(e){ return c; } };

  async function api(method, path, body){
    let r, j;
    try {
      r = await fetch(base() + path, { method, headers:Object.assign(AUTH ? { "X-Token":AUTH.token } : {}, body ? { "Content-Type":"text/plain;charset=utf-8" } : {}), body:body ? JSON.stringify(body) : undefined });
      j = await r.json();
    } catch(e){ return { ok:false, error:"network" }; }
    if (r.status === 401 && AUTH && path !== "/auth/login" && path !== "/auth/change"){ signedOut(); paintAll(); }
    j.status = r.status; return j;
  }
  function errText(j){
    const e = j && j.error || "";
    if (e === "network") return t("tmErrNet");
    if (e === "locked") return t("tmErrLocked", { m:j.minutes || 15 });
    if (e === "wrong code or passcode") return t("tmErrWrong") + (j.left != null && j.left < LOCK_WARN ? " " + t("tmErrLeft", { n:j.left }) : "");
    if (e === "not allowed" || e === "administrators only") return t("tmErrNotAllowed");
    if (e.startsWith("passcode:")) return t("tmErrPassFmt");
    if (e === "passcode too easy") return t("tmErrEasy");
    if (e === "old passcode wrong") return t("tmErrOld");
    if (e === "choose a new passcode") return t("tmErrNew");
    if (e === "this code already exists") return t("tmErrExists");
    if (e === "choose a sector" || e === "unknown sector") return t("tmErrSector");
    if (e.startsWith("code:")) return t("tmErrCode");
    return e;
  }
  const LOCK_WARN = 3;

  /* ---------- markup added once ---------- */
  const X = `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
  const HELP = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/></svg>`;
  document.querySelector(".app").insertAdjacentHTML("beforeend", `
  <section class="screen" id="s-team">
    <div class="bar">
      <button class="ib" data-back data-tip-t="tipBack" aria-label="retour"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <h1 id="teamTitle"></h1>
      <button class="ib tip-l" data-help="team" data-tip-t="tipHelp" aria-label="aide">${HELP}</button>
    </div>
    <div class="scroll" id="teamScroll">
      <div class="tm-filter">
        <label><span data-t="tmFrom"></span><input type="date" id="tmFrom"></label>
        <label><span data-t="tmTo"></span><input type="date" id="tmTo"></label>
        <label id="tmSecWrap"><span data-t="tmSector"></span><select id="tmSec"></select></label>
        <div class="tm-quick"><button class="pill" id="tmToday" data-t="tmToday"></button><button class="pill" id="tmAllDays" data-t="tmAll"></button><button class="pill" id="tmReload" data-t="tmRefresh"></button></div>
      </div>
      <div class="chips tm-tabs" id="tmTabs"></div>
      <div id="tmBody"></div>
    </div>
  </section>`);
  document.body.insertAdjacentHTML("beforeend", `
  <div class="sheet" id="authSheet"><div class="sh"><h3 id="authH"></h3><button class="ib tip-l" data-close data-tip-t="tipClose" aria-label="fermer">${X}</button></div><div class="sb" id="authBody"></div></div>
  <div class="sheet" id="passSheet"><div class="sh"><h3 data-t="tmTempH"></h3></div><div class="sb" id="passBody"></div></div>
  <div class="sheet" id="viewSheet"><div class="sh"><h3 id="viewH"></h3><button class="ib tip-l" data-close data-tip-t="tipClose" aria-label="fermer">${X}</button></div><div class="sb" id="viewBody"></div></div>`);
  $(".tiles .tile.wide").insertAdjacentHTML("beforebegin", `<button class="tile" id="teamTile"><span class="ic"><svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.8" cy="9.5" r="2.6"/><path d="M15.5 14.2c2.6-.3 4.6 1.3 5 4.3"/></svg></span><span class="t"><b id="teamTileH"></b><span id="teamTileD"></span></span></button>`);
  $("#s-settings .scroll").insertAdjacentHTML("afterbegin", `<div class="card tm-acct" id="acctCard"></div>`);
  $("#vDate").closest(".field").insertAdjacentHTML("afterend", `<label class="field" id="vSectorF"><span data-t="tmSector"></span><select id="vSector"></select><small data-t="tmSectorD"></small></label>`);

  /* ---------- sign in, first passcode, change passcode ---------- */
  let AUTHSTEP = { step:"login", temp:"" };
  function openAuth(step = "login"){ AUTHSTEP = { step, temp:AUTHSTEP.temp }; renderAuth(); openSheet("#authSheet"); setTimeout(() => { const i = $("#authBody input"); if (i) i.focus(); }, 250); }
  function renderAuth(){
    const s = AUTHSTEP.step, b = $("#authBody");
    // a show button beside each secret field: on a bright day, seeing the digits avoids a lockout from typing errors
    const pass = (id, label, help) => `<div class="field"><label for="${id}">${label}</label><div class="tm-pw"><input type="password" inputmode="numeric" autocomplete="${id === "aPass" ? "current-password" : "new-password"}" maxlength="12" id="${id}"><button type="button" class="tm-eye" data-eye="${id}" aria-pressed="false">${t("tmShow")}</button></div><small>${help || ""}</small></div>`;
    if (s === "login"){
      $("#authH").textContent = t("tmSignIn");
      b.innerHTML = `<label class="field"><span>${t("tmCode")}</span><input type="text" id="aCode" autocapitalize="characters" autocomplete="username" spellcheck="false" maxlength="12"><small>${t("tmCodeD")}</small></label>
        ${pass("aPass", t("tmPass"), t("tmPassD"))}<p class="tm-err" id="aErr"></p><button class="btn primary" id="aGo">${t("tmSignIn")}</button><p class="note" style="margin-top:16px">${t("tmTryOther")}</p>`;
    } else {
      const first = s === "first";
      $("#authH").textContent = first ? t("tmFirstH") : t("tmChange");
      b.innerHTML = `${first ? `<p style="margin:0 0 16px">${t("tmFirstP")}</p>` : pass("aOld", t("tmOldPass"))}
        ${pass("aNew", t("tmNewPass"), t("tmNewPassD"))}${pass("aNew2", t("tmNewPass2"))}<p class="tm-err" id="aErr"></p><button class="btn primary" id="aGo">${t("tmSave")}</button>`;
    }
    $("#aGo").onclick = s === "login" ? doLogin : doChange;
    $("#authBody").querySelectorAll("[data-eye]").forEach(b => b.onclick = () => { const i = $("#" + b.dataset.eye), show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = t(show ? "tmHide" : "tmShow"); b.setAttribute("aria-pressed", String(show)); i.focus(); });
    b.querySelectorAll("input").forEach(i => i.onkeydown = e => { if (e.key === "Enter") $("#aGo").click(); });
  }
  async function doLogin(){
    const code = $("#aCode").value.trim().toUpperCase(), pass = $("#aPass").value.trim();
    $("#aGo").disabled = true; const j = await api("POST", "/auth/login", { code, passcode:pass }); $("#aGo").disabled = false;
    if (!j.ok){ $("#aErr").textContent = errText(j); return; }
    AUTH = { token:j.token, user:j.user }; save();
    PREFS.name = j.user.code; persist();
    if (j.user.must_change){ AUTHSTEP.temp = pass; AUTHSTEP.step = "first"; renderAuth(); return; }
    afterSignIn();
  }
  async function doChange(){
    const old = AUTHSTEP.step === "first" ? AUTHSTEP.temp : $("#aOld").value.trim(), n1 = $("#aNew").value.trim(), n2 = $("#aNew2").value.trim();
    if (n1 !== n2){ $("#aErr").textContent = t("tmErrSame"); return; }
    $("#aGo").disabled = true; const j = await api("POST", "/auth/change", { old, new:n1 }); $("#aGo").disabled = false;
    if (!j.ok){ $("#aErr").textContent = errText(j); return; }
    AUTH.user = j.user; save(); AUTHSTEP.temp = ""; toast(t("tmChanged"));
    if (AUTHSTEP.step === "first") afterSignIn(); else closeSheets();
  }
  function afterSignIn(){ closeSheets(); toast(t("tmWelcome", { c:AUTH.user.code })); loadSectors(); if (!VISIT.sector && AUTH.user.sector){ VISIT.sector = AUTH.user.sector; persist(); } paintAll(); sendQueue(); }
  async function signOut(){
    if (!confirmOut()) return;
    await api("POST", "/auth/logout"); AUTH = null; save(); paintAll(); if (SCREEN === "team") go("home");
  }
  function confirmOut(){ return !QUEUE.length || window.confirm(t("tmConfirmOut")); }
  function save(){ ls("flock.auth", JSON.stringify(AUTH)); }

  async function loadSectors(){
    if (!AUTH || AUTH.user.must_change) return;
    const j = await api("GET", "/sectors");
    if (j.ok){ SECTORS = j.sectors.filter(s => s.active); ls("flock.sectors", JSON.stringify(SECTORS)); paintVisitSector(); }
  }

  /* ---------- home, send, settings, visit ---------- */
  // try mode: a slim bar under today's card says nothing is sent and offers sign-in; the four tiles stay a calm 2 x 2 grid
  $(".tiles").insertAdjacentHTML("beforebegin", `<button class="tm-trybar" id="tryBar"><span class="tm-tryd"></span><span class="t"><b data-t="tmTry"></b><span data-t="tmTryShort"></span></span><span class="tm-trygo" data-t="tmSignIn"></span></button>`);
  $("#tryBar").onclick = () => { const u = me(); openAuth(u && u.must_change ? "first" : "login"); };
  function paintHome(){
    const u = me(), tile = $("#teamTile"), on = !!(u && !u.must_change);
    $("#tryBar").style.display = on ? "none" : "";
    tile.style.display = on ? "" : "none";
    $(".tiles .tile[data-go='send']").classList.toggle("wide", !on);
    if (u && !u.must_change){
      $("#hello").textContent = t("hello", { n:u.code });
      const ranger = u.role === "ranger";
      $("#teamTileH").textContent = ranger ? t("tmMine") : t("tmTile");
      $("#teamTileD").textContent = `${roleName(u.role)}${u.sector ? ", " + secName(u.sector) : ""}`;
      tile.onclick = () => go("team");
    } else {
      $("#teamTileH").textContent = t("tmTileOff"); $("#teamTileD").textContent = t("tmTileOffD");
      tile.onclick = () => openAuth(u && u.must_change ? "first" : "login");
    }
    tile.classList.toggle("tm-off", !u);
    // items another account left on this phone
    const others = QUEUE.length - mineQueue().length;
    if (on && others) $("#teamTileD").textContent = t("tmOthersShort", { n:others });
  }
  function paintSend(){
    if (AUTH && !AUTH.user.must_change) return;
    $("#sendStatus").className = "status";
    $("#sendStatus").innerHTML = `<i class="dotc"></i><span><b>${t("tmTry")}</b><span>${t("tmTryD")}${QUEUE.length ? " " + t("tmQueueKept", { n:QUEUE.length }) : ""}</span></span>`;
    const b = $("#sendNow"); if (QUEUE.length){ b.textContent = t("tmSendNeed"); b.classList.add("primary"); b.classList.remove("line"); }
  }
  function paintOthers(){
    if (!AUTH || AUTH.user.must_change) return;
    const owners = {}; for (const id of QUEUE) if (QOWN[id] && QOWN[id] !== AUTH.user.code) owners[QOWN[id]] = (owners[QOWN[id]] || 0) + 1;
    const el = $("#sendOthers") || ($("#sendStatus").insertAdjacentHTML("afterend", `<p class="note tm-others" id="sendOthers"></p>`), $("#sendOthers"));
    el.innerHTML = Object.entries(owners).map(([c, n]) => t("tmOthers", { n, c:`<b class="mono">${esc(c)}</b>` })).join("<br>");
    el.style.display = Object.keys(owners).length ? "" : "none";
  }
  const sendClick = $("#sendNow").onclick;
  $("#sendNow").onclick = e => { if ((!AUTH || AUTH.user.must_change) && QUEUE.length){ openAuth(AUTH ? "first" : "login"); return; } return sendClick(e); };
  function paintSettings(){
    const u = me(), c = $("#acctCard");
    if (u){
      c.innerHTML = `<b>${t("tmAccount")}</b><p class="tm-who">${t("tmAs", { c:`<span class="mono">${esc(u.code)}</span>` })}<br>${esc(roleName(u.role))}${u.sector ? ", " + esc(secName(u.sector)) : ""}${u.name ? ", " + esc(u.name) : ""}</p>
        <div class="tm-row"><button class="btn line sm" id="acChange">${t("tmChange")}</button><button class="btn line sm" id="acOut">${t("tmSignOut")}</button></div>`;
      $("#acChange").onclick = () => openAuth(u.must_change ? "first" : "change"); $("#acOut").onclick = signOut;
    } else {
      c.innerHTML = `<b>${t("tmTry")}</b><p class="note" style="margin:6px 0 12px">${t("tmTryD")}</p><button class="btn primary sm" id="acIn">${t("tmSignIn")}</button>`;
      $("#acIn").onclick = () => openAuth("login");
    }
    $("#setName").readOnly = !!u; $("#setName").closest(".field").classList.toggle("tm-locked", !!u);
  }
  function paintVisitSector(){
    const sel = $("#vSector"), f = $("#vSectorF");
    f.style.display = AUTH && SECTORS.length ? "" : "none";
    sel.innerHTML = `<option value="">${t("tmNoSector")}</option>` + SECTORS.map(s => `<option value="${esc(s.id)}"${s.id === VISIT.sector ? " selected" : ""}>${esc(s.name)}</option>`).join("");
  }
  $("#vSector").onchange = e => { VISIT.sector = e.target.value; persist(); renderHome(); };
  function paintAll(){ renderHome(); paintSettings(); paintVisitSector(); if (SCREEN === "send") renderSend(); }

  /* ---------- the team screen ---------- */
  function tabs(){
    const r = me().role;
    if (r === "ranger") return ["mine"];
    const out = ["team", "results", "people"];
    if (r === "admin") out.push("sectors", "log");
    return out;
  }
  const TABNAME = { team:"tabTeam", results:"tabResults", people:"tabPeople", sectors:"tabSectors", log:"tabLog", mine:"tmMine" };
  function render(){
    const u = me(); if (!u){ go("home"); return; }
    const list = tabs(); if (!list.includes(S.tab)) S.tab = list[0];
    $("#teamTitle").textContent = u.role === "ranger" ? t("tmMine") : t("tmTile");
    $("#tmFrom").value = S.from; $("#tmTo").value = S.to;
    $("#tmSecWrap").style.display = rank(u.role) >= rank("colonel") ? "" : "none";
    $("#tmSec").innerHTML = `<option value="">${t("tmAllSectors")}</option>` + SECTORS.map(s => `<option value="${esc(s.id)}"${s.id === S.sector ? " selected" : ""}>${esc(s.name)}</option>`).join("");
    $("#tmTabs").style.display = list.length > 1 ? "" : "none";
    $("#tmTabs").innerHTML = list.map(k => `<button data-tab="${k}" class="${k === S.tab ? "on" : ""}">${t(TABNAME[k])}</button>`).join("");
    $(".tm-filter").style.display = ["people", "sectors", "log"].includes(S.tab) ? "none" : "";
    load();
  }
  $("#tmTabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (!b) return; S.tab = b.dataset.tab; S.person = null; render(); };
  $("#tmFrom").onchange = e => { S.from = e.target.value || S.from; if (S.to < S.from) S.to = S.from; render(); };
  $("#tmTo").onchange = e => { S.to = e.target.value || S.to; if (S.to < S.from) S.from = S.to; render(); };
  $("#tmSec").onchange = e => { S.sector = e.target.value; render(); };
  $("#tmToday").onclick = () => { S.from = S.to = new Date().toISOString().slice(0, 10); render(); };
  $("#tmAllDays").onclick = () => { S.from = "2026-01-01"; S.to = new Date().toISOString().slice(0, 10); render(); };
  $("#tmReload").onclick = () => render();
  const q = () => `from=${S.from}&to=${S.to}${S.sector ? "&sector=" + encodeURIComponent(S.sector) : ""}`;
  const body = h => { $("#tmBody").innerHTML = h; };
  const loading = () => body(`<p class="note tm-pad">${t("tmLoading")}</p>`);
  const failed = j => body(`<p class="tm-err tm-pad">${esc(j.error === "network" ? t("tmOffline") : errText(j))}</p>`);

  async function load(){
    loading();
    if (S.tab === "mine") return loadMine();
    if (S.tab === "team") return loadTeam();
    if (S.tab === "results") return loadResults();
    if (S.tab === "people") return loadPeople();
    if (S.tab === "sectors") return loadSectorsTab();
    if (S.tab === "log") return loadLog();
  }
  const when = s => s ? new Date(s).toLocaleString(LANG === "en" ? "en-GB" : "fr-FR", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }) : "";
  function sessionList(sessions){
    if (!sessions.length) return `<p class="note tm-pad">${t("tmNothing")}</p>`;
    return `<div class="list tm-ses">${sessions.map(s => `<button class="dl" data-ses="${esc(s.id)}"><span class="t"><b>${s.species.map((c, i) => `<i class="tm-sw" style="background:${PAL[i % PAL.length]}"></i>${esc(spLabel(c))} <span class="num">${fmt(s.counts[c] || 0)}</span>`).join(" ")}</b><span>${esc(s.code)}, ${esc(secName(s.sector))}, ${when(s.at || s.received) || esc(s.day)}${s.photo_pruned ? ", " + t("tmPhotoGone") : ""}</span></span><span class="x">${t("tmSee")}</span></button>`).join("")}</div>`;
  }
  function bindSessions(){ $("#tmBody").querySelectorAll("[data-ses]").forEach(b => b.onclick = () => viewSession(b.dataset.ses)); }

  async function loadMine(){
    const j = await api("GET", "/data?" + q()); if (!j.ok) return failed(j);
    S.data = j;
    const photos = j.sessions.length, birds = j.sessions.reduce((a, s) => a + s.total, 0), hand = j.records.filter(r => r.source === "tally").length;
    body(`<div class="tm-kpis"><div><b class="num">${fmt(photos)}</b><span>${t("tmPhotos")}</span></div><div><b class="num">${fmt(birds)}</b><span>${t("tmBirds")}</span></div><div><b class="num">${fmt(hand)}</b><span>${t("tmHand")}</span></div></div>
      <p class="note tm-pad">${t("tmMyPhone", { n:QUEUE.length })}</p><div class="sec">${t("tmSessions")}</div>${sessionList(j.sessions)}`);
    bindSessions();
  }

  async function loadTeam(){
    const j = await api("GET", "/team?" + q()); if (!j.ok) return failed(j);
    S.team = j;
    if (!j.people.length) return body(`<p class="note tm-pad">${t("tmNothing")}</p>`);
    body(`<div class="tm-table"><table><tr><th>${t("tmPerson")}</th><th>${t("tmSector")}</th><th class="r">${t("tmPhotos")}</th><th class="r">${t("tmBirds")}</th><th class="r">${t("tmMinPhoto")}</th><th class="r">${t("tmHand")}</th><th>${t("tmLast")}</th></tr>
      ${j.people.map(p => `<tr data-person="${esc(p.code)}" class="${p.photos || p.hand ? "" : "tm-idle"}"><td><b class="mono">${esc(p.code)}</b>${p.name ? `<br><small>${esc(p.name)}</small>` : ""}</td><td>${esc(secName(p.sector))}</td><td class="r num">${fmt(p.photos)}</td><td class="r num">${fmt(p.birds)}</td><td class="r num">${p.minutes_per_photo == null ? "" : String(p.minutes_per_photo).replace(".", LANG === "en" ? "." : ",")}</td><td class="r num">${fmt(p.hand)}</td><td>${when(p.last)}</td></tr>`).join("")}</table></div>
      <div id="tmPersonBox"></div>`);
    $("#tmBody").querySelectorAll("[data-person]").forEach(tr => tr.onclick = () => showPerson(tr.dataset.person));
  }
  async function showPerson(code){
    $("#tmPersonBox").innerHTML = `<p class="note tm-pad">${t("tmLoading")}</p>`;
    const j = await api("GET", "/data?" + q()); if (!j.ok) return failed(j);
    $("#tmPersonBox").innerHTML = `<div class="sec">${esc(code)}, ${t("tmSessions")}</div>` + sessionList(j.sessions.filter(s => s.code === code));
    bindSessions(); $("#tmPersonBox").scrollIntoView({ behavior:"smooth", block:"start" });
  }

  /* results: species by sector, possible double counts, sheets */
  /* possible double counts: entries of the same species, sector and day, from different people, within 60 minutes of
     each other. Overlapping pairs are joined into one group, so a busy sector gives a few groups, not hundreds of pairs. */
  function doubles(records){
    const groups = new Map(), parent = {}, find = x => parent[x] === x ? x : (parent[x] = find(parent[x]));
    for (const r of records) { const k = `${r.sector}|${r.sp}|${r.day}`; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
    const byId = {};
    for (const list of groups.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++){
      const a = list[i], b = list[j];
      if (a.code === b.code) continue;
      if (Math.abs(Date.parse(a.at || a.received) - Date.parse(b.at || b.received)) > 60 * 60000) continue;
      for (const r of [a, b]) if (!(r.id in parent)) { parent[r.id] = r.id; byId[r.id] = r; }
      parent[find(a.id)] = find(b.id);
    }
    const out = new Map();
    for (const id in parent) { const root = find(id); (out.get(root) || out.set(root, []).get(root)).push(byId[id]); }
    // a group never stretches past 60 minutes from its first entry, and always holds two people or more
    const tm = r => Date.parse(r.at || r.received), res = [];
    for (const g of out.values()){
      g.sort((a, b) => tm(a) - tm(b));
      let cur = [];
      const flush = () => { if (new Set(cur.map(r => r.code)).size > 1) res.push(cur); cur = []; };
      for (const r of g){ if (cur.length && tm(r) - tm(cur[0]) > 60 * 60000) flush(); cur.push(r); }
      flush();
    }
    return res;
  }
  window.TEAM_DATA = () => S.data && JSON.parse(JSON.stringify(S.data));
  async function loadResults(){
    const j = await api("GET", "/data?" + q()); if (!j.ok) return failed(j);
    S.data = j; paintResults();
  }
  function paintResults(){
    const j = S.data, kept = j.records.filter(r => !r.excluded);
    const secs = [...new Set(kept.map(r => r.sector))].sort(), sps = [...new Set(kept.map(r => r.sp))];
    const cell = {}; for (const r of kept){ const k = r.sp + "|" + r.sector; cell[k] = (cell[k] || 0) + r.count; }
    const tot = sp => secs.reduce((a, s) => a + (cell[sp + "|" + s] || 0), 0);
    sps.sort((a, b) => tot(b) - tot(a));
    const dbl = doubles(j.records), nEx = j.records.filter(r => r.excluded).length, cmp = compare(kept);
    const recRow = r => `<label class="tm-dbl-r"><input type="checkbox" data-keep="${esc(r.id)}"${r.excluded ? "" : " checked"}><span><b class="mono">${esc(r.code)}</b> <b class="num">${fmt(r.count)}</b> <small>${srcName(r.source)}, ${when(r.at || r.received)}</small></span>${r.photo_id ? `<button class="btn text sm" data-ses="${esc(r.photo_id)}">${t("tmSee")}</button>` : ""}</label>`;
    body(`${j.truncated ? `<p class="tm-err tm-pad">${t("tmTruncated")}</p>` : ""}${kept.length ? `<div class="tm-table"><table><tr><th>${t("tmSpecies")}</th>${secs.map(s => `<th class="r">${esc(secName(s))}</th>`).join("")}<th class="r">${t("tmTotal")}</th></tr>
        ${sps.map(sp => `<tr><td><b>${esc(spLabel(sp))}</b><br><small class="mono">${esc(sp)}</small></td>${secs.map(s => `<td class="r num">${cell[sp + "|" + s] ? fmt(cell[sp + "|" + s]) : ""}</td>`).join("")}<td class="r num"><b>${fmt(tot(sp))}</b></td></tr>`).join("")}</table></div>` : `<p class="note tm-pad">${t("tmNothing")}</p>`}
      ${nEx ? `<p class="note tm-pad">${t("tmExcluded", { n:nEx })}</p>` : ""}
      <div class="sec">${t("tmDoubles")}</div><p class="note">${t("tmDoublesD")}</p>
      ${dbl.length ? dbl.map(g => `<div class="card tm-dbl"><b>${esc(spLabel(g[0].sp))}, ${esc(secName(g[0].sector))}, ${esc(dmy(g[0].day))}</b>${g.map(recRow).join("")}</div>`).join("") : `<p class="note tm-pad">${t("tmNoDoubles")}</p>`}
      ${cmpHtml(cmp)}
      <div class="sec">${t("files")}</div>
      <div class="list">
        <button class="dl" id="xSecSheet"><span class="t"><b>${t("tmSheetSector")}</b><span>${t("tmSheetSectorD")}</span></span><span class="x">XLSX</span></button>
        <button class="dl" id="xParkSheet"><span class="t"><b>${t("tmSheetPark")}</b><span>${t("tmSheetParkD")}</span></span><span class="x">XLSX</span></button>
        <button class="dl" id="xCheck"><span class="t"><b>${t("tmCheckCsv")}</b><span>${t("tmCheckCsvD")}</span></span><span class="x">CSV</span></button>
        <button class="dl" id="xCmp"><span class="t"><b>${t("tmCmpCsv")}</b><span>${t("tmCmpCsvD")}</span></span><span class="x">CSV</span></button>
        <button class="dl" id="xMatrix"><span class="t"><b>${t("tmMatrix")}</b><span>${t("tmMatrixD")}</span></span><span class="x">CSV</span></button>
      </div>`);
    // the decision is stored on the server, so every manager sees the same totals and the same sheets
    $("#tmBody").querySelectorAll("[data-keep]").forEach(c => c.onchange = async () => {
      const r = j.records.find(x => x.id === c.dataset.keep); c.disabled = true;
      const res = await api("POST", "/records/exclude", { id:r.id, excluded:!c.checked });
      if (res.ok) r.excluded = !c.checked; else toast(errText(res));
      paintResults();
    });
    bindSessions();
    const stem = `${S.from}${S.to !== S.from ? "_" + S.to : ""}${S.sector ? "_" + S.sector : ""}`;
    $("#xSecSheet").onclick = async () => deliver(await buildXlsx(appRecords(kept, "sector")), `IWC_Djoudj_secteurs_${stem}.xlsx`);
    $("#xParkSheet").onclick = async () => deliver(await buildXlsx(appRecords(kept, "park")), `IWC_Djoudj_parc_${stem}.xlsx`);
    $("#xCheck").onclick = () => deliver(csvBlob(checkRows(dbl)), `verifier_${stem}.csv`);
    $("#xCmp").onclick = () => deliver(csvBlob([["sector", "species_code", "species", "photos", "notebook", "tool", "gap_pct", "in_agreement"], ...cmp.rows.map(r => [secName(r.sector), r.sp, spLabel(r.sp), r.n, r.carnet, r.tool, r.gap == null ? "" : r.gap.toFixed(1), r.ok ? "yes" : "no"])]), `carnet_outil_${stem}.csv`);
    $("#xMatrix").onclick = () => deliver(csvBlob([[t("tmSpecies"), "code", ...secs.map(secName), t("tmTotal")], ...sps.map(sp => [spLabel(sp), sp, ...secs.map(s => cell[sp + "|" + s] || 0), tot(sp)])]), `especes_par_secteur_${stem}.csv`);
  }
  /* notebook against tool: only photo records whose notebook count was entered; thresholds as in the field manual */
  function compare(recs){
    const g = {};
    for (const r of recs){
      if (r.eye == null || r.source === "tally") continue;
      const k = r.sector + "|" + r.sp, x = g[k] || (g[k] = { sector:r.sector, sp:r.sp, n:0, carnet:0, tool:0, block:false });
      x.n++; x.carnet += r.eye; x.tool += r.count; if (r.source === "block") x.block = true;
    }
    const rows = Object.values(g).map(x => {
      const gap = x.carnet ? (x.tool - x.carnet) / x.carnet * 100 : null;
      const ok = x.carnet < 50 ? Math.abs(x.tool - x.carnet) <= 5 : Math.abs(gap) <= (x.block ? 15 : 10);
      return { ...x, gap, ok };
    }).sort((a, b) => (a.ok - b.ok) || b.carnet - a.carnet);
    const big = rows.filter(r => r.carnet >= 50);
    return { rows, ok:rows.filter(r => r.ok).length, big:big.length, bigOk:big.filter(r => r.ok).length };
  }
  function cmpHtml(c){
    const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
    const head = `<div class="sec">${t("tmCmpH")}</div><p class="note">${t("tmCmpD")}</p>`;
    if (!c.rows.length) return `<div class="tm-cmp">${head}<p class="note tm-pad">${t("tmCmpNone")}</p></div>`;
    const gapTxt = r => r.gap == null ? "" : `${r.gap > 0 ? "+" : ""}${r.gap.toFixed(0)} %`.replace(".", LANG === "en" ? "." : ",");
    return `<div class="tm-cmp">` + head + `<div class="card tm-cmpsum"><div class="tm-cmpbar"><i style="width:${pct(c.ok, c.rows.length)}%"></i></div><b>${t("tmCmpSum", { a:c.ok, b:c.rows.length })}</b>${c.big ? `<span>${t("tmCmpBig", { a:c.bigOk, b:c.big, p:pct(c.bigOk, c.big) })}</span>` : ""}</div>
      <div class="tm-table"><table><tr><th>${t("tmSpecies")}</th><th>${t("tmSector")}</th><th class="r">${t("tmCmpCarnet")}</th><th class="r">${t("tmCmpTool")}</th><th class="r">${t("tmCmpGap")}</th><th></th></tr>
      ${c.rows.map(r => `<tr><td><b>${esc(spLabel(r.sp))}</b><br><small>${t(r.n === 1 ? "tmCmpPhoto1" : "tmCmpPhotos", { n:fmt(r.n) })}</small></td><td>${esc(secName(r.sector))}</td><td class="r num">${fmt(r.carnet)}</td><td class="r num">${fmt(r.tool)}</td><td class="r num">${gapTxt(r)}</td><td><span class="tm-tag ${r.ok ? "ok" : "look"}">${t(r.ok ? "tmCmpOk" : "tmCmpLook")}</span></td></tr>`).join("")}</table></div></div>`;
  }
  /* server rows -> the app's record shape, so the existing IWC writer fills the official template */
  function appRecords(recs, mode){
    const common = k => { const c = {}; for (const r of recs){ const v = (r.visit || {})[k] || ""; c[v] = (c[v] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ""; };
    const parkSite = common("site") || "Djoudj", parkCode = common("code");
    return recs.map(r => {
      const v = Object.assign(DEF_VISIT(), r.visit || {}); v.date = r.day;
      // a sector with no IWC site code yet is listed on the Sites sheet as a new site, so it can be registered
      if (mode === "sector"){ const s = SECTORS.find(x => x.id === r.sector); v.site = `${parkSite} - ${s ? s.name : r.sector || t("tmNoSector")}`; v.code = (s && s.site_code) || ""; v.isNew = !(s && s.site_code); }
      else { v.site = parkSite; v.code = parkCode; v.isNew = recs.some(x => (x.visit || {}).isNew && (x.visit || {}).site === parkSite); }
      return { sp:r.sp, count:r.count, quality:r.quality, v };
    });
  }
  function checkRows(dbl){
    const rows = [["group", "species_code", "species", "sector", "day", "code", "time", "count", "source", "photo_id", "decision"]];
    dbl.forEach((g, i) => g.forEach(r => rows.push([i + 1, r.sp, spLabel(r.sp), secName(r.sector), r.day, r.code, r.at || r.received, r.count, r.source, r.photo_id || "", r.excluded ? "exclu" : "compté"])));
    return rows;
  }
  const csvCell = v => { const s = String(v ?? ""); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csvBlob = rows => new Blob(["\ufeff" + rows.map(r => r.map(csvCell).join(",")).join("\n")], { type:"text/csv" });

  /* one session's photo with its dots, coloured by species */
  async function viewSession(id){
    $("#viewH").textContent = t("tmSessions"); $("#viewBody").innerHTML = `<p class="note">${t("tmLoading")}</p>`; openSheet("#viewSheet");
    const d = await api("GET", "/dots?id=" + encodeURIComponent(id)); if (!d.ok){ $("#viewBody").innerHTML = `<p class="tm-err">${esc(errText(d))}</p>`; return; }
    let imgUrl = null, gone = false;
    try { const r = await fetch(base() + "/img?id=" + encodeURIComponent(id), { headers:{ "X-Token":AUTH.token } }); if (r.ok) imgUrl = URL.createObjectURL(await r.blob()); else gone = r.status === 410; } catch(e){}
    const col = c => (d.colors && d.colors[c]) || PAL[Math.max(0, d.species.indexOf(c)) % PAL.length];
    $("#viewH").textContent = `${d.code}, ${secName(d.sector)}, ${dmy(d.day)}`;
    $("#viewBody").innerHTML = `<div class="tm-legend">${d.species.map(c => `<span><i class="tm-sw" style="background:${col(c)}"></i>${esc(spLabel(c))} <b class="num">${fmt(d.counts[c] || 0)}</b></span>`).join("")}</div>
      ${gone ? `<p class="note">${t("tmPhotoGone")}</p>` : ""}<canvas id="viewCv" class="tm-view"></canvas>`;
    const cv = $("#viewCv"), x = cv.getContext("2d"), W = d.w || 1000, H = d.h || 800;
    const draw = img => { cv.width = W; cv.height = H; if (img) x.drawImage(img, 0, 0, W, H); else { x.fillStyle = "#e2e9eb"; x.fillRect(0, 0, W, H); }
      const r = Math.max(3, Math.min(W, H) / 160);
      for (const p of d.dots){ x.beginPath(); x.arc(p[0], p[1], r, 0, 6.2832); x.fillStyle = col(p[2]); x.fill(); x.lineWidth = r / 3; x.strokeStyle = "#fff"; x.stroke(); } };
    if (imgUrl){ const im = new Image(); im.onload = () => { draw(im); URL.revokeObjectURL(imgUrl); }; im.src = imgUrl; } else draw(null);
  }

  /* people */
  async function loadPeople(){
    const j = await api("GET", "/people"); if (!j.ok) return failed(j);
    S.people = j.people;
    const u = me(), canCreate = rank(u.role) >= rank("colonel");
    const roles = u.role === "admin" ? ["ranger", "captain", "colonel", "admin"] : ["ranger", "captain"];
    const st = p => !p.active ? t("tmStOff") : p.locked ? t("tmStLocked") : p.must_change ? t("tmStNew") : t("tmStActive");
    const canReset = p => p.code !== u.code && (u.role === "admin" || (u.role === "colonel" && rank(p.role) < rank("colonel")) || (u.role === "captain" && p.role === "ranger" && p.sector === u.sector));
    const canActive = p => p.code !== u.code && (u.role === "admin" || (u.role === "colonel" && rank(p.role) < rank("colonel")));
    body(`${canCreate ? `<details class="more tm-create"><summary>${t("tmCreate")}</summary>
        <label class="field"><span>${t("tmCode")}</span><input type="text" id="pcCode" autocapitalize="characters" maxlength="12" placeholder="DJ-07"><small>${t("tmErrCode")}</small></label>
        <label class="field"><span>${t("tmName")}</span><input type="text" id="pcName" maxlength="60"></label>
        <label class="field"><span>${t("tmRole")}</span><select id="pcRole">${roles.map(r => `<option value="${r}">${roleName(r)}</option>`).join("")}</select></label>
        <label class="field" id="pcSecF"><span>${t("tmSector")}</span><select id="pcSec">${SECTORS.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></label>
        <p class="tm-err" id="pcErr"></p><button class="btn primary" id="pcGo">${t("tmCreate")}</button></details>` : ""}
      ${canCreate || u.role === "captain" ? `<p class="note tm-ready">${t("tmReady", { n:j.people.length, a:j.people.filter(p => p.active && !p.locked && !p.must_change).length, b:j.people.filter(p => p.active && p.must_change).length, c:j.people.filter(p => p.active && p.locked).length, d:j.people.filter(p => !p.active).length })}</p>` : ""}
      <div class="list tm-people">${j.people.map(p => `<div class="dl tm-p${p.active ? "" : " tm-idle"}"><span class="t"><b><span class="mono">${esc(p.code)}</span>${p.name ? " " + esc(p.name) : ""}</b><span>${esc(roleName(p.role))}${p.sector ? ", " + esc(secName(p.sector)) : ""}, ${st(p)}</span></span>
        <span class="tm-act">${canReset(p) ? `<button class="btn line sm" data-reset="${esc(p.code)}">${t("tmReset")}</button>` : ""}${canActive(p) && ["captain", "ranger"].includes(p.role) ? `<select class="tm-move" data-move="${esc(p.code)}" aria-label="${t("tmMove")}">${SECTORS.map(x => `<option value="${esc(x.id)}"${x.id === p.sector ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : ""}${canActive(p) ? `<button class="btn text sm" data-active=""${esc(p.code)}" data-on="${p.active ? 0 : 1}">${p.active ? t("tmDisable") : t("tmEnable")}</button>` : ""}</span></div>`).join("")}</div>`);
    if (canCreate){
      const secF = () => { $("#pcSecF").style.display = ["captain", "ranger"].includes($("#pcRole").value) ? "" : "none"; };
      $("#pcRole").onchange = secF; secF();
      $("#pcGo").onclick = async () => {
        const role = $("#pcRole").value, j2 = await api("POST", "/people/create", { code:$("#pcCode").value.trim().toUpperCase(), name:$("#pcName").value.trim(), role, sector:["captain", "ranger"].includes(role) ? $("#pcSec").value : "" });
        if (!j2.ok){ $("#pcErr").textContent = errText(j2); return; }
        showTemp(j2.code, j2.temporary_passcode); loadPeople();
      };
    }
    $("#tmBody").querySelectorAll("[data-reset]").forEach(b => b.onclick = async () => { const j2 = await api("POST", "/people/reset", { code:b.dataset.reset }); if (!j2.ok) return toast(errText(j2)); showTemp(j2.code, j2.temporary_passcode); loadPeople(); });
    $("#tmBody").querySelectorAll("[data-move]").forEach(sel => sel.onchange = async () => { const j2 = await api("POST", "/people/move", { code:sel.dataset.move, sector:sel.value }); if (!j2.ok) toast(errText(j2)); else toast(t("tmMoved")); loadPeople(); });
    $("#tmBody").querySelectorAll("[data-active]").forEach(b => b.onclick = async () => { const j2 = await api("POST", "/people/active", { code:b.dataset.active, active:b.dataset.on === "1" }); if (!j2.ok) return toast(errText(j2)); loadPeople(); });
  }
  function showTemp(code, pass){
    $("#passBody").innerHTML = `<div class="tm-temp"><span>${t("tmCodeOf")}</span><b class="mono">${esc(code)}</b><span>${t("tmTempH")}</span><b class="mono tm-digits">${esc(pass.slice(0, 3))} ${esc(pass.slice(3))}</b></div>
      <p>${t("tmTempP")}</p><button class="btn primary" id="passOk">${t("tmNoted")}</button>`;
    openSheet("#passSheet"); $("#passOk").onclick = closeSheets;
  }

  /* sectors (admin) */
  async function loadSectorsTab(){
    const j = await api("GET", "/sectors"); if (!j.ok) return failed(j);
    const all = j.sectors.filter(s => s.active);
    const row = s => `<div class="tm-secrow"><input type="text" class="mono" value="${esc(s.id)}" data-f="id" maxlength="10"><input type="text" value="${esc(s.name)}" data-f="name" maxlength="60"><input type="text" class="mono" value="${esc(s.site_code || "")}" data-f="site_code" maxlength="20" placeholder="${t("tmSiteCode")}"></div>`;
    body(`<p class="note">${t("tmSectorsD")}</p><div class="tm-secrow tm-sechead"><span>ID</span><span>${t("tmName").replace(/ \(.*\)/, "")}</span><span>${t("tmSiteCode")}</span></div><div id="secRows">${all.map(row).join("")}</div>
      <button class="btn text sm" id="secAdd">+ ${t("tmAddSector")}</button><p class="tm-err" id="secErr"></p><button class="btn primary" id="secSave">${t("tmSave")}</button>`);
    $("#secAdd").onclick = () => $("#secRows").insertAdjacentHTML("beforeend", row({ id:"S" + ($("#secRows").children.length + 1), name:"", site_code:"" }));
    $("#secSave").onclick = async () => {
      const list = [...$("#secRows").children].map(r => Object.fromEntries([...r.querySelectorAll("input")].map(i => [i.dataset.f, i.value.trim()]))).filter(s => s.id && s.name);
      const j2 = await api("POST", "/sectors", { sectors:list }); if (!j2.ok){ $("#secErr").textContent = errText(j2); return; }
      SECTORS = j2.sectors.filter(s => s.active); ls("flock.sectors", JSON.stringify(SECTORS)); paintVisitSector(); toast(t("saved")); loadSectorsTab();
    };
  }

  /* log (admin) */
  async function loadLog(){
    const [s, a] = await Promise.all([api("GET", "/storage"), api("GET", "/audit")]);
    if (!s.ok) return failed(s);
    const mb = b => Math.round(b / 1e5) / 10;
    body(`<div class="card"><b>${t("tmStorage")}</b><div class="meter"><i style="width:${Math.min(100, Math.round(100 * s.used_bytes / s.limit_bytes))}%"></i></div>
      <p class="note">${t("tmStorageP", { u:fmt(mb(s.used_bytes)), l:fmt(mb(s.limit_bytes)) })}${s.pruned_photos ? " " + t("tmPruned", { p:fmt(s.pruned_photos) }) : ""}</p></div>
      <div class="sec">${t("tmAudit")}</div><div class="tm-table"><table>${(a.audit || []).map(x => `<tr><td>${when(x.at)}</td><td class="mono">${esc(x.actor)}</td><td>${esc(x.action)}</td><td class="mono">${esc(x.target)}</td><td><small>${esc(x.detail)}</small></td></tr>`).join("")}</table></div>`);
  }

  /* ---------- hooks into the main app ---------- */
  const _renderHome = renderHome; renderHome = function(){ _renderHome(); paintHome(); };
  const _renderSend = renderSend; renderSend = function(){ _renderSend(); paintSend(); paintOthers(); };
  const _renderSettings = renderSettings; renderSettings = function(){ _renderSettings(); paintSettings(); };
  const _openVisit = openVisit; openVisit = function(){ _openVisit(); paintVisitSector(); };
  const _snapshot = snapshotVisit; snapshotVisit = function(){ return Object.assign(_snapshot(), { sector:VISIT.sector || "" }); };
  const _go = go; go = function(name, push){ _go(name, push); if (name === "team" && SCREEN === "team") render(); };
  const _setLang = setLang; setLang = function(l){ _setLang(l); paintAll(); if (SCREEN === "team") render(); };
  paintSettings(); paintVisitSector();
  if (AUTH && !AUTH.user.must_change) loadSectors();
  return { openAuth, render, api, doubles, appRecords, sectors:() => SECTORS };
})();
