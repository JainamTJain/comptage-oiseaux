/* =========================================================
   SECTORS AND LINES OF SIGHT: the park map, each eco guard's line, the captain's line editor, and the checks.
   Loaded after team.js. Geometry lives in GEO (src/geo.js); the park map comes from OpenStreetMap
   (src/assets/djoudj_map.json, inlined at build). Everything here works offline once the lines are on the phone.

   Who does what
   - The colonel or an administrator draws each sector's area on the map.
   - A captain draws his sector's lines of sight (a path followed by boat or on foot, or a fixed post with a fan of
     view) and gives each eco guard one line. The map shows at once where two lines cover the same water (birds
     counted twice) and which water no line covers (birds missed).
   - An eco guard sees his line on the home screen and on the map, with what to count and his distance to the line.
   - Each photo that carries its position (and, better, its compass direction) is checked against its author's line
     on the captain's screen: taken far from the line, or looking into someone else's strip.
   ========================================================= */
const SECT = (() => {
  const MAP = {{DJMAP}};
  const L = {
    fr: {
      mapT:"Carte", mapTD:"Secteurs et lignes de visée", tabMap:"Carte",
      postH:"Mon poste", postNone:"Aucune ligne ne vous est encore donnée. Votre capitaine la choisit sur la carte.", postTry:"Connectez-vous pour voir votre secteur et votre ligne de visée.",
      postPath:"Parcours de {km} km, {side}, jusqu'à {r} m", postFix:"Poste fixe, de {a} à {b}, jusqu'à {r} m", postFix360:"Poste fixe, tout autour, jusqu'à {r} m",
      sideBoth:"des deux côtés", sideL:"côté gauche ({c})", sideR:"côté droit ({c})",
      capSum:"{n} lignes, {a} agents placés sur {b}", capNoLines:"Aucune ligne de visée dans ce secteur. Dessinez-les sur la carte.",
      capOv1:"1 chevauchement entre lignes", capOv:"{n} chevauchements entre lignes",
      dir_N:"nord", dir_NE:"nord-est", dir_E:"est", dir_SE:"sud-est", dir_S:"sud", dir_SW:"sud-ouest", dir_W:"ouest", dir_NW:"nord-ouest",
      whereAmI:"Où suis-je ?", gpsWait:"Recherche de la position…", gpsNo:"Position indisponible. Activez la localisation du téléphone.",
      gpsIn:"Vous êtes dans votre bande, à {d} m de votre ligne.", gpsOut:"Vous êtes hors de votre bande, à {d} m de votre ligne.", gpsFar:"Vous êtes à {d} km du parc.", gpsAcc:"Précision : {a} m.",
      howH:"Comment suivre votre ligne",
      how:["Partez du point vert et avancez jusqu'au carré. Au poste fixe, restez au point et regardez dans l'éventail dessiné.",
        "Comptez les oiseaux posés dans votre bande : jusqu'à {r} m, {side}. Au-delà, ils appartiennent à une autre ligne : ne les comptez pas.",
        "Un groupe qui s'envole et se pose devant vous : comptez-le seulement s'il se pose dans votre bande, et notez le vol au carnet. Un groupe qui passe sans se poser ne se compte pas.",
        "Tous les secteurs comptent à la même heure, pour que les oiseaux qui changent de place ne soient pas comptés deux fois.",
        "Laissez la localisation allumée dans l'appareil photo : chaque photo garde sa position et sa direction, et votre capitaine voit qu'elle vient de votre ligne."],
      baseMap:"Carte", baseSat:"Satellite", satDl:"Garder le satellite pour le terrain (4 Mo, en Wi-Fi)", satNot:"Pas encore gardé sur ce téléphone : sans signal, le fond reste la carte.", satSaved:"Gardé sur ce téléphone le {d} : il marche sans signal.", satProg:"Téléchargement : {d} sur {n}", satBad:"{n} morceaux n'ont pas pu venir. Réessayez en Wi-Fi.", satCredit:"Image : Sentinel-2 cloudless 2016 par EOX (CC BY 4.0), données Copernicus modifiées", legend:"Légende", lgWater:"Eau", lgPark:"Limite du parc", lgSector:"Secteur", lgLine:"Ligne et sa bande", lgMine:"Ma ligne", lgGap:"Eau non couverte", lgOver:"Chevauchement", lgPhoto:"Photo et ce qu'elle voit", lgMe:"Ma position",
      secPick:"Secteur", parkAll:"Tout le parc", linesH:"Lignes de visée du secteur", addLine:"Ajouter une ligne", addPost:"Ajouter un poste fixe", addZone:"Ajouter une zone", kindZone:"Zone", drawHintZone:"Touchez la carte pour tracer le contour de la zone, au moins 3 points, dans l'ordre. La zone se ferme seule.", postZone:"Zone de {ha} ha", zoneNeed:"Une zone a besoin d'au moins 3 points.", myDayH:"Mes oiseaux aujourd'hui", myDayNone:"Aucune photo envoyée aujourd'hui. Vos photos apparaîtront ici et sur la carte.", myDayN:"Photos : {n}. Oiseaux pointés : {b}.", myDayWait:"En attente de validation : {n}.", myDayBack:"Renvoyées pour correction : {n}.", myDayOk:"Validées : {n}.", howZone:["Votre zone est la surface colorée. Comptez tous les oiseaux posés dedans, et aucun dehors.","Photographiez depuis le bord de la zone, en changeant de place pour voir derrière les arbres et les groupes.","Tous les secteurs comptent à la même heure, pour que les oiseaux qui changent de place ne soient pas comptés deux fois."],
      editLine:"Modifier", delLine:"Supprimer", lineName:"Nom de la ligne", lineNamePh:"Par exemple : Marigot du Djoudj, rive nord", lineId:"Code",
      kindPath:"Parcours", kindPost:"Poste fixe", lineSide:"Côté compté", sBoth:"Les deux", sLeft:"Gauche", sRight:"Droite", sideNote:"Gauche et droite dans le sens du parcours, du point vert vers le carré.",
      lineReach:"Distance comptée", fanFrom:"Regarde de", fanTo:"à", fanAll:"Tout autour",
      drawHint:"Touchez la carte pour poser les points du parcours, dans l'ordre. Ou marchez la ligne et touchez « Ajouter ma position » à chaque coude.",
      drawHintPost:"Touchez la carte à l'endroit du poste, ou « Ajouter ma position » sur place.",
      addMe:"Ajouter ma position (sur le terrain)", undoPt:"Retirer le dernier point", drawPop:"Retirer le dernier", donePts:"Terminer", assignTo:"Suivie par", nobody:"Personne",
      saveLines:"Enregistrer les lignes", savedLines:"Lignes enregistrées", unsaved:"Modifications non enregistrées",
      drawBanner:"Touchez la carte pour poser les points. Points : {n}", drawCancel:"Annuler", drawPrecise:"Mode précis", drawPlace:"Poser ici",
      drawPreciseHint:"Déplacez la carte sous le viseur, puis Poser ici.", delPt:"Supprimer ce point", editUndo:"Annuler l'édition", editRedo:"Refaire",
      lineGone:"Ligne supprimée", draftUnsent:"Brouillon non envoyé", draftSend:"Envoyer le brouillon",
      gpsDenied:"La localisation a été refusée. Touchez la carte pour poser les points.", gpsNoDev:"Cet appareil ne donne pas la position. Touchez la carte pour poser les points.",
      gpsBadAcc:"Position trop imprécise ({a} m). Il faut mieux que 50 m, ou touchez la carte.", gpsFarPark:"Vous êtes à {d} km du parc. Touchez la carte pour poser les points depuis le bureau.",
      pasteH:"Coller des coordonnées", pastePh:"Une position par ligne. Exemple : 16.3841, -16.2870", pasteGo:"Ajouter ces points", pasteBad:"Aucune position lue. Écrivez latitude puis longitude, ou l'inverse, une par ligne.",
      importH:"Importer un fichier", importGo:"Choisir un fichier GPX, KML ou GeoJSON", importNone:"Aucune forme lue dans ce fichier.", importPrev:"Formes lues : {n}. Choisissez ce que chacune devient.",
      asLine:"Ligne", asZone:"Zone", asArea:"Zone du secteur", asSkip:"Ignorer", importKeep:"Garder les formes choisies",
      exportH:"Exporter le secteur", exportGj:"Télécharger en GeoJSON", exportKml:"Télécharger en KML",
      splitH:"Partager l'eau du secteur entre…", splitN:"Nombre de personnes", splitBirds:"Équilibrer par oiseaux du dernier comptage", splitGo:"Proposer les zones",
      splitNeed:"Dessinez d'abord la zone du secteur.", splitNeedCap:"La zone du secteur n'est pas encore dessinée. Le colonel la dessine sur la carte.",
      splitKeep:"Garder ces zones", splitRedo:"Proposer à nouveau", splitHa:"{ha} ha d'eau", splitFew:"Pas assez d'eau dans ce secteur pour ce nombre de personnes.",
      needPts:"Une ligne a besoin d'au moins 2 points. Une zone en a besoin d'au moins 3.",
      warnPark:"{a} sort du parc. Vérifiez le tracé. Rien n'est bloqué.", warnCross:"{a} se croise elle-même.", fixHull:"Prendre son contour",
      confH:"Deux personnes ont modifié ce secteur", confMine:"Garder les miennes", confTheirs:"Prendre celles du serveur",
      versH:"Versions", versNone:"Aucune version précédente.", versRestore:"Rétablir", versBy:"{d}, {c}",
      chkEmpty:"Lignes sans personne : {n}", chkMoved:"{c} n'est plus dans ce secteur, ou son compte est fermé. Sa ligne a été retirée.",
      satOffline:"Pas de satellite gardé et pas de signal : le fond reste la carte.",
      assignBtn:"Attribuer",
      areaH:"Zone du secteur", areaDraw:"Dessiner la zone", areaRedo:"Redessiner la zone", areaHint:"Touchez la carte pour poser les coins de la zone, dans l'ordre, puis Terminer.", areaSave:"Enregistrer la zone", areaNone:"Zone pas encore dessinée.", areaSaved:"Zone enregistrée",
      chkH:"Vérification", chkOk:"Aucun chevauchement entre les lignes.", chkOv:"{a} et {b} couvrent la même eau : {ha} ha. Les oiseaux de cette partie seraient comptés deux fois.",
      chkCov:"Eau du secteur couverte : {p} % ({c} ha sur {w} ha).", chkGap:"Eau que personne ne couvre : {ha} ha, en rouge sur la carte.", chkOut:"{a} sort du secteur : {p} % de sa bande.",
      chkNoArea:"Dessinez la zone du secteur pour voir l'eau non couverte.", chkCross:"{a} ({s1}) et {b} ({s2}) se chevauchent à la limite des secteurs : {ha} ha. Accordez-vous sur qui compte cette partie.",
      chkFree:"Agents sans ligne : {n}", chkFast:"Calcul de la couverture…",
      photosH:"Photos du jour", photosShow:"Afficher les photos du jour", photosNone:"Aucune photo avec position ce jour-là.", photosN:"Photos avec position : {n} sur {m}",
      geoOff:"À {d} m de sa ligne", geoInto:"Regarde la ligne {l}", geoNoGps:"Pas de position dans la photo", geoNoDir:"Pas de direction", geoOk:"Prise depuis sa ligne",
      geoSame:"Mêmes lieux d'après les photos ({p} %)", geoDiff:"Lieux différents d'après les photos : sans doute pas un doublon", geoCross:"Autre secteur, mêmes lieux d'après les photos",
      mapHelp:[["Qu'est-ce qu'une ligne de visée ?","Ce qu'un agent ou un écogarde couvre : un parcours suivi en bateau ou à pied, avec la distance comptée d'un côté ou des deux, ou un poste fixe (un mirador) avec l'éventail qu'il regarde. La bande colorée est l'eau qu'il compte."],
        ["Pourquoi éviter les chevauchements ?","Deux personnes qui couvrent la même eau comptent les mêmes oiseaux deux fois. La carte mesure chaque chevauchement en hectares : réduisez la distance comptée ou déplacez la ligne jusqu'à ce qu'il disparaisse, ou décidez qui compte cette partie."],
        ["Et l'eau non couverte ?","La carte hachure en rouge l'eau du secteur qu'aucune bande ne touche. Ce sont des oiseaux qui manqueront au total. L'eau vient d'OpenStreetMap ; les plans d'eau changent avec les saisons, fiez-vous aussi au terrain."],
        ["Comment la photo est-elle vérifiée ?","Si l'appareil photo enregistre la position (et mieux, la direction), l'outil mesure la distance entre la photo et la ligne de son auteur, et regarde si la photo vise la bande d'un autre. Le capitaine voit ces repères dans À valider. Rien n'est bloqué : ce sont des indices."],
        ["Les cartes officielles du DPN ?","Quand le DPN partage les cartes des secteurs et des lignes, redessinez-les ici, ou envoyez-les à l'administrateur. Le fond de carte vient d'OpenStreetMap, sous licence ODbL."],
        ["Comment dessiner une ligne depuis le bureau ?","Touchez Ajouter une ligne, puis la carte. Le bandeau sur la carte compte les points. Mode précis : déplacez la carte sous le viseur et touchez Poser ici. Ajouter ma position sert seulement sur le terrain."],
        ["Comment corriger un tracé ?","Glissez un point pour le déplacer. Touchez un point puis Supprimer ce point. Le petit carré au milieu d'un côté ajoute un point. Annuler l'édition revient en arrière."],
        ["Peut-on coller ou importer un tracé ?","Oui : collez des coordonnées, ou importez un fichier GPX, KML ou GeoJSON. Vous choisissez ensuite ce qui devient une ligne, une zone ou la zone du secteur. L'export GeoJSON et KML marche aussi."],
        ["Que fait Partager l'eau du secteur ?","L'outil découpe l'eau du secteur en zones qui ne se chevauchent pas, une par personne. Vous pouvez déplacer les coins, puis garder ces zones et les attribuer."]]
    },
    en: {
      mapT:"Map", mapTD:"Sectors and lines of sight", tabMap:"Map",
      postH:"My post", postNone:"No line has been given to you yet. Your captain chooses it on the map.", postTry:"Sign in to see your sector and your line of sight.",
      postPath:"Path of {km} km, {side}, up to {r} m", postFix:"Fixed post, from {a} to {b}, up to {r} m", postFix360:"Fixed post, all around, up to {r} m",
      sideBoth:"both sides", sideL:"left side ({c})", sideR:"right side ({c})",
      capSum:"{n} lines, {a} rangers placed of {b}", capNoLines:"No line of sight in this sector yet. Draw them on the map.",
      capOv1:"1 overlap between lines", capOv:"{n} overlaps between lines",
      dir_N:"north", dir_NE:"north-east", dir_E:"east", dir_SE:"south-east", dir_S:"south", dir_SW:"south-west", dir_W:"west", dir_NW:"north-west",
      whereAmI:"Where am I?", gpsWait:"Finding your position…", gpsNo:"Position unavailable. Turn on the phone's location.",
      gpsIn:"You are inside your strip, {d} m from your line.", gpsOut:"You are outside your strip, {d} m from your line.", gpsFar:"You are {d} km from the park.", gpsAcc:"Accuracy: {a} m.",
      howH:"How to follow your line",
      how:["Start at the green point and move to the square. At a fixed post, stay at the point and look into the fan drawn.",
        "Count the birds resting in your strip: up to {r} m, {side}. Beyond it they belong to another line: do not count them.",
        "A flock that takes off and lands in front of you: count it only if it lands in your strip, and note the flight in the notebook. A flock passing without landing is not counted.",
        "All sectors count at the same time, so birds moving between places are not counted twice.",
        "Keep location on in the camera: each photo keeps its position and direction, and your captain sees it came from your line."],
      baseMap:"Map", baseSat:"Satellite", satDl:"Keep the satellite for the field (4 MB, on Wi-Fi)", satNot:"Not kept on this phone yet: with no signal, the background stays the map.", satSaved:"Kept on this phone on {d}: it works with no signal.", satProg:"Downloading: {d} of {n}", satBad:"{n} pieces could not come. Try again on Wi-Fi.", satCredit:"Imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0), contains modified Copernicus Sentinel data", legend:"Legend", lgWater:"Water", lgPark:"Park boundary", lgSector:"Sector", lgLine:"Line and its strip", lgMine:"My line", lgGap:"Water not covered", lgOver:"Overlap", lgPhoto:"Photo and what it sees", lgMe:"My position",
      secPick:"Sector", parkAll:"Whole park", linesH:"Lines of sight of the sector", addLine:"Add a line", addPost:"Add a fixed post", addZone:"Add a zone", kindZone:"Zone", drawHintZone:"Tap the map to draw the zone's outline, at least 3 points, in order. The zone closes by itself.", postZone:"Zone of {ha} ha", zoneNeed:"A zone needs at least 3 points.", myDayH:"My birds today", myDayNone:"No photo sent today. Your photos will appear here and on the map.", myDayN:"Photos: {n}. Birds dotted: {b}.", myDayWait:"Waiting for validation: {n}.", myDayBack:"Returned for correction: {n}.", myDayOk:"Validated: {n}.", howZone:["Your zone is the coloured area. Count every bird resting inside it, and none outside.","Photograph from the edge of the zone, moving to see behind trees and groups.","All sectors count at the same hour, so birds that move are not counted twice."],
      editLine:"Edit", delLine:"Delete", lineName:"Line name", lineNamePh:"For example: Djoudj channel, north bank", lineId:"Code",
      kindPath:"Path", kindPost:"Fixed post", lineSide:"Side counted", sBoth:"Both", sLeft:"Left", sRight:"Right", sideNote:"Left and right in the direction of travel, from the green point to the square.",
      lineReach:"Distance counted", fanFrom:"Looks from", fanTo:"to", fanAll:"All around",
      drawHint:"Tap the map to place the path's points, in order. Or walk the line and tap \"Add my position\" at each bend.",
      drawHintPost:"Tap the map where the post is, or \"Add my position\" on the spot.",
      addMe:"Add my position (in the field)", undoPt:"Remove the last point", drawPop:"Remove the last", donePts:"Done", assignTo:"Followed by", nobody:"Nobody",
      saveLines:"Save the lines", savedLines:"Lines saved", unsaved:"Unsaved changes",
      drawBanner:"Tap the map to place the points. Points: {n}", drawCancel:"Cancel", drawPrecise:"Precise mode", drawPlace:"Place here",
      drawPreciseHint:"Move the map under the crosshair, then Place here.", delPt:"Delete this point", editUndo:"Undo the edit", editRedo:"Redo",
      lineGone:"Line deleted", draftUnsent:"Draft not sent", draftSend:"Send the draft",
      gpsDenied:"Location was refused. Tap the map to place the points.", gpsNoDev:"This device does not give a position. Tap the map to place the points.",
      gpsBadAcc:"Position too imprecise ({a} m). It needs to be better than 50 m, or tap the map.", gpsFarPark:"You are {d} km from the park. Tap the map to place the points from the office.",
      pasteH:"Paste coordinates", pastePh:"One position per line. Example: 16.3841, -16.2870", pasteGo:"Add these points", pasteBad:"No position read. Write latitude then longitude, or the reverse, one per line.",
      importH:"Import a file", importGo:"Choose a GPX, KML or GeoJSON file", importNone:"No shape read in this file.", importPrev:"Shapes read: {n}. Choose what each one becomes.",
      asLine:"Line", asZone:"Zone", asArea:"Sector area", asSkip:"Skip", importKeep:"Keep the chosen shapes",
      exportH:"Export the sector", exportGj:"Download as GeoJSON", exportKml:"Download as KML",
      splitH:"Share the sector's water between…", splitN:"Number of people", splitBirds:"Balance by birds of the last count", splitGo:"Propose the zones",
      splitNeed:"Draw the sector's area first.", splitNeedCap:"The sector's area is not drawn yet. The colonel draws it on the map.",
      splitKeep:"Keep these zones", splitRedo:"Propose again", splitHa:"{ha} ha of water", splitFew:"Not enough water in this sector for that number of people.",
      needPts:"A line needs at least 2 points. A zone needs at least 3.",
      warnPark:"{a} leaves the park. Check the drawing. Nothing is blocked.", warnCross:"{a} crosses itself.", fixHull:"Take its outline",
      confH:"Two people edited this sector", confMine:"Keep mine", confTheirs:"Take the server's",
      versH:"Versions", versNone:"No previous version.", versRestore:"Restore", versBy:"{d}, {c}",
      chkEmpty:"Lines with nobody: {n}", chkMoved:"{c} is no longer in this sector, or the account is closed. Their line was cleared.",
      satOffline:"Satellite not kept and no signal: the background stays the map.",
      assignBtn:"Assign",
      areaH:"Sector area", areaDraw:"Draw the area", areaRedo:"Redraw the area", areaHint:"Tap the map to place the area's corners, in order, then Done.", areaSave:"Save the area", areaNone:"Area not drawn yet.", areaSaved:"Area saved",
      chkH:"Check", chkOk:"No overlap between the lines.", chkOv:"{a} and {b} cover the same water: {ha} ha. Birds there would be counted twice.",
      chkCov:"Sector water covered: {p} % ({c} ha of {w} ha).", chkGap:"Water nobody covers: {ha} ha, in red on the map.", chkOut:"{a} leaves the sector: {p} % of its strip.",
      chkNoArea:"Draw the sector's area to see the water left uncovered.", chkCross:"{a} ({s1}) and {b} ({s2}) overlap at the sector boundary: {ha} ha. Agree on who counts that part.",
      chkFree:"Rangers without a line: {n}", chkFast:"Working out the coverage…",
      photosH:"Photos of the day", photosShow:"Show the photos of the day", photosNone:"No photo with a position that day.", photosN:"Photos with a position: {n} of {m}",
      geoOff:"{d} m from their line", geoInto:"Looks into line {l}", geoNoGps:"No position in the photo", geoNoDir:"No direction", geoOk:"Taken from their line",
      geoSame:"Same place according to the photos ({p} %)", geoDiff:"Different places according to the photos: probably not a double count", geoCross:"Other sector, same place according to the photos",
      mapHelp:[["What is a line of sight?","What one ranger or eco guard covers: a path followed by boat or on foot, with the distance counted on one side or both, or a fixed post (a mirador) with the fan it looks into. The coloured strip is the water they count."],
        ["Why avoid overlaps?","Two people covering the same water count the same birds twice. The map measures each overlap in hectares: shorten the distance counted or move the line until it goes, or decide who counts that part."],
        ["And water not covered?","The map hatches in red the sector's water that no strip reaches. Those birds will be missing from the total. The water comes from OpenStreetMap; water bodies change with the seasons, so trust the field too."],
        ["How is a photo checked?","If the camera records the position (and better, the direction), the tool measures the distance from the photo to its author's line, and whether it looks into someone else's strip. The captain sees these hints under To validate. Nothing is blocked: they are hints."],
        ["The DPN's official maps?","When the DPN shares the maps of sectors and lines, redraw them here, or send them to the administrator. The base map comes from OpenStreetMap, under the ODbL licence."],
        ["How do I draw a line from the office?","Tap Add a line, then the map. The banner on the map counts the points. Precise mode: move the map under the crosshair and tap Place here. Add my position is only for the field."],
        ["How do I correct a drawing?","Drag a point to move it. Tap a point then Delete this point. The small square in the middle of a side adds a point. Undo the edit goes back."],
        ["Can I paste or import a drawing?","Yes: paste coordinates, or import a GPX, KML or GeoJSON file. You then choose what becomes a line, a zone or the sector area. GeoJSON and KML export work too."],
        ["What does Share the sector's water do?","The tool splits the sector's water into zones that do not overlap, one per person. You can move the corners, then keep these zones and assign them."]]
    }
  };
  for (const k of ["fr", "en"]){ const { mapHelp, ...w } = L[k]; Object.assign(T[k], w); T[k].help = Object.assign({}, T[k].help, { map:mapHelp }); }

  const COLORS = ["#0f7c8a", "#c4511a", "#6b3fc9", "#2a7a2e", "#a86a00", "#b3246a", "#2457c5", "#5b6b00", "#7a4b2a", "#0a5e4f"];
  const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const compass = b => t("dir_" + DIRS[Math.round(((b % 360) + 360) % 360 / 45) % 8]);
  let LINES = JSON.parse(ls("flock.lines") || "[]"), ASSIGN = JSON.parse(ls("flock.assign") || "{}"), VERS = JSON.parse(ls("flock.linesVer") || "{}");
  const me = () => window.__chainMe || (AUTH && AUTH.user && !AUTH.user.must_change ? AUTH.user : null);
  const sectors = () => TEAM.sectors();
  const secOf = id => sectors().find(s => s.id === id);
  const areaOf = id => { const s = secOf(id); return s && s.geo && s.geo.area || null; };
  const lineById = id => LINES.find(l => l.id === id);
  const myLine = () => { const u = me(); return u ? lineById(ASSIGN[u.code] || u.line) : null; };
  // a line's colour follows its place in its sector's list (the one being edited, when it is)
  const colorOf = l => { const list = typeof M !== "undefined" && M.edit && M.edit.sector === l.sector ? M.edit.lines : LINES.filter(x => x.sector === l.sector); return COLORS[Math.max(0, list.findIndex(x => x.id === l.id)) % COLORS.length]; };
  const km = m => (m / 1000).toFixed(1).replace(".", FRISH() ? "," : ".");
  function sideWords(l){
    if (!l.side || l.side === "both") return t("sideBoth");
    const b = GEO.bearing(l.path[0], l.path[l.path.length - 1]);
    return l.side === "left" ? t("sideL", { c:compass(b - 90) }) : t("sideR", { c:compass(b + 90) });
  }
  function describe(l){
    if (l.side === "area") return t("postZone", { ha:fmt(Math.round(GEO.ha(GEO.stripCells(l, 50).size, 50))) });
    if (l.path.length === 1 || l.fan){
      if (!l.fan || ((l.fan[1] - l.fan[0] + 360) % 360) === 0) return t("postFix360", { r:fmt(l.reach) });
      return t("postFix", { a:compass(l.fan[0]), b:compass(l.fan[1]), r:fmt(l.reach) });
    }
    return t("postPath", { km:km(GEO.pathLength(l.path)), side:sideWords(l), r:fmt(l.reach) });
  }

  async function load(){
    const u = me(); if (!u) return;
    const j = await TEAM.api("GET", "/lines");
    if (!j.ok) return;
    LINES = j.lines; ASSIGN = j.assign || {};
    VERS = j.versions || {};
    if (!window.__tourDemo){ ls("flock.lines", JSON.stringify(LINES)); ls("flock.assign", JSON.stringify(ASSIGN)); ls("flock.linesVer", JSON.stringify(VERS)); }
    paintPost(); if (SCREEN === "map"){ if (M.edit && !M.dirty && !readDraft(M.sector)) startEdit(); render(); }
    loadPeople();
  }

  /* ---------- the map view: SVG in metres (GEO.xy), north up; drag to pan, wheel or pinch to zoom, tap to place ---------- */

  /* satellite background: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0, contains modified Copernicus Sentinel data).
     Free tiles, fetched by the phone only when the person turns the layer on or downloads it for offline use;
     the service worker keeps them (cache "sat-1"), so the layer works in the field with no signal. */
  const SAT = (() => {
    const BOX = [-16.40, 16.26, -16.02, 16.56], URL_ = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
    const tx = (lon, z) => (lon + 180) / 360 * 2 ** z, ty = (lat, z) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z;
    const lon = (x, z) => x / 2 ** z * 360 - 180, lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
    const range = (z, box) => ({ x0:Math.floor(tx(box[0], z)), x1:Math.floor(tx(box[2], z)), y0:Math.floor(ty(box[3], z)), y1:Math.floor(ty(box[1], z)) });
    const on = () => { try { return localStorage.getItem("flock.sat") === "1"; } catch(e){ return false; } };
    const set = v => { try { localStorage.setItem("flock.sat", v ? "1" : "0"); } catch(e){} };
    function tiles(vb, mpp){
      const z = mpp < 7 ? 15 : mpp < 16 ? 14 : mpp < 35 ? 13 : 12;
      const a = GEO.ll([vb[0], -vb[1]]), b = GEO.ll([vb[0] + vb[2], -(vb[1] + vb[3])]);
      const box = [Math.max(BOX[0], Math.min(a[0], b[0])), Math.max(BOX[1], Math.min(a[1], b[1])), Math.min(BOX[2], Math.max(a[0], b[0])), Math.min(BOX[3], Math.max(a[1], b[1]))];
      if (box[0] >= box[2] || box[1] >= box[3]) return [];
      const r = range(z, box), out = [];
      if ((r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1) > 120) return [];
      for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) out.push({ url:URL_(z, x, y), w:lon(x, z), e:lon(x + 1, z), n:lat(y, z), s:lat(y + 1, z) });
      return out;
    }
    /* download the park for offline use: zoom 12 to 14 (about 200 tiles, 4 MB), then 15 around the lakes on request */
    async function download(progress, zMax = 14){
      const list = [];
      for (let z = 12; z <= zMax; z++){ const r = range(z, BOX); for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) list.push(URL_(z, x, y)); }
      let done = 0, bad = 0;
      const next = async () => { while (list.length){ const u = list.shift(); try { await fetch(u, { mode:"no-cors" }); } catch(e){ bad++; } done++; progress && progress(done, done + list.length, bad); } };
      await Promise.all([next(), next(), next(), next()]);
      try { localStorage.setItem("flock.satAt", new Date().toISOString()); } catch(e){}
      return { done, bad };
    }
    const savedAt = () => { try { return localStorage.getItem("flock.satAt") || ""; } catch(e){ return ""; } };
    const live = () => on() && !(!savedAt() && navigator.onLine === false);
    return { on, set, tiles, download, savedAt, live, count:z => { const r = range(z, BOX); return (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1); } };
  })();
  function MapView(el, opt = {}){
    const V = { el, vb:null, layers:{}, onTap:opt.onTap || null, onVtx:opt.onVtx || null, onDrag:opt.onDrag || null, onMid:opt.onMid || null, interactive:opt.interactive !== false, uid:"h" + Math.random().toString(36).slice(2, 8), crosshair:false };
    el.classList.add("mapv"); el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg>${V.interactive ? `<div class="mapz"><button type="button" data-z="1" aria-label="+">+</button><button type="button" data-z="-1" aria-label="-">−</button></div>` : ""}`;
    const svg = el.querySelector("svg");
    const P = p => { const q = GEO.xy(p); return [q[0], -q[1]]; };
    const mpp = () => V.vb ? V.vb[2] / Math.max(1, el.clientWidth) : 10;
    const ring = (pts, close) => pts.map((p, i) => { const q = P(p); return (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("") + (close ? "Z" : "");
    V.fit = (box, pad = 0.08) => {
      V.lastFit = [box, pad]; V.userMoved = false;
      const a = P([box[0], box[3]]), b = P([box[2], box[1]]); let w = b[0] - a[0], h = b[1] - a[1];
      const W = Math.max(1, el.clientWidth), H = Math.max(1, el.clientHeight || W * 0.75), k = W / H;
      w = Math.max(w, 300); h = Math.max(h, 300);
      if (w / h > k) h = w / k; else w = h * k;
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; w *= 1 + 2 * pad; h *= 1 + 2 * pad;
      V.vb = [cx - w / 2, cy - h / 2, w, h]; V.draw();
    };
    V.set = (layers) => { V.layers = layers; V.draw(); };
    let lastW = 0, lastH = 0;
    if (window.ResizeObserver) new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h || (w === lastW && h === lastH)) return; lastW = w; lastH = h; if (V.lastFit && !V.userMoved) V.fit(...V.lastFit); else V.draw(); }).observe(el);
    V.draw = () => {
      if (!V.vb) return;
      const m = mpp(), Ls = V.layers, out = [];
      svg.setAttribute("viewBox", V.vb.map(v => v.toFixed(1)).join(" "));
      out.push(`<defs><pattern id="${V.uid}" width="${8 * m}" height="${8 * m}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${8 * m}" height="${8 * m}" fill="rgba(217,58,114,.16)"/><line x1="0" y1="0" x2="0" y2="${8 * m}" stroke="#d93a72" stroke-width="${2.2 * m}"/></pattern></defs>`);
      out.push(`<rect x="${V.vb[0] - V.vb[2]}" y="${V.vb[1] - V.vb[3]}" width="${V.vb[2] * 3}" height="${V.vb[3] * 3}" class="m-land"/>`);
      el.classList.toggle("sat", SAT.live());
      if (SAT.live()) for (const tl of SAT.tiles(V.vb, m)){ const a = P([tl.w, tl.n]), b = P([tl.e, tl.s]); out.push(`<image href="${tl.url}" x="${a[0].toFixed(1)}" y="${a[1].toFixed(1)}" width="${(b[0] - a[0]).toFixed(1)}" height="${(b[1] - a[1]).toFixed(1)}" preserveAspectRatio="none"/>`); }
      for (const f of MAP.f){
        if (f.k === "water" || f.k === "wetland") out.push(`<path class="m-${f.k}" d="${f.l.map(r => ring(r, true)).join("")}"/>`);
        else if (f.k !== "park") out.push(`<path class="m-chan m-${f.k}" d="${f.l.map(r => ring(r)).join("")}"/>`);
      }
      const park = MAP.f.find(f => f.k === "park"); if (park) out.push(`<path class="m-park" d="${park.l.map(r => ring(r)).join("")}"/>`);
      for (const s of Ls.sectors || []) if (s.geo && s.geo.area) out.push(`<path class="m-sector${s.on ? " on" : ""}" d="${ring(s.geo.area, true)}"/>`);
      for (const g of Ls.gaps || []){ const c = g.cell / 2; const q = P(g.p); out.push(`<rect class="m-gap" fill="url(#${V.uid})" x="${(q[0] - c).toFixed(1)}" y="${(q[1] - c).toFixed(1)}" width="${g.cell}" height="${g.cell}"/>`); }
      for (const l of Ls.lines || []){
        const col = l.color || "#0f7c8a", dim = l.dim ? " dim" : "", sel = l.sel ? " sel" : "";
        if (l.path.length) out.push(`<path class="m-strip${dim}${sel}" d="${ring(GEO.stripRing(l), true)}" style="fill:${col};stroke:${col}"/>`);
        if (l.path.length > 1) out.push(`<path class="m-line${dim}${sel}" d="${ring(l.path)}" style="stroke:${col}"/>`);
        if (l.path.length){
          const a = P(l.path[0]), z = P(l.path[l.path.length - 1]);
          out.push(`<circle class="m-start" cx="${a[0]}" cy="${a[1]}" r="${(l.sel ? 7 : 5) * m}"/>`);
          if (l.path.length > 1) out.push(`<rect class="m-end" x="${z[0] - 5 * m}" y="${z[1] - 5 * m}" width="${10 * m}" height="${10 * m}" style="fill:${col}"/>`);
          if (l.sel) for (const p of l.path.slice(1, -1)){ const q = P(p); out.push(`<circle class="m-vtx" cx="${q[0]}" cy="${q[1]}" r="${4 * m}" style="stroke:${col}"/>`); }
          if (l.label){ const mid = P(l.path[Math.floor(l.path.length / 2)]); out.push(`<text class="m-lbl" x="${mid[0] + 8 * m}" y="${mid[1] - 8 * m}" style="font-size:${13 * m}px;stroke-width:${3.5 * m}px">${esc(l.label)}</text>`); }
        }
      }
      for (const o of Ls.overlaps || []) out.push(`<path class="m-over" d="${ring(o, true)}"/>`);
      for (const w of Ls.wedges || []){
        out.push(`<path class="m-wedge${w.flag ? " flag" : ""}" d="${ring(GEO.wedgeRing(w.w), true)}" ${w.color ? `style="fill:${w.color};stroke:${w.color}"` : ""}/>`);
        const q = P(w.w.o); out.push(`<circle class="m-cam${w.flag ? " flag" : ""}" cx="${q[0]}" cy="${q[1]}" r="${5 * m}"${w.id ? ` data-ses="${esc(w.id)}"` : ""}/>`);
      }
      if (Ls.draft && Ls.draft.length){ out.push(`<path class="m-draft" d="${ring(Ls.draft, Ls.draftClosed)}"/>`); for (const p of Ls.draft){ const q = P(p); out.push(`<circle class="m-dpt" cx="${q[0]}" cy="${q[1]}" r="${5 * m}"/>`); } }
      for (const z of Ls.split || []){ const col = z.color || "#0f7c8a"; if (z.ring && z.ring.length) out.push(`<path class="m-strip sel" d="${ring(z.ring, true)}" style="fill:${col};stroke:${col}"/>`); }
      if (Ls.edit && Ls.edit.path && Ls.edit.path.length){
        const path = Ls.edit.path, n = path.length, closed = !!Ls.edit.closed;
        for (let i = 0; i < n; i++){ const q = P(path[i]); out.push(`<circle class="m-hnd${Ls.edit.selVtx === i ? " on" : ""}" cx="${q[0]}" cy="${q[1]}" r="${8 * m}" data-vtx="${i}"/>`); }
        const last = closed ? n : n - 1;
        for (let i = 0; i < last && n >= 2; i++){ const a = path[i], b = path[(i + 1) % n], q = P([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); out.push(`<rect class="m-mid" x="${q[0] - 5 * m}" y="${q[1] - 5 * m}" width="${10 * m}" height="${10 * m}" data-mid="${i}"/>`); }
      }
      for (const p of Ls.points || []){ const q = P(p.p); out.push(`<circle class="m-poi" cx="${q[0]}" cy="${q[1]}" r="${3.5 * m}"/><text class="m-poit" x="${q[0] + 6 * m}" y="${q[1] + 4 * m}" style="font-size:${11 * m}px;stroke-width:${3 * m}px">${esc(p.n)}</text>`); }
      if (Ls.me){ const q = P(Ls.me.p); out.push(`<circle class="m-acc" cx="${q[0]}" cy="${q[1]}" r="${Math.max(Ls.me.acc || 0, 4 * m)}"/><circle class="m-me" cx="${q[0]}" cy="${q[1]}" r="${7 * m}"/>`); }
      svg.innerHTML = out.join("");
    };
    if (V.interactive){
      const pts = new Map(); let start = null, moved = false, pinch = null, drag = null;
      const toM = (cx, cy) => { const r = el.getBoundingClientRect(); return [V.vb[0] + (cx - r.left) / r.width * V.vb[2], V.vb[1] + (cy - r.top) / r.height * V.vb[3]]; };
      V.toLL = (cx, cy) => { const [mx, my] = toM(cx, cy); return GEO.ll([mx, -my]); };
      V.centreLL = () => {
        if (!V.vb) return null;
        const r = el.getBoundingClientRect(), xh = el.querySelector("#mapXhair");
        if (xh && !xh.hidden){ const b = xh.getBoundingClientRect(); return V.toLL(b.left + b.width / 2, b.top + b.height / 2); }
        return V.toLL(r.left + r.width / 2, r.top + r.height / 2);
      };
      V.screenOf = p => { const r = el.getBoundingClientRect(), q = P(p); return [r.left + (q[0] - V.vb[0]) / V.vb[2] * r.width, r.top + (q[1] - V.vb[1]) / V.vb[3] * r.height]; };
      const hitAt = (cx, cy) => {
        const ed = V.layers.edit; if (!ed || !ed.path || !ed.path.length || !V.vb) return null;
        for (let i = 0; i < ed.path.length; i++){ const [x, y] = V.screenOf(ed.path[i]); if (Math.hypot(cx - x, cy - y) <= 22) return { k:"vtx", i }; }
        const n = ed.path.length, last = ed.closed ? n : n - 1;
        for (let i = 0; i < last && n >= 2; i++){ const a = ed.path[i], b = ed.path[(i + 1) % n], [x, y] = V.screenOf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); if (Math.hypot(cx - x, cy - y) <= 16) return { k:"mid", i }; }
        return null;
      };
      const zoom = (k, cx, cy) => { V.userMoved = true; const [mx, my] = toM(cx, cy); const w = Math.min(60000, Math.max(150, V.vb[2] * k)), h = w * V.vb[3] / V.vb[2]; V.vb = [mx - (mx - V.vb[0]) * w / V.vb[2], my - (my - V.vb[1]) * h / V.vb[3], w, h]; V.draw(); };
      svg.addEventListener("pointerdown", e => { svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1){ const h = hitAt(e.clientX, e.clientY); start = { x:e.clientX, y:e.clientY, vb:V.vb.slice(), t:Date.now(), hit:h }; moved = false; drag = h && h.k === "vtx" ? { i:h.i } : null; } else if (pts.size === 2){ const [a, b] = [...pts.values()]; pinch = { d:Math.hypot(a[0] - b[0], a[1] - b[1]), vb:V.vb.slice() }; moved = true; drag = null; } });
      svg.addEventListener("pointermove", e => {
        if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2 && pinch){ const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); V.vb = pinch.vb.slice(); zoom(pinch.d / Math.max(1, d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return; }
        if (!start) return; const dx = e.clientX - start.x, dy = e.clientY - start.y; if (Math.hypot(dx, dy) > 6) moved = true;
        if (drag && moved && V.onDrag){ V.onDrag(drag.i, V.toLL(e.clientX, e.clientY)); return; }
        if (moved){ V.userMoved = true; const r = el.getBoundingClientRect(); V.vb = [start.vb[0] - dx / r.width * start.vb[2], start.vb[1] - dy / r.height * start.vb[3], start.vb[2], start.vb[3]]; V.draw(); }
      });
      const up = e => {
        if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
        if (pts.size < 2) pinch = null;
        if (!pts.size && start && Date.now() - start.t < 800){
          if (drag && moved){ drag = null; start = null; return; }
          if (!moved && start.hit && start.hit.k === "vtx" && V.onVtx){ V.onVtx(start.hit.i); drag = null; start = null; return; }
          if (!moved && start.hit && start.hit.k === "mid" && V.onMid){ V.onMid(start.hit.i); drag = null; start = null; return; }
          if (!moved){
            const cam = e.target.closest && e.target.closest("[data-ses]");
            if (cam && opt.onPhoto){ opt.onPhoto(cam.dataset.ses); }
            else if (V.onTap && !V.crosshair){ const [mx, my] = toM(e.clientX, e.clientY); V.onTap(GEO.ll([mx, -my])); }
          }
        }
        if (!pts.size){ start = null; drag = null; }
      };
      svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
      svg.addEventListener("wheel", e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.25 : 0.8, e.clientX, e.clientY); }, { passive:false });
      el.querySelector(".mapz").onclick = e => { const b = e.target.closest("[data-z]"); if (!b) return; const r = el.getBoundingClientRect(); zoom(b.dataset.z === "1" ? 0.67 : 1.5, r.left + r.width / 2, r.top + r.height / 2); };
    }
    return V;
  }
  const PARKBOX = GEO.bboxOf(MAP.f.find(f => f.k === "park").l.flat());
  const boxOfLines = ls => ls.length ? GEO.bboxOf(ls.flatMap(l => l.path).concat(ls.flatMap(l => GEO.stripRing(l)))) : null;

  /* ---------- home: "my post" card ---------- */
  document.querySelector("#todayBtn").insertAdjacentHTML("afterend", `<button class="post-card" id="postCard" data-go="map"><span class="post-map" id="postMap" aria-hidden="true"></span><span class="post-t"><small id="postKick"></small><b id="postH"></b><span id="postD"></span></span></button>`);
  let postView = null;
  function paintPost(){
    const card = $("#postCard"); if (!card) return;
    const u = me(), l = myLine();
    $("#postKick").textContent = t("postH");
    if (!u){ $("#postH").textContent = t("mapT"); $("#postD").textContent = t("postTry"); }
    else if (u.role === "ranger" || l){
      $("#postH").textContent = l ? (l.name || l.id) : (secOf(u.sector) || {}).name || t("mapT");
      $("#postD").textContent = l ? `${(secOf(l.sector) || {}).name || l.sector}. ${describe(l)}` : t("postNone");
    } else if (u.role === "captain"){
      const mine = LINES.filter(x => x.sector === u.sector), people = Object.keys(ASSIGN).length, ov = mine.length > 1 ? GEO.overlaps(mine).length : 0;
      $("#postH").textContent = (secOf(u.sector) || {}).name || u.sector;
      $("#postD").textContent = mine.length ? t("capSum", { n:mine.length, a:people, b:Math.max(people, TEAM_PEOPLE.length || people) }) + (ov ? `. ${t(ov === 1 ? "capOv1" : "capOv", { n:ov })}` : "") : t("capNoLines");
      card.classList.toggle("alert", ov > 0);
    } else { $("#postH").textContent = t("parkAll"); $("#postD").textContent = t("mapTD"); }
    // a small map: my line, or my sector's lines, or the park
    requestAnimationFrame(() => {
      if (!postView) postView = MapView($("#postMap"), { interactive:false });
      const sec = u && (l ? l.sector : u.sector), lines = LINES.filter(x => sec ? x.sector === sec : true);
      postView.set({ sectors:sectors().map(s => ({ ...s, on:s.id === sec })), lines:lines.map(x => ({ ...x, color:colorOf(x), dim:l && x.id !== l.id, sel:l && x.id === l.id })) });
      postView.fit(l ? boxOfLines([l]) : (sec && areaOf(sec) ? GEO.bboxOf(areaOf(sec)) : boxOfLines(lines) || PARKBOX), 0.15);
    });
  }
  let TEAM_PEOPLE = [];

  /* ---------- the map screen ---------- */
  document.querySelector(".app").insertAdjacentHTML("beforeend", `
  <section class="screen" id="s-map">
    <div class="bar">
      <button class="ib" data-back data-tip-t="tipBack" aria-label="retour"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <h1 data-t="mapT"></h1>
      <button class="ib tip-l" data-help="map" data-tip-t="tipHelp" aria-label="aide"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/></svg></button>
    </div>
    <div class="map-work">
      <div class="map-canvas" id="mapCanvas"></div>
      <div class="map-panel scroll" id="mapPanel"></div>
    </div>
  </section>`);
  const M = { view:null, sector:"", edit:null, sel:-1, mode:"view", draft:[], me:null, photos:null, showPhotos:false, dirty:false, check:null, version:0, selVtx:-1, split:null, splitSel:-1, importShapes:null, conflict:null, history:null, moved:[], gpsTxt:"", draftOn:false };
  const HIST = { undo:[], redo:[] };
  let DEL = null, dragArmed = false;
  function editable(sec){ const u = me(); return !!u && !!sec && (u.role === "admin" || u.role === "colonel" || (u.role === "captain" && u.sector === sec)); }
  const draftKey = sec => "flock.linesDraft." + sec;
  function readDraft(sec){ try { const s = ls(draftKey(sec)); return s ? JSON.parse(s) : null; } catch(e){ return null; } }
  function persistDraft(){
    if (!M.edit || !M.sector) return;
    if (!M.dirty){ try { localStorage.removeItem(draftKey(M.sector)); } catch(e){} M.draftOn = false; return; }
    ls(draftKey(M.sector), JSON.stringify({ lines:M.edit.lines, assign:M.edit.assign, version:M.version, at:Date.now() }));
    if (navigator.onLine === false) M.draftOn = true;
  }
  function snapState(){ return JSON.stringify({ edit:M.edit, draft:M.draft, sel:M.sel, mode:M.mode, split:M.split, selVtx:M.selVtx, splitSel:M.splitSel }); }
  function pushHist(){ if (!M.edit) return; HIST.undo.push(snapState()); if (HIST.undo.length > 50) HIST.undo.shift(); HIST.redo = []; }
  function applySnap(s){ const o = JSON.parse(s); M.edit = o.edit; M.draft = o.draft || []; M.sel = o.sel; M.mode = o.mode; M.split = o.split; M.selVtx = o.selVtx; M.splitSel = o.splitSel; M.dirty = true; persistDraft(); recheck(); paintPanel(); paintMap(); paintDraw(); }
  function undoEdit(){ if (!HIST.undo.length) return; HIST.redo.push(snapState()); applySnap(HIST.undo.pop()); }
  function redoEdit(){ if (!HIST.redo.length) return; HIST.undo.push(snapState()); applySnap(HIST.redo.pop()); }
  function drawing(){ return M.mode === "draw" || M.mode === "area" || (M.mode === "split" && M.split); }
  function ptsNow(){
    if (M.mode === "area") return M.draft;
    if (M.mode === "split" && M.split && M.splitSel >= 0) return M.split.zones[M.splitSel].ring;
    if (M.mode === "draw" && M.sel >= 0 && M.edit) return M.edit.lines[M.sel].path;
    return [];
  }
  function setPts(path){
    if (M.mode === "area") M.draft = path;
    else if (M.mode === "split" && M.split && M.splitSel >= 0) M.split.zones[M.splitSel].ring = path;
    else if (M.sel >= 0 && M.edit) M.edit.lines[M.sel].path = path;
  }
  function shapeNeed(l){ if (!l) return 0; if (l.fan) return 1; if (l.side === "area") return 3; return 2; }
  function shapeOk(l){ return l && l.path && l.path.length >= shapeNeed(l); }
  function parkOf(p){ return GEO.inPark(p, MAP); }
  function ensureChrome(){
    const el = $("#mapCanvas"); if (!el || $("#mapDraw")) return;
    el.insertAdjacentHTML("beforeend", `<div class="map-xhair" id="mapXhair" hidden></div>
      <div class="map-undo" id="mapUndo" hidden><span id="mapUndoTxt"></span><button type="button" id="mapUndoGo">${t("drawCancel")}</button></div>
      <div class="map-draw" id="mapDraw" hidden>
        <p id="mapDrawTxt"></p>
        <div class="tm-row"><button type="button" class="btn line sm" id="dwCancel">${t("drawCancel")}</button><button type="button" class="btn line sm" id="dwUndo">${t("drawPop")}</button><button type="button" class="btn primary sm" id="dwDone">${t("donePts")}</button></div>
        <div class="tm-row"><button type="button" class="btn text sm" id="dwPrecise">${t("drawPrecise")}</button><button type="button" class="btn line sm" id="dwPlace" hidden>${t("drawPlace")}</button><button type="button" class="btn text sm" id="dwDelPt" hidden>${t("delPt")}</button></div>
        <div class="tm-row"><button type="button" class="btn text sm" id="edUndo">${t("editUndo")}</button><button type="button" class="btn text sm" id="edRedo">${t("editRedo")}</button></div>
      </div>`);
    $("#dwCancel").onclick = cancelDraw;
    $("#dwUndo").onclick = popPt;
    $("#dwDone").onclick = finishDraw;
    $("#dwPrecise").onclick = () => { M.view.crosshair = !M.view.crosshair; paintDraw(); };
    $("#dwPlace").onclick = () => { const p = M.view.centreLL(); if (p) onTap(p); };
    $("#dwDelPt").onclick = delSelPt;
    $("#edUndo").onclick = undoEdit;
    $("#edRedo").onclick = redoEdit;
    $("#mapUndoGo").onclick = () => { if (DEL){ applySnap(DEL); DEL = null; } $("#mapUndo").hidden = true; };
  }
  function paintDraw(){
    ensureChrome();
    const on = drawing(), map = $("#s-map"); if (map) map.classList.toggle("drawing", on);
    const ban = $("#mapDraw"), xh = $("#mapXhair"); if (!ban) return;
    ban.hidden = !on; if (xh) xh.hidden = !(on && M.view && M.view.crosshair);
    if (!on){ if (M.view) M.view.crosshair = false; return; }
    const n = ptsNow().length;
    $("#mapDrawTxt").textContent = (M.view && M.view.crosshair ? t("drawPreciseHint") + " " : "") + t("drawBanner", { n });
    $("#dwPlace").hidden = !(M.view && M.view.crosshair);
    $("#dwDelPt").hidden = M.selVtx < 0;
    $("#dwUndo").disabled = !n;
    $("#edUndo").disabled = !HIST.undo.length; $("#edRedo").disabled = !HIST.redo.length;
    placeCrosshair();
    $("#mapCanvas").scrollIntoView({ block:"nearest" });
  }
  function placeCrosshair(){
    const el = $("#mapCanvas"), xh = $("#mapXhair"), ban = $("#mapDraw");
    if (!el || !xh || xh.hidden) return;
    const cover = ban && !ban.hidden ? ban.offsetHeight + 16 : 0;
    const cy = Math.max(28, (el.clientHeight - cover) / 2);
    xh.style.top = cy + "px";
  }
  function beginDraw(){
    M.selVtx = -1;
    if (window.innerWidth < 900 && M.view) M.view.crosshair = false;
    paintDraw();
    const path = ptsNow();
    if (path.length >= 2 && M.view) M.view.fit(GEO.bboxOf(path), 0.25);
    requestAnimationFrame(() => { const c = $("#mapCanvas"); if (c) c.scrollIntoView({ block:"start" }); });
  }
  function cancelDraw(){
    if (M.mode === "area"){ M.mode = "view"; M.draft = []; }
    else if (M.mode === "split"){ M.split = null; M.mode = "view"; }
    else if (M.sel >= 0 && M.edit){
      const l = M.edit.lines[M.sel];
      if (l && !l.path.length){ M.edit.lines.splice(M.sel, 1); M.dirty = true; persistDraft(); }
      M.sel = -1; M.mode = "view";
    }
    M.selVtx = -1; paintPanel(); paintMap(); paintDraw();
  }
  function popPt(){
    pushHist();
    if (M.mode === "area") M.draft.pop();
    else { const p = ptsNow().slice(); p.pop(); setPts(p); M.dirty = true; persistDraft(); }
    recheck(); paintPanel(); paintMap(); paintDraw();
  }
  function finishDraw(){
    if (M.mode === "area"){ if (M.draft.length < 3){ toast(t("needPts")); return; } $("#arSave") && $("#arSave").click(); return; }
    if (M.mode === "split"){ M.mode = "view"; paintPanel(); paintMap(); paintDraw(); return; }
    const l = M.sel >= 0 && M.edit && M.edit.lines[M.sel];
    if (l && !shapeOk(l)){ toast(t("needPts")); return; }
    M.sel = -1; M.mode = "view"; M.selVtx = -1; paintPanel(); paintMap(); paintDraw();
  }
  function delSelPt(){
    if (M.selVtx < 0) return;
    const p = ptsNow().slice(); if (M.selVtx >= p.length) return;
    pushHist(); p.splice(M.selVtx, 1); setPts(p); M.selVtx = -1; M.dirty = true; persistDraft();
    recheck(); paintPanel(); paintMap(); paintDraw();
  }
  function onVtx(i){ M.selVtx = i; paintMap(); paintDraw(); paintPanel(); }
  function onDrag(i, ll){
    if (!dragArmed){ pushHist(); dragArmed = true; }
    const p = ptsNow().slice(); if (i < 0 || i >= p.length) return;
    p[i] = ll; setPts(p); M.dirty = true; M.selVtx = i; paintMap();
  }
  function onMid(i){
    const p = ptsNow().slice(); if (p.length < 2) return;
    const a = p[i], b = p[(i + 1) % p.length], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    pushHist(); p.splice(i + 1, 0, mid); setPts(p); M.dirty = true; persistDraft();
    recheck(); paintPanel(); paintMap(); paintDraw();
  }
  function render(){
    const u = me();
    if (!M.view){
      M.view = MapView($("#mapCanvas"), { onTap, onPhoto:id => TEAM.viewSession(id), onVtx, onDrag, onMid });
      M.view.onDrag = onDrag; M.view.onVtx = onVtx; M.view.onMid = onMid;
    }
    ensureChrome();
    if (u && !M.sector) M.sector = u.sector || "";
    if (!M.edit || M.edit.sector !== M.sector){ startEdit(); if (M.sector && me().role !== "ranger") recheck(); }
    paintPanel(); paintMap(true); paintDraw();
    if (u && u.role === "ranger" && !M.mineLoading){ M.mineLoading = true; loadPhotos().then(() => { M.mineLoading = false; if (SCREEN === "map"){ paintPanel(); paintMap(); } }).catch(() => { M.mineLoading = false; }); }
  }
  function startEdit(){
    const d = M.sector ? readDraft(M.sector) : null;
    if (d && d.lines){ M.edit = { sector:M.sector, lines:d.lines, assign:d.assign || {} }; M.version = d.version || 0; M.dirty = true; M.draftOn = true; }
    else { M.edit = { sector:M.sector, lines:JSON.parse(JSON.stringify(LINES.filter(l => l.sector === M.sector))), assign:Object.assign({}, ASSIGN) }; M.version = VERS[M.sector] || 0; M.dirty = false; M.draftOn = false; }
    M.sel = -1; M.mode = "view"; M.draft = []; M.check = null; M.selVtx = -1; M.split = null; M.conflict = null; HIST.undo = []; HIST.redo = [];
    reconcileAssign();
  }
  function reconcileAssign(){
    if (!M.edit) return;
    M.moved = [];
    for (const c of Object.keys(M.edit.assign)){
      const p = TEAM_PEOPLE.find(x => x.code === c);
      if (!p) continue;
      if (!p.active || p.sector !== M.sector){ delete M.edit.assign[c]; M.moved.push(c); M.dirty = true; }
    }
    if (M.moved.length) persistDraft();
  }
  function curLines(){ return M.sector && M.edit ? M.edit.lines.concat(LINES.filter(l => l.sector !== M.sector)) : LINES; }
  function paintMap(refit){
    const u = me(), own = myLine(), sec = M.sector, lines = curLines();
    const layers = {
      sectors:sectors().map(s => ({ ...s, on:s.id === sec })),
      lines:lines.map(l => ({ ...l, color:colorOf(l), dim:sec && l.sector !== sec, sel:(M.edit && M.edit.lines[M.sel] === l) || (!M.edit?.lines.length && own && l.id === own.id), label:!sec || l.sector === sec ? (l.name || l.id) : "" })),
      gaps:M.check && M.check.cov ? M.check.cov.gaps.map(p => ({ p, cell:M.check.cov.cell })) : [],
      points:MAP.p.filter(p => !lines.some(l => l.name && l.name === p.n)), me:M.me, draft:M.mode === "area" || M.mode === "draw" ? M.draft : [], draftClosed:M.mode === "area",
      wedges:(M.showPhotos || (me() && me().role === "ranger")) && M.photos ? M.photos : [],
      split:M.split ? M.split.zones.map((z, i) => ({ ring:z.ring, color:COLORS[i % COLORS.length] })) : [],
      edit:null
    };
    if (M.mode === "draw" && M.sel >= 0){ const l = M.edit.lines[M.sel]; layers.draft = l.path; layers.draftClosed = l.side === "area"; layers.edit = { path:l.path, closed:l.side === "area", selVtx:M.selVtx }; }
    if (M.mode === "area") layers.edit = { path:M.draft, closed:true, selVtx:M.selVtx };
    if (M.mode === "split" && M.split && M.splitSel >= 0) layers.edit = { path:M.split.zones[M.splitSel].ring, closed:true, selVtx:M.selVtx };
    M.view.set(layers);
    if (refit){ const box = sec && areaOf(sec) ? GEO.bboxOf(areaOf(sec)) : (sec ? boxOfLines(lines.filter(l => l.sector === sec)) : null) || (own ? boxOfLines([own]) : null) || PARKBOX; M.view.fit(box); }
  }
  function onTap(p){
    if (M.mode === "area"){ pushHist(); M.draft.push(p); M.selVtx = -1; paintMap(); paintPanel(); paintDraw(); return; }
    if (M.mode === "draw" && M.sel >= 0){ pushHist(); const l = M.edit.lines[M.sel]; if (l.fan) l.path = [p]; else l.path.push(p); M.dirty = true; persistDraft(); M.selVtx = -1; recheck(); paintMap(); paintPanel(); paintDraw(); }
  }
  let chkTimer = null;
  function recheck(){
    clearTimeout(chkTimer);
    chkTimer = setTimeout(() => {
      const ls_ = M.edit ? M.edit.lines.filter(l => l.path.length) : [], area = areaOf(M.sector);
      const ov = ls_.length > 1 ? GEO.overlaps(ls_) : [];
      const cross = M.sector ? GEO.overlaps(ls_.concat(LINES.filter(l => l.sector !== M.sector && l.path.length))).filter(o => (ls_.some(l => l.id === o.a) !== ls_.some(l => l.id === o.b))) : [];
      const out = area ? ls_.map(l => ({ id:l.id, p:GEO.outside(l, area) })).filter(o => o.p > 0.1) : [];
      const park = ls_.filter(l => l.path.some(p => !parkOf(p))).map(l => l.id);
      const bows = ls_.filter(l => l.side === "area" && GEO.selfCross(l.path)).map(l => l.id);
      M.check = { ov, cross, out, cov:null, park, bows };
      paintPanel(); paintMap();
      if (area) setTimeout(() => { M.check.cov = GEO.coverage(area, ls_, MAP, 50); paintPanel(); paintMap(); }, 30);
    }, 120);
  }
  const lineLabel = id => { const l = M.edit && M.edit.lines.find(x => x.id === id) || lineById(id); return l ? (l.name ? `${l.name} (${l.id})` : l.id) : id; };
  function checkHtml(){
    const c = M.check; if (!c) return "";
    const lines = [];
    lines.push(c.ov.length ? c.ov.map(o => `<li class="bad">${t("chkOv", { a:esc(lineLabel(o.a)), b:esc(lineLabel(o.b)), ha:o.ha.toFixed(1).replace(".", FRISH() ? "," : ".") })}</li>`).join("") : `<li class="good">${t("chkOk")}</li>`);
    for (const o of c.cross) lines.push(`<li class="bad">${t("chkCross", { a:esc(lineLabel(o.a)), b:esc(lineLabel(o.b)), s1:esc(((secOf((lineById(o.a) || M.edit.lines.find(l => l.id === o.a) || {}).sector) || {}).name) || ""), s2:esc(((secOf((lineById(o.b) || M.edit.lines.find(l => l.id === o.b) || {}).sector) || {}).name) || ""), ha:o.ha.toFixed(1).replace(".", FRISH() ? "," : ".") })}</li>`);
    for (const o of c.out) lines.push(`<li class="bad">${t("chkOut", { a:esc(lineLabel(o.id)), p:Math.round(o.p * 100) })}</li>`);
    for (const id of c.park || []) lines.push(`<li class="bad">${t("warnPark", { a:esc(lineLabel(id)) })}</li>`);
    for (const id of c.bows || []) lines.push(`<li class="bad">${t("warnCross", { a:esc(lineLabel(id)) })} <button class="btn text sm" data-hull="${esc(id)}">${t("fixHull")}</button></li>`);
    if (!areaOf(M.sector)) lines.push(`<li>${t("chkNoArea")}</li>`);
    else if (!c.cov) lines.push(`<li>${t("chkFast")}</li>`);
    else { lines.push(`<li class="${c.cov.share >= 0.95 ? "good" : ""}">${t("chkCov", { p:Math.round(c.cov.share * 100), c:fmt(Math.round(c.cov.coveredHa)), w:fmt(Math.round(c.cov.waterHa)) })}</li>`); if (c.cov.gaps.length) lines.push(`<li class="bad">${t("chkGap", { ha:fmt(Math.round(c.cov.waterHa - c.cov.coveredHa)) })}</li>`); }
    if (M.edit){
      const empty = M.edit.lines.filter(l => !Object.values(M.edit.assign).includes(l.id));
      if (empty.length) lines.push(`<li class="bad">${t("chkEmpty", { n:empty.length })} ${empty.map(l => `<button class="btn text sm" data-pick="${esc(l.id)}">${esc(l.name || l.id)}</button>`).join(" ")}</li>`);
      const free = TEAM_PEOPLE.filter(x => x.sector === M.sector && x.role === "ranger" && x.active !== false && !M.edit.assign[x.code]);
      if (free.length) lines.push(`<li>${t("chkFree", { n:free.length })} ${free.map(r => `<button class="btn text sm" data-free="${esc(r.code)}">${esc(r.code)}</button>`).join(" ")}</li>`);
      for (const c0 of M.moved) lines.push(`<li class="bad">${t("chkMoved", { c:esc(c0) })}</li>`);
    }
    return `<div class="sec">${t("chkH")}</div><ul class="chk">${lines.join("")}</ul>`;
  }
  const legend = () => `<details class="more map-leg"><summary>${t("legend")}</summary><ul>
      <li><i class="lg water"></i>${t("lgWater")}</li><li><i class="lg park"></i>${t("lgPark")}</li><li><i class="lg sector"></i>${t("lgSector")}</li>
      <li><i class="lg line"></i>${t("lgLine")}</li><li><i class="lg gap"></i>${t("lgGap")}</li><li><i class="lg cam"></i>${t("lgPhoto")}</li><li><i class="lg me"></i>${t("lgMe")}</li></ul>
      <small class="note">© OpenStreetMap contributors, ODbL${SAT.on() ? ". " + t("satCredit") : ""}</small></details>`;
  const satNote = () => SAT.on() && !SAT.live() ? `<small class="note">${t("satOffline")}</small>` : "";
  const baseHtml = () => `<div class="map-base"><div class="chips" id="mBase"><button data-v="map" class="${SAT.on() ? "" : "on"}">${t("baseMap")}</button><button data-v="sat" class="${SAT.on() ? "on" : ""}">${t("baseSat")}</button></div>${SAT.on() ? `<button class="btn text sm" id="mSatDl">${t("satDl")}</button><small class="note" id="mSatTxt">${SAT.savedAt() ? t("satSaved", { d:SAT.savedAt().slice(0, 10) }) : t("satNot")}</small>${satNote()}` : ""}</div>`;
  function bindBase(){
    document.querySelectorAll("#mBase [data-v]").forEach(b => b.onclick = () => { SAT.set(b.dataset.v === "sat"); paintPanel(); paintMap(); if (M.view) M.view.draw(); });
    const dl = $("#mSatDl"); if (dl) dl.onclick = async () => { dl.disabled = true; const txt = $("#mSatTxt");
      const r = await SAT.download((d, n) => { if (txt) txt.textContent = t("satProg", { d, n }); });
      if (txt) txt.textContent = r.bad ? t("satBad", { n:r.bad }) : t("satSaved", { d:SAT.savedAt().slice(0, 10) }); dl.disabled = false; };
  }
  function extraHtml(u, canEdit, high){
    let h = "";
    if (M.draftOn) h += `<p class="note unsaved" id="draftNote">${t("draftUnsent")}</p><button class="btn line" id="draftSend">${t("draftSend")}</button>`;
    if (M.conflict){
      const mine = (M.edit && M.edit.lines || []).map(l => esc(l.name || l.id)).join(", ");
      const theirs = (M.conflict.lines || []).map(l => esc(l.name || l.id)).join(", ");
      h += `<div class="map-conflict" id="mapConflict"><b>${t("confH")}</b><p>${mine}</p><p>${theirs}</p><button class="btn primary" id="cfMine">${t("confMine")}</button><button class="btn line" id="cfTheirs">${t("confTheirs")}</button></div>`;
    }
    if (canEdit){
      h += `<div class="sec">${t("pasteH")}</div><textarea id="pasteBox" rows="3" placeholder="${esc(t("pastePh"))}"></textarea><button class="btn line sm" id="pasteGo">${t("pasteGo")}</button>`;
      h += `<div class="sec">${t("importH")}</div><input type="file" id="impFile" accept=".gpx,.kml,.geojson,.json,.xml" hidden><button class="btn line sm" id="impGo">${t("importGo")}</button>`;
      if (M.importShapes){
        h += `<p class="note">${t("importPrev", { n:M.importShapes.length })}</p>` + M.importShapes.map((s, i) => `<label class="field"><span>${esc(s.name || ("#" + (i + 1)))}</span><select data-imp="${i}"><option value="skip">${t("asSkip")}</option><option value="line"${s.role === "line" ? " selected" : ""}>${t("asLine")}</option><option value="zone"${s.role === "zone" ? " selected" : ""}>${t("asZone")}</option>${high ? `<option value="area"${s.role === "area" ? " selected" : ""}>${t("asArea")}</option>` : ""}</select></label>`).join("") + `<button class="btn primary sm" id="impKeep">${t("importKeep")}</button>`;
      }
      h += `<div class="sec">${t("exportH")}</div><div class="tm-row"><button class="btn line sm" id="exGj">${t("exportGj")}</button><button class="btn line sm" id="exKml">${t("exportKml")}</button></div>`;
      const freeN = TEAM_PEOPLE.filter(x => x.sector === M.sector && x.role === "ranger" && x.active !== false && !(M.edit && M.edit.assign[x.code])).length;
      const k0 = M.splitK || freeN || 2;
      h += `<div class="sec">${t("splitH")}</div>`;
      if (!areaOf(M.sector)) h += `<p class="note">${u.role === "captain" ? t("splitNeedCap") : t("splitNeed")}</p>`;
      else {
        h += `<label class="field"><span>${t("splitN")}</span><input type="number" id="splitN" min="1" max="20" value="${k0}"></label>
          <label class="rv-okonly"><input type="checkbox" id="splitBirds"${M.splitBirds ? " checked" : ""}><span>${t("splitBirds")}</span></label>
          <button class="btn line" id="splitGo">${t("splitGo")}</button>`;
        if (M.split){
          h += `<div class="map-split">${M.split.zones.map((z, i) => `<p><i class="sw" style="background:${COLORS[i % COLORS.length]}"></i>${t("splitHa", { ha:fmt(Math.round(z.waterHa || 0)) })} <button class="btn text sm" data-zsel="${i}">${t("editLine")}</button></p>`).join("")}</div>
            <button class="btn line" id="splitRedo">${t("splitRedo")}</button><button class="btn primary" id="splitKeep">${t("splitKeep")}</button>`;
        }
      }
      h += `<div class="sec">${t("versH")}</div><button class="btn line sm" id="versLoad">${t("versH")}</button>`;
      if (M.history){
        if (!M.history.length) h += `<p class="note">${t("versNone")}</p>`;
        else h += M.history.map(v => `<div class="ln"><span class="t"><b>${t("versBy", { d:esc((v.at || "").slice(0, 16).replace("T", " ")), c:esc(v.by) })}</b><span>${fmt(v.n || (v.lines || []).length)}</span></span><button class="btn text sm" data-restore="${esc(v.id)}">${t("versRestore")}</button></div>`).join("");
      }
    }
    return h;
  }
  function paintPanel(){
    const u = me(), p = $("#mapPanel"), own = myLine(), canEdit = editable(M.sector), high = u && (u.role === "colonel" || u.role === "admin");
    let h = "";
    if (!u){ p.innerHTML = `${baseHtml()}<p class="note">${t("postTry")}</p><button class="btn line" id="mWhere">${t("whereAmI")}</button><p class="note" id="mGps"></p>${legend()}`; bindWhere(); bindBase(); return; }
    if (high) h += `<label class="field"><span>${t("secPick")}</span><select id="mSec"><option value="">${t("parkAll")}</option>${sectors().map(s => `<option value="${esc(s.id)}"${s.id === M.sector ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>`;
    if (own && (!canEdit || u.role === "ranger")){
      h += `<div class="card post-own"><small>${t("postH")}</small><b>${esc(own.name || own.id)}</b><span>${esc((secOf(own.sector) || {}).name || own.sector)}. ${esc(describe(own))}</span></div>
        <div class="sec">${t("howH")}</div><ol class="how">${(own.side === "area" ? ((T[LANG] && T[LANG].howZone) || T.fr.howZone) : ((T[LANG] && T[LANG].how) || T.fr.how)).map(x => `<li>${esc(x.replace("{r}", fmt(own.reach)).replace("{side}", own.fan || own.path.length === 1 ? compass(own.fan ? own.fan[0] : 0) + "–" + compass(own.fan ? own.fan[1] : 0) : sideWords(own)))}</li>`).join("")}</ol>`;
    } else if (u.role === "ranger") h += `<p class="note">${t("postNone")}</p>`;
    if (u.role === "ranger"){
      const D = M.mine;
      h += `<div class="sec">${t("myDayH")}</div>${!D ? "" : !D.n ? `<p class="note">${t("myDayNone")}</p>` : `<div class="card my-day"><b>${t("myDayN", { n:fmt(D.n), b:fmt(D.birds) })}</b>${D.sp.map(([c, n]) => `<span class="my-sp"><span>${esc(spName(c))}</span><b class="num">${fmt(n)}</b></span>`).join("")}<small>${[D.wait ? t("myDayWait", { n:D.wait }) : "", D.back ? t("myDayBack", { n:D.back }) : "", D.ok ? t("myDayOk", { n:D.ok }) : ""].filter(Boolean).join(" ")}</small></div>`}`;
    }
    h += `<div class="map-where"><button class="btn line" id="mWhere">${t("whereAmI")}</button><p class="note" id="mGps">${M.gpsTxt || ""}</p></div>`;
    if (canEdit && M.edit){
      const e = M.edit, rangers = TEAM_PEOPLE.filter(x => x.sector === M.sector && (x.role === "ranger" || x.code === u.code) && x.active !== false);
      h += `<div class="sec">${t("linesH")}</div>`;
      h += `<div class="lines-list">${e.lines.map((l, i) => {
        const who = Object.keys(e.assign).filter(c => e.assign[c] === l.id);
        return `<div class="ln${i === M.sel ? " on" : ""}" data-i="${i}"><i class="sw" style="background:${colorOf(l)}"></i><span class="t"><b>${esc(l.name || l.id)} <small class="mono">${esc(l.id)}</small></b><span>${l.path.length ? esc(describe(l)) : "…"}</span><span class="who">${t("assignTo")} : ${who.length ? who.map(esc).join(", ") : t("nobody")}</span></span><button class="btn text sm" data-edit="${i}">${t("editLine")}</button></div>`;
      }).join("")}</div>`;
      if (M.sel >= 0){
        const l = e.lines[M.sel], post = !!l.fan, zone = l.side === "area";
        h += `<div class="card ln-form">
          <label class="field"><span>${t("lineName")}</span><input type="text" id="lnName" value="${esc(l.name)}" placeholder="${esc(t("lineNamePh"))}" maxlength="60"></label>
          <div class="field"><span>${zone ? t("kindZone") : post ? t("kindPost") : t("kindPath")}</span><p class="note">${zone ? t("drawHintZone") : post ? t("drawHintPost") : t("drawHint")}</p>
            <div class="tm-row"><button class="btn line sm" id="lnMe">${t("addMe")}</button><button class="btn text sm" id="lnUndo"${l.path.length ? "" : " disabled"}>${t("undoPt")}</button></div></div>
          ${zone ? "" : post ? `<div class="field"><span>${t("fanFrom")}</span><div class="fan"><select id="lnF0">${DIRS.map((d, k) => `<option value="${k * 45}"${l.fan[0] === k * 45 ? " selected" : ""}>${t("dir_" + d)}</option>`).join("")}</select><span>${t("fanTo")}</span><select id="lnF1">${DIRS.map((d, k) => `<option value="${k * 45}"${l.fan[1] === k * 45 ? " selected" : ""}>${t("dir_" + d)}</option>`).join("")}<option value="360"${l.fan[1] === 360 ? " selected" : ""}>${t("fanAll")}</option></select></div></div>`
            : `<div class="field"><span>${t("lineSide")}</span><div class="chips" id="lnSide">${[["both", "sBoth"], ["left", "sLeft"], ["right", "sRight"]].map(([v, k]) => `<button data-v="${v}" class="${(l.side || "both") === v ? "on" : ""}">${t(k)}</button>`).join("")}</div><small>${t("sideNote")}</small></div>`}
          ${zone ? "" : `<label class="field"><span>${t("lineReach")} <b class="num" id="lnReachV">${fmt(l.reach)} m</b></span><input type="range" id="lnReach" min="20" max="1500" step="10" value="${l.reach}"></label>`}
          <label class="field"><span>${t("assignTo")}</span><select id="lnWho"><option value="">${t("nobody")}</option>${rangers.map(r => `<option value="${esc(r.code)}"${e.assign[r.code] === l.id ? " selected" : ""}>${esc(r.code)}${r.name ? " " + esc(r.name) : ""}</option>`).join("")}</select></label>
          <div class="tm-row"><button class="btn primary sm" id="lnDone">${t("donePts")}</button><button class="btn text sm danger" id="lnDel">${t("delLine")}</button></div></div>`;
      }
      h += `<div class="ln-add"><button class="btn line sm" id="lnAdd">+ ${t("addLine")}</button><button class="btn line sm" id="lnAddPost">+ ${t("addPost")}</button><button class="btn line sm" id="lnAddZone">+ ${t("addZone")}</button></div>`;
      h += extraHtml(u, canEdit, high);
      h += checkHtml();
      h += `<p class="tm-err" id="lnErr"></p><button class="btn primary" id="lnSave"${M.dirty ? "" : " disabled"}>${t("saveLines")}</button>${M.dirty ? `<p class="note unsaved">${t("unsaved")}</p>` : ""}`;
    } else if (high) h += extraHtml(u, false, high);
    if (high && M.sector){
      const a = areaOf(M.sector);
      h += `<div class="sec">${t("areaH")}</div>${M.mode === "area" ? `<p class="note">${t("areaHint")}</p><div class="tm-row"><button class="btn text sm" id="arUndo"${M.draft.length ? "" : " disabled"}>${t("undoPt")}</button><button class="btn primary sm" id="arSave"${M.draft.length >= 3 ? "" : " disabled"}>${t("areaSave")}</button></div>`
        : `${a ? "" : `<p class="note">${t("areaNone")}</p>`}<button class="btn line sm" id="arDraw">${t(a ? "areaRedo" : "areaDraw")}</button>`}`;
    }
    if (u.role !== "ranger"){
      h += `<div class="sec">${t("photosH")}</div><label class="rv-okonly"><input type="checkbox" id="mPhotos"${M.showPhotos ? " checked" : ""}><span><b>${t("photosShow")}</b><small id="mPhotosN">${M.photosTxt || ""}</small></span></label>`;
    }
    h = baseHtml() + h + legend();
    p.innerHTML = h; bind(); bindBase(); paintDraw();
  }
  function parkCentre(){ return [(PARKBOX[0] + PARKBOX[2]) / 2, (PARKBOX[1] + PARKBOX[3]) / 2]; }
  function gpsFail(err){
    if (!navigator.geolocation) return t("gpsNoDev");
    if (err && err.code === 1) return t("gpsDenied");
    return t("gpsNo");
  }
  function askGps(then, field){
    if (!navigator.geolocation){ M.gpsTxt = t("gpsNoDev"); const g = $("#mGps"); if (g) g.textContent = M.gpsTxt; M.pendMe = null; return; }
    M.gpsTxt = t("gpsWait"); const g0 = $("#mGps"); if (g0) g0.textContent = M.gpsTxt;
    navigator.geolocation.getCurrentPosition(pos => {
      const p = [pos.coords.longitude, pos.coords.latitude], acc = Math.round(pos.coords.accuracy || 0), own = myLine();
      if (field){
        if (acc > 50){ M.gpsTxt = t("gpsBadAcc", { a:fmt(acc) }); const g = $("#mGps"); if (g) g.textContent = M.gpsTxt; M.pendMe = null; return; }
        const dPark = GEO.dist(p, parkCentre());
        if (dPark > 20000){ M.gpsTxt = t("gpsFarPark", { d:fmt(Math.round(dPark / 1000)) }); const g = $("#mGps"); if (g) g.textContent = M.gpsTxt; M.pendMe = null; return; }
      }
      M.me = { p, acc }; let s = "";
      const dPark = GEO.dist(p, parkCentre());
      if (dPark > 30000) s = t("gpsFar", { d:fmt(Math.round(dPark / 1000)) });
      else if (own){ const d = own.path.length === 1 ? GEO.dist(own.path[0], p) : GEO.near(p, own).d; s = t(GEO.inStrip(p, own) ? "gpsIn" : "gpsOut", { d:fmt(Math.round(d)) }); }
      M.gpsTxt = s + (acc ? " " + t("gpsAcc", { a:fmt(acc) }) : ""); const g = $("#mGps"); if (g) g.textContent = M.gpsTxt;
      if (then) then(p); else if (M.pendMe){ const f = M.pendMe; M.pendMe = null; f(p); }
      paintMap();
    }, err => { M.gpsTxt = gpsFail(err); const g = $("#mGps"); if (g) g.textContent = M.gpsTxt; M.pendMe = null; }, { enableHighAccuracy:true, timeout:15000, maximumAge:5000 });
  }
  function bindWhere(){
    const b = $("#mWhere"); if (!b) return;
    b.onclick = () => askGps(null, false);
  }
  /* coordinates: decimal or degrees-minutes-seconds, lat-lon or lon-lat from the park range */
  function dms1(s){
    const m = String(s).trim().match(/^(-?\d+(?:\.\d+)?)\s*[°:\s]\s*(\d+(?:\.\d+)?)?\s*['′:\s]?\s*(\d+(?:\.\d+)?)?\s*["″]?\s*([NSEW])?$/i);
    if (!m) return null;
    let v = Math.abs(+m[1]) + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600;
    if (m[1][0] === "-" || /[SW]/i.test(m[4] || "")) v = -v;
    return v;
  }
  function parsePair(a, b){
    const inLat = v => v > 12 && v < 17, inLon = v => v > -18.5 && v < -11;
    if (inLat(a) && inLon(b)) return [b, a];
    if (inLon(a) && inLat(b)) return [a, b];
    if (inLat(b) && !inLat(a)) return [a, b];
    return [b, a];
  }
  function parseCoords(text){
    const out = [];
    for (const raw of String(text || "").split(/\n+/)){
      const line = raw.trim(); if (!line) continue;
      let a = null, b = null;
      const dec = line.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
      if (dec && !/[°'"]/.test(line)){ a = +dec[1]; b = +dec[2]; }
      else {
        const parts = line.split(/[,;]/).map(x => x.trim()).filter(Boolean);
        if (parts.length >= 2){ a = dms1(parts[0]); b = dms1(parts[1]); }
      }
      if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) continue;
      out.push(parsePair(a, b));
    }
    return out;
  }
  function xmlDoc(txt){ return new DOMParser().parseFromString(txt, "application/xml"); }
  const xmlAll = (root, name) => [...(root.getElementsByTagName(name) || [])];
  const xmlText = (el, name) => { const n = el.getElementsByTagName(name)[0]; return n && n.textContent || ""; };
  function parseGpx(txt){
    const d = xmlDoc(txt), shapes = [];
    const ptsOf = (nodes) => [...nodes].map(n => [+n.getAttribute("lon"), +n.getAttribute("lat")]).filter(p => p.every(Number.isFinite));
    for (const trk of xmlAll(d, "trk")){ const pts = ptsOf(trk.getElementsByTagName("trkpt")); if (pts.length) shapes.push({ name:xmlText(trk, "name") || "GPX", kind:pts.length >= 3 ? "zone" : "line", pts, role:pts.length >= 3 ? "zone" : "line" }); }
    for (const rte of xmlAll(d, "rte")){ const pts = ptsOf(rte.getElementsByTagName("rtept")); if (pts.length) shapes.push({ name:xmlText(rte, "name") || "GPX", kind:"line", pts, role:"line" }); }
    const w = ptsOf(d.getElementsByTagName("wpt")); if (w.length) shapes.push({ name:"points", kind:"line", pts:w, role:"line" });
    return shapes;
  }
  function kmlCoords(txt){
    return String(txt || "").trim().split(/\s+/).map(s => { const a = s.split(","); return [+a[0], +a[1]]; }).filter(p => p.every(Number.isFinite));
  }
  function parseKml(txt){
    const d = xmlDoc(txt), shapes = [];
    for (const pm of xmlAll(d, "Placemark")){
      const name = xmlText(pm, "name") || "KML";
      const poly = pm.getElementsByTagName("Polygon")[0];
      const line = pm.getElementsByTagName("LineString")[0];
      const pt = pm.getElementsByTagName("Point")[0];
      const coordsOf = el => { const c = el && el.getElementsByTagName("coordinates")[0]; return c ? kmlCoords(c.textContent) : []; };
      if (poly){ const pts = coordsOf(poly); if (pts.length) shapes.push({ name, kind:"zone", pts:pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1] ? pts.slice(0, -1) : pts, role:"zone" }); }
      else if (line){ const pts = coordsOf(line); if (pts.length) shapes.push({ name, kind:"line", pts, role:"line" }); }
      else if (pt){ const pts = coordsOf(pt); if (pts.length) shapes.push({ name, kind:"line", pts, role:"line" }); }
    }
    return shapes;
  }
  function parseGj(txt){
    let j; try { j = JSON.parse(txt); } catch(e){ return []; }
    const feats = j.type === "FeatureCollection" ? j.features || [] : j.type === "Feature" ? [j] : [{ geometry:j, properties:{} }];
    const shapes = [];
    for (const f of feats){
      const g = f.geometry || f, name = (f.properties && (f.properties.name || f.properties.id)) || "GeoJSON";
      if (!g) continue;
      if (g.type === "Point") shapes.push({ name, kind:"line", pts:[g.coordinates.slice(0, 2)], role:"line" });
      else if (g.type === "LineString") shapes.push({ name, kind:"line", pts:g.coordinates.map(c => c.slice(0, 2)), role:"line" });
      else if (g.type === "Polygon"){ let pts = (g.coordinates[0] || []).map(c => c.slice(0, 2)); if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0]) pts = pts.slice(0, -1); shapes.push({ name, kind:"zone", pts, role:"zone" }); }
      else if (g.type === "MultiLineString") for (const line of g.coordinates) shapes.push({ name, kind:"line", pts:line.map(c => c.slice(0, 2)), role:"line" });
      else if (g.type === "MultiPolygon") for (const poly of g.coordinates){ let pts = (poly[0] || []).map(c => c.slice(0, 2)); if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0]) pts = pts.slice(0, -1); shapes.push({ name, kind:"zone", pts, role:"zone" }); }
    }
    return shapes;
  }
  function parseImport(name, txt){
    const n = (name || "").toLowerCase();
    if (n.endsWith(".gpx") || /<gpx[\s>]/i.test(txt)) return parseGpx(txt);
    if (n.endsWith(".kml") || /<kml[\s>]/i.test(txt)) return parseKml(txt);
    return parseGj(txt);
  }
  function download(name, text, mime){
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type:mime })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function sectorShapes(){
    const lines = (M.edit && M.edit.lines) || LINES.filter(l => l.sector === M.sector);
    const feats = [];
    const area = areaOf(M.sector); if (area) feats.push({ type:"Feature", properties:{ name:M.sector, role:"area" }, geometry:{ type:"Polygon", coordinates:[area[0] && area[0][0] === area[area.length - 1][0] ? area : area.concat([area[0]])] } });
    for (const l of lines){
      if (l.side === "area"){ const ring = l.path.concat(l.path.length && (l.path[0][0] !== l.path[l.path.length - 1][0] || l.path[0][1] !== l.path[l.path.length - 1][1]) ? [l.path[0]] : []); feats.push({ type:"Feature", properties:{ id:l.id, name:l.name, role:"zone" }, geometry:{ type:"Polygon", coordinates:[ring] } }); }
      else if (l.path.length === 1) feats.push({ type:"Feature", properties:{ id:l.id, name:l.name, role:"post" }, geometry:{ type:"Point", coordinates:l.path[0] } });
      else feats.push({ type:"Feature", properties:{ id:l.id, name:l.name, role:"line" }, geometry:{ type:"LineString", coordinates:l.path } });
    }
    return feats;
  }
  function exportGj(){ download(`secteur-${M.sector || "parc"}.geojson`, JSON.stringify({ type:"FeatureCollection", features:sectorShapes() }), "application/geo+json"); }
  function exportKml(){
    const pms = sectorShapes().map(f => {
      const n = esc(f.properties.name || f.properties.id || "");
      if (f.geometry.type === "Point") return `<Placemark><name>${n}</name><Point><coordinates>${f.geometry.coordinates.join(",")}</coordinates></Point></Placemark>`;
      if (f.geometry.type === "LineString") return `<Placemark><name>${n}</name><LineString><coordinates>${f.geometry.coordinates.map(c => c.join(",")).join(" ")}</coordinates></LineString></Placemark>`;
      return `<Placemark><name>${n}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${f.geometry.coordinates[0].map(c => c.join(",")).join(" ")}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`;
    }).join("");
    download(`secteur-${M.sector || "parc"}.kml`, `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${pms}</Document></kml>`, "application/vnd.google-earth.kml+xml");
  }
  async function birdWeightFn(){
    const j = await TEAM.api("GET", `/data?from=2000-01-01&to=2999-12-31&sector=${encodeURIComponent(M.sector)}`);
    if (!j.ok) return null;
    const ok = (j.sessions || []).filter(s => s.review === "ok" && s.photo && s.photo.lat != null);
    if (!ok.length) return null;
    const last = ok.map(s => s.day).sort().pop();
    const samples = ok.filter(s => s.day === last).map(s => ({ p:[s.photo.lon, s.photo.lat], n:s.total || 0 }));
    const area = areaOf(M.sector); if (!area) return null;
    const keys = [...GEO.cells(GEO.bboxOf(area), p => GEO.inRing(p, area) && GEO.isWater(p, MAP), 50)];
    const raw = p => samples.reduce((s, x) => s + (GEO.dist(p, x.p) <= 500 ? x.n : 0), 0);
    const wts = keys.map(k => { const [i, jj] = k.split(",").map(Number); return raw(GEO.ll([(i + 0.5) * 50, (jj + 0.5) * 50])); });
    const pos = wts.filter(x => x > 0).sort((a, b) => a - b), med = pos.length ? pos[Math.floor(pos.length / 2)] : 1;
    const mapw = new Map(keys.map((k, i) => [k, wts[i] > 0 ? wts[i] : med]));
    return (p, key) => mapw.has(key) ? mapw.get(key) : med;
  }
  async function runSplit(){
    const area = areaOf(M.sector);
    if (!area){ toast(me() && me().role === "captain" ? t("splitNeedCap") : t("splitNeed")); return; }
    const k = Math.max(1, Math.min(20, +($("#splitN") && $("#splitN").value) || 1));
    M.splitK = k; M.splitBirds = !!( $("#splitBirds") && $("#splitBirds").checked );
    let weight = null;
    if (M.splitBirds) weight = await birdWeightFn();
    const r = GEO.partition(area, k, MAP, weight ? { weight } : {});
    if (!r || !r.zones.length){ toast(t("splitFew")); return; }
    pushHist(); M.split = r; M.splitSel = 0; M.mode = "split"; M.dirty = true;
    paintPanel(); paintMap(); paintDraw(); beginDraw();
  }
  function keepSplit(){
    if (!M.split) return;
    pushHist();
    const used = new Set(LINES.map(l => l.id).concat(M.edit.lines.map(l => l.id)));
    const nid = () => { for (let i = 1; ; i++){ const id = `${M.sector}-Z${i}`; if (!used.has(id)){ used.add(id); return id; } } };
    M.split.zones.forEach((z, i) => { M.edit.lines.push({ id:nid(), sector:M.sector, name:t("kindZone") + " " + (i + 1), path:z.ring, side:"area", reach:20, fan:null, notes:"" }); });
    M.split = null; M.mode = "view"; M.sel = M.edit.lines.length - 1; M.dirty = true; persistDraft();
    recheck(); paintPanel(); paintMap(); paintDraw();
    const who = $("#lnWho"); if (who) who.focus();
  }
  function showDelToast(){
    ensureChrome();
    $("#mapUndoTxt").textContent = t("lineGone"); $("#mapUndoGo").textContent = t("drawCancel");
    $("#mapUndo").hidden = false;
    clearTimeout(showDelToast._t); showDelToast._t = setTimeout(() => { $("#mapUndo").hidden = true; DEL = null; }, 8000);
  }
  function payloadLines(){
    return M.edit.lines.map(l => ({ id:l.id, name:l.name, path:l.path, side:l.side, reach:l.side === "area" ? 20 : l.reach, fan:l.fan && !(l.fan[0] === 0 && l.fan[1] === 360) ? l.fan : null, notes:l.notes }));
  }
  function bind(){
    const on = (s, ev, f) => { const x = $(s); if (x) x[ev] = f; };
    bindWhere();
    on("#mSec", "onchange", e => { M.sector = e.target.value; startEdit(); recheck(); paintPanel(); paintMap(true); });
    document.querySelectorAll("#mapPanel [data-edit], #mapPanel .ln").forEach(b => b.onclick = ev => { ev.stopPropagation(); const i = +(b.dataset.edit ?? b.dataset.i); if (Number.isNaN(i)) return; M.sel = M.sel === i && !b.dataset.edit ? -1 : i; M.mode = M.sel >= 0 ? "draw" : "view"; if (M.mode === "draw") beginDraw(); paintPanel(); paintMap(); paintDraw(); });
    const newId = pre => { const used = new Set(LINES.map(l => l.id).concat(M.edit.lines.map(l => l.id))); for (let i = 1; ; i++){ const id = `${M.sector}-${pre}${i}`; if (!used.has(id)) return id; } };
    const addNew = (pre, extra) => { pushHist(); M.edit.lines.push(Object.assign({ id:newId(pre), sector:M.sector, name:"", path:[], side:"both", reach:200, fan:null, notes:"" }, extra)); M.sel = M.edit.lines.length - 1; M.mode = "draw"; M.dirty = true; persistDraft(); paintPanel(); paintMap(); beginDraw(); };
    on("#lnAdd", "onclick", () => addNew("L", {}));
    on("#lnAddZone", "onclick", () => addNew("Z", { side:"area", reach:20 }));
    on("#lnAddPost", "onclick", () => addNew("P", { reach:500, fan:[0, 360] }));
    const L_ = () => M.edit.lines[M.sel];
    on("#lnName", "oninput", e => { L_().name = e.target.value; M.dirty = true; persistDraft(); $("#lnSave").disabled = false; });
    on("#lnName", "onchange", () => paintPanel());
    on("#lnUndo", "onclick", popPt);
    on("#lnMe", "onclick", () => { M.pendMe = p => onTap(p); askGps(p => onTap(p), true); });
    on("#lnReach", "oninput", e => { L_().reach = +e.target.value; $("#lnReachV").textContent = fmt(+e.target.value) + " m"; M.dirty = true; persistDraft(); paintMap(); recheck(); });
    on("#lnF0", "onchange", e => { pushHist(); L_().fan[0] = +e.target.value; M.dirty = true; persistDraft(); paintMap(); recheck(); });
    on("#lnF1", "onchange", e => { pushHist(); const v = +e.target.value; L_().fan[1] = v === 360 ? L_().fan[0] + 360 : v; if (v === 360) L_().fan = [0, 360]; M.dirty = true; persistDraft(); paintMap(); recheck(); });
    document.querySelectorAll("#lnSide [data-v]").forEach(b => b.onclick = () => { pushHist(); L_().side = b.dataset.v; M.dirty = true; persistDraft(); paintPanel(); paintMap(); recheck(); });
    on("#lnWho", "onchange", e => { pushHist(); const l = L_(); for (const c in M.edit.assign) if (M.edit.assign[c] === l.id) delete M.edit.assign[c]; if (e.target.value){ for (const c in M.edit.assign) if (c === e.target.value) delete M.edit.assign[c]; M.edit.assign[e.target.value] = l.id; } M.dirty = true; persistDraft(); paintPanel(); });
    on("#lnDone", "onclick", finishDraw);
    on("#lnDel", "onclick", () => { const snap = snapState(); pushHist(); const l = L_(); M.edit.lines.splice(M.sel, 1); for (const c in M.edit.assign) if (M.edit.assign[c] === l.id) delete M.edit.assign[c]; M.sel = -1; M.mode = "view"; M.dirty = true; persistDraft(); DEL = snap; recheck(); paintPanel(); paintMap(); paintDraw(); showDelToast(); });
    on("#lnSave", "onclick", saveLines);
    on("#draftSend", "onclick", saveLines);
    on("#arDraw", "onclick", () => { pushHist(); M.mode = "area"; M.draft = []; M.sel = -1; paintPanel(); paintMap(); beginDraw(); });
    on("#arUndo", "onclick", popPt);
    on("#arSave", "onclick", async () => {
      const ring = M.draft.concat([M.draft[0]]), j = await TEAM.api("POST", "/sectors/geo", { id:M.sector, area:ring });
      if (!j.ok) return toast(j.error || "error");
      TEAM.setSectors(j.sectors.filter(s => s.active)); M.mode = "view"; M.draft = []; toast(t("areaSaved")); recheck(); paintPanel(); paintMap(true); paintDraw();
    });
    on("#mPhotos", "onchange", async e => { M.showPhotos = e.target.checked; if (M.showPhotos) await loadPhotos(); paintPanel(); paintMap(); });
    on("#pasteGo", "onclick", () => {
      const pts = parseCoords($("#pasteBox") && $("#pasteBox").value);
      if (!pts.length){ toast(t("pasteBad")); return; }
      if (M.mode !== "draw" && M.mode !== "area"){ toast(t("drawBanner", { n:0 })); return; }
      pushHist();
      if (M.mode === "area") M.draft = M.draft.concat(pts);
      else { const l = L_(); if (l.fan) l.path = [pts[0]]; else l.path = l.path.concat(pts); }
      M.dirty = true; persistDraft(); recheck(); paintPanel(); paintMap(); paintDraw();
    });
    on("#impGo", "onclick", () => $("#impFile") && $("#impFile").click());
    on("#impFile", "onchange", async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const txt = await f.text(), shapes = parseImport(f.name, txt);
      if (!shapes.length){ toast(t("importNone")); return; }
      M.importShapes = shapes; paintPanel();
    });
    document.querySelectorAll("[data-imp]").forEach(s => s.onchange = () => { M.importShapes[+s.dataset.imp].role = s.value; });
    on("#impKeep", "onclick", async () => {
      if (!M.importShapes) return;
      pushHist();
      const newId2 = pre => { const used = new Set(LINES.map(l => l.id).concat(M.edit.lines.map(l => l.id))); for (let i = 1; ; i++){ const id = `${M.sector}-${pre}${i}`; if (!used.has(id)) return id; } };
      for (const s of M.importShapes){
        if (s.role === "skip" || !s.role) continue;
        if (s.role === "area" && (me().role === "colonel" || me().role === "admin")){
          const ring = s.pts.concat([s.pts[0]]); const j = await TEAM.api("POST", "/sectors/geo", { id:M.sector, area:ring });
          if (j.ok) TEAM.setSectors(j.sectors.filter(x => x.active));
        } else if (s.role === "zone") M.edit.lines.push({ id:newId2("Z"), sector:M.sector, name:s.name || "", path:s.pts, side:"area", reach:20, fan:null, notes:"" });
        else M.edit.lines.push({ id:newId2("L"), sector:M.sector, name:s.name || "", path:s.pts, side:"both", reach:200, fan:s.pts.length === 1 ? [0, 360] : null, notes:"" });
      }
      M.importShapes = null; M.dirty = true; persistDraft(); recheck(); paintPanel(); paintMap();
    });
    on("#exGj", "onclick", exportGj); on("#exKml", "onclick", exportKml);
    on("#splitGo", "onclick", runSplit); on("#splitRedo", "onclick", runSplit); on("#splitKeep", "onclick", keepSplit);
    document.querySelectorAll("[data-zsel]").forEach(b => b.onclick = () => { M.splitSel = +b.dataset.zsel; M.mode = "split"; paintMap(); paintDraw(); });
    document.querySelectorAll("[data-hull]").forEach(b => b.onclick = () => { const l = M.edit.lines.find(x => x.id === b.dataset.hull); if (!l) return; pushHist(); l.path = GEO.hull(l.path); M.dirty = true; persistDraft(); recheck(); paintPanel(); paintMap(); });
    document.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => { const i = M.edit.lines.findIndex(x => x.id === b.dataset.pick); if (i >= 0){ M.sel = i; M.mode = "draw"; paintPanel(); paintMap(); beginDraw(); } });
    document.querySelectorAll("[data-free]").forEach(b => b.onclick = () => { const empty = M.edit.lines.find(l => !Object.values(M.edit.assign).includes(l.id)); if (empty){ pushHist(); M.edit.assign[b.dataset.free] = empty.id; M.dirty = true; persistDraft(); paintPanel(); } });
    on("#versLoad", "onclick", async () => { const j = await TEAM.api("GET", "/lines/history?sector=" + encodeURIComponent(M.sector)); M.history = j.ok ? (j.history || []) : []; paintPanel(); });
    document.querySelectorAll("[data-restore]").forEach(b => b.onclick = async () => {
      const j = await TEAM.api("POST", "/lines/restore", { id:b.dataset.restore, sector:M.sector, version:M.version });
      if (j.status === 409 || j.error === "lines changed"){ M.conflict = j; paintPanel(); return; }
      if (!j.ok){ toast(j.error || "error"); return; }
      try { localStorage.removeItem(draftKey(M.sector)); } catch(e){}
      await load(); startEdit(); recheck(); paintPanel(); paintMap();
    });
    on("#cfMine", "onclick", async () => { M.version = M.conflict.version; M.conflict = null; await saveLines(); });
    on("#cfTheirs", "onclick", async () => { try { localStorage.removeItem(draftKey(M.sector)); } catch(e){} M.conflict = null; M.dirty = false; await load(); startEdit(); recheck(); paintPanel(); paintMap(); });
  }
  async function saveLines(){
    const e = M.edit, bad = e.lines.find(l => !shapeOk(l));
    if (bad){ $("#lnErr").textContent = `${lineLabel(bad.id)} : ${t("needPts")}`; return; }
    persistDraft();
    if (navigator.onLine === false){ M.draftOn = true; paintPanel(); toast(t("draftUnsent")); return; }
    const saveBtn = $("#lnSave"); if (saveBtn) saveBtn.disabled = true;
    const j = await TEAM.api("POST", "/lines", { sector:M.sector, lines:payloadLines(), version:M.version });
    if (j.status === 409 || j.error === "lines changed"){ M.conflict = j; paintPanel(); return; }
    if (!j.ok){ if (j.error === "network"){ M.draftOn = true; paintPanel(); toast(t("draftUnsent")); return; } $("#lnErr") && ($("#lnErr").textContent = j.error || "error"); if (saveBtn) saveBtn.disabled = false; return; }
    const before = ASSIGN, after = e.assign, codes = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const c of codes){
      const b = before[c] || "", a = after[c] || "";
      if (a === b || !TEAM_PEOPLE.some(p => p.code === c && p.sector === M.sector)) continue;
      const r = await TEAM.api("POST", "/assign", { code:c, line:a }); if (!r.ok){ $("#lnErr") && ($("#lnErr").textContent = `${c} : ${r.error}`); }
    }
    try { localStorage.removeItem(draftKey(M.sector)); } catch(err){}
    M.dirty = false; M.draftOn = false; M.conflict = null;
    await load(); startEdit(); recheck(); toast(t("savedLines")); paintPanel(); paintMap(); paintDraw();
  }
  addEventListener("online", () => { if (M.draftOn && SCREEN === "map") saveLines(); });
  addEventListener("pointerup", () => { if (dragArmed){ dragArmed = false; persistDraft(); recheck(); paintPanel(); paintDraw(); } });


  /* ---------- photos of the day on the map, and the checks used on the captain's screen ---------- */
  function photoCheck(s){
    const ph = s && s.photo; if (!ph || ph.lat == null) return null;
    const own = lineById(s.line) || null;
    return GEO.checkPhoto(ph, own, LINES.filter(l => !own || l.sector === own.sector || true));
  }
  /* short flags for a session: what the photo's position says about its author's line */
  function flags(s){
    if (!s) return [];
    const ph = s.photo, own = lineById(s.line);
    if (!own) return [];
    if (!ph || ph.lat == null) return [t("geoNoGps")];
    const c = photoCheck(s), out = [];
    if (c.off) out.push(t("geoOff", { d:fmt(Math.round(c.distM)) }));
    for (const x of c.into.slice(0, 2)){ const l = lineById(x.id); out.push(t("geoInto", { l:l ? (l.name || l.id) : x.id })); }
    return out;
  }
  function facts(s){
    const ph = s && s.photo, own = lineById(s && s.line);
    if (!own || !ph || ph.lat == null) return [];
    const c = photoCheck(s);
    return [c.off ? t("geoOff", { d:fmt(Math.round(c.distM)) }) : t("geoOk"), c.noDir ? t("geoNoDir") : ""].filter(Boolean);
  }
  async function loadPhotos(){
    const d = new Date().toISOString().slice(0, 10), j = await TEAM.api("GET", `/data?from=${d}&to=${d}${M.sector ? "&sector=" + encodeURIComponent(M.sector) : ""}`);
    if (!j.ok){ M.photos = []; M.photosTxt = ""; return; }
    const withPos = j.sessions.filter(s => s.photo && s.photo.lat != null);
    M.photos = withPos.map(s => { const l = lineById(s.line); return { id:s.id, w:GEO.wedge(s.photo, 400), color:l ? colorOf(l) : "#445", flag:flags(s).length > 0 && !!l }; });
    M.photosTxt = withPos.length ? t("photosN", { n:withPos.length, m:j.sessions.length }) : t("photosNone");
    const u = me();
    if (u && u.role === "ranger"){
      const mine = j.sessions.filter(s => s.code === u.code), sp = {};
      for (const s of mine) for (const [c, n] of Object.entries(s.counts || {})) sp[c] = (sp[c] || 0) + n;
      M.mine = { n:mine.length, birds:Object.values(sp).reduce((a, b) => a + b, 0), sp:Object.entries(sp).sort((a, b) => b[1] - a[1]).slice(0, 8),
        wait:mine.filter(s => !s.review).length, back:mine.filter(s => s.review === "back").length, ok:mine.filter(s => s.review === "ok").length };
    }
  }
  /* a small map inside the captain's photo view: the author's line, its strip, and what the photo saw */
  function miniMap(el, s){
    const ph = s && s.photo; if (!ph || ph.lat == null){ el.remove(); return; }
    const own = lineById(s.line), v = MapView(el, { interactive:false }), w = GEO.wedge(ph, 400);
    const lines = own ? LINES.filter(l => l.sector === own.sector) : [];
    v.set({ sectors:sectors(), lines:lines.map(l => ({ ...l, color:colorOf(l), dim:own && l.id !== own.id, sel:own && l.id === own.id })), wedges:[{ w, color:own ? colorOf(own) : "#445", flag:flags(s).length > 0 }] });
    v.fit(GEO.bboxOf(GEO.wedgeRing(w).concat(own ? GEO.stripRing(own) : [])), 0.12);
  }
  /* possible double counts: do the photos of two entries look at the same ground? share 0..1, or null when unknown */
  function sameGround(a, b){ if (!a || !b || !a.photo || !b.photo) return null; return GEO.wedgeOverlap(a.photo, b.photo); }

  /* ---------- hooks ---------- */
  // every record and photo remembers the line its author followed that day, so the checks still hold if lines change later
  const _snap = snapshotVisit; snapshotVisit = function(){ const v = _snap(), l = myLine(); if (l) v.line = l.id; return v; };
  const _payload = sessionPayload; sessionPayload = async function(id){ const x = await _payload(id); if (x && x.kind === "session" && x.meta && !x.meta.line) x.meta.line = (x.visit && x.visit.line) || ""; return x; };
  const _go = go; go = function(name, push){ _go(name, push); if (name === "map" && SCREEN === "map") render(); };
  const _renderHome = renderHome; renderHome = function(){ _renderHome(); paintPost(); };
  const _setLang = setLang; setLang = function(l){ _setLang(l); paintPost(); if (SCREEN === "map") render(); };
  addEventListener("resize", () => { if (SCREEN === "map" && M.view) M.view.draw(); });
  async function loadPeople(){ const u = me(); if (!u || u.role === "ranger") return; const j = await TEAM.api("GET", "/people"); if (j.ok) TEAM_PEOPLE = j.people; if (M.edit) reconcileAssign(); if (SCREEN === "map") paintPanel(); paintPost(); }
  function afterSignIn(){ load(); }
  if (me()) afterSignIn();
  paintPost();
  window.SAT = SAT;
  function showLine(id){
    const l = lineById(id); if (l){ M.sector = l.sector; const i = LINES.filter(x => x.sector === l.sector).findIndex(x => x.id === id); M.sel = i; }
    go("map");
  }
  return { _m:M, SAT, load, afterSignIn, flags, facts, miniMap, sameGround, lineById, myLine, describe, MapView, lines:() => LINES, showLine, setLocal(lines, assign){ LINES = lines; ASSIGN = assign; paintPost(); } };
})();
window.SECT = SECT;     // team.js checks window.SECT (a top-level const is not a window property)
