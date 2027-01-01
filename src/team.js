/* =========================================================
   TEAM: accounts, sign-in and the team views (docs/team-version-spec.md, sections 1 to 3 and 7).
   Loaded after the main script, before start. Without an account the app is in try mode: everything works
   on the phone, nothing is sent. Roles: admin, colonel, captain, ranger. The server enforces every rule;
   this file only shows what the signed-in person may do.
   ========================================================= */
const TEAM = (() => {
  let DEMO = null, TOUR = null, SNAP = null, CHAIN = null;      // guided-tour and example-chain state; declared first because a signed-in phone loads sectors at start
  const L = {
    fr: {
      tabReview:"À valider", rvWait:"{n} photos attendent votre décision", rvWait1:"1 photo attend votre décision", rvNone:"Aucune photo à valider sur cette période.",
      rvBulk:"Valider les {n} photos sans alerte", rvBulkAsk:"Valider {n} photos sans alerte ? Vous pourrez revenir sur chaque décision.", rvBulkDone:"{n} photos validées",
      rvOwn:"Vos propres photos sont validées par le colonel.", rvClean:"Sans alerte", rvFlagGap:"Écart avec le carnet : {g} %", rvFlagFast:"Pointée très vite", rvFlagArea:"Zone comptée non indiquée",
      rvOkH:"Validées", rvBackH:"Renvoyées, en attente de l'agent", rvNoH:"Refusées, hors des feuilles",
      rvOk:"Valider", rvBack:"Renvoyer à l'agent", rvNo:"Refuser", rvUndo:"Annuler la décision", rvSendBack:"Renvoyer", rvSendNo:"Refuser la photo",
      rvWhy:"Pourquoi ?", rvNote:"Message pour l'agent", rvNoteD:"Facultatif si une raison est choisie. Par exemple : le groupe à gauche n'est pas pointé.", rvNeed:"Choisissez une raison ou écrivez un message.",
      rvR_missed:"Oiseaux oubliés", rvR_species:"Espèces à revoir", rvR_blurry:"Photo floue ou trop lointaine", rvR_double:"Déjà comptés sur une autre photo", rvR_other:"Autre",
      rvSt_:"En attente", rvSt_ok:"Validée", rvSt_no:"Refusée", rvSt_back:"À corriger", rvBy:"{d} par {c}, {w}",
      rvHint:"Chaque groupe est-il pointé, et les espèces sont-elles justes ? Le cadre en pointillés est la zone que l'agent dit avoir entièrement comptée.",
      rvMineH:"À corriger", rvMineD:"Votre capitaine a renvoyé ces photos. Corrigez-les puis enregistrez : elles repartent en validation.", rvFix:"Corriger cette photo",
      rvCarnet:"Carnet {a}, points {b}", rvSecs:"{m} min de pointage", rvTaken:"prise à {h}", rvSun:"soleil à {e}°", rvDrone:"drone vu de dessus", rvLight_hard:"lumière dure", rvLight_back:"contre-jour", rvLight_low:"soleil bas", rvLight_good:"bonne lumière", rvLight_dark:"nuit",
      tmPending:"Lignes de photos pas encore validées : {n}. Elles comptent dans les feuilles tant qu'elles ne sont pas refusées.", tmRefused:"Lignes de photos refusées, hors des feuilles : {n}",
      tmOkOnly:"Validées seulement", tmOkOnlyD:"Feuilles et tableaux avec les seules photos validées, plus les comptages du carnet",
      tmAddTeam:"Ajouter un membre à mon équipe", tmAddTeamD:"Un agent ou un écogarde de votre secteur, {s}. Il pourra se connecter tout de suite avec le code provisoire.", tmBy:"créé par {c}",
      tmTryShort:"Rien n'est envoyé sans compte.", tmOthersShort:"{n} en attente pour un autre compte", tmOthers:"{n} en attente pour {c} : ce compte doit se connecter sur ce téléphone pour les envoyer.",
      tmCmpH:"Carnet et outil", tmCmpD:"Pour chaque espèce et chaque secteur, le chiffre du carnet comparé aux points, sur les photos où le chiffre du carnet a été saisi. Concordant : écart de 5 oiseaux au plus sous 50 oiseaux, 10 % au plus au-delà, 15 % pour les carrés.",
      tmCmpNone:"Aucune photo de cette période n'a de chiffre du carnet. Saisissez-le à l'étape Vérifiez et enregistrez.", tmCmpSum:"Lignes concordantes : {a} sur {b}", tmCmpBig:"Lignes de 50 oiseaux ou plus concordantes : {a} sur {b} ({p} %). La porte C demande 80 % sur trois comptages mensuels de suite.",
      phH:"Passage progressif, par secteur", phD:"Par mois, la part des lignes de 50 oiseaux ou plus où le carnet et les points concordent à 10 % près. La porte C demande 80 % trois mois de suite, avec au moins 5 lignes chaque mois. La passer ne change rien tout seul : le colonel et Wetlands International décident.",
      phNone:"Aucune ligne avec le chiffre du carnet sur cette période.", phRows:"Lignes avec carnet", phLast:"Trois derniers mois", phStep:"Étape", phStep1:"Apprentissage", phStep2:"Comparaison", phStep3:"Porte C atteinte : décision à prendre", phAll:"Pour voir les mois précédents, choisissez « Tout » en haut.",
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
      tmAccount:"Compte", tmAs:"Connecté : {c}", tmSendNeed:"Se connecter pour envoyer", tmQueueKept:"En attente sur ce téléphone : {n}. Tout partira après la prochaine connexion.",tmSrcHand:"carnet", tmSrcPhoto:"photo", tmSrcBlock:"photo, carrés",
      tmRole_admin:"Administrateur", tmRole_colonel:"Colonel", tmRole_captain:"Capitaine", tmRole_ranger:"Agent",
      tmSector:"Secteur", tmSectorD:"Le secteur où vous comptez aujourd'hui.", tmAllSectors:"Tous les secteurs", tmNoSector:"Aucun",
      tmFrom:"Du", tmTo:"au", tmAll:"Tout", tmToday:"Aujourd'hui", tmRefresh:"Actualiser",
      tabTeam:"Équipe", tabResults:"Résultats", tabPeople:"Personnes", tabSectors:"Secteurs", tabLog:"Journal", tabUsage:"Utilisation",
      usStuck:"Où l'outil coince", usPeople:"Par personne", usFunnel:"Parcours d'une photo", usErrors:"Erreurs", usHelp:"Questions d'aide les plus ouvertes", usVersions:"Versions en cours", usDaily:"Personnes actives par jour",
      usActiveToday:"Actives aujourd'hui", usActiveRange:"Actives sur la période", usSaved:"Photos enregistrées", usAbandoned:"Photos quittées", usErrN:"Erreurs", usOld:"Téléphones pas à jour",
      usEmpty:"Aucun usage reçu sur cette période. Les agents doivent être connectés et envoyer leur travail, ou ouvrir Envoyer dès qu'il y a du réseau.",
      usEmptyPeople:"Personne n'a encore envoyé d'usage. Demandez à chacun de se connecter, puis de pointer au moins une photo.",
      usEmptyFind:"Rien à signaler pour l'instant. Revenez après quelques jours d'usage réel.",
      usEmptyErr:"Aucune erreur reçue sur cette période.", usEmptyHelp:"Aucune question d'aide ouverte sur cette période.",
      usTap:"Touchez une personne pour voir son fil et ses chiffres.", usBack:"Retour à l'utilisation",
      usLast:"Dernière fois", usDays:"Jours actifs", usTime:"Temps à l'écran", usStart:"Photos ouvertes", usLeft:"Quittées à", usMed:"Médiane par photo", usMed100:"Médiane pour 100 points",
      usUndo:"Annulations", usLoupe:"Loupe", usAuto:"Comptage auto", usConfirm:"Cercles confirmés", usHelpN:"Aide", usFail:"Envois ratés", usVer:"Version", usTut:"Exemple guidé", usTutYes:"Fait", usTutNo:"Pas fini",
      usReturned:"Photos renvoyées", usReach:"Arrivées", usLeftN:"Quittées ici", usMedStep:"Médiane",
      usFindLeft:"L'étape « {s} » est celle où l'on quitte le plus souvent une photo ({n}).",
      usFindHelp:"L'aide de l'écran {s} est la plus ouverte : {q}",
      usFindErr:"L'erreur « {m} » a été vue par {n} personnes.",
      usFindTut:"{c} n'a pas fini l'exemple guidé.",
      usFindBack:"{c} a {n} photos renvoyées pour la même raison : {r}.",
      usFindOld:"{n} téléphone(s) n'ont pas la version la plus récente.",
      usStep_species:"Espèce", usStep_size:"Taille", usStep_extent:"Combien", usStep_zone:"Contour", usStep_dot:"Pointer", usStep_check:"Vérifier", usStep_saved:"Enregistré",
      usKind_device:"Téléphone", usKind_screen:"Écran", usKind_open:"Photo ouverte", usKind_step:"Étape", usKind_abandon:"Photo quittée", usKind_save:"Photo enregistrée", usKind_done:"J'ai fini",
      usKind_auto:"Comptage auto", usKind_rings:"Cercles", usKind_sort:"Tri des espèces", usKind_tut:"Exemple guidé", usKind_chain:"Chaîne de l'exemple", usKind_help:"Aide", usKind_guide:"Guide",
      usKind_tour:"Visite guidée", usKind_tally:"Carnet", usKind_send:"Envoi", usKind_error:"Erreur",
      usSec:"{n} s", usMin:"{n} min",
      tmPerson:"Personne", tmPhotos:"Photos", tmBirds:"Oiseaux", tmMinPhoto:"Min par photo", tmHand:"Sans photo", tmLast:"Dernier envoi", tmNothing:"Rien d'envoyé sur cette période.",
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
      tourOfferH:"Visite guidée", tourOfferP:"Quelques écrans, avec des données d'exemple. Rien n'est envoyé. Vous pouvez la refaire depuis l'aide ou le compte.", tourStart:"Commencer la visite", tourLater:"Plus tard",
      tourNext:"Suivant", tourSkip:"Passer la visite", tourHelp:"Visite guidée",
      fdH:"Nouveautés", fdEmpty:"Rien de nouveau pour vous.", fdOpen:"Ouvrir", fdWait:"À valider : {n} photos", fdWait1:"À valider : 1 photo",
      fdPhoto:"{c} a envoyé une photo, {n} oiseaux", fdPhotos:"{c} a envoyé {k} photos, {n} oiseaux", fdHand:"{c} a envoyé un comptage du carnet, {n} oiseaux",
      fdRevOk:"Votre photo est validée", fdRevBack:"Votre photo est renvoyée", fdRevNo:"Votre photo est refusée", fdRevOther:"Décision sur une photo",
      fdLine:"Les lignes de visée du secteur ont été enregistrées", fdAssign:"Une ligne vous est donnée : {l}", fdAssignOff:"Votre ligne a été retirée",
      fdAccNew:"Votre compte a été créé par {c}", fdAccReset:"Votre code secret a été réinitialisé par {c}",
      fdAccNewOther:"Compte de {a} créé par {c}", fdAccResetOther:"Code secret de {a} réinitialisé par {c}",
      fdSector:"La zone d'un secteur a été changée", fdSub:"La fiche a été transmise ({p})", fdChanged:"Modifié après transmission",
      fdFix:"Corriger", fdMineToday:"Aujourd'hui", fdMineMonth:"Ce mois", fdStWait:"En attente", fdStOk:"Validée", fdStBack:"Renvoyée", fdStNo:"Refusée",
      fdAlert:"Alertes sur ce téléphone", fdAlertD:"Une notification sur ce téléphone quand l'application est ouverte, s'il y a du nouveau. Rien n'est envoyé par un serveur.",
      fdAlertOn:"Alertes allumées", fdAlertOff:"Alertes refusées par le téléphone",
      sbH:"Transmettre la fiche", sbD:"Choisissez la campagne et les dates. La liste dit ce qui reste à régler. Pendant l'apprentissage, le carnet reste le chiffre officiel.",
      sbJan:"Recensement de janvier (IWC)", sbMonth:"Comptage mensuel", sbPeriod:"Mois", sbGo:"Voir la liste",
      sbWait:"Photos encore en attente de validation : {n}", sbBack:"Photos renvoyées et pas encore corrigées : {n}", sbDbl:"Doublons possibles pas encore tranchés : {n}",
      sbEmpty:"Secteurs sans donnée à ces dates : {s}", sbNoline:"Secteurs dont des écogardes n'ont pas de ligne : {s}", sbNoeye:"Photos sans chiffre du carnet : {n}",
      sbFix:"Aller régler", sbOver:"Passer outre, avec un mot", sbNote:"Mot (gardé)", sbNeedNote:"Écrivez un mot pour passer outre.",
      sbSrc:"Chiffre officiel, par secteur", sbCarnet:"Carnet (officiel pendant l'apprentissage)", sbDots:"Points",
      sbAccept:"Accepter les points pour cette ligne, avec un mot", sbSend:"Télécharger les feuilles et enregistrer",
      sbAfterH:"Dernière étape, à la main", sbAfterP:"Connectez-vous sur iwc.wetlands.org, envoyez le fichier, gardez la confirmation.",
      sbAfterM:"Pour un comptage mensuel, envoyez le fichier à l'adresse DPN que le colonel utilise.",
      sbDone:"Fiche transmise le {d}", sbList:"Fiches transmises", sbNone:"Aucune fiche transmise pour l'instant.",
      sbSent:"Transmis le {d}", sbAfter:"modifié après transmission", sbSrcTag:"{s} : {k}",
      help_team:[["Qui voit quoi ?","Un agent voit son travail. Un capitaine voit son secteur. Le colonel et les administrateurs voient tout le parc."],
        ["Comment créer un compte ?","Onglet Personnes. Le colonel crée capitaines et agents ; un capitaine ajoute les agents et écogardes de son secteur. Donnez le code et le code secret provisoire à la personne. Elle choisira son propre code à la première connexion."],
        ["Valider les photos","Onglet À valider. Ouvrez chaque photo : si le pointage est juste, Valider. S'il manque des oiseaux ou si une espèce est fausse, Renvoyer à l'agent avec un mot ; il corrige et la photo revient. Refuser retire la photo des feuilles. Les photos d'un capitaine sont validées par le colonel."],
        ["Quelqu'un a oublié son code secret","Onglet Personnes, Nouveau code provisoire. Un capitaine peut le faire pour les agents de son secteur."],
        ["Doublons possibles","Deux personnes du même secteur ont noté la même espèce à moins d'une heure d'intervalle. Regardez les photos et décochez la ligne qui compte le même groupe une deuxième fois. Les feuilles suivent vos choix."],
        ["Les comptages au carnet restent-ils officiels ?","Oui. Pendant les premiers mois, comparez la feuille de l'outil avec la feuille du carnet, secteur par secteur."],
        ["Nouveautés","En haut de l'accueil et de l'écran Équipe : ce qui s'est passé et vous concerne. Une photo renvoyée s'ouvre pour correction. Le capitaine voit aussi le nombre de photos à valider."],
        ["Transmettre la fiche","Le colonel choisit le recensement ou le mois, vérifie la liste, choisit Carnet ou Points par secteur, puis télécharge la feuille. L'envoi sur iwc.wetlands.org reste un geste humain."],
        ["Utilisation","Réservé aux administrateurs. On y voit comment l'outil est utilisé, où l'on bloque, et ce qui casse. Jamais le contenu des photos ni le texte tapé."]]
    },
    en: {
      tabReview:"To validate", rvWait:"{n} photos wait for your decision", rvWait1:"1 photo waits for your decision", rvNone:"No photo to validate in this period.",
      rvBulk:"Validate the {n} photos with no warning", rvBulkAsk:"Validate {n} photos with no warning? You can change each decision later.", rvBulkDone:"{n} photos validated",
      rvOwn:"Your own photos are validated by the colonel.", rvClean:"No warning", rvFlagGap:"Gap with the notebook: {g} %", rvFlagFast:"Dotted very fast", rvFlagArea:"Counted area not marked",
      rvOkH:"Validated", rvBackH:"Returned, waiting for the ranger", rvNoH:"Refused, left out of the sheets",
      rvOk:"Validate", rvBack:"Return to the ranger", rvNo:"Refuse", rvUndo:"Undo the decision", rvSendBack:"Return", rvSendNo:"Refuse the photo",
      rvWhy:"Why?", rvNote:"Message for the ranger", rvNoteD:"Optional if a reason is chosen. For example: the flock on the left is not dotted.", rvNeed:"Choose a reason or write a message.",
      rvR_missed:"Birds missed", rvR_species:"Species to check", rvR_blurry:"Blurry or too far", rvR_double:"Already counted on another photo", rvR_other:"Other",
      rvSt_:"Waiting", rvSt_ok:"Validated", rvSt_no:"Refused", rvSt_back:"To correct", rvBy:"{d} by {c}, {w}",
      rvHint:"Is every flock dotted, and are the species right? The dashed frame is the area the ranger says was counted in full.",
      rvMineH:"To correct", rvMineD:"Your captain returned these photos. Correct them, then save: they go back for validation.", rvFix:"Correct this photo",
      rvCarnet:"Notebook {a}, dots {b}", rvSecs:"{m} min of dotting", rvTaken:"taken at {h}", rvSun:"sun at {e}°", rvDrone:"drone looking down", rvLight_hard:"hard light", rvLight_back:"against the light", rvLight_low:"low sun", rvLight_good:"good light", rvLight_dark:"night",
      tmPending:"Photo rows not validated yet: {n}. They count in the sheets unless refused.", tmRefused:"Refused photo rows, left out of the sheets: {n}",
      tmOkOnly:"Validated only", tmOkOnlyD:"Sheets and tables with validated photos only, plus notebook counts",
      tmAddTeam:"Add someone to my team", tmAddTeamD:"A ranger or eco guard of your sector, {s}. They can sign in straight away with the temporary passcode.", tmBy:"created by {c}",
      tmTryShort:"Nothing is sent without an account.", tmOthersShort:"{n} waiting for another account", tmOthers:"{n} waiting for {c}: that account must sign in on this phone to send them.",
      tmCmpH:"Notebook and tool", tmCmpD:"For each species and sector, the notebook count against the dots, on photos where the notebook count was entered. In agreement: within 5 birds under 50 birds, within 10 % above, 15 % for squares.",
      tmCmpNone:"No photo in this period has a notebook count. Enter it at the Check and save step.", tmCmpSum:"Rows in agreement: {a} of {b}", tmCmpBig:"Rows of 50 birds or more in agreement: {a} of {b} ({p} %). Gate C asks for 80 % over three monthly counts in a row.",
      phH:"Moving to the tool, by sector", phD:"For each month, the share of rows of 50 birds or more where the notebook and the dots agree within 10 %. Gate C asks for 80 % three months in a row, with at least 5 rows each month. Passing it changes nothing by itself: the colonel and Wetlands International decide.",
      phNone:"No row with a notebook count in this period.", phRows:"Rows with notebook", phLast:"Last three months", phStep:"Step", phStep1:"Learning", phStep2:"Comparison", phStep3:"Gate C reached: a decision to take", phAll:"To see earlier months, choose \"All\" at the top.",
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
      tmAccount:"Account", tmAs:"Signed in: {c}", tmSendNeed:"Sign in to send", tmQueueKept:"Waiting on this phone: {n}. All of it goes after the next sign-in.",tmSrcHand:"notebook", tmSrcPhoto:"photo", tmSrcBlock:"photo, squares",
      tmRole_admin:"Administrator", tmRole_colonel:"Colonel", tmRole_captain:"Captain", tmRole_ranger:"Ranger",
      tmSector:"Sector", tmSectorD:"The sector you count in today.", tmAllSectors:"All sectors", tmNoSector:"None",
      tmFrom:"From", tmTo:"to", tmAll:"All", tmToday:"Today", tmRefresh:"Refresh",
      tabTeam:"Team", tabResults:"Results", tabPeople:"People", tabSectors:"Sectors", tabLog:"Log", tabUsage:"Usage",
      usStuck:"Where the tool struggles", usPeople:"By person", usFunnel:"Photo flow", usErrors:"Errors", usHelp:"Help questions opened most", usVersions:"Versions in use", usDaily:"Active people by day",
      usActiveToday:"Active today", usActiveRange:"Active in the period", usSaved:"Photos saved", usAbandoned:"Photos left", usErrN:"Errors", usOld:"Phones not updated",
      usEmpty:"No usage received in this period. Rangers need to be signed in and send their work, or open Send as soon as there is signal.",
      usEmptyPeople:"Nobody has sent usage yet. Ask each person to sign in, then dot at least one photo.",
      usEmptyFind:"Nothing to flag yet. Come back after a few days of real use.",
      usEmptyErr:"No error received in this period.", usEmptyHelp:"No help question opened in this period.",
      usTap:"Tap a person to see their timeline and their numbers.", usBack:"Back to usage",
      usLast:"Last seen", usDays:"Active days", usTime:"Time on screen", usStart:"Photos opened", usLeft:"Left at", usMed:"Median per photo", usMed100:"Median per 100 dots",
      usUndo:"Undo", usLoupe:"Magnifier", usAuto:"Automatic count", usConfirm:"Rings confirmed", usHelpN:"Help", usFail:"Send failures", usVer:"Version", usTut:"Guided example", usTutYes:"Done", usTutNo:"Not finished",
      usReturned:"Returned photos", usReach:"Reached", usLeftN:"Left here", usMedStep:"Median",
      usFindLeft:"The step \"{s}\" is where a photo is left most often ({n}).",
      usFindHelp:"Help on the {s} screen is opened most: {q}",
      usFindErr:"The error \"{m}\" was seen by {n} people.",
      usFindTut:"{c} has not finished the guided example.",
      usFindBack:"{c} has {n} photos returned for the same reason: {r}.",
      usFindOld:"{n} phone(s) do not have the latest version.",
      usStep_species:"Species", usStep_size:"Size", usStep_extent:"How many", usStep_zone:"Outline", usStep_dot:"Dot", usStep_check:"Check", usStep_saved:"Saved",
      usKind_device:"Phone", usKind_screen:"Screen", usKind_open:"Photo opened", usKind_step:"Step", usKind_abandon:"Photo left", usKind_save:"Photo saved", usKind_done:"I'm done",
      usKind_auto:"Automatic count", usKind_rings:"Rings", usKind_sort:"Species sort", usKind_tut:"Guided example", usKind_chain:"Example chain", usKind_help:"Help", usKind_guide:"Guide",
      usKind_tour:"Guided tour", usKind_tally:"Notebook", usKind_send:"Send", usKind_error:"Error",
      usSec:"{n} s", usMin:"{n} min",
      tmPerson:"Person", tmPhotos:"Photos", tmBirds:"Birds", tmMinPhoto:"Min per photo", tmHand:"No photo", tmLast:"Last sent", tmNothing:"Nothing sent in this period.",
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
      tourOfferH:"Guided tour", tourOfferP:"A few screens, with example data. Nothing is sent. You can play it again from Help or Account.", tourStart:"Start the tour", tourLater:"Later",
      tourNext:"Next", tourSkip:"Skip the tour", tourHelp:"Guided tour",
      fdH:"What's new", fdEmpty:"Nothing new for you.", fdOpen:"Open", fdWait:"To validate: {n} photos", fdWait1:"To validate: 1 photo",
      fdPhoto:"{c} sent a photo, {n} birds", fdPhotos:"{c} sent {k} photos, {n} birds", fdHand:"{c} sent a notebook count, {n} birds",
      fdRevOk:"Your photo is validated", fdRevBack:"Your photo is returned", fdRevNo:"Your photo is refused", fdRevOther:"A decision on a photo",
      fdLine:"The sector's lines of sight were saved", fdAssign:"A line is given to you: {l}", fdAssignOff:"Your line was removed",
      fdAccNew:"Your account was created by {c}", fdAccReset:"Your passcode was reset by {c}",
      fdAccNewOther:"Account of {a} created by {c}", fdAccResetOther:"Passcode of {a} reset by {c}",
      fdSector:"A sector area was changed", fdSub:"The sheet was submitted ({p})", fdChanged:"Changed after submission",
      fdFix:"Correct", fdMineToday:"Today", fdMineMonth:"This month", fdStWait:"Waiting", fdStOk:"Validated", fdStBack:"Returned", fdStNo:"Refused",
      fdAlert:"Alerts on this phone", fdAlertD:"A notice on this phone while the app is open, when there is something new. No server sends it.",
      fdAlertOn:"Alerts on", fdAlertOff:"The phone refused alerts",
      sbH:"Submit the sheet", sbD:"Choose the campaign and the dates. The list says what is still open. During learning, the notebook stays the official figure.",
      sbJan:"January census (IWC)", sbMonth:"Monthly count", sbPeriod:"Month", sbGo:"See the list",
      sbWait:"Photos still waiting for validation: {n}", sbBack:"Photos returned and not yet corrected: {n}", sbDbl:"Possible double counts not yet decided: {n}",
      sbEmpty:"Sectors with no data on those dates: {s}", sbNoline:"Sectors whose eco guards have no line: {s}", sbNoeye:"Photos with no notebook number: {n}",
      sbFix:"Go and fix", sbOver:"Override, with a note", sbNote:"Note (kept)", sbNeedNote:"Write a note to override.",
      sbSrc:"Official figure, by sector", sbCarnet:"Notebook (official during learning)", sbDots:"Dots",
      sbAccept:"Accept the dots for this row, with a note", sbSend:"Download the sheets and record",
      sbAfterH:"Last step, by hand", sbAfterP:"Sign in at iwc.wetlands.org, upload the file, keep the confirmation.",
      sbAfterM:"For a monthly count, send the file to the DPN address the colonel uses.",
      sbDone:"Sheet submitted on {d}", sbList:"Submitted sheets", sbNone:"No sheet submitted yet.",
      sbSent:"Submitted on {d}", sbAfter:"changed after submission", sbSrcTag:"{s}: {k}",
      help_team:[["Who sees what?","A ranger sees their own work. A captain sees their sector. The colonel and administrators see the whole park."],
        ["How do I create an account?","People tab. The colonel creates captains and rangers; a captain adds the rangers and eco guards of his sector. Give the code and temporary passcode to the person. They choose their own at first sign-in."],
        ["Validating photos","To validate tab. Open each photo: if the dots are right, Validate. If birds are missing or a species is wrong, Return to the ranger with a note; they correct it and it comes back. Refuse leaves the photo out of the sheets. A captain's photos are validated by the colonel."],
        ["Someone forgot their passcode","People tab, New temporary passcode. A captain can do it for rangers of their sector."],
        ["Possible double counts","Two people in the same sector logged the same species less than an hour apart. Look at the photos and untick the row that counts the same flock again. The sheets follow your choices."],
        ["Do notebook counts stay official?","Yes. In the first months, compare the tool's sheet with the notebook sheet, sector by sector."],
        ["What's new","At the top of Home and of the Team screen: what happened that concerns you. A returned photo opens for correction. The captain also sees how many photos wait for validation."],
        ["Submit the sheet","The colonel chooses the census or the month, checks the list, picks Notebook or Dots for each sector, then downloads the sheet. Uploading on iwc.wetlands.org stays a human step."],
        ["Usage","Administrators only. It shows how the app is used, where people get stuck, and what breaks. It never shows photo content or typed text."]]
    }
  };
  for (const k of ["fr", "en"]) { const { help_team, ...words } = L[k]; Object.assign(T[k], words); T[k].help = Object.assign({}, T[k].help, { team:help_team }); }
  const PAL = ["#ff4b2b","#2f6fd6","#f5b400","#18a37a","#9b4dca","#e0679a","#0aa5c2","#8a5a2b","#5a6b00","#1b2b6b"];
  const RANKS = ["ranger","captain","colonel","admin"];
  const rank = r => RANKS.indexOf(r);
  let SECTORS = JSON.parse(ls("flock.sectors") || "[]");
  const S = { okOnly:false, tab:null, from:new Date().toISOString().slice(0, 10), to:new Date().toISOString().slice(0, 10), sector:"", data:null, team:null, people:null, person:null, usagePerson:null, usageSort:{ k:"code", dir:1 }, usage:null };
  const me = () => window.__chainMe || (AUTH && AUTH.user);
  const base = () => (PREFS.upload || "").replace(/\/+$/, "");
  const roleName = r => t("tmRole_" + r);
  const secName = id => (SECTORS.find(s => s.id === id) || {}).name || id || t("tmNoSector");
  const srcName = s => s === "tally" ? t("tmSrcHand") : s === "block" ? t("tmSrcBlock") : t("tmSrcPhoto");
  const spLabel = c => { try { return spName(c); } catch(e){ return c; } };

  async function api(method, path, body){
    if (DEMO) return demoApi(method, path, body);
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
    if (e === "give a reason or a note") return t("rvNeed");
    if (e === "you cannot judge your own photo") return t("rvOwn");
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
  // the team button is the tab bar's #teamTile (app.html): "Équipe" for managers, "Mon travail" for rangers, hidden in try mode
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
  function afterSignIn(){ closeSheets(); toast(t("tmWelcome", { c:AUTH.user.code })); loadSectors(); if (window.SECT) SECT.afterSignIn(); if (!VISIT.sector && AUTH.user.sector){ VISIT.sector = AUTH.user.sector; persist(); } paintAll(); if (window.uDevice) window.uDevice(); sendQueue(); if (!PREFS.tourSeen) offerTour(); }
  async function signOut(){
    if (!confirmOut()) return;
    await api("POST", "/auth/logout"); AUTH = null; save(); paintAll(); if (SCREEN === "team") go("home");
  }
  function confirmOut(){ return !QUEUE.length || window.confirm(t("tmConfirmOut")); }
  function save(){ if (window.__chainOn) return; ls("flock.auth", JSON.stringify(AUTH)); }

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
  $("#sendNow").onclick = e => { if (window.__chainOn) return; if ((!AUTH || AUTH.user.must_change) && QUEUE.length){ openAuth(AUTH ? "first" : "login"); return; } return sendClick(e); };
  function paintSettings(){
    const u = me(), c = $("#acctCard");
    if (u){
      c.innerHTML = `<b>${t("tmAccount")}</b><p class="tm-who">${t("tmAs", { c:`<span class="mono">${esc(u.code)}</span>` })}<br>${esc(roleName(u.role))}${u.sector ? ", " + esc(secName(u.sector)) : ""}${u.name ? ", " + esc(u.name) : ""}</p>
        <div class="tm-row"><button class="btn line sm" id="acChange">${t("tmChange")}</button><button class="btn line sm" id="acOut">${t("tmSignOut")}</button></div>
        ${u.must_change ? "" : `<button class="btn text sm" id="acTour">${t("tourHelp")}</button>`}`;
      $("#acChange").onclick = () => openAuth(u.must_change ? "first" : "change"); $("#acOut").onclick = signOut;
      if ($("#acTour")) $("#acTour").onclick = () => startTour();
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
    const out = ["review", "team", "results", "people"];
    if (r === "admin") out.push("sectors", "log", "usage");
    return out;
  }
  const TABNAME = { review:"tabReview", team:"tabTeam", results:"tabResults", people:"tabPeople", sectors:"tabSectors", log:"tabLog", usage:"tabUsage", mine:"tmMine" };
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
    if (S.tab === "usage") $("#tmSecWrap").style.display = "none";
    load();
  }
  $("#tmTabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (!b) return; if (b.dataset.tab === "usage" && S.tab !== "usage"){ const to = new Date(), from = new Date(to.getTime() - 13 * 864e5); S.to = to.toISOString().slice(0, 10); S.from = from.toISOString().slice(0, 10); } S.tab = b.dataset.tab; S.person = null; S.usagePerson = null; render(); };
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
    if (S.tab === "review") return loadReview();
    if (S.tab === "team") return loadTeam();
    if (S.tab === "results") return loadResults();
    if (S.tab === "people") return loadPeople();
    if (S.tab === "sectors") return loadSectorsTab();
    if (S.tab === "log") return loadLog();
    if (S.tab === "usage") return loadUsage();
  }
  const when = s => s ? new Date(s).toLocaleString(LANG === "en" ? "en-GB" : "fr-FR", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }) : "";
  function sessionList(sessions, extra){
    if (!sessions.length) return `<p class="note tm-pad">${t("tmNothing")}</p>`;
    return `<div class="list tm-ses">${sessions.map(s => { const sn = submittedNote(s.day, s.received || s.at); return `<button class="dl" data-ses="${esc(s.id)}"><span class="t"><b>${s.species.map((c, i) => `<span class="sp1"><i class="tm-sw" style="background:${PAL[i % PAL.length]}"></i>${esc(spLabel(c))}<span class="num">${fmt(s.counts[c] || 0)}</span></span>`).join("")}</b><span>${esc(s.code)}, ${esc(secName(s.sector))}, ${when(s.at || s.received) || esc(s.day)}${s.photo_pruned ? ", " + t("tmPhotoGone") : ""}</span>${sn ? `<small>${esc(sn)}</small>` : ""}${extra ? extra(s) : ""}</span><span class="x">${stTag(s.review)}${t("tmSee")}</span></button>`; }).join("")}</div>`;
  }
  const stTag = r => `<span class="tm-tag rv-${r || "wait"}">${t("rvSt_" + (r || ""))}</span>`;
  function bindSessions(ctx){ $("#tmBody").querySelectorAll("[data-ses]").forEach(b => b.onclick = () => viewSession(b.dataset.ses, ctx)); }

  async function loadMine(){
    const j = await api("GET", "/data?" + q()); if (!j.ok) return failed(j);
    S.data = j;
    const photos = j.sessions.length, birds = j.sessions.reduce((a, s) => a + s.total, 0), hand = j.records.filter(r => r.source === "tally").length;
    const back = j.sessions.filter(s => s.review === "back");
    body(`${back.length ? `<div class="card rv-mine"><b>${t("rvMineH")}</b><p class="note">${t("rvMineD")}</p>${back.map(s => `<div class="rv-mine-r"><span><b>${s.species.map(c => `${esc(spLabel(c))} <span class="num">${fmt(s.counts[c] || 0)}</span>`).join(", ")}</b>
          <small>${when(s.at || s.received)}${s.review_reason ? ", " + t("rvR_" + s.review_reason) : ""}${s.review_by ? ", " + esc(s.review_by) : ""}</small>${s.review_note ? `<q>${esc(s.review_note)}</q>` : ""}</span>
          <button class="btn primary sm" data-fix="${esc(s.id)}">${t("rvFix")}</button></div>`).join("")}</div>` : ""}
      <div class="tm-kpis"><div><b class="num">${fmt(photos)}</b><span>${t("tmPhotos")}</span></div><div><b class="num">${fmt(birds)}</b><span>${t("tmBirds")}</span></div><div><b class="num">${fmt(hand)}</b><span>${t("tmHand")}</span></div></div>
      <p class="note tm-pad">${t("tmMyPhone", { n:QUEUE.length })}</p><div class="sec">${t("tmSessions")}</div>${sessionList(j.sessions)}`);
    bindSessions();
    $("#tmBody").querySelectorAll("[data-fix]").forEach(b => b.onclick = () => reopenPhoto(b.dataset.fix));
  }

  /* captain validation: the eco guards dot, the captain (or the colonel, for a captain's own photos) says yes or no.
     Photos with a warning come first: a big gap with the notebook, dotting much faster than anyone can tap, or no area
     marked as counted in full. */
  function warnings(s, records){
    const w = [], rs = records.filter(r => r.photo_id === s.id && r.eye != null);
    if (rs.length){
      const eye = rs.reduce((a, r) => a + r.eye, 0), tool = rs.reduce((a, r) => a + r.count, 0), d = tool - eye;
      if (eye < 50 ? Math.abs(d) > 5 : Math.abs(d / eye) > 0.10) w.push(t("rvFlagGap", { g:eye ? `${d > 0 ? "+" : ""}${Math.round(100 * d / eye)}` : "+" }));
    }
    if (s.mode === "label" && s.dots_n >= 30 && s.secs > 0 && s.secs / s.dots_n < 0.5) w.push(t("rvFlagFast"));
    if (s.mode === "label" && !s.complete) w.push(t("rvFlagArea"));
    if (window.SECT) w.push(...SECT.flags(s));          // taken far from the author's line, or looking into another line
    return w;
  }
  const canJudge = s => { const u = me(); return s.code !== u.code && (rank(u.role) >= rank("colonel") || (u.role === "captain" && s.sector === u.sector)); };
  async function loadReview(){
    const j = await api("GET", "/data?" + q()); if (!j.ok) return failed(j);
    S.data = j;
    const u = me(), mine = j.sessions.filter(canJudge), own = j.sessions.some(s => s.code === u.code && u.role === "captain");
    const wait = mine.filter(s => !s.review).map(s => Object.assign(s, { warn:warnings(s, j.records) })).sort((a, b) => b.warn.length - a.warn.length || (a.at || "").localeCompare(b.at || ""));
    const clean = wait.filter(s => !s.warn.length), by = k => mine.filter(s => s.review === k);
    const flagLine = s => `<span class="rv-flags">${s.warn.length ? s.warn.map(x => `<span class="tm-tag look">${esc(x)}</span>`).join("") : `<span class="tm-tag ok">${t("rvClean")}</span>`}</span>`;
    const group = (k, h) => { const l = by(k); return l.length ? `<details class="more rv-done"><summary>${t(h)} <span class="num">${fmt(l.length)}</span></summary>${sessionList(l)}</details>` : ""; };
    body(`${j.truncated ? `<p class="tm-err tm-pad">${t("tmTruncated")}</p>` : ""}
      <div class="rv-head"><b class="disp">${wait.length ? t(wait.length === 1 ? "rvWait1" : "rvWait", { n:fmt(wait.length) }) : t("rvNone")}</b>
        ${clean.length > 1 ? `<button class="btn line" id="rvBulk">${t("rvBulk", { n:fmt(clean.length) })}</button>` : ""}</div>
      ${own ? `<p class="note tm-pad">${t("rvOwn")}</p>` : ""}
      ${wait.length ? sessionList(wait, flagLine) : ""}
      ${group("back", "rvBackH")}${group("no", "rvNoH")}${group("ok", "rvOkH")}`);
    bindSessions("review");
    const bulk = $("#rvBulk");
    if (bulk) bulk.onclick = async () => {
      if (!confirm(t("rvBulkAsk", { n:fmt(clean.length) }))) return;
      bulk.disabled = true; let n = 0;
      for (const s of clean){ const r = await api("POST", "/review", { id:s.id, decision:"ok" }); if (r.ok) n++; else { toast(errText(r)); break; } }
      toast(t("rvBulkDone", { n:fmt(n) })); loadReview();
    };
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
  function doubles(records, sessions){
    const groups = new Map(), parent = {}, find = x => parent[x] === x ? x : (parent[x] = find(parent[x]));
    const ses = {}; for (const x of sessions || (S.data && S.data.sessions) || []) ses[x.id] = x;
    const ground = (a, b) => window.SECT && a.photo_id && b.photo_id ? SECT.sameGround(ses[a.photo_id], ses[b.photo_id]) : null;
    for (const r of records) { const k = `${r.sp}|${r.day}`; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
    const byId = {};
    for (const list of groups.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++){
      const a = list[i], b = list[j];
      if (a.code === b.code) continue;
      if (Math.abs(Date.parse(a.at || a.received) - Date.parse(b.at || b.received)) > 60 * 60000) continue;
      // two sectors: only when both photos show the same ground (at the boundary between the two)
      if (a.sector !== b.sector){ const g = ground(a, b); if (!(g > 0.1)) continue; }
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
    const j = S.data, photoRow = r => !!r.photo_id && r.source !== "tally";
    // refused photos never reach the sheets; with "validated only", only validated photos and notebook counts do
    const kept = j.records.filter(r => !r.excluded && !(photoRow(r) && r.review === "no") && !(S.okOnly && photoRow(r) && r.review !== "ok"));
    const nWait = j.records.filter(r => !r.excluded && photoRow(r) && !r.review).length, nNo = j.records.filter(r => !r.excluded && photoRow(r) && r.review === "no").length;
    const secs = [...new Set(kept.map(r => r.sector))].sort(), sps = [...new Set(kept.map(r => r.sp))];
    // a group seen from two points counts once: the larger view (mergeViews, engine.js)
    const cell = {}; for (const r of mergeViews(kept)){ const k = r.sp + "|" + r.sector; cell[k] = (cell[k] || 0) + r.count; }
    const tot = sp => secs.reduce((a, s) => a + (cell[sp + "|" + s] || 0), 0);
    sps.sort((a, b) => tot(b) - tot(a));
    const dbl = doubles(j.records), nEx = j.records.filter(r => r.excluded).length, cmp = compare(kept);
    const recRow = r => { const sn = submittedNote(r.day, r.received || r.at); return `<label class="tm-dbl-r"><input type="checkbox" data-keep="${esc(r.id)}"${r.excluded ? "" : " checked"}><span><b class="mono">${esc(r.code)}</b> <b class="num">${fmt(r.count)}</b> <small>${srcName(r.source)}, ${when(r.at || r.received)}${sn ? ", " + sn : ""}</small></span>${r.photo_id ? `<button class="btn text sm" data-ses="${esc(r.photo_id)}">${t("tmSee")}</button>` : ""}</label>`; };
    body(`${j.truncated ? `<p class="tm-err tm-pad">${t("tmTruncated")}</p>` : ""}${kept.length ? `<div class="tm-table"><table><tr><th>${t("tmSpecies")}</th>${secs.map(s => `<th class="r">${esc(secName(s))}</th>`).join("")}<th class="r">${t("tmTotal")}</th></tr>
        ${sps.map(sp => `<tr><td><b>${esc(spLabel(sp))}</b><br><small class="mono">${esc(sp)}</small></td>${secs.map(s => `<td class="r num">${cell[sp + "|" + s] ? fmt(cell[sp + "|" + s]) : ""}</td>`).join("")}<td class="r num"><b>${fmt(tot(sp))}</b></td></tr>`).join("")}</table></div>` : `<p class="note tm-pad">${t("tmNothing")}</p>`}
      ${nEx ? `<p class="note tm-pad">${t("tmExcluded", { n:nEx })}</p>` : ""}
      ${nNo ? `<p class="note tm-pad">${t("tmRefused", { n:fmt(nNo) })}</p>` : ""}
      ${nWait ? `<p class="note tm-pad">${t("tmPending", { n:fmt(nWait) })}</p>` : ""}
      <label class="rv-okonly"><input type="checkbox" id="tmOkOnly"${S.okOnly ? " checked" : ""}><span><b>${t("tmOkOnly")}</b><small>${t("tmOkOnlyD")}</small></span></label>
      <div class="sec">${t("tmDoubles")}</div><p class="note">${t("tmDoublesD")}</p>
      ${dbl.length ? dbl.map(g => `<div class="card tm-dbl"><b>${esc(spLabel(g[0].sp))}, ${[...new Set(g.map(r => secName(r.sector)))].map(esc).join(" / ")}, ${esc(dmy(g[0].day))}</b>${geoTag(g)}${g.map(recRow).join("")}</div>`).join("") : `<p class="note tm-pad">${t("tmNoDoubles")}</p>`}
      ${cmpHtml(cmp)}
      ${rank(me().role) >= rank("colonel") ? phaseHtml(kept) : ""}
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
    $("#tmOkOnly").onchange = e => { S.okOnly = e.target.checked; paintResults(); };
    const stem = `${S.from}${S.okOnly ? "_validees" : ""}${S.to !== S.from ? "_" + S.to : ""}${S.sector ? "_" + S.sector : ""}`;
    $("#xSecSheet").onclick = async () => deliver(await buildXlsx(appRecords(kept, "sector")), `IWC_Djoudj_secteurs_${stem}.xlsx`);
    $("#xParkSheet").onclick = async () => { if (window.__chainOn){ toast(t("chainXlsP")); return; } deliver(await buildXlsx(appRecords(kept, "park")), `IWC_Djoudj_parc_${stem}.xlsx`); };
    $("#xCheck").onclick = () => deliver(csvBlob(checkRows(dbl)), `verifier_${stem}.csv`);
    $("#xCmp").onclick = () => deliver(csvBlob([["sector", "species_code", "species", "photos", "notebook", "tool", "gap_pct", "in_agreement"], ...cmp.rows.map(r => [secName(r.sector), r.sp, spLabel(r.sp), r.n, r.carnet, r.tool, r.gap == null ? "" : r.gap.toFixed(1), r.ok ? "yes" : "no"])]), `carnet_outil_${stem}.csv`);
    $("#xMatrix").onclick = () => deliver(csvBlob([[t("tmSpecies"), "code", ...secs.map(secName), t("tmTotal")], ...sps.map(sp => [spLabel(sp), sp, ...secs.map(s => cell[sp + "|" + s] || 0), tot(sp)])]), `especes_par_secteur_${stem}.csv`);
  }
  /* what the photos' positions say about a group of possible double counts */
  function geoTag(g){
    if (!window.SECT) return "";
    const ses = {}; for (const x of S.data.sessions) ses[x.id] = x;
    let best = null;
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++){ if (g[i].code === g[j].code) continue; const v = g[i].photo_id && g[j].photo_id ? SECT.sameGround(ses[g[i].photo_id], ses[g[j].photo_id]) : null; if (v != null) best = Math.max(best ?? 0, v); }
    if (best == null) return "";
    const cross = new Set(g.map(r => r.sector)).size > 1;
    return `<p class="tm-geo ${best > 0.1 ? "same" : "diff"}">${best > 0.1 ? (cross ? t("geoCross") : t("geoSame", { p:Math.round(best * 100) })) : t("geoDiff")}</p>`;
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
  /* the gradual move to the tool, sector by sector (guide "Passer peu à peu à l'outil"): for each month, the share of
     rows of 50 birds or more where the notebook and the dots agree within 10 % (15 % for squares). Gate C: three monthly
     counts in a row at 80 % or more, with at least 5 such rows each. Passing it never switches anything: a person decides. */
  function phases(recs){
    const by = {};
    for (const r of recs){
      if (r.eye == null || r.source === "tally") continue;
      const m = (r.day || "").slice(0, 7), k = r.sector || "", x = (by[k] || (by[k] = { rows:0, months:{} }));
      x.rows++;
      if (r.eye < 50) continue;
      const mm = x.months[m] || (x.months[m] = { n:0, ok:0 }), gap = Math.abs(r.count - r.eye) / r.eye;
      mm.n++; if (gap <= (r.source === "block" ? 0.15 : 0.10)) mm.ok++;
    }
    return Object.entries(by).map(([sector, x]) => {
      const months = Object.keys(x.months).sort(), last = months.slice(-3).map(m => ({ m, ...x.months[m], p:x.months[m].n ? x.months[m].ok / x.months[m].n : 0 }));
      const consecutive = last.length === 3 && last.every((v, i) => !i || monthAfter(last[i - 1].m) === v.m);
      const gate = consecutive && last.every(v => v.n >= 5 && v.p >= 0.8);
      const step = x.rows < 10 ? 1 : gate ? 3 : 2;
      return { sector, rows:x.rows, last, step, gate };
    }).sort((a, b) => b.step - a.step || a.sector.localeCompare(b.sector));
  }
  const monthAfter = m => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };
  function phaseHtml(recs){
    const ph = phases(recs);
    const head = `<div class="sec" id="tmPhase">${t("phH")}</div><p class="note">${t("phD")}</p>`;
    if (!ph.length) return head + `<p class="note tm-pad">${t("phNone")}</p>`;
    const mName = m => { const [y, mo] = m.split("-"); return new Date(+y, +mo - 1, 1).toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { month:"short", year:"2-digit" }); };
    return head + `<div class="tm-table"><table><tr><th>${t("tmSector")}</th><th class="r">${t("phRows")}</th><th>${t("phLast")}</th><th>${t("phStep")}</th></tr>
      ${ph.map(x => `<tr><td><b>${esc(secName(x.sector))}</b></td><td class="r num">${fmt(x.rows)}</td><td>${x.last.length ? x.last.map(v => `<span class="ph-m${v.p >= 0.8 && v.n >= 5 ? " ok" : ""}">${esc(mName(v.m))} <b class="num">${Math.round(v.p * 100)} %</b> <small>(${fmt(v.ok)}/${fmt(v.n)})</small></span>`).join("") : "-"}</td>
        <td><span class="tm-tag ${x.gate ? "ok" : x.step === 2 ? "rv-wait" : "look"}">${t("phStep" + x.step)}</span></td></tr>`).join("")}</table></div><p class="note tm-pad">${t("phAll")}</p>`;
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
      return { sp:r.sp, count:r.count, quality:r.quality, v, photoId:r.photo_id || null };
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
  /* the photo's own time, light and view, read on the phone from the file: helps judge whether species could be told apart */
  function photoFacts(c){
    if (!c) return [];
    const out = [];
    if (c.taken) out.push(t("rvTaken", { h:new Date(c.taken).toLocaleTimeString(LANG === "en" ? "en-GB" : "fr-FR", { hour:"2-digit", minute:"2-digit" }) }));
    if (c.view === "aerial") out.push(t("rvDrone"));
    if (c.sunEl != null) out.push(t("rvSun", { e:c.sunEl }));
    if (c.light) out.push(t("rvLight_" + c.light));
    return out;
  }
  async function viewSession(id, ctx){
    $("#viewH").textContent = t("tmSessions"); $("#viewBody").innerHTML = `<p class="note">${t("tmLoading")}</p>`; openSheet("#viewSheet");
    const d = await api("GET", "/dots?id=" + encodeURIComponent(id)); if (!d.ok){ $("#viewBody").innerHTML = `<p class="tm-err">${esc(errText(d))}</p>`; return; }
    let imgUrl = null, gone = false;
    try {
      if (DEMO && d.img){ imgUrl = d.img; const im = new Image(); await new Promise(r => { im.onload = r; im.onerror = r; im.src = d.img; }); d.w = im.naturalWidth; d.h = im.naturalHeight; }
      else if (DEMO){ imgUrl = URL.createObjectURL(demoJpeg()); }
      else { const r = await fetch(base() + "/img?id=" + encodeURIComponent(id), { headers:{ "X-Token":AUTH.token } }); if (r.ok) imgUrl = URL.createObjectURL(await r.blob()); else gone = r.status === 410; }
    } catch(e){}
    const col = c => (d.colors && d.colors[c]) || PAL[Math.max(0, d.species.indexOf(c)) % PAL.length];
    $("#viewH").textContent = `${d.code}, ${secName(d.sector)}, ${dmy(d.day)}`;
    const ses = (S.data && S.data.sessions || []).find(s => s.id === id) || { id, code:d.code, sector:d.sector };
    const recs = (S.data && S.data.records || []).filter(r => r.photo_id === id && r.eye != null);
    const judge = ctx === "review" && canJudge(ses);
    const geoFacts = window.SECT ? SECT.facts(ses) : [];
    $("#viewBody").innerHTML = `<div class="tm-legend">${d.species.map(c => `<span><i class="tm-sw" style="background:${col(c)}"></i>${esc(spLabel(c))} <b class="num">${fmt(d.counts[c] || 0)}</b></span>`).join("")}</div>
      <p class="note rv-facts">${[recs.length ? t("rvCarnet", { a:fmt(recs.reduce((a, r) => a + r.eye, 0)), b:fmt(recs.reduce((a, r) => a + r.count, 0)) }) : "", d.secs ? t("rvSecs", { m:fmt(Math.max(1, Math.round(d.secs / 60))) }) : "", ...photoFacts(d.photo), d.auto && d.auto.found ? t("rvAuto", { a:fmt(d.auto.found), e:d.auto.est != null ? `${fmt(d.auto.est)} [${fmt(d.auto.lo)}, ${fmt(d.auto.hi)}]` : "?" }) : "", ...geoFacts].filter(Boolean).join(", ")}</p>
      ${gone ? `<p class="note">${t("tmPhotoGone")}</p>` : ""}<canvas id="viewCv" class="tm-view"></canvas><div class="rv-map" id="rvMap"></div>
      <div id="rvPanel"></div>`;
    const panel = () => {
      const box = $("#rvPanel"); if (!box) return;
      const st = d.review ? `<p class="rv-state">${stTag(d.review)} ${t("rvBy", { d:t("rvSt_" + d.review), c:esc(d.review_by), w:when(d.review_at) })}${d.review_reason ? ", " + t("rvR_" + d.review_reason) : ""}</p>${d.review_note ? `<q class="rv-q">${esc(d.review_note)}</q>` : ""}` : "";
      if (!judge){ box.innerHTML = st; return; }
      box.innerHTML = d.review ? `${st}<button class="btn text" id="rvUndo">${t("rvUndo")}</button>`
        : `<p class="note">${t("rvHint")}</p><div class="rv-bar"><button class="btn primary" id="rvOk">${t("rvOk")}</button><button class="btn line" id="rvBack">${t("rvBack")}</button><button class="btn text" id="rvNo">${t("rvNo")}</button></div><div id="rvWhy"></div>`;
      const send = async (decision, reason, note) => {
        const r = await api("POST", "/review", { id, decision, reason:reason || "", note:note || "" });
        if (!r.ok) return toast(errText(r) || r.error);
        Object.assign(d, { review:decision, review_by:decision ? me().code : "", review_at:new Date().toISOString(), review_reason:reason || "", review_note:note || "" });
        Object.assign(ses, { review:decision }); panel(); if (S.tab === "review") loadReview();
      };
      const why = decision => {
        let reason = "";
        $("#rvWhy").innerHTML = `<div class="sec">${t("rvWhy")}</div><div class="chips rv-chips">${["missed", "species", "blurry", "double", "other"].map(k => `<button data-r="${k}">${t("rvR_" + k)}</button>`).join("")}</div>
          <label class="field"><span>${t("rvNote")}</span><textarea id="rvNoteIn" rows="2" maxlength="300"></textarea><small>${t("rvNoteD")}</small></label>
          <p class="tm-err" id="rvErr"></p><button class="btn primary" id="rvGo">${t(decision === "back" ? "rvSendBack" : "rvSendNo")}</button>`;
        $("#rvWhy").querySelectorAll("[data-r]").forEach(b => b.onclick = () => { reason = reason === b.dataset.r ? "" : b.dataset.r; $("#rvWhy").querySelectorAll("[data-r]").forEach(x => x.classList.toggle("on", x.dataset.r === reason)); });
        $("#rvGo").onclick = () => { const note = $("#rvNoteIn").value.trim(); if (!reason && !note){ $("#rvErr").textContent = t("rvNeed"); return; } send(decision, reason, note); };
        $("#rvWhy").scrollIntoView({ behavior:"smooth", block:"nearest" });
      };
      const on = (sel, f) => { const b = $(sel); if (b) b.onclick = f; };
      on("#rvOk", () => send("ok")); on("#rvBack", () => why("back")); on("#rvNo", () => why("no")); on("#rvUndo", () => send(""));
    };
    panel();
    if (window.SECT) requestAnimationFrame(() => { const el = $("#rvMap"); if (el) SECT.miniMap(el, Object.assign({}, ses, { photo:ses.photo || d.photo, line:ses.line || "" })); });
    const cv = $("#viewCv"), x = cv.getContext("2d"), W = d.w || 1000, H = d.h || 800;
    const draw = img => { cv.width = W; cv.height = H; if (img) x.drawImage(img, 0, 0, W, H); else { x.fillStyle = "#e2e9eb"; x.fillRect(0, 0, W, H); }
      const r = Math.max(3, Math.min(W, H) / 160);
      // the area the ranger promised was counted in full, dashed, so the captain can see what was left out
      if (d.complete && d.complete.rects && d.complete.type !== "image"){ x.save(); x.setLineDash([r * 3, r * 2]); x.lineWidth = r / 1.5; x.strokeStyle = "#0e5160";
        for (const q of d.complete.rects) x.strokeRect(q.x, q.y, q.w, q.h); x.restore(); }
      for (const p of d.dots){ x.beginPath(); x.arc(p[0], p[1], r, 0, 6.2832); x.fillStyle = col(p[2]); x.fill(); x.lineWidth = r / 3; x.strokeStyle = "#fff"; x.stroke(); } };
    if (imgUrl){ const im = new Image(); im.onload = () => { draw(im); URL.revokeObjectURL(imgUrl); }; im.src = imgUrl; } else draw(null);
  }

  /* people */
  async function loadPeople(){
    const j = await api("GET", "/people"); if (!j.ok) return failed(j);
    S.people = j.people;
    const u = me(), cap = u.role === "captain", canCreate = rank(u.role) >= rank("captain");
    const roles = u.role === "admin" ? ["ranger", "captain", "colonel", "admin"] : cap ? ["ranger"] : ["ranger", "captain"];
    const st = p => !p.active ? t("tmStOff") : p.locked ? t("tmStLocked") : p.must_change ? t("tmStNew") : t("tmStActive");
    const canReset = p => p.code !== u.code && (u.role === "admin" || (u.role === "colonel" && rank(p.role) < rank("colonel")) || (u.role === "captain" && p.role === "ranger" && p.sector === u.sector));
    const canActive = p => p.code !== u.code && (u.role === "admin" || (u.role === "colonel" && rank(p.role) < rank("colonel")) || (cap && p.role === "ranger" && p.sector === u.sector));
    const canMove = p => p.code !== u.code && ["captain", "ranger"].includes(p.role) && (u.role === "admin" || u.role === "colonel");
    body(`${canCreate ? `<details class="more tm-create"${cap ? " open" : ""}><summary>${t(cap ? "tmAddTeam" : "tmCreate")}</summary>${cap ? `<p class="note">${t("tmAddTeamD", { s:esc(secName(u.sector)) })}</p>` : ""}
        <label class="field"><span>${t("tmCodeOf")}</span><input type="text" id="pcCode" autocapitalize="characters" maxlength="12" placeholder="DJ-07"><small>${t("tmErrCode")}</small></label>
        <label class="field"><span>${t("tmName")}</span><input type="text" id="pcName" maxlength="60"></label>
        <label class="field"${cap ? ` style="display:none"` : ""}><span>${t("tmRole")}</span><select id="pcRole">${roles.map(r => `<option value="${r}">${roleName(r)}</option>`).join("")}</select></label>
        <label class="field" id="pcSecF"><span>${t("tmSector")}</span><select id="pcSec">${SECTORS.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></label>
        <p class="tm-err" id="pcErr"></p><button class="btn primary" id="pcGo">${t("tmCreate")}</button></details>` : ""}
      ${canCreate ? `<p class="note tm-ready">${t("tmReady", { n:j.people.length, a:j.people.filter(p => p.active && !p.locked && !p.must_change).length, b:j.people.filter(p => p.active && p.must_change).length, c:j.people.filter(p => p.active && p.locked).length, d:j.people.filter(p => !p.active).length })}</p>` : ""}
      <div class="list tm-people">${j.people.map(p => `<div class="dl tm-p${p.active ? "" : " tm-idle"}"><span class="t"><b><span class="mono">${esc(p.code)}</span>${p.name ? " " + esc(p.name) : ""}</b><span>${esc(roleName(p.role))}${p.sector ? ", " + esc(secName(p.sector)) : ""}, ${st(p)}${p.created_by && p.created_by !== "setup" ? ", " + t("tmBy", { c:esc(p.created_by) }) : ""}</span></span>
        <span class="tm-act">${canReset(p) ? `<button class="btn line sm" data-reset="${esc(p.code)}">${t("tmReset")}</button>` : ""}${canMove(p) ? `<select class="tm-move" data-move="${esc(p.code)}" aria-label="${t("tmMove")}">${SECTORS.map(x => `<option value="${esc(x.id)}"${x.id === p.sector ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : ""}${canActive(p) ? `<button class="btn text sm" data-active="${esc(p.code)}" data-on="${p.active ? 0 : 1}">${p.active ? t("tmDisable") : t("tmEnable")}</button>` : ""}</span></div>`).join("")}</div>`);
    if (canCreate){
      const secF = () => { $("#pcSecF").style.display = !cap && ["captain", "ranger"].includes($("#pcRole").value) ? "" : "none"; };
      $("#pcRole").onchange = secF; secF();
      $("#pcGo").onclick = async () => {
        const role = $("#pcRole").value, j2 = await api("POST", "/people/create", { code:$("#pcCode").value.trim().toUpperCase(), name:$("#pcName").value.trim(), role, sector:cap ? u.sector : ["captain", "ranger"].includes(role) ? $("#pcSec").value : "" });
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

  /* usage (admin only): how the app is used, where people get stuck, what breaks */
  const usTime = s => { s = Math.max(0, Math.round(+s || 0)); return s >= 90 ? t("usMin", { n:Math.round(s / 60) }) : t("usSec", { n:s }); };
  const usStep = s => t("usStep_" + s) === "usStep_" + s ? s : t("usStep_" + s);
  function usageFindings(j){
    const out = [], fun = (j.funnel || []).slice().sort((a, b) => b.left - a.left);
    if (fun[0] && fun[0].left) out.push(t("usFindLeft", { s:usStep(fun[0].step), n:fun[0].left }));
    const help = (j.help || [])[0];
    if (help){ const SN = { home:"navHome", map:"navMap", list:"navList", send:"navSend", photo:"tPhoto", settings:"setH", guide:"tGuide", tally:"tTally" }, k = SN[help.screen]; const nm = k && t(k) !== k ? t(k) : (help.screen || ""); out.push(t("usFindHelp", { s:"« " + nm + " »", q:help.q })); }
    for (const e of j.errors || []) if (e.people >= 2){ out.push(t("usFindErr", { m:e.msg, n:e.people })); break; }
    for (const p of j.people || []) if (!p.tut && (p.started || p.saved || p.abandoned)) out.push(t("usFindTut", { c:p.code }));
    for (const p of j.people || []){
      const back = p.back || {}, top = Object.entries(back).sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] >= 2) out.push(t("usFindBack", { c:p.code, n:top[1], r:t("rvR_" + top[0]) || top[0] }));
    }
    if (j.cards && j.cards.old_version) out.push(t("usFindOld", { n:j.cards.old_version }));
    return out.slice(0, 8);
  }
  function usageSortPeople(list){
    const { k, dir } = S.usageSort || { k:"code", dir:1 };
    return list.slice().sort((a, b) => {
      const va = a[k], vb = b[k];
      if (typeof va === "number" || typeof vb === "number") return dir * ((+va || 0) - (+vb || 0));
      return dir * String(va || "").localeCompare(String(vb || ""));
    });
  }
  async function loadUsage(){
    if (S.usagePerson) return loadUsagePerson(S.usagePerson);
    const j = await api("GET", "/usage/summary?from=" + encodeURIComponent(S.from) + "&to=" + encodeURIComponent(S.to));
    if (!j.ok) return failed(j);
    S.usage = j;
    const c = j.cards || {};
    const empty = !(j.people || []).length && !(j.help || []).length && !(j.errors || []).length;
    if (empty){ body(`<p class="note tm-pad">${t("usEmpty")}</p>`); return; }
    const finds = usageFindings(j);
    const maxR = Math.max(1, ...((j.funnel || []).map(f => f.reached)));
    const people = usageSortPeople(j.people || []);
    const th = (k, lab) => `<th data-usort="${k}" class="${S.usageSort.k === k ? "on" : ""}">${lab}</th>`;
    body(`<div class="tm-kpis us-kpis">
        <div><b class="num">${fmt(c.active_today || 0)}</b><span>${t("usActiveToday")}</span></div>
        <div><b class="num">${fmt(c.active_range || 0)}</b><span>${t("usActiveRange")}</span></div>
        <div><b class="num">${fmt(c.saved || 0)}</b><span>${t("usSaved")}</span></div>
        <div><b class="num">${fmt(c.abandoned || 0)}</b><span>${t("usAbandoned")}</span></div>
        <div><b class="num">${fmt(c.errors || 0)}</b><span>${t("usErrN")}</span></div>
        <div><b class="num">${fmt(c.old_version || 0)}</b><span>${t("usOld")}</span></div>
      </div>
      <div class="sec">${t("usStuck")}</div>
      ${finds.length ? `<ul class="us-find" id="usFind">${finds.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="note tm-pad">${t("usEmptyFind")}</p>`}
      <div class="sec">${t("usPeople")}</div>
      <p class="note tm-pad">${t("usTap")}</p>
      ${people.length ? `<div class="tm-table"><table><tr>${th("code", t("tmPerson"))}${th("last", t("usLast"))}${th("days", t("usDays"))}${th("saved", t("usSaved"))}${th("abandoned", t("usAbandoned"))}${th("errors", t("usErrN"))}${th("version", t("usVer"))}</tr>
        ${people.map(p => `<tr data-uperson="${esc(p.code)}"><td><b class="mono">${esc(p.code)}</b>${p.name ? `<br><small>${esc(p.name)}</small>` : ""}</td><td>${when(p.last)}</td><td class="r num">${fmt(p.days)}</td><td class="r num">${fmt(p.saved)}</td><td class="r num">${fmt(p.abandoned)}${p.left_step ? `<br><small>${esc(usStep(p.left_step))}</small>` : ""}</td><td class="r num">${fmt(p.errors)}</td><td class="mono">${esc(p.version || "")}</td></tr>`).join("")}</table></div>` : `<p class="note tm-pad">${t("usEmptyPeople")}</p>`}
      <div class="sec">${t("usFunnel")}</div>
      <div class="us-funnel" id="usFunnel">${(j.funnel || []).map(f => `<div class="us-bar"><span>${esc(usStep(f.step))}</span><i style="width:${Math.round(100 * f.reached / maxR)}%"></i><b class="num">${fmt(f.reached)}</b><small>${t("usLeftN")} ${fmt(f.left)}${f.median_s != null ? ", " + t("usMedStep") + " " + usTime(f.median_s) : ""}</small></div>`).join("")}</div>
      <div class="sec">${t("usErrors")}</div>
      ${(j.errors || []).length ? `<div class="tm-table"><table>${j.errors.map(e => `<tr><td>${esc(e.msg)}</td><td class="r num">${fmt(e.n)}</td><td>${when(e.last)}</td><td class="mono">${esc(e.version || "")}</td><td>${esc(e.screen || "")}</td></tr>`).join("")}</table></div>` : `<p class="note tm-pad">${t("usEmptyErr")}</p>`}
      <div class="sec">${t("usHelp")}</div>
      ${(j.help || []).length ? `<div class="list" id="usHelp">${j.help.map(h => `<div class="dl"><span class="t"><b>${esc(h.q)}</b><span>${esc(h.screen)}</span></span><span class="x num">${fmt(h.n)}</span></div>`).join("")}</div>` : `<p class="note tm-pad">${t("usEmptyHelp")}</p>`}
      <div class="sec">${t("usVersions")}</div>
      ${(j.versions || []).length ? `<div class="list">${j.versions.map(v => `<div class="dl"><span class="t"><b class="mono">${esc(v.version)}</b><span>${esc((v.codes || []).join(", "))}</span></span><span class="x num">${fmt(v.n)}</span></div>`).join("")}</div>` : ""}
      <div class="sec">${t("usDaily")}</div>
      ${(j.daily || []).length ? `<div class="tm-table"><table>${j.daily.map(d => `<tr><td>${esc(dmy(d.day))}</td><td class="r num">${fmt(d.n)}</td></tr>`).join("")}</table></div>` : ""}`);
    $("#tmBody").querySelectorAll("[data-usort]").forEach(h => h.onclick = () => { const k = h.dataset.usort; S.usageSort = { k, dir:S.usageSort.k === k ? -S.usageSort.dir : 1 }; loadUsage(); });
    $("#tmBody").querySelectorAll("[data-uperson]").forEach(tr => tr.onclick = () => { S.usagePerson = tr.dataset.uperson; loadUsage(); });
  }
  async function loadUsagePerson(code){
    const [sum, tl] = await Promise.all([
      api("GET", "/usage/summary?from=" + encodeURIComponent(S.from) + "&to=" + encodeURIComponent(S.to)),
      api("GET", "/usage/person?code=" + encodeURIComponent(code) + "&from=" + encodeURIComponent(S.from) + "&to=" + encodeURIComponent(S.to))
    ]);
    if (!tl.ok) return failed(tl);
    const p = ((sum.ok && sum.people) || []).find(x => x.code === code) || { code };
    const back = Object.entries(p.back || {}).map(([r, n]) => `${t("rvR_" + r) || r} : ${n}`).join(", ");
    body(`<button class="btn text" id="usBack">${t("usBack")}</button>
      <h2 class="tm-pad"><span class="mono">${esc(code)}</span>${tl.name ? " " + esc(tl.name) : ""}</h2>
      <div class="tm-kpis us-kpis">
        <div><b class="num">${fmt(p.saved || 0)}</b><span>${t("usSaved")}</span></div>
        <div><b class="num">${fmt(p.abandoned || 0)}</b><span>${t("usAbandoned")}</span></div>
        <div><b class="num">${fmt(p.errors || 0)}</b><span>${t("usErrN")}</span></div>
      </div>
      <div class="tm-table"><table>
        <tr><td>${t("usLast")}</td><td>${when(p.last)}</td></tr>
        <tr><td>${t("usDays")}</td><td class="num">${fmt(p.days || 0)}</td></tr>
        <tr><td>${t("usTime")}</td><td>${usTime(p.screen_s)}</td></tr>
        <tr><td>${t("usStart")}</td><td class="num">${fmt(p.started || 0)}</td></tr>
        <tr><td>${t("usLeft")}</td><td>${p.left_step ? esc(usStep(p.left_step)) : ""}</td></tr>
        <tr><td>${t("usMed")}</td><td>${p.median_photo_s != null ? usTime(p.median_photo_s) : ""}</td></tr>
        <tr><td>${t("usMed100")}</td><td>${p.median_100 != null ? usTime(p.median_100) : ""}</td></tr>
        <tr><td>${t("usUndo")}</td><td>${p.undo_rate != null ? Math.round(100 * p.undo_rate) + " %" : ""}</td></tr>
        <tr><td>${t("usLoupe")}</td><td class="num">${fmt(p.loupe || 0)}</td></tr>
        <tr><td>${t("usAuto")}</td><td class="num">${fmt(p.auto || 0)}</td></tr>
        <tr><td>${t("usConfirm")}</td><td>${p.confirm_rate != null ? Math.round(100 * p.confirm_rate) + " %" : ""}</td></tr>
        <tr><td>${t("usHelpN")}</td><td class="num">${fmt(p.help || 0)}</td></tr>
        <tr><td>${t("usFail")}</td><td class="num">${fmt(p.send_fail || 0)}</td></tr>
        <tr><td>${t("usVer")}</td><td class="mono">${esc(p.version || "")}</td></tr>
        <tr><td>${t("usTut")}</td><td>${p.tut ? t("usTutYes") : t("usTutNo")}</td></tr>
        <tr><td>${t("usReturned")}</td><td>${esc(back)}</td></tr>
      </table></div>
      <div class="sec">${t("usPeople")}</div>
      ${(tl.events || []).length ? `<div class="tm-table"><table>${tl.events.map(e => `<tr><td>${when(e.at)}</td><td>${esc(t("usKind_" + e.kind) === "usKind_" + e.kind ? e.kind : t("usKind_" + e.kind))}</td><td>${esc(e.screen || "")}</td><td><small>${esc(JSON.stringify(e.data || {}))}</small></td></tr>`).join("")}</table></div>` : `<p class="note tm-pad">${t("usEmpty")}</p>`}`);
    $("#usBack").onclick = () => { S.usagePerson = null; loadUsage(); };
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
  const _renderHome = renderHome; renderHome = function(){ _renderHome(); paintHome(); paintChain(); };
  const _renderSend = renderSend; renderSend = function(){ _renderSend(); if (CHAIN) paintChainSend(); else { paintSend(); paintOthers(); } };
  const _renderList = renderList; renderList = function(){ _renderList(); paintChain(); };
  const _renderSettings = renderSettings; renderSettings = function(){ _renderSettings(); paintSettings(); };
  const _openVisit = openVisit; openVisit = function(){ _openVisit(); paintVisitSector(); };
  const _snapshot = snapshotVisit; snapshotVisit = function(){ return Object.assign(_snapshot(), { sector:VISIT.sector || "" }); };
  const _go = go; go = function(name, push){ _go(name, push); if (name === "team" && SCREEN === "team") render(); };
  const _setLang = setLang; setLang = function(l){ _setLang(l); paintAll(); if (SCREEN === "team") render(); };
  paintSettings(); paintVisitSector();
  if (AUTH && !AUTH.user.must_change) loadSectors();
  /* ---------- guided tours: demo data, no server, real screens ---------- */
  const demoJpeg = () => { const raw = atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wgARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGcP//EABQQAQAAAAAAAAAAAAAAAAAAAVP/2gAIAQEAAQUAn//aAAgBAgEBPxD/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoP/2gAIAQIDAT/AAD/2gAIAQEDAT/AAD/2gAIAQEDAT/AAwDAQACEQMRAxEAPwA//9k="); const a = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i); return new Blob([a], { type:"image/jpeg" }); };
  function demoPark(role, meCode, meSector){
    const day = new Date().toISOString().slice(0, 10);
    const t0 = day + "T08:10:00.000Z", t1 = day + "T08:40:00.000Z", t2 = day + "T10:30:00.000Z";
    const sectors = [{ id:"S1", name:"Grand Lac", site_code:"SN001", active:true, geo:{ area:[[-16.215, 16.372], [-16.178, 16.372], [-16.178, 16.425], [-16.215, 16.425], [-16.215, 16.372]] } },
      { id:"S2", name:"Gainthe", site_code:"SN002", active:true, geo:{ area:[[-16.275, 16.365], [-16.215, 16.365], [-16.215, 16.395], [-16.275, 16.395], [-16.275, 16.365]] } }];
    // lines of sight: the west shore of Grand Lac by boat, the Petit mirador as a fixed post, the Marigot de Khar by boat
    const lines = [
      { id:"S1-L1", sector:"S1", name:"Grand Lac, rive ouest", path:[[-16.2068, 16.381], [-16.2064, 16.392], [-16.2066, 16.405], [-16.2054, 16.416]], side:"right", reach:450, fan:null, notes:"" },
      { id:"S1-P1", sector:"S1", name:"Petit mirador", path:[[-16.20126, 16.37927]], side:"both", reach:700, fan:[0, 120], notes:"" },
      { id:"S2-L1", sector:"S2", name:"Marigot de Khar", path:[[-16.2143, 16.3862], [-16.221, 16.3778], [-16.2324, 16.377], [-16.2446, 16.3786], [-16.2457, 16.3881], [-16.2569, 16.3813], [-16.2733, 16.3764]], side:"both", reach:250, fan:null, notes:"" }];
    const assign = { "DJ-01":"S1-L1", "DJ-02":"S1-P1", "DJ-03":"S2-L1" };
    const at = (lon, lat, dir) => ({ lat, lon, dir, f35:26, view:"side" });
    const people = [
      { code:"CAP-N", name:"Capitaine Nord", role:"captain", sector:"S1", active:true, must_change:false, locked:false, created_by:"COL-01" },
      { code:"CAP-S", name:"Capitaine Sud", role:"captain", sector:"S2", active:true, must_change:false, locked:false, created_by:"COL-01" },
      { code:"DJ-01", name:"Agent Sow", role:"ranger", sector:"S1", active:true, must_change:false, locked:false, created_by:"CAP-N" },
      { code:"DJ-02", name:"Écogarde Ba", role:"ranger", sector:"S1", active:true, must_change:false, locked:false, created_by:"CAP-N" },
      { code:"DJ-03", name:"Agent Diop", role:"ranger", sector:"S2", active:true, must_change:false, locked:false, created_by:"CAP-S" },
      { code:"DJ-04", name:"Écogarde Fall", role:"ranger", sector:"S2", active:true, must_change:false, locked:false, created_by:"CAP-S" },
      { code:"COL-01", name:"Colonel", role:"colonel", sector:"", active:true, must_change:false, locked:false, created_by:"ADM-01" },
      { code:"ADM-01", name:"Admin", role:"admin", sector:"", active:true, must_change:false, locked:false, created_by:"setup" }
    ];
    const ses = (id, code, sector, counts, extra) => Object.assign({
      id, code, sector, day, at:t0, received:t0, species:Object.keys(counts), counts, total:Object.values(counts).reduce((a, n) => a + n, 0),
      dots_n:Object.values(counts).reduce((a, n) => a + n, 0), secs:900, mode:"label", eye:null, complete:{ type:"image", rects:[{ x:0, y:0, w:100, h:80 }] },
      has_photo:true, photo_pruned:false, review:"", review_by:"", review_at:"", review_reason:"", review_note:""
    }, extra || {});
    const sessions = [
      ses("d1", "DJ-01", "S1", { PELON:36 }, { photo:at(-16.2066, 16.395, 90), line:"S1-L1", eye:36, review:"ok", review_by:"CAP-N", at:day + "T07:00:00.000Z", received:day + "T07:00:00.000Z" }),
      ses("d2", "DJ-01", "S1", { PELON:22 }, { review:"back", review_by:"CAP-N", review_reason:"missed", review_note:"Le groupe à gauche n'est pas pointé.", at:t1, received:t1 }),
      ses("d3", "DJ-02", "S1", { EUDAL:42, EGRAL:8, AJAAJ:4 }, { photo:at(-16.2012, 16.3795, 40), line:"S1-P1", eye:40, at:t1, received:t1 }),
      ses("d4", "DJ-02", "S1", { PELON:40 }, { photo:at(-16.2010, 16.4005, 270), line:"S1-P1", secs:12, at:t2, received:t2 }),
      ses("d5", "DJ-03", "S2", { PHORU:18 }, { photo:at(-16.2350, 16.3776, 0), line:"S2-L1", complete:null }),
      ses("d6", "DJ-01", "S1", { PELON:14 }, { photo:at(-16.2064, 16.400, 85), line:"S1-L1", at:t2, received:t2 }),
      ses("d7", "DJ-04", "S2", { EGRAL:15 }, { at:day + "T09:20:00.000Z", received:day + "T09:20:00.000Z" }),
      ses("d8", "DJ-02", "S1", { PELON:9 }, { review:"no", review_by:"CAP-N", review_reason:"double", at:day + "T12:10:00.000Z", received:day + "T12:10:00.000Z" }),
      ses("d9", "CAP-N", "S1", { PELON:11 }, { at:day + "T11:40:00.000Z", received:day + "T11:40:00.000Z" }),
      ses("d10", "DJ-02", "S1", { EGRAL:12 }, { eye:12 })
    ];
    const rec = (id, code, sector, sp, count, photo, extra) => Object.assign({
      id, code, sector, day, at:t0, received:t0, sp, count, quality:0, source:photo ? "photo" : "tally", photo_id:photo, eye:null, visit:{ site:"Djoudj", code:"SN000" }, excluded:false, excluded_by:"", review:""
    }, extra || {});
    const records = [
      rec("r1", "DJ-01", "S1", "PELON", 36, "d1", { eye:36, review:"ok", at:day + "T07:00:00.000Z", received:day + "T07:00:00.000Z" }),
      rec("r2", "DJ-01", "S1", "PELON", 22, "d2", { review:"back", at:t1, received:t1 }),
      rec("r3", "DJ-02", "S1", "EUDAL", 42, "d3", { eye:30 }), rec("r3b", "DJ-02", "S1", "EGRAL", 8, "d3", { eye:7 }), rec("r3c", "DJ-02", "S1", "AJAAJ", 4, "d3", { eye:3 }),
      rec("r4", "DJ-02", "S1", "PELON", 40, "d4"),
      rec("r5", "DJ-03", "S2", "PHORU", 18, "d5"),
      rec("r6", "DJ-01", "S1", "PELON", 14, "d6", { at:t2, received:t2 }),
      rec("r7", "DJ-04", "S2", "EGRAL", 15, "d7", { at:day + "T09:20:00.000Z", received:day + "T09:20:00.000Z" }),
      rec("r8", "DJ-02", "S1", "PELON", 9, "d8", { review:"no", at:day + "T12:10:00.000Z", received:day + "T12:10:00.000Z" }),
      rec("r9", "CAP-N", "S1", "PELON", 11, "d9", { at:day + "T11:40:00.000Z", received:day + "T11:40:00.000Z" }),
      rec("r10", "DJ-02", "S1", "EGRAL", 12, "d10", { eye:12 })
    ];
    // possible double count: DJ-01 and DJ-02, same sector, same species, within 60 minutes
    const r4 = records.find(r => r.id === "r4"); r4.at = t2; r4.received = t2;
    const dots = {};
    for (const s of sessions){
      const pts = []; let k = 0;
      for (const c of s.species) for (let i = 0; i < (s.counts[c] || 0); i++, k++) pts.push([20 + (k % 8) * 10, 16 + Math.floor(k / 8) * 10, c]);
      dots[s.id] = { ok:true, id:s.id, code:s.code, sector:s.sector, day:s.day, species:s.species, counts:s.counts, dots:pts, complete:s.complete, w:120, h:90, colors:null, eye:s.eye, total:s.total, secs:s.secs, review:s.review, review_by:s.review_by, review_at:s.review_at, review_reason:s.review_reason, review_note:s.review_note, photo:{ view:"side" } };
    }
    // three sessions show real photos: the guided examples' own pictures with their hand-placed birds. The returned photo
    // (d2) leaves the pelicans on the left undotted, which is exactly why the captain sent it back.
    try {
      const real = (id, img, pts) => { const row = dots[id]; row.img = img; row.dots = pts; row.w = null; row.h = null; row.complete = null; };
      const pel = TUT.pos.map(([x, y]) => [x, y, "PELON"]), minX = [...pel].sort((a, b) => a[0] - b[0]);
      real("d1", TUT.url, pel);
      real("d2", TUT.url, minX.slice(14).slice(0, 22));
      real("d3", TUT2.url, TUT2.pos.map(p => [p[0], p[1], p[2]]));
    } catch(e){}
    const park = { role, meCode, meSector, sectors, lines, assign, people, sessions, records, dots, audit:[{ at:t0, actor:"ADM-01", action:"create", target:"CAP-N", detail:"captain S1" }], storage:{ used_bytes:120e6, limit_bytes:1e9, pruned_photos:0 } };
    const swap = (from, to) => {
      if (!to || from === to) return;
      for (const list of [park.people, park.sessions, park.records]) for (const x of list) if (x.code === from) x.code = to;
      for (const s of park.sessions) if (s.review_by === from) s.review_by = to;
      for (const row of Object.values(park.dots)) if (row.code === from) row.code = to;
      if (park.assign[from]){ park.assign[to] = park.assign[from]; delete park.assign[from]; }
      if (!park.people.some(p => p.code === to)) park.people.push({ code:to, name:"", role, sector:meSector || "", active:true, must_change:false, locked:false, created_by:"COL-01" });
    };
    if (role === "ranger"){
      swap("DJ-01", meCode);
      if (meSector){ for (const s of park.sessions) if (s.code === meCode) s.sector = meSector; for (const r of park.records) if (r.code === meCode) r.sector = meSector; const p = park.people.find(x => x.code === meCode); if (p) p.sector = meSector; }
    }
    if (role === "captain"){
      swap("CAP-N", meCode);
      if (meSector){ for (const s of park.sessions) if (s.sector === "S1") s.sector = meSector; for (const r of park.records) if (r.sector === "S1") r.sector = meSector; for (const p of park.people) if (p.sector === "S1") p.sector = meSector; park.sectors[0].id = meSector; for (const l of park.lines) if (l.sector === "S1"){ l.sector = meSector; } }
    }
    if (role === "colonel") swap("COL-01", meCode);
    if (role === "admin") swap("ADM-01", meCode);
    return park;
  }
  function demoScope(list, key){
    const u = me(); if (!u) return list;
    if (u.role === "ranger") return list.filter(x => x.code === u.code);
    if (u.role === "captain") return list.filter(x => x.sector === u.sector);
    return list;
  }
  function demoApi(method, path, body){
    const d = DEMO, u = me() || {};
    const url = new URL(path, "https://demo.local");
    const p = url.pathname, q = url.searchParams;
    const from = q.get("from") || "2000-01-01", to = q.get("to") || "2999-12-31", sector = q.get("sector") || "";
    const inDay = x => (!x.day || (x.day >= from && x.day <= to)) && (!sector || x.sector === sector);
    if (p === "/sectors" && method === "GET") return { ok:true, sectors:d.sectors, status:200 };
    if (p === "/sectors" && method === "POST"){ d.sectors = (body.sectors || d.sectors).map(s => Object.assign({ active:true }, s)); return { ok:true, sectors:d.sectors, status:200 }; }
    if (p === "/people" && method === "GET"){
      let people = d.people.slice();
      if (u.role === "captain") people = people.filter(x => x.sector === u.sector || x.code === u.code);
      return { ok:true, people, status:200 };
    }
    if (p === "/people/create"){
      const code = String(body.code || "").toUpperCase();
      d.people.push({ code, name:body.name || "", role:body.role || "ranger", sector:u.role === "captain" ? u.sector : (body.sector || ""), active:true, must_change:true, locked:false, created_by:u.code });
      return { ok:true, code, temporary_passcode:"482917", status:200 };
    }
    if (p === "/people/reset") return { ok:true, code:body.code, temporary_passcode:"391746", status:200 };
    if (p === "/people/active"){ const x = d.people.find(z => z.code === body.code); if (x){ x.active = !!body.active; if (!x.active) delete d.assign[x.code]; } return { ok:true, status:200 }; }
    if (p === "/people/move"){ const x = d.people.find(z => z.code === body.code); if (x){ x.sector = body.sector; delete d.assign[x.code]; } return { ok:true, status:200 }; }
    if (p === "/team"){
      const people = {};
      for (const s of demoScope(d.sessions, "s").filter(inDay)){
        const o = people[s.code] || (people[s.code] = { code:s.code, name:(d.people.find(p => p.code === s.code) || {}).name || "", role:"ranger", sector:s.sector, photos:0, birds:0, minutes_per_photo:null, hand:0, last:"" });
        o.photos++; o.birds += s.total; o.last = s.received;
      }
      return { ok:true, people:Object.values(people), status:200 };
    }
    if (p === "/data"){
      const sessions = demoScope(d.sessions).filter(inDay);
      const records = demoScope(d.records).filter(inDay);
      return { ok:true, truncated:false, sessions:JSON.parse(JSON.stringify(sessions)), records:JSON.parse(JSON.stringify(records)), status:200 };
    }
    if (p === "/dots"){ const row = d.dots[q.get("id")]; return row ? Object.assign({ status:200 }, JSON.parse(JSON.stringify(row))) : { ok:false, error:"not found", status:404 }; }
    if (p === "/review"){
      const s = d.sessions.find(x => x.id === body.id); if (s){ s.review = body.decision || ""; s.review_by = body.decision ? u.code : ""; s.review_reason = body.reason || ""; s.review_note = body.note || ""; s.review_at = new Date().toISOString(); d.records.filter(r => r.photo_id === s.id).forEach(r => r.review = s.review); if (d.dots[s.id]) Object.assign(d.dots[s.id], { review:s.review, review_by:s.review_by, review_reason:s.review_reason, review_note:s.review_note }); }
      return { ok:true, status:200 };
    }
    if (p === "/records/exclude"){ const r = d.records.find(x => x.id === body.id); if (r) r.excluded = !!body.excluded; return { ok:true, status:200 }; }
    if (p === "/storage") return { ok:true, used_bytes:d.storage.used_bytes, limit_bytes:d.storage.limit_bytes, pruned_photos:d.storage.pruned_photos, sessions:d.sessions.length, status:200 };
    if (p === "/audit") return { ok:true, audit:d.audit, status:200 };
    if (p === "/lines" && method === "GET"){
      const a = {}; for (const c in d.assign){ const x = d.people.find(z => z.code === c); if (u.role === "admin" || u.role === "colonel" || (u.role === "captain" && x && x.sector === u.sector) || c === u.code) a[c] = d.assign[c]; }
      if (!d.linesVer) d.linesVer = {};
      const versions = Object.assign({ S1:d.linesVer.S1 || 0, S2:d.linesVer.S2 || 0 }, d.linesVer);
      return { ok:true, lines:JSON.parse(JSON.stringify(d.lines)), assign:a, versions, version:u.role === "captain" ? (versions[u.sector] || 0) : undefined, status:200 };
    }
    if (p === "/lines" && method === "POST"){
      const sec = u.role === "captain" ? u.sector : body.sector;
      if (!d.linesVer) d.linesVer = {};
      const cur = d.linesVer[sec] || 0;
      if (body.version != null && Number(body.version) !== cur){
        const a = {}; for (const c in d.assign) a[c] = d.assign[c];
        return { ok:false, error:"lines changed", lines:JSON.parse(JSON.stringify(d.lines.filter(l => l.sector === sec))), version:cur, assign:a, status:409 };
      }
      if (!d.history) d.history = [];
      d.history.unshift({ id:"h" + (d.history.length + 1), sector:sec, at:new Date().toISOString(), by:u.code, version:cur, lines:JSON.parse(JSON.stringify(d.lines.filter(l => l.sector === sec))) });
      d.lines = d.lines.filter(l => l.sector !== sec).concat((body.lines || []).map(l => Object.assign({}, l, { sector:sec })));
      d.linesVer[sec] = cur + 1;
      const ids = new Set(d.lines.filter(l => l.sector === sec).map(l => l.id));
      for (const c of Object.keys(d.assign)){ const x = d.people.find(z => z.code === c); if (x && x.sector === sec && !ids.has(d.assign[c])) delete d.assign[c]; }
      return demoApi("GET", "/lines");
    }
    if (p === "/lines/history" && method === "GET"){
      const sec = u.role === "captain" ? u.sector : (q.get("sector") || "");
      const hist = (d.history || []).filter(h => h.sector === sec).map(h => Object.assign({}, h, { n:(h.lines || []).length }));
      return { ok:true, sector:sec, version:(d.linesVer && d.linesVer[sec]) || 0, history:hist, status:200 };
    }
    if (p === "/lines/restore" && method === "POST"){
      const sec = u.role === "captain" ? u.sector : body.sector;
      const row = (d.history || []).find(h => h.id === body.id && h.sector === sec);
      if (!row) return { ok:false, error:"not found", status:404 };
      return demoApi("POST", "/lines", { sector:sec, lines:row.lines, version:body.version });
    }
    if (p === "/assign"){ if (body.line) d.assign[body.code] = body.line; else delete d.assign[body.code]; return { ok:true, status:200 }; }
    if (p === "/sectors/geo"){ const s = d.sectors.find(x => x.id === body.id); if (s) s.geo = body.area ? { area:body.area } : null; return { ok:true, sectors:d.sectors, status:200 }; }
    if (p === "/auth/logout") return { ok:true, status:200 };
    if (p === "/events"){
      const since = q.get("since") || "";
      let ev = demoEvents();
      if (since) ev = ev.filter(e => e.at > since);
      return { ok:true, events:ev, status:200 };
    }
    if (p === "/submissions" && method === "GET") return { ok:true, submissions:(d.submissions || []), status:200 };
    if (p === "/submissions" && method === "POST"){
      if (!d.submissions) d.submissions = [];
      const row = Object.assign({ id:"sub" + (d.submissions.length + 1), by:u.code, at:new Date().toISOString() }, body || {});
      d.submissions.unshift(row);
      return { ok:true, id:row.id, at:row.at, status:200 };
    }
    return { ok:true, status:200 };
  }
  function snapshot(){
    const keys = {}; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); keys[k] = localStorage.getItem(k); }
    SNAP = { keys, records:JSON.stringify(RECORDS), queue:JSON.stringify(QUEUE), visit:JSON.stringify(VISIT), prefs:JSON.stringify(PREFS), auth:JSON.stringify(AUTH), sectors:JSON.stringify(SECTORS), active:ACTIVE, qown:JSON.stringify(QOWN), recent:JSON.stringify(RECENT), miss:JSON.stringify(MISS), lines:window.SECT ? JSON.stringify({ lines:SECT.lines(), assign:JSON.parse(ls("flock.assign") || "{}") }) : null };
  }
  function restore(){
    if (!SNAP) return;
    const keep = new Set(Object.keys(SNAP.keys));
    const drop = []; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (!keep.has(k)) drop.push(k); }
    drop.forEach(k => localStorage.removeItem(k));
    for (const k in SNAP.keys) localStorage.setItem(k, SNAP.keys[k]);
    RECORDS = JSON.parse(SNAP.records); QUEUE = JSON.parse(SNAP.queue); VISIT = JSON.parse(SNAP.visit);
    for (const k of Object.keys(PREFS)) delete PREFS[k];
    Object.assign(PREFS, JSON.parse(SNAP.prefs)); AUTH = JSON.parse(SNAP.auth); SECTORS = JSON.parse(SNAP.sectors); ACTIVE = SNAP.active;
    QOWN = JSON.parse(SNAP.qown); RECENT = JSON.parse(SNAP.recent); MISS = JSON.parse(SNAP.miss);
    if (window.SECT){
      const saved = SNAP.lines ? JSON.parse(SNAP.lines) : null;
      SECT.setLocal(saved ? saved.lines : JSON.parse(ls("flock.lines") || "[]"), saved ? saved.assign : JSON.parse(ls("flock.assign") || "{}"));
    }
    SNAP = null;
  }
  function offerTour(){
    PREFS.tourSeen = true; persist();
    document.body.insertAdjacentHTML("beforeend", `<div class="tour-offer" id="tourOffer"><div class="tour-card"><h3>${t("tourOfferH")}</h3><p>${t("tourOfferP")}</p><button class="btn primary" id="tourOfferGo">${t("tourStart")}</button><button class="btn text" id="tourOfferLater">${t("tourLater")}</button></div></div>`);
    $("#tourOfferGo").onclick = () => { $("#tourOffer").remove(); startTour(); };
    $("#tourOfferLater").onclick = () => $("#tourOffer").remove();
  }
  function tourSteps(role){
    const en = LANG === "en";
    const S_ = (go, tab, sel, hfr, pfr, hen, pen, extra) => Object.assign({ go, tab, sel, h:en ? hen : hfr, p:en ? pen : pfr }, extra || {});
    const ranger = [
      S_("home", null, "#todayBtn", "Le site du jour", "Choisissez le site avant de pointer. Sans site, rien ne peut être enregistré.", "Today's site", "Choose the site before you dot. Without a site, nothing can be saved."),
      S_("home", null, "#postCard", "Mon poste", "Votre ligne de visée : ce que vous couvrez, de quel côté, jusqu'à quelle distance. Votre capitaine la choisit.", "My post", "Your line of sight: what you cover, on which side, how far. Your captain chooses it."),
      S_("map", null, "#mapCanvas", "Votre ligne sur la carte", "La bande colorée est l'eau que vous comptez. « Où suis-je ? » dit si vous êtes dedans.", "Your line on the map", "The coloured strip is the water you count. \"Where am I?\" says whether you are inside it."),
      S_("home", null, ".tile.main", "Pointer une photo", "Ouvrez la photo d'un groupe. Une photo, c'est un groupe, et une ligne dans le carnet.", "Dot a photo", "Open the photo of one flock. One photo is one flock, and one line in the notebook."),
      S_("home", null, "[data-go='tally']", "Reporter le carnet", "Seulement pour un groupe sans photo utilisable. Un groupe photographié se pointe sur sa photo.", "From the notebook", "Only for a flock with no usable photo. A photographed flock is dotted on its photo."),
      S_("home", null, "#teamTile", "Mon travail", "Ici vous voyez vos photos envoyées, et celles que le capitaine a renvoyées.", "My work", "Here you see the photos you sent, and those the captain returned."),
      S_("team", "mine", ".rv-mine", "À corriger", "Une photo renvoyée porte le mot du capitaine. Lisez-le avant de corriger.", "To correct", "A returned photo carries the captain's note. Read it before you correct."),
      S_("team", "mine", "[data-fix]", "Corriger cette photo", "La photo se rouvre avec ses points. Corrigez, puis enregistrez : elle repart en validation.", "Correct this photo", "The photo reopens with its dots. Correct, then save: it goes back for validation."),
      S_("send", null, "#sendStatus", "La file d'envoi", "Sans réseau, les photos attendent. Dès qu'il y a du signal, l'envoi part tout seul.", "The send queue", "With no signal, photos wait. As soon as there is signal, sending starts by itself.")
    ];
    const captain = [
      S_("home", null, "#fdCardhome", "Nouveautés", "En haut de l'accueil : les photos envoyées, les décisions, ce qui vous concerne. Touchez une ligne pour ouvrir la photo.", "What's new", "At the top of Home: photos sent, decisions, what concerns you. Tap a line to open the photo."),
      S_("team", "review", "#tmTabs [data-tab='review']", "À valider d'abord", "Les photos avec une alerte passent en tête : écart avec le carnet, pointage trop rapide, zone comptée non indiquée.", "To validate first", "Photos with a warning come first: notebook gap, dotting too fast, counted area not marked."),
      S_("team", "review", ".rv-flags", "Les alertes", "Un grand écart avec le carnet, un pointage plus rapide qu'un doigt, ou pas de zone comptée : ouvrez ces photos en premier.", "The warnings", "A large gap with the notebook, dotting faster than a finger, or no counted area: open these photos first."),
      S_("team", "review", "[data-ses]", "Ouvrir une photo", "Regardez les points, les espèces, et le cadre de la zone comptée.", "Open a photo", "Look at the dots, the species, and the frame of the counted area."),
      S_("team", "review", "#rvOk", "Valider, renvoyer ou refuser", "Valider si le pointage est juste. Renvoyer à l'agent avec une raison et un mot. Refuser retire la photo des feuilles.", "Validate, return or refuse", "Validate if the dots are right. Return to the ranger with a reason and a note. Refuse leaves the photo out of the sheets.", { openFirst:true }),
      S_("team", "review", "#rvBulk", "Valider d'un coup", "Les photos sans alerte peuvent être validées ensemble. Vous pourrez revenir sur chaque décision.", "Validate in one go", "Photos with no warning can be validated together. You can still change each decision later."),
      S_("team", "team", "#tmTabs [data-tab='team']", "Équipe", "Qui a envoyé quoi, et le temps passé par photo.", "Team", "Who sent what, and the time spent on each photo."),
      S_("team", "results", "#tmTabs [data-tab='results']", "Résultats", "Les totaux, les doublons possibles, Carnet et outil, et les feuilles IWC.", "Results", "The totals, possible double counts, Notebook and tool, and the IWC sheets."),
      S_("team", "results", ".tm-dbl", "Doublons possibles", "Même espèce, même secteur, même jour, deux personnes, moins d'une heure. Décochez la ligne en trop.", "Possible double counts", "Same species, sector and day, two people, under an hour apart. Untick the extra row."),
      S_("team", "results", ".tm-cmp", "Carnet et outil", "Comparez le chiffre du carnet et les points, espèce par espèce.", "Notebook and tool", "Compare the notebook figure and the dots, species by species."),
      S_("team", "results", "#xSecSheet", "Les feuilles", "La feuille par secteur et la feuille du parc. Cochez Validées seulement pour n'y mettre que les photos validées.", "The sheets", "The sheet by sector and the park sheet. Tick Validated only to keep only validated photos."),
      S_("team", "results", "#tmOkOnly", "Validées seulement", "Les feuilles et les tableaux ne gardent alors que les photos validées, plus les comptages du carnet.", "Validated only", "Sheets and tables then keep only validated photos, plus notebook counts."),
      S_("map", null, ".lines-list", "Lignes de visée", "Dessinez la ligne de chaque écogarde sur la carte, avec le côté et la distance comptée, puis choisissez qui la suit.", "Lines of sight", "Draw each eco guard's line on the map, with the side and distance counted, then choose who follows it."),
      S_("map", null, "ul.chk", "La vérification", "La carte mesure les chevauchements entre lignes (oiseaux comptés deux fois) et hachure en rouge l'eau que personne ne couvre.", "The check", "The map measures overlaps between lines (birds counted twice) and hatches in red the water nobody covers."),
      S_("team", "people", "#tmTabs [data-tab='people']", "Personnes", "Ajoutez un écogarde de votre secteur, donnez le code provisoire, réinitialisez ou désactivez un compte.", "People", "Add an eco guard of your sector, give the temporary passcode, reset or disable an account."),
      S_("team", "people", "#pcGo", "Ajouter un écogarde", "Le compte rejoint votre secteur. Donnez le code et le code provisoire de vive voix.", "Add an eco guard", "The account joins your sector. Give the code and the temporary passcode in person.", { openCreate:true }),
      S_("team", "people", "[data-reset]", "Nouveau code provisoire", "Si quelqu'un a oublié son code, donnez-en un nouveau. L'ancien ne marche plus.", "New temporary passcode", "If someone forgot their passcode, give a new one. The old one no longer works."),
      S_("team", "people", "[data-active]", "Désactiver", "Un compte désactivé ne peut plus envoyer. Vous pouvez le réactiver plus tard.", "Disable", "A disabled account can no longer send. You can enable it again later."),
      S_("team", "review", ".tm-pad", "Vos propres photos", "Vos propres photos sont validées par le colonel, pas par vous.", "Your own photos", "Your own photos are validated by the colonel, not by you.")
    ];
    const colonel = [
      S_("team", "review", "#tmSec", "Le filtre de secteur", "Choisissez un secteur, ou tout le parc.", "The sector filter", "Choose one sector, or the whole park."),
      S_("team", "review", "[data-ses='d9']", "Photos des capitaines", "Les photos d'un capitaine vous reviennent. Validez-les comme les autres.", "Captains' photos", "A captain's photos come to you. Validate them like the others."),
      S_("team", "results", "#xSecSheet", "Feuille par secteur", "Une ligne par secteur et par espèce, avec le code de site du secteur.", "Sheet by sector", "One row per sector and species, with the sector's site code."),
      S_("team", "results", "#xParkSheet", "Feuille du parc", "Une ligne par espèce, tous secteurs ensemble.", "Park sheet", "One row per species, all sectors together."),
      S_("team", "results", "#sbOpen", "Transmettre la fiche", "Choisissez le recensement ou le mois, lisez la liste, choisissez Carnet ou Points par secteur, puis téléchargez. L'envoi sur iwc.wetlands.org reste à la main.", "Submit the sheet", "Choose the census or the month, read the list, pick Notebook or Dots for each sector, then download. Uploading on iwc.wetlands.org stays by hand."),
      S_("team", "people", "#pcRole", "Créer un capitaine", "Le colonel crée les capitaines et les agents, et leur donne le code provisoire.", "Create a captain", "The colonel creates captains and rangers, and gives them the temporary passcode.", { openCreate:true }),
      S_("team", "people", "[data-move]", "Changer de secteur", "Vous pouvez déplacer un capitaine ou un agent. La personne devra se reconnecter.", "Change sector", "You can move a captain or a ranger. The person will need to sign in again.")
    ];
    if (role === "ranger") return ranger;
    if (role === "captain") return captain;
    if (role === "colonel") return colonel;
    return colonel.concat([
      S_("team", "sectors", "#tmTabs [data-tab='sectors']", "Secteurs", "Le nom de chaque secteur et son code de site IWC. Le code va dans la feuille par secteur.", "Sectors", "Each sector's name and IWC site code. The code goes into the sheet by sector."),
      S_("team", "log", "#tmTabs [data-tab='log']", "Journal", "Le stockage des photos et le journal des actions, pour voir qui a fait quoi.", "Log", "Photo storage and the action log, to see who did what.")
    ]);
  }
  function ensureTourDom(){
    if ($("#tourRoot")) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="tourRoot" hidden><div class="tour-spot" id="tourSpot"></div><div class="tour-card" id="tourCard"><h3 id="tourH"></h3><p id="tourP"></p><button class="btn primary" id="tourNext"></button><button class="btn text" id="tourSkip"></button></div></div>`);
    $("#tourNext").onclick = () => tourGo(TOUR.i + 1);
    $("#tourSkip").onclick = () => endTour();
  }
  function placeTour(){
    if (!TOUR) return;
    const step = TOUR.steps[TOUR.i], el = step.sel ? document.querySelector(step.sel) : null;
    const spot = $("#tourSpot"), card = $("#tourCard");
    const pad = 8;
    const cardW = Math.min(360, window.innerWidth - 24);
    card.style.width = cardW + "px"; card.style.bottom = "auto";
    const cardH = card.offsetHeight || 200;
    if (el){
      el.scrollIntoView({ block:"center", inline:"nearest" });
      const r = el.getBoundingClientRect();
      spot.style.display = "block";
      spot.style.left = (r.left - pad) + "px"; spot.style.top = (r.top - pad) + "px";
      spot.style.width = (r.width + pad * 2) + "px"; spot.style.height = (r.height + pad * 2) + "px";
      const below = r.bottom + 12;
      let top = below + cardH < window.innerHeight - 12 ? below : r.top - cardH - 12;
      let left = r.left;
      if (el.closest(".sheet")){
        const covers = 72 < r.bottom + pad && 72 + cardH > r.top - pad;
        top = covers ? Math.max(12, window.innerHeight - cardH - 12) : 72;
      }
      left = Math.max(12, Math.min(left, window.innerWidth - cardW - 12));
      top = Math.max(12, Math.min(top, window.innerHeight - cardH - 12));
      card.style.left = left + "px"; card.style.top = top + "px";
    } else {
      spot.style.display = "none";
      card.style.left = "12px"; card.style.top = Math.max(12, window.innerHeight - cardH - 16) + "px";
    }
  }
  function shown(el){
    if (!el || el.hidden) return false;
    const sheet = el.closest(".sheet"); if (sheet && !sheet.classList.contains("on")) return false;
    const scr = el.closest(".screen"); if (scr && !scr.classList.contains("on")) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2;
  }
  async function waitSel(sel, ms){
    const t0 = Date.now();
    while (Date.now() - t0 < (ms || 4000)){
      const el = sel ? document.querySelector(sel) : null;
      if (!sel || shown(el)) return el;
      await new Promise(r => setTimeout(r, 80));
    }
    const el = sel ? document.querySelector(sel) : null;
    return shown(el) ? el : null;
  }
  function chainUser(role){
    if (role === "captain") return { code:"CAP-N", name:"Capitaine Nord", role:"captain", sector:"S1", line:"", must_change:false, active:true };
    if (role === "colonel") return { code:"COL-01", name:"Colonel", role:"colonel", sector:"", line:"", must_change:false, active:true };
    return { code:"DJ-02", name:"Écogarde Ba", role:"ranger", sector:"S1", line:"S1-P1", must_change:false, active:true };
  }
  function injectChain(park, ex){
    if (!park || !ex) return park;
    const day = new Date().toISOString().slice(0, 10);
    const counts = ex.counts || {}, species = Object.keys(counts), total = Object.values(counts).reduce((a, n) => a + n, 0);
    const photo = Object.assign({ lat:16.3852, lon:-16.2014, dir:40, f35:26, view:ex.n === 2 ? "aerial" : "side" }, ex.photo || {});
    const ses = { id:"chainEx", code:"DJ-02", sector:"S1", day, at:ex.at || (day + "T09:05:00.000Z"), received:ex.at || (day + "T09:05:00.000Z"), species, counts, total, dots_n:total, secs:480, mode:"label", eye:Math.max(0, total - 12), complete:null, has_photo:true, photo_pruned:false, review:"", review_by:"", review_at:"", review_reason:"", review_note:"", photo, line:"S1-P1" };
    park.sessions = park.sessions.filter(s => s.id !== "chainEx").concat([ses]);
    park.records = park.records.filter(r => r.photo_id !== "chainEx");
    for (const c of species) park.records.push({ id:"chainR-" + c, code:"DJ-02", sector:"S1", day, at:ses.at, received:ses.received, sp:c, count:counts[c], quality:0, source:"photo", photo_id:"chainEx", eye:ses.eye, visit:{ site:ex.site || "Djoudj", code:"SN000" }, excluded:false, excluded_by:"", review:"" });
    const pts = (ex.pts && ex.pts.length) ? ex.pts.map(p => [p[0], p[1], p[2]]) : [];
    park.dots.chainEx = { ok:true, id:"chainEx", code:"DJ-02", sector:"S1", day, species, counts, dots:pts, complete:null, w:ex.w || null, h:ex.h || null, colors:null, eye:ses.eye, total, secs:ses.secs, review:"", review_by:"", review_at:"", review_reason:"", review_note:"", photo, img:ex.img };
    // neighbouring lines, same ground: the sheet keeps the larger view, never the sum
    const v1 = { id:"chainV1", code:"DJ-01", sector:"S1", day, at:day + "T08:20:00.000Z", received:day + "T08:20:00.000Z", species:["PELON"], counts:{ PELON:20 }, total:20, dots_n:20, secs:600, mode:"label", eye:20, complete:{ type:"image", rects:[{ x:0, y:0, w:100, h:80 }] }, has_photo:true, photo_pruned:false, review:"ok", review_by:"CAP-N", review_at:day + "T08:30:00.000Z", review_reason:"", review_note:"", photo:{ lat:16.392, lon:-16.2065, dir:90, f35:26, view:"side" }, line:"S1-L1" };
    const v2 = Object.assign({}, v1, { id:"chainV2", code:"DJ-02", counts:{ PELON:28 }, total:28, dots_n:28, review:"ok", photo:{ lat:16.392, lon:-16.2035, dir:270, f35:26, view:"side" }, line:"S1-P1" });
    park.sessions = park.sessions.filter(s => s.id !== "chainV1" && s.id !== "chainV2").concat([v1, v2]);
    park.records = park.records.filter(r => r.photo_id !== "chainV1" && r.photo_id !== "chainV2");
    park.records.push({ id:"chainVR1", code:"DJ-01", sector:"S1", day, at:v1.at, received:v1.received, sp:"PELON", count:20, quality:0, source:"photo", photo_id:"chainV1", eye:20, visit:{ site:"Djoudj", code:"SN000" }, excluded:false, excluded_by:"", review:"ok" });
    park.records.push({ id:"chainVR2", code:"DJ-02", sector:"S1", day, at:v2.at, received:v2.received, sp:"PELON", count:28, quality:0, source:"photo", photo_id:"chainV2", eye:28, visit:{ site:"Djoudj", code:"SN000", grp:"chainV1" }, excluded:false, excluded_by:"", review:"ok" });
    park.dots.chainV1 = { ok:true, id:"chainV1", code:"DJ-01", sector:"S1", day, species:["PELON"], counts:{ PELON:20 }, dots:[], complete:v1.complete, w:120, h:90, photo:v1.photo };
    park.dots.chainV2 = { ok:true, id:"chainV2", code:"DJ-02", sector:"S1", day, species:["PELON"], counts:{ PELON:28 }, dots:[], complete:v2.complete, w:120, h:90, photo:v2.photo };
    return park;
  }
  function setChainRole(role){
    const u = chainUser(role);
    window.__chainMe = u;
    DEMO = injectChain(demoPark(role, u.code, u.sector), CHAIN && CHAIN.ex);
    SECTORS = DEMO.sectors.slice();
    S.from = S.to = new Date().toISOString().slice(0, 10); S.sector = ""; S.data = null;
    paintAll();
    if (window.SECT) SECT.load();
  }
  function paintChainSend(){
    if (!CHAIN) return;
    const el = $("#sendStatus"); if (!el) return;
    el.className = "status";
    el.innerHTML = `<i class="dotc"></i><span><b>${t("chainSendWait")}</b><span>${t("chainSendP")}</span></span>`;
    let row = $("#chainQueue");
    if (!row){ el.insertAdjacentHTML("afterend", `<p class="note" id="chainQueue">${t("tutBadge")}</p>`); row = $("#chainQueue"); }
    const b = $("#sendNow"); if (b){ b.textContent = t("tmSendNeed"); b.disabled = true; }
  }
  function paintChain(){
    if (!CHAIN || !CHAIN.ex) return;
    const ex = CHAIN.ex;
    if (SCREEN === "list"){
      const host = $("#listBody"); if (!host) return;
      const old = $("#chainRec"); if (old) old.remove();
      const tm = new Date(ex.at).toLocaleTimeString(FRISH() ? "fr-FR" : "en-GB", { hour:"2-digit", minute:"2-digit" });
      const place = ex.photo && ex.photo.lat != null ? `${ex.photo.lat.toFixed(4)}, ${ex.photo.lon.toFixed(4)}` : t("chainPlace");
      const dir = ex.photo && ex.photo.dir != null ? `${Math.round(ex.photo.dir)}°` : "";
      const lines = Object.entries(ex.counts || {}).map(([c, n]) => `<div><b>${esc(spName(c))}</b> <span class="num">${fmt(n)}</span></div>`).join("");
      host.insertAdjacentHTML("afterbegin", `<div class="chain-rec" id="chainRec"><div class="k">${t("tutBadge")}</div><h3>${t("chainRecH")}</h3><p>${t("chainRecP")}</p>${lines}<dl><dt>${t("chainSite")}</dt><dd>${esc(ex.site)}</dd><dt>${t("chainTime")}</dt><dd>${tm}</dd><dt>${t("chainPlace")}</dt><dd>${esc(place)}</dd><dt>${t("chainDir")}</dt><dd>${esc(dir)}</dd></dl>${ex.img ? `<img alt="${esc(t("chainPhoto"))}" src="${ex.img}">` : ""}</div>`);
    }
    if (SCREEN === "home"){
      const host = $("#s-home .scroll"); if (!host) return;
      let box = $("#chainEnd");
      if (!box){ host.insertAdjacentHTML("afterbegin", `<div class="chain-end" id="chainEnd" hidden><h3>${t("chainEndH")}</h3><ol><li>${t("chainEnd1")}</li><li>${t("chainEnd2")}</li><li>${t("chainEnd3")}</li><li>${t("chainEnd4")}</li><li>${t("chainEnd5")}</li></ol><button class="btn primary" id="chainHome">${t("chainHome")}</button></div>`); box = $("#chainEnd"); $("#chainHome").onclick = () => endTour(); }
      box.hidden = !(TOUR && TOUR.steps[TOUR.i] && TOUR.steps[TOUR.i].sel === "#chainEnd");
    }
  }
  function chainSteps(){
    const S_ = (go, tab, sel, h, p, extra) => Object.assign({ go, tab, sel, h:t(h), p:t(p) }, extra || {});
    return [
      S_("list", null, "#chainRec", "chainRecH", "chainRecP", { as:"ranger" }),
      S_("send", null, "#sendStatus", "chainSendH", "chainSendP", { as:"ranger" }),
      S_("team", "review", "[data-ses='chainEx']", "chainCapH", "chainCapP", { as:"captain" }),
      S_("team", "review", "#viewCv", "chainPhotoH", "chainPhotoP", { as:"captain", openSes:"chainEx", keepSheet:true }),
      S_("team", "review", "#rvMap", "chainMapH", "chainMapP", { as:"captain", keepSheet:true }),
      S_("team", "review", ".rv-facts", "chainFlagH", "chainFlagP", { as:"captain", keepSheet:true }),
      S_("team", "review", "#rvBack", "chainJudgeH", "chainJudgeP", { as:"captain", keepSheet:true }),
      S_("team", "results", ".tm-table", "chainColH", "chainColP", { as:"colonel" }),
      S_("team", "results", ".tm-dbl", "chainDblH", "chainDblP", { as:"colonel" }),
      S_("team", "results", "#tmPhase", "chainPhH", "chainPhP", { as:"colonel" }),
      S_("send", null, "#xIWC", "chainXlsH", "chainXlsP", { as:"colonel" }),
      S_("home", null, "#chainEnd", "chainEndH", "chainEndP", { as:"ranger", last:true })
    ];
  }
  async function tourGo(i){
    if (!TOUR) return;
    if (i >= TOUR.steps.length){ endTour(); return; }
    TOUR.i = i; const step = TOUR.steps[i];
    if (step.as) setChainRole(step.as);
    if (!step.keepSheet && !step.openFirst && !step.openSes) closeSheets();
    if (step.go) go(step.go);
    if (step.tab){ S.tab = step.tab; S.person = null; if (SCREEN === "team") render(); }
    if (CHAIN) paintChain();
    if (step.openCreate){ const d = await waitSel(".tm-create"); if (d) d.open = true; const role = document.querySelector("#pcRole"); if (role && me() && me().role !== "captain") role.value = "captain"; }
    await waitSel(step.openSes ? "[data-ses='" + step.openSes + "']" : (step.openFirst ? "[data-ses]" : step.sel));
    if (step.openSes || step.openFirst){
      const b = step.openSes ? document.querySelector("[data-ses='" + step.openSes + "']") : document.querySelector("[data-ses]");
      if (shown(b)){ b.click(); await waitSel(step.sel === "#viewCv" || step.keepSheet ? "#viewCv" : "#rvOk"); const ok = document.querySelector(step.keepSheet ? "#viewCv" : "#rvOk"); if (ok) ok.scrollIntoView({ block:"center" }); }
    }
    await waitSel(step.sel);
    if (CHAIN) paintChain();
    $("#tourH").textContent = step.h; $("#tourP").textContent = step.p;
    $("#tourNext").textContent = step.last ? t("chainHome") : t("tourNext"); $("#tourSkip").textContent = t("tourSkip");
    $("#tourRoot").hidden = false; placeTour();
  }
  async function startTour(){
    const u = AUTH && AUTH.user; if (!u || u.must_change) return;
    if (window.uLog) window.uLog("tour", "home", { start:1 }, true);
    snapshot();
    window.__tourDemo = true;
    const role = u.role;
    DEMO = demoPark(role, u.code, u.sector);
    if (FEED.poll){ clearInterval(FEED.poll); FEED.poll = null; }
    SECTORS = DEMO.sectors.slice();
    S.from = S.to = new Date().toISOString().slice(0, 10); S.sector = ""; S.data = null;
    closeSheets(); closePhoto(); go("home"); paintAll();
    if (window.SECT) SECT.load();
    await pullFeed();
    TOUR = { i:0, steps:tourSteps(role) };
    ensureTourDom(); tourGo(0);
  }
  function startChain(ex){
    if (window.uLog) window.uLog("chain", "home", { start:1 }, true);
    snapshot();
    CHAIN = { ex };
    window.__chainOn = true; window.__tourDemo = true;
    if (FEED.poll){ clearInterval(FEED.poll); FEED.poll = null; }
    setChainRole("ranger");
    closeSheets(); closePhoto();
    TOUR = { i:0, steps:chainSteps(), chain:true };
    ensureTourDom(); tourGo(0);
  }
  function endTour(){
    const chain = !!(TOUR && TOUR.chain) || !!CHAIN;
    TOUR = null; DEMO = null; CHAIN = null; window.__tourDemo = false; window.__chainOn = false; window.__chainMe = null;
    if (window.uLog) window.uLog(chain ? "chain" : "tour", "home", chain ? { done:1 } : { done:1 }, true);
    const root = $("#tourRoot"); if (root) root.hidden = true;
    const off = $("#tourOffer"); if (off) off.remove();
    const rec = $("#chainRec"); if (rec) rec.remove();
    const q = $("#chainQueue"); if (q) q.remove();
    const end = $("#chainEnd"); if (end) end.remove();
    closeSheets(); restore();
    if (!chain){ PREFS.tourSeen = true; persist(); }
    if (window.SECT) SECT.setLocal(JSON.parse(ls("flock.lines") || "[]"), JSON.parse(ls("flock.assign") || "{}"));
    paintAll(); go("home");
    startFeed();
  }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && (TOUR || $("#tourOffer"))){ e.preventDefault(); if (TOUR) endTour(); else $("#tourOffer").remove(); } }, true);
  addEventListener("resize", () => { if (TOUR) placeTour(); });
  window.TEAM_TOUR = { start:startTour, startChain, end:endTour, on:() => !!DEMO, helpButton(){ const b = document.createElement("button"); b.className = "btn line"; b.id = "helpTour"; b.textContent = t("tourHelp"); b.style.marginTop = "12px"; b.onclick = () => { closeSheets(); startTour(); }; $("#helpBody").appendChild(b); } };

  window.__tour = window.TEAM_TOUR;
  function setSectors(list){ SECTORS = list; if (!DEMO) ls("flock.sectors", JSON.stringify(SECTORS)); paintVisitSector(); }

  /* ---------- activity feed ---------- */
  const FEED = { events:[], waitN:0, lines:[], poll:null, lastNotify:"" };
  const seenKey = () => { const u = me(); return u ? "flock.feedSeen." + u.code : ""; };
  const seenAt = () => { try { return localStorage.getItem(seenKey()) || ""; } catch(e){ return ""; } };
  const setSeen = at => { try { if (seenKey()) localStorage.setItem(seenKey(), at || new Date().toISOString()); } catch(e){} };
  const alertOn = () => { try { return localStorage.getItem("flock.alerts") === "1"; } catch(e){ return false; } };
  function canFeed(){
    const u = me();
    return !!(u && !u.must_change && !window.__tourDemo && !DEMO && AUTH && AUTH.token);
  }
  function groupEvents(evs){
    const out = [], sorted = evs.slice().sort((a, b) => (a.at || "").localeCompare(b.at || ""));
    for (const e of sorted){
      const prev = out[out.length - 1];
      if (e.kind === "photo" && prev && prev.kind === "photo" && prev.code_from === e.code_from && Math.abs(Date.parse(e.at) - Date.parse(prev.atEnd || prev.at)) <= 30 * 60000){
        prev.n = (prev.n || 1) + 1; prev.birds = (prev.birds || 0) + ((e.data && e.data.n) || 0); prev.refs.push(e.ref); prev.atEnd = e.at; prev.ids.push(e.id);
      } else out.push({ ...e, n:1, birds:(e.data && e.data.n) || 0, refs:[e.ref], ids:[e.id], atEnd:e.at });
    }
    return out.reverse();
  }
  function lineText(g){
    const d = g.data || {}, c = g.code_from || "";
    if (g.kind === "photo") return g.n > 1 ? t("fdPhotos", { c, k:g.n, n:fmt(g.birds) }) : t("fdPhoto", { c, n:fmt(g.birds) });
    if (g.kind === "hand") return t("fdHand", { c, n:fmt(d.n || 0) });
    if (g.kind === "review"){
      if (g.code_to === (me() && me().code)){
        if (d.decision === "ok") return t("fdRevOk");
        if (d.decision === "back") return t("fdRevBack") + (d.reason ? ", " + t("rvR_" + d.reason) : "") + (d.note ? ". " + d.note : "");
        if (d.decision === "no") return t("fdRevNo");
      }
      return t("fdRevOther") + (c ? ", " + c : "");
    }
    if (g.kind === "line") return t("fdLine");
    if (g.kind === "assign") return d.line ? t("fdAssign", { l:d.line }) : t("fdAssignOff");
    if (g.kind === "account"){
      const mine = g.code_to === (me() && me().code), reset = d.action === "reset";
      return mine ? t(reset ? "fdAccReset" : "fdAccNew", { c:d.by || c }) : t(reset ? "fdAccResetOther" : "fdAccNewOther", { a:g.code_to || g.ref, c:d.by || c });
    }
    if (g.kind === "sector") return t("fdSector");
    if (g.kind === "submission") return t("fdSub", { p:d.period || "" });
    if (g.kind === "changed") return t("fdChanged");
    return g.kind;
  }
  function unreadN(){
    const s = seenAt();
    let n = FEED.lines.filter(g => !s || g.at > s || (g.atEnd && g.atEnd > s)).length;
    if (me() && me().role === "captain" && FEED.waitN) n += 1;
    return n;
  }
  function paintBadge(){
    const el = $("#navTeamN"); if (!el) return;
    const n = canFeed() || DEMO ? unreadN() : 0;
    el.hidden = !n; el.textContent = n > 99 ? "99+" : String(n);
  }
  function feedHtml(where){
    const u = me(); if (!u || u.must_change) return "";
    const lines = FEED.lines.slice(0, 12);
    const wait = u.role === "captain" && FEED.waitN ? `<button class="fd-row fd-wait" data-fd="wait"><b>${t(FEED.waitN === 1 ? "fdWait1" : "fdWait", { n:fmt(FEED.waitN) })}</b></button>` : "";
    const rows = lines.map((g, i) => {
      const back = g.kind === "review" && g.data && g.data.decision === "back" && g.code_to === u.code;
      return `<button class="fd-row" data-fd="${i}"><span class="t"><b>${esc(lineText(g))}</b><small>${when(g.atEnd || g.at)}</small></span>${back ? `<span class="btn text sm" data-fix-ev="${esc(g.ref)}">${t("fdFix")}</span>` : ""}</button>`;
    }).join("");
    return `<div class="card fd-card" id="fdCard${where}" data-fd-card="${where}"><b>${t("fdH")}</b>${wait}${rows || `<p class="note">${t("fdEmpty")}</p>`}</div>`;
  }
  function bindFeed(root){
    if (!root) return;
    root.querySelectorAll("[data-fd]").forEach(b => b.onclick = e => {
      if (e.target.closest("[data-fix-ev]")) return;
      markRead();
      const k = b.dataset.fd;
      if (k === "wait"){ S.tab = "review"; go("team"); return; }
      openEvent(FEED.lines[+k]);
    });
    root.querySelectorAll("[data-fix-ev]").forEach(b => b.onclick = e => { e.stopPropagation(); markRead(); if (DEMO) viewSession(b.dataset.fixEv); else reopenPhoto(b.dataset.fixEv); });
    const card = root.matches && root.matches("[data-fd-card]") ? root : root.querySelector("[data-fd-card]");
    if (card) card.addEventListener("click", () => markRead(), { once:true });
  }
  async function openEvent(g){
    if (!g) return;
    if (g.kind === "photo" || (g.kind === "review" && g.ref)){
      if (g.kind === "review" && me() && me().role !== "ranger"){ S.tab = "review"; go("team"); }
      else go("team");
      await viewSession(g.refs[g.refs.length - 1] || g.ref, g.kind === "review" ? "review" : undefined);
      return;
    }
    if (g.kind === "hand"){ go("team"); return; }
    if (g.kind === "assign"){ if (window.SECT && g.data && g.data.line) SECT.showLine(g.data.line); else go("map"); return; }
    if (g.kind === "line" || g.kind === "sector"){ go("map"); return; }
    if (g.kind === "submission"){ S.tab = "results"; go("team"); return; }
    if (g.kind === "account"){ go("settings"); return; }
    if (g.kind === "changed"){ S.tab = rank(me().role) >= rank("captain") ? "results" : "mine"; go("team"); }
  }
  function markRead(){
    const last = FEED.events[0] && FEED.events[0].at;
    setSeen(last || new Date().toISOString());
    paintBadge();
  }
  function notifyNew(){
    if (!alertOn() || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (document.visibilityState === "hidden" || document.visibilityState === "visible"){
      const s = seenAt(), fresh = FEED.lines.filter(g => !s || (g.atEnd || g.at) > s);
      if (!fresh.length) return;
      const key = fresh[0].ids.join(",");
      if (key === FEED.lastNotify) return;
      FEED.lastNotify = key;
      try { new Notification(t("fdH"), { body:lineText(fresh[0]), tag:"comptage-feed" }); } catch(e){}
    }
  }
  function paintFeedCards(){
    const u = me(), on = !!(u && !u.must_change && (canFeed() || DEMO));
    const home = $("#s-home .scroll");
    const oldH = $("#fdCardhome"); if (oldH) oldH.remove();
    if (on && home && SCREEN === "home"){
      const today = $("#todayBtn");
      if (today) today.insertAdjacentHTML("afterend", feedHtml("home"));
      bindFeed($("#fdCardhome"));
    }
    const oldT = $("#fdCardteam"); if (oldT) oldT.remove();
    if (on && SCREEN === "team"){
      const host = $("#teamScroll");
      if (host){ host.insertAdjacentHTML("afterbegin", feedHtml("team")); bindFeed($("#fdCardteam")); }
    }
    paintBadge();
  }
  async function loadWaitN(){
    const u = me(); if (!u || u.role !== "captain"){ FEED.waitN = 0; return; }
    const day = new Date().toISOString().slice(0, 10);
    const j = await api("GET", `/data?from=2026-01-01&to=${day}`);
    if (!j.ok) return;
    FEED.waitN = (j.sessions || []).filter(s => !s.review && s.code !== u.code && s.sector === u.sector).length;
  }
  async function pullFeed(opts){
    if (!(canFeed() || (DEMO && me()))) { FEED.events = []; FEED.lines = []; paintFeedCards(); return; }
    if (!DEMO && !navigator.onLine) return;
    const j = await api("GET", "/events?limit=100");
    if (!j.ok) return;
    FEED.events = j.events || [];
    FEED.lines = groupEvents(FEED.events);
    await loadWaitN();
    await loadSubs();
    paintFeedCards();
    if (opts && opts.notify) notifyNew();
  }
  function startFeed(){
    if (FEED.poll){ clearInterval(FEED.poll); FEED.poll = null; }
    if (!(canFeed() || (DEMO && me() && window.__tourDemo))) return;
    pullFeed();
    if (!canFeed()) return;
    FEED.poll = setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) pullFeed({ notify:true }); }, 120000);
  }
  addEventListener("online", () => { if (canFeed()) pullFeed({ notify:true }); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && canFeed()) pullFeed({ notify:true }); });

  function demoEvents(){
    const u = me() || {}, day = new Date().toISOString().slice(0, 10);
    const all = [
      { id:"e1", at:day + "T08:12:00.000Z", sector:"S1", code_from:"DJ-01", code_to:"", kind:"photo", ref:"d1", data:{ n:36, species:1, flags:0 } },
      { id:"e2", at:day + "T08:20:00.000Z", sector:"S1", code_from:"DJ-01", code_to:"", kind:"photo", ref:"d6", data:{ n:14, species:1, flags:0 } },
      { id:"e3", at:day + "T08:40:00.000Z", sector:"S1", code_from:"CAP-N", code_to:"DJ-01", kind:"review", ref:"d2", data:{ decision:"back", reason:"missed", note:"Le groupe à gauche n'est pas pointé.", to:"DJ-01" } },
      { id:"e4", at:day + "T09:00:00.000Z", sector:"S1", code_from:"CAP-N", code_to:"DJ-02", kind:"assign", ref:"S1-P1", data:{ line:"S1-P1", code:"DJ-02" } },
      { id:"e5", at:day + "T07:05:00.000Z", sector:"S1", code_from:"CAP-N", code_to:"DJ-01", kind:"review", ref:"d1", data:{ decision:"ok", reason:"", note:"", to:"DJ-01" } },
      { id:"e6", at:day + "T10:00:00.000Z", sector:"S2", code_from:"DJ-03", code_to:"", kind:"photo", ref:"d5", data:{ n:18, species:1, flags:1 } }
    ];
    if (u.role === "ranger") return all.filter(e => e.code_to === u.code || (e.kind === "review" && (e.data && e.data.to) === u.code));
    if (u.role === "captain") return all.filter(e => e.sector === u.sector || e.code_to === u.code);
    return all;
  }

  /* wrap existing paints */
  const _paintHome = paintHome;
  paintHome = function(){ _paintHome(); paintFeedCards(); };
  const _paintSettings2 = paintSettings;
  paintSettings = function(){
    _paintSettings2();
    const u = me(); if (!u || u.must_change) return;
    const c = $("#acctCard"); if (!c || $("#fdAlert")) return;
    c.insertAdjacentHTML("beforeend", `<div class="toggle" style="margin-top:12px"><span class="t"><b>${t("fdAlert")}</b><span>${t("fdAlertD")}</span></span><button class="switch${alertOn() ? " on" : ""}" id="fdAlert" aria-label="${esc(t("fdAlert"))}"></button></div>`);
    $("#fdAlert").onclick = async () => {
      if (alertOn()){ try { localStorage.setItem("flock.alerts", "0"); } catch(e){} $("#fdAlert").classList.remove("on"); return; }
      if (typeof Notification === "undefined"){ toast(t("fdAlertOff")); return; }
      const p = await Notification.requestPermission();
      if (p === "granted"){ try { localStorage.setItem("flock.alerts", "1"); } catch(e){} $("#fdAlert").classList.add("on"); toast(t("fdAlertOn")); }
      else toast(t("fdAlertOff"));
    };
  };
  const _after = afterSignIn;
  afterSignIn = function(){ _after(); startFeed(); };
  const _signOut = signOut;
  signOut = async function(){ await _signOut(); FEED.events = []; FEED.lines = []; if (FEED.poll) clearInterval(FEED.poll); paintBadge(); };
  const _go2 = go;
  go = function(name, push){ _go2(name, push); if (name === "team" && (canFeed() || DEMO)) pullFeed(); if (name === "home") paintFeedCards(); };
  const _render2 = render;
  render = function(){ _render2(); if (canFeed() || DEMO) pullFeed(); };

  /* ranger status chips: today and this month */
  const stChip = r => t(r === "ok" ? "fdStOk" : r === "back" ? "fdStBack" : r === "no" ? "fdStNo" : "fdStWait");
  const _loadMine = loadMine;
  loadMine = async function(){
    const today = new Date().toISOString().slice(0, 10), month = today.slice(0, 8) + "01";
    const j = await api("GET", `/data?from=${month}&to=${today}`); if (!j.ok) return failed(j);
    S.data = j;
    const photos = j.sessions.length, birds = j.sessions.reduce((a, s) => a + s.total, 0), hand = j.records.filter(r => r.source === "tally").length;
    const back = j.sessions.filter(s => s.review === "back");
    const chip = s => `<span class="tm-tag rv-${s.review || "wait"}">${stChip(s.review)}</span>${s.review === "back" || s.review === "no" ? `<small>${s.review_reason ? t("rvR_" + s.review_reason) : ""}${s.review_note ? (s.review_reason ? ", " : "") + esc(s.review_note) : ""}</small>` : ""}`;
    const group = (title, list) => list.length ? `<div class="sec">${title}</div>${sessionList(list, chip)}` : "";
    const todayL = j.sessions.filter(s => s.day === today), monthL = j.sessions.filter(s => s.day !== today);
    body(`${back.length ? `<div class="card rv-mine"><b>${t("rvMineH")}</b><p class="note">${t("rvMineD")}</p>${back.map(s => `<div class="rv-mine-r"><span><b>${s.species.map(c => `${esc(spLabel(c))} <span class="num">${fmt(s.counts[c] || 0)}</span>`).join(", ")}</b>
          <small>${when(s.at || s.received)}${s.review_reason ? ", " + t("rvR_" + s.review_reason) : ""}${s.review_by ? ", " + esc(s.review_by) : ""}</small>${s.review_note ? `<q>${esc(s.review_note)}</q>` : ""}</span>
          <button class="btn primary sm" data-fix="${esc(s.id)}">${t("rvFix")}</button></div>`).join("")}</div>` : ""}
      <div class="tm-kpis"><div><b class="num">${fmt(photos)}</b><span>${t("tmPhotos")}</span></div><div><b class="num">${fmt(birds)}</b><span>${t("tmBirds")}</span></div><div><b class="num">${fmt(hand)}</b><span>${t("tmHand")}</span></div></div>
      <p class="note tm-pad">${t("tmMyPhone", { n:QUEUE.length })}</p>
      ${group(t("fdMineToday"), todayL)}${group(t("fdMineMonth"), monthL)}${!j.sessions.length ? `<p class="note tm-pad">${t("tmNothing")}</p>` : ""}`);
    bindSessions();
    $("#tmBody").querySelectorAll("[data-fix]").forEach(b => b.onclick = () => reopenPhoto(b.dataset.fix));
  };

  /* submission */
  const SUB = { kind:"jan", period:"2027-01", from:"2027-01-01", to:"2027-01-31", notes:{}, sources:{}, accept:{}, data:null, list:[], after:null };
  function defaultSource(sector, recs){
    const ph = phases(recs.filter(r => r.sector === sector));
    const step = (ph[0] && ph[0].step) || 1;
    return step <= 2 ? "carnet" : "dots";
  }
  function submittedOf(day){
    return (SUB.list || []).find(s => s.from_day <= day && s.to_day >= day);
  }
  function changedAfter(r, sub){
    if (!sub) return false;
    const t0 = Date.parse(sub.at), t1 = Date.parse(r.received || r.at || "");
    return t1 > t0;
  }
  function submittedNote(day, at){
    const sub = submittedOf(day); if (!sub) return "";
    return changedAfter({ received:at, at }, sub) ? t("sbAfter") : t("sbSent", { d:when(sub.at) });
  }
  async function loadSubs(){
    if (!(me() && rank(me().role) >= rank("captain"))) return;
    const j = await api("GET", "/submissions");
    if (j.ok) SUB.list = j.submissions || [];
  }
  async function openSubmit(){
    const today = new Date().toISOString().slice(0, 10);
    SUB.kind = "jan"; SUB.period = "2027-01"; SUB.from = "2027-01-15"; SUB.to = "2027-01-15";
    if (today >= "2027-01-01" && today <= "2027-01-31"){ SUB.from = today; SUB.to = today; }
    SUB.notes = {}; SUB.sources = {}; SUB.accept = {}; SUB.after = null;
    const j = await api("GET", "/submissions"); SUB.list = (j.ok && j.submissions) || [];
    paintSubmitPick();
  }
  function paintSubmitPick(){
    body(`<div class="sec" id="sbH">${t("sbH")}</div><p class="note">${t("sbD")}</p>
      <div class="chips" id="sbKind"><button data-k="jan" class="${SUB.kind === "jan" ? "on" : ""}">${t("sbJan")}</button><button data-k="month" class="${SUB.kind === "month" ? "on" : ""}">${t("sbMonth")}</button></div>
      ${SUB.kind === "month" ? `<label class="field"><span>${t("sbPeriod")}</span><input type="month" id="sbPeriod" value="${esc(SUB.period)}"></label>` : ""}
      <label class="field"><span>${t("tmFrom")}</span><input type="date" id="sbFrom" value="${esc(SUB.from)}"></label>
      <label class="field"><span>${t("tmTo")}</span><input type="date" id="sbTo" value="${esc(SUB.to)}"></label>
      <button class="btn primary" id="sbGo">${t("sbGo")}</button>
      <div class="sec">${t("sbList")}</div>
      ${(SUB.list || []).length ? SUB.list.map(s => `<p class="note">${esc(s.kind === "jan" ? t("sbJan") : t("sbMonth"))}, ${esc(s.period)}, ${t("sbDone", { d:when(s.at) })}</p>`).join("") : `<p class="note">${t("sbNone")}</p>`}`);
    $("#sbKind").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; SUB.kind = b.dataset.k; if (SUB.kind === "jan") SUB.period = "2027-01"; paintSubmitPick(); };
    if ($("#sbPeriod")) $("#sbPeriod").onchange = e => { SUB.period = e.target.value; if (SUB.period){ SUB.from = SUB.period + "-01"; const [y, m] = SUB.period.split("-").map(Number); SUB.to = new Date(y, m, 0).toISOString().slice(0, 10); } };
    $("#sbFrom").onchange = e => { SUB.from = e.target.value; };
    $("#sbTo").onchange = e => { SUB.to = e.target.value; };
    $("#sbGo").onclick = () => loadSubmitCheck();
  }
  async function loadSubmitCheck(){
    if ($("#sbFrom")) SUB.from = $("#sbFrom").value || SUB.from;
    if ($("#sbTo")) SUB.to = $("#sbTo").value || SUB.to;
    if ($("#sbPeriod")) SUB.period = $("#sbPeriod").value || SUB.period;
    const j = await api("GET", `/data?from=${SUB.from}&to=${SUB.to}`); if (!j.ok) return failed(j);
    const ppl = await api("GET", "/people");
    const lines = await api("GET", "/lines");
    SUB.data = j; SUB.people = (ppl.ok && ppl.people) || []; SUB.lines = lines;
    const photoRow = r => !!r.photo_id && r.source !== "tally";
    const keptOk = j.records.filter(r => !r.excluded && !(photoRow(r) && r.review === "no") && !(photoRow(r) && r.review !== "ok"));
    const wait = j.sessions.filter(s => !s.review);
    const back = j.sessions.filter(s => s.review === "back");
    const dbl = doubles(j.records, j.sessions).filter(g => g.every(r => !r.excluded));
    const secs = SECTORS.filter(s => s.active !== false);
    const empty = secs.filter(s => !j.records.some(r => r.sector === s.id) && !j.sessions.some(x => x.sector === s.id));
    const assign = (lines && lines.assign) || {};
    const noline = secs.filter(s => (SUB.people || []).some(p => p.role === "ranger" && p.sector === s.id && p.active && !assign[p.code]));
    for (const s of secs) if (!SUB.sources[s.id]) SUB.sources[s.id] = defaultSource(s.id, j.records);
    const carnetSecs = secs.filter(s => SUB.sources[s.id] === "carnet").map(s => s.id);
    const noeye = j.records.filter(r => photoRow(r) && r.review === "ok" && r.eye == null && carnetSecs.includes(r.sector) && !SUB.accept[r.id]);
    const row = (key, text, goFix) => {
      if (SUB.notes[key]) return `<p class="note">${esc(text)} (${esc(SUB.notes[key])})</p>`;
      return `<div class="fd-check"><p>${esc(text)}</p><button class="btn line sm" data-sbfix="${goFix}">${t("sbFix")}</button>
        <label class="field"><span>${t("sbNote")}</span><input type="text" data-sbnote="${key}" maxlength="200"></label>
        <button class="btn text sm" data-sbover="${key}">${t("sbOver")}</button></div>`;
    };
    const checks = [];
    if (wait.length) checks.push(row("wait", t("sbWait", { n:fmt(wait.length) }), "review"));
    if (back.length) checks.push(row("back", t("sbBack", { n:fmt(back.length) }), "review"));
    if (dbl.length) checks.push(row("dbl", t("sbDbl", { n:fmt(dbl.length) }), "results"));
    if (empty.length) checks.push(row("empty", t("sbEmpty", { s:empty.map(s => s.name).join(", ") }), "team"));
    if (noline.length) checks.push(row("noline", t("sbNoline", { s:noline.map(s => s.name).join(", ") }), "map"));
    if (noeye.length) checks.push(row("noeye", t("sbNoeye", { n:fmt(noeye.length) }), "review"));
    const srcHtml = secs.map(s => `<div class="fd-src"><b>${esc(s.name)}</b><div class="chips"><button data-src="${esc(s.id)}" data-v="carnet" class="${SUB.sources[s.id] === "carnet" ? "on" : ""}">${t("sbCarnet")}</button><button data-src="${esc(s.id)}" data-v="dots" class="${SUB.sources[s.id] === "dots" ? "on" : ""}">${t("sbDots")}</button></div></div>`).join("");
    const blocked = (wait.length && !SUB.notes.wait) || (back.length && !SUB.notes.back) || (dbl.length && !SUB.notes.dbl) || (empty.length && !SUB.notes.empty) || (noline.length && !SUB.notes.noline) || (noeye.length && !SUB.notes.noeye);
    body(`<div class="sec">${t("sbH")}</div>${checks.join("") || `<p class="note">${t("fdEmpty")}</p>`}
      <div class="sec">${t("sbSrc")}</div>${srcHtml}
      ${noeye.length ? noeye.map(r => `<div class="fd-check"><p>${esc(r.code)}, ${esc(spLabel(r.sp))}, ${fmt(r.count)}</p><label class="field"><span>${t("sbNote")}</span><input type="text" data-acc="${esc(r.id)}" maxlength="200"></label><button class="btn text sm" data-sbacc="${esc(r.id)}">${t("sbAccept")}</button></div>`).join("") : ""}
      <button class="btn primary" id="sbSend"${blocked ? " disabled" : ""}>${t("sbSend")}</button>
      ${SUB.after ? afterHtml() : ""}`);
    $("#tmBody").querySelectorAll("[data-sbfix]").forEach(b => b.onclick = () => {
      const k = b.dataset.sbfix;
      if (k === "map") go("map");
      else { S.tab = k === "review" ? "review" : k === "team" ? "team" : "results"; S.from = SUB.from; S.to = SUB.to; go("team"); render(); }
    });
    $("#tmBody").querySelectorAll("[data-sbover]").forEach(b => b.onclick = () => {
      const inp = $(`[data-sbnote="${b.dataset.sbover}"]`); const note = inp && inp.value.trim();
      if (!note){ toast(t("sbNeedNote")); return; }
      SUB.notes[b.dataset.sbover] = note; loadSubmitCheck();
    });
    $("#tmBody").querySelectorAll("[data-src]").forEach(b => b.onclick = () => { SUB.sources[b.dataset.src] = b.dataset.v; loadSubmitCheck(); });
    $("#tmBody").querySelectorAll("[data-sbacc]").forEach(b => b.onclick = () => {
      const inp = $(`[data-acc="${b.dataset.sbacc}"]`); const note = inp && inp.value.trim();
      if (!note){ toast(t("sbNeedNote")); return; }
      SUB.accept[b.dataset.sbacc] = note; loadSubmitCheck();
    });
    const send = $("#sbSend"); if (send) send.onclick = () => doSubmit();
  }
  function officialCount(r){
    const src = SUB.sources[r.sector] || "carnet";
    if (r.source === "tally") return r.count;
    if (src === "dots") return r.count;
    if (r.eye != null) return r.eye;
    if (SUB.accept[r.id]) return r.count;
    return r.count;
  }
  function afterHtml(){
    const a = SUB.after;
    return `<div class="card" id="sbAfter"><b>${t("sbAfterH")}</b><p>${t("sbAfterP")}</p>${a.kind === "month" ? `<p>${t("sbAfterM")}</p>` : ""}<p class="note">${t("sbDone", { d:when(a.at) })}</p></div>`;
  }
  async function doSubmit(){
    const j = SUB.data, photoRow = r => !!r.photo_id && r.source !== "tally";
    const kept = j.records.filter(r => !r.excluded && !(photoRow(r) && r.review === "no") && !(photoRow(r) && r.review !== "ok"));
    const official = kept.map(r => Object.assign({}, r, { count:officialCount(r) }));
    const srcTag = Object.entries(SUB.sources).map(([s, k]) => s + (k === "carnet" ? "car" : "pts")).join("_");
    const stem = `${SUB.period}_${srcTag}`;
    const parkBlob = await buildXlsx(appRecords(official, "park"));
    const secBlob = await buildXlsx(appRecords(official, "sector"));
    await deliver(parkBlob, `IWC_Djoudj_parc_${stem}.xlsx`);
    await deliver(secBlob, `IWC_Djoudj_secteurs_${stem}.xlsx`);
    const buf = await parkBlob.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2, "0")).join("");
    const totals = { sources:SUB.sources, official:{}, dots:{}, accept:SUB.accept };
    for (const r of kept){
      const s = r.sector || "";
      totals.dots[s] = (totals.dots[s] || 0) + r.count;
      totals.official[s] = (totals.official[s] || 0) + officialCount(r);
    }
    const notes = JSON.stringify({ overrides:SUB.notes, sources:SUB.sources, accept:SUB.accept });
    const res = await api("POST", "/submissions", { kind:SUB.kind, period:SUB.period, from_day:SUB.from, to_day:SUB.to, totals, rows:official.length, notes, sheet_sha256:hash });
    if (!res.ok){ toast(errText(res)); return; }
    SUB.after = { kind:SUB.kind, at:res.at };
    const list = await api("GET", "/submissions"); SUB.list = (list.ok && list.submissions) || [];
    loadSubmitCheck();
    const after = $("#sbAfter"); if (after) after.scrollIntoView({ block:"center" });
  }

  const _paintResults = paintResults;
  paintResults = function(){
    _paintResults();
    const u = me(); if (!u || rank(u.role) < rank("captain")) return;
    const host = $("#tmBody"); if (!host) return;
    if (rank(u.role) >= rank("colonel")){
      host.insertAdjacentHTML("afterbegin", `<button class="btn primary" id="sbOpen">${t("sbH")}</button>`);
      $("#sbOpen").onclick = () => openSubmit();
    }
    loadSubs().then(() => {
      const recs = (S.data && S.data.records) || [];
      let bit = "";
      for (const r of recs){
        const n = submittedNote(r.day, r.received || r.at); if (!n) continue;
        bit = n; break;
      }
      if (bit && !$("#sbMark")) host.insertAdjacentHTML("beforeend", `<p class="note tm-pad" id="sbMark">${esc(bit)}</p>`);
    });
  };

  if (AUTH && AUTH.user && !AUTH.user.must_change) startFeed();

  return { openAuth, render, api, doubles, appRecords, sectors:() => SECTORS, setSectors, viewSession, me, startTour, endTour };
})();
