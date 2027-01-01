# Wolof (wo.json): translation notes for review at the DPN

Status: **draft, not yet checked by a native speaker.** All 214 top-level keys of fr.json are there (245 strings, counting the help questions and answers), in the same order. Every `{placeholder}` and `<kbd>` tag is kept. The file contains no middle dots.

## 1. How it was translated

- **Source text:** fr.json is the reference. en.json was read alongside it to check meaning.
- **Orthography:** the official Latin orthography (decree 2005-992, CLAD conventions):
  - long vowels and geminate consonants are written double (*gaal*, *waññ*, *tëj*);
  - é, ë, ó, à, ñ and ŋ are used;
  - determiners are separate words (*nataal bi*, *xeet wi*, *mbooloo mi*).
  
  Where the Ministry of Education terminology gives a spelling, that spelling is used: *bërëb*, *jubanti*, *kureel*, *jéego*.
- **Register:** singular imperative (*Laal*, *Tànn*, *Ubbi*), as on a phone screen. The French polite *vous* is not carried over with *-leen* plural forms, because those address a group.
- **Loanwords:** used where a ranger would know the French word sooner than a Wolof coinage. They are spelled the Wolof way: *telefon*, *rezo*, *imeel*, *fisye*, *kopi*, *kood*, *kalite*, *ekip*, *butoŋ*, *lup*, *dron*, *baas*, *kaase*, *klawiye*. Brand and format names stay as they are: GPS, Excel, CSV, WhatsApp, IWC, DPN, Wetlands International. The OK button stays "OK", as in the Wolof Firefox.
- **Left in French on purpose:**
  - the app name "Comptage Djoudj";
  - species and species-group names: "pélicans", "Pélicans blancs", "Canards non identifiés", "Djoudj Grand Lac";
  - the IWC sheet name "Counts";
  - the key label `<kbd>Espace</kbd>`, because phones and laptops in Senegal use French AZERTY labels.
- **tipLang:** this key is not translated literally. In the Wolof table the button points the user back to French: "Soppi làkk wi (Français)". The French table offers English, and the English table offers French.
- **Picture word:** *nataal* was chosen over *foto*. *Nataal* is the Ministry's term for "image" and is widely understood. *Foto* is the spoken alternative if rangers prefer it.

## 2. Sources (cross-checked)

| # | Source | Used for |
|---|---|---|
| A | Ministère de l'Éducation nationale, *Terminologie bilingue wolof-français* (2020), via senprof.education.sn | point = *tomb*, compter = *waññi*, nombre = *lim*, carré = *koñ-ñeent*, croix and cocher = *ñaas*, image = *nataal*, effacer and supprimer = *far*, tableau = *kërale*, colonne = *raŋ*, groupe = *kureel*, taille = *dayo*, tracer and ligne = *rëdd*, réduire = *wàññi*, jaune = *mboq*, orange = *guro*, minute = *simili*, exemple = *misaal*, étape = *jéego*, vérifier and chercher = *seet*, corriger = *jubanti*, date and jour = *bés*, langue = *làkk*, apprendre = *jàng*, entraînement = *tàggatu*, lieu = *bërëb*, rond = *wërngal*, partie = *wàll*, fiche = *xob*, feuille = *kayit*, cahier = *kaye*, ouvrir = *ubbi*, fermer = *tëj*, choisir = *tànn*, nom = *tur*, erreur = *njuumte*, suivant = *topp*, commencer = *tàmbali*, fréquent = *faral di*, doigt = *baaraam*, soir = *ngoon*, aujourd'hui = *tey*, saison = *jamono*, écrire = *bind* |
| B | Mozilla Firefox Wolof locale (mozilla-l10n/firefox-l10n, `wo/`): `dialog.properties`, `commonDialogs.properties`, `menubar.ftl`, `appmenu.ftl`, `preferences.ftl`, `browser.properties`, `textActions.ftl` | Cancel = *Neenal*, Help = *Ndimbal*, OK = OK, Tools = *Jumtukaay yi*, zoom in = *Yaatal*, zoom out = *Wàññi*, Close = *Tëj*, Choose = *Tànn*, new = *bu bees*, file = *dencukaay*, Save = *Aar*, Back = *Dellusi*, email = *imeel*, Yes and No = *Waaw* and *Déedéet* |
| C | Mozilla Support (support.mozilla.org/wo), Wolof site navigation | Settings = *Jekkal yi* |
| D | Péncum Wolof dictionary (pencumwolof.com, entries validated by native speakers) | *picc* = oiseau, *telefon* = téléphone, *ndimbal* = aide, *mboq* = jaune vif, *yónnee* = envoyer, *laal* = toucher, *réer* = être perdu, *ubbi*, *tëj*, *weex*, *ñuul*, *bàyyi*, *bind*, *xool*, *ginnaaw* |
| E | Michigan State University (ALMA), *Wolof Vocabulary* list | *jumtukaay* b- = tool, *xéet* w- = type, *diiwaan* b- = region, *njiit* l- = leader, *soppi* = change, *dindi* = remove, *fàtte* = forget, *wone* = show, *ngoon* = afternoon, *tey*, *dellu* = return, *ndimbal* l-, *weex*, *ñuul*, *xëcc* = pull |
| F | Orthography references: r12a "Latin, Wolof" orthography notes; the decree's rules as reproduced on au-senegal.com | Doubling, accents, word separation; z appears only in loanwords |
| G | General knowledge of Senegalese Wolof, **not confirmed by a source I could open** | Terms marked "unsourced" in section 3 |

Sources I tried but could not open from this workspace: the Maranz SIL *Petit dictionnaire wolof-français* PDF, Munro and Gaye *Ay Baati Wolof*, the Wolof Wikipedia search, Glosbe (almost empty for these words), and Wiktionary (no entries). Fal, Santos and Doneux, and Diouf's dictionary are not online as searchable text. I did not find Jokalante material that used this vocabulary.

### Technical terms: the choice and its backing

| Idea | Wolof used | Backed by | Note |
|---|---|---|---|
| photo | *nataal* | A (image); also common usage | alternative: *foto* |
| dot / point | *tomb*; "to dot" = *teg tomb* | A | |
| count (verb, noun) | *waññ* | A gives *waññi*; *waññ* is the everyday form (G) | |
| number | *lim* | A | |
| bird | *picc*; waterbirds = *picci ndox* | D | |
| flock | *mbooloo* | G (unsourced) | means "crowd, gathering" |
| species | *xeet* (w-) | E (*xéet*) | |
| species group (unsure) | *kureel* | A (groupe) | kept separate from *mbooloo* (flock) |
| send | *yónnee* | D, E | |
| save | *denc*; saved = *dencu na* | G | Firefox uses *Aar*. I chose *denc* (to keep) as clearer |
| settings | *Jekkal yi* | C | |
| help | *Ndimbal* | B, D, E | |
| undo | *Neenal* | B (Cancel) | |
| zoom in / zoom out | *Yaatal* / *Tuutal* | B gives *Yaatal* / *Wàññi* | *Wàññi* was avoided because it is one accent away from *waññ* (count) |
| magnifier | *lup* | G (loan of "loupe") | |
| crosshair | *ñaas* | A (croix) | |
| site | *bërëb* | A (lieu) | |
| region | *diiwaan* | E | |
| tool | *jumtukaay* | B, E | |
| square (grid) | *koñ-ñeent* | A (carré) | alternative: *karee* |
| circle | *wërngal* | A (rond) | |
| estimate | *xayma* | G (unsourced) | |
| tick | *ñaas* | A (cocher) | |
| IWC sheet / form | *xobu IWC* | A (fiche = *xob*) | alternative: keep "fiche IWC" |
| Excel worksheet | *kayit* | A (feuille) | |
| file | *fisye* | G (loan) | Firefox uses *dencukaay* |
| table / column | *kërale* / *raŋ* | A | |
| notebook | *kaye* | A | |
| step | *jéego* | A | |
| example | *misaal* | A | |
| minute | *simili* | A | |
| network / signal | *rezo* | G (loan) | |
| email | *imeel* | B | |

## 3. Keys to check (uncertain), with reasons and alternatives

Ordered from least sure to most sure.

1. **sens** "Ni muy gise" (how it sees). There is no known Wolof term for "sensitivity". Alternatives: "Sansibilite" (loan), "Xereñteg".
2. **qualityL** "Kalite" (loan). Alternative: "Baaxaay". Check which word rangers use for the IWC QUALITY column.
3. **keysH** "Gàttali klawiye". "Shortcut" is a coinage. Alternatives: "Caabi yu gàaw", or keep "Raccourcis clavier".
4. **detSettings** "Jekkal yu gis picc yi". Alternative: "Jekkalu wut picc".
5. **birdsAre** "Melokaanu picc yi" (the birds' look), with **pLight** "Leer" and **pDark** "Lëndëm". Alternatives: "Weex" and "Ñuul" (white and black), if light and dark read as the time of day.
6. **xJSON** "Kopi" and **xImport** "Dugal ay kopi" for "backup". Alternatives: "Denc bu wet", or keep "Sauvegarde".
7. **sendNoUrl** and **stOffD** "Séddoo" for "share". Alternatives: "Yónnee" (send), "Séddale".
8. **needPromise** "Ñaas kaase bi…" uses *kaase*, a loan of "case". Alternative: "Def màndarga…".
9. **tutTapP** and **tutDelP** "guro" for orange (from source A, the kola colour). Check that rangers read it as the colour orange. Alternative: "oraas".
10. **files**, **sendDoff**, **exported**, **fUploadD** and others: *fisye* (fichier). Alternatives: *dencukaay* (Firefox), or keep "fichier".
11. **xIWC** and every "xobu IWC": the Ministry term *xob* (fiche) may read as "leaf". Alternative: keep "fiche IWC".
12. **xIWCd** "Sa xob bu jaar yoon" for "your official form". Alternative: "Sa xob bu nguur gi".
13. **d2** "Ci baas bi, ci ngoon" and **d3** "Ci guddi". *Baas* is a loan of "base"; *guddi* (night) was used for "le soir" to keep it apart from *ngoon* (afternoon). Alternatives: "Ci dalukaay bi", "Ci timis".
14. **few** / **many** "Lu ëppul 300" / "Lu ëpp 300" (not more than / more than 300). Alternative for few: "Lu yées 300".
15. **learnP** "ekip" (team). Alternative: "kureel gi".
16. **fUpload** "Fu ñuy yónnee" (where it is sent). Alternative: "Adrees bu ñuy yónnee".
17. **fGps**, **getGps**, **gpsOk** "Fi mu nekk" / "fi nga nekk" for "position". Alternative: "Bërëbu GPS". This was avoided so that *bërëb* stays the census site only.
18. **s2P**, **s4P**, **keysL** "diri" (drag along). Alternatives: "xëcc" (pull), "raxas".
19. **help.photo[5]** "gémmiñ" (mouth) for bill. Alternative: "sëq". Also "kanaara" (loan of canard) for "a sleeping duck".
20. **help.home[1]** "butoŋ" (button) and "waññukaay bu ñuy bësal" (a counter you press) for "compteur mécanique".
21. **fConditions** "Nekkin" for the count conditions. "Kood" is used instead of the Ministry's *sàrt* (code), because rangers say "code".
22. **lTut** "Misaal ngir jàng (2 simili)". "Guided" became "to learn". Alternatives: "minit" if *simili* is not what they say; "Misaal bu ñuy jiite".
23. **replayIntro** "Gisaat ndoorte li". Alternative: "Xoolaat njëlbéen gi".
24. **tutEnd** "Ndokkale" (congratulations). Alternative: "Bravo", which is often said.
25. **photoCredit** "gis ci kaw ak dron". "dron" is a loan.
26. **hello** "Nanga def, {n}". Alternative: "Asalaa maalekum, {n}".
27. Help answers: the Wolof labels in « » must match the buttons. "Soppi", "Teg tomb ci nataal", "Waññ ak loxo", "Samay waññ", "Xeet wu wóorul", "Beneen xeet ci nataal bii", "Neenal", "Xobu IWC (Excel)" and "xayma" all match today. **If a reviewer changes a button word, change it in help too.**

## 4. For the reviewer

A quick way to check: read each screen aloud to a ranger who reads Wolof, and ask them to point at what they would press. Fix the words in the list above first. Every placeholder in braces and every `<kbd>` tag must stay exactly as it is.

## Keys added after this draft (French shown until translated)

`storeP` and `storePruned` (inbox storage on the Send screen) were added after the Wolof draft; the app falls back to French for them. `tipLang` and `lTut` changed wording in French and English after the draft; the Wolof values are still right in meaning.

## Multi-species marking (December 2026, draft)

New or changed keys, not yet checked by a native speaker. French is the source. `{list}` and `{where}` are kept. No middle dots.

| Key | Wolof draft | Note |
|---|---|---|
| `addSp` | `+ xeet` | *xeet* = species |
| `spBar` | `Xeet yi ci nataal bii` | |
| `spMax` | `Fukki xeet rekk ci benn nataal.` | *fukk* = ten |
| `tooMany` | `Nataal bii am na lu ëpp 50 000 tomb. Xàjjale ko ci ay nataal.` | *xàjjale* = split, unsourced |
| `s1P`, `s5P`, `promise`, `s7P`, `nothing` | see wo.json | changed for several species on one photo |
| help photo, mixed species and missed tap | see wo.json | the old "save, then another species" path is gone |

## Team version strings (December 2026)

The new team strings in `src/team.js` (sign-in, passcodes, team views, double counts, sectors) have no Wolof drafts yet and fall back to French. They need a native speaker before Wolof is offered for the team screens.

## To translate (Dec 2026)

"Compter à la main" became "Reporter le carnet" (type a number from the field notebook for a flock with no usable photo). The Wolof keys tTally, tTallyD, srcTally, help.tally were removed (they fall back to French), and the two help answers that pointed at the old +1 counter are in French for now, until a native speaker writes them.

## To translate (species suggestions, Dec 2026)

New keys fall back to French until a native speaker writes them: s2FarH, s2FarP, s2FarBtn, s2FarDraw, s2FarDone, spSort, spNeed, spNone, spSugH, spSugP, spAccept, spHide, spDone, spOne. The Wolof s5P still describes the old tap rule (a tap on another species' dot now renames it); it needs updating too.

## To translate (guided examples and role tours, Jan 2027)

Draft Wolof for the second guided example and the chooser is in `wo.json` (tutPickH, tutPickP, tut1H, tut1D, tut2H, tut2D, tutDone, tutAgain, tut2IntroH, tut2IntroP, tut2IntroGo, tut2DotH, tut2DotP, tut2NameH, tut2NameP, tut2NameNeed, tut2SortH, tut2SortP, tut2End, tut2EndP, tut2Credit, legWrong, tut2TabSp, tut2TabN, tut2TabFound, tut2TabWrong). Species names and the EverWatch credit stay in French. Doubtful: *kaare* for the size box, *wërngal yu dog* for dashed rings. Role-tour chrome (tourOfferH, tourOfferP, tourStart, tourLater, tourNext, tourSkip, tourHelp) has a Wolof draft in `wo.json`. The step titles and sentences still live in `src/team.js` with the other team words and fall back to French. Doubtful: *wone* for the tour, *jéggi* for skip.

## To translate (photo screen, series and guide, Jan 2027)

New ranger strings fall back to French until a native speaker writes them: tGuide, tGuideD, guideIntro, guide (all sections), help.guide, lwH, lwBoat, lwDrone, lwRange, lwAnd, lwNote, serNext, serSaved, serThis, serFound, serAgree, serDisagree, serCompass, serNone, tipPeek, tipView, dispH, dispImg, dispMark, dispSize, dispZoom, dispSharp, dispSharpD, dispGrid, dispGridD, dispZ100, enh_* and enhNote_*, enhOnly, enhNone, mark_dot, mark_cross, mark_ring, resFull, resWork, cellTxt, cellDone, cellUndo, cellNext, cellAll, ctxGsd, ctxGsdHigh, ctxLongShadow, ctxDzoom, ctxSlow, estRange, reopenGone, reopened. The photo-taking guide is the most important to translate, since eco guards read it in the field.

## To translate (map, lines of sight, second views, navigation, January 2027)

These strings fall back to French in Wolof until a native speaker drafts them. Keep place names (Grand Lac, Marigot de
Khar), compass words used on the boats, and IWC terms in French, as for species names.

- Navigation: `navHome`, `navMap`, `navList`, `navSend`, `homeToday`, `homeQueue`.
- Where the birds are: `whH`, `wh_water`, `wh_trees`, `wh_colony`, `wh_flight`, `whTip_trees`, `whTip_colony`, `whTip_flight`.
- Second view: `view2`, `view2D`, `view2Cmp`, `view2Hidden`; roost arrivals: `roostL`, `roostD`.
- Map and lines (src/sectors.js): `mapT`, `postH`, `postNone`, `postTry`, `postPath`, `postFix`, `sideBoth`, `sideL`, `sideR`,
  `whereAmI`, `gpsIn`, `gpsOut`, `howH`, `how` (five steps), `linesH`, `addLine`, `addPost`, `lineSide`, `lineReach`,
  `chkOv`, `chkCov`, `chkGap`, `chkOut`, `geoOff`, `geoInto`, `geoSame`, `geoDiff`, and the help entries under `map`.
- Transition panel (team.js): `phH`, `phD`, `phStep1` to `phStep3`.
- Guide: the four new sections (lines of sight, birds in trees, shadows, the gradual move) and the rewritten
  "Tourner autour du groupe ?".

- Automatic count (January 2027): auH, auP, auOnly, auRev, auRevH, auRevP, auEst, auEstD, auNone, auNeed, auAdded, rvAuto
## To translate (guided chain after the example, January 2027)

These strings fall back to French in Wolof until a native speaker drafts them. Keep IWC, Wetlands International, DPN and species names in French.

- Chooser: `tutPickP`, `tut2D`, `tutRec`, `tutNext`.
- After the example: `chainRecH`, `chainRecP`, `chainSite`, `chainTime`, `chainPlace`, `chainDir`, `chainPhoto`, `chainSendH`, `chainSendP`, `chainSendWait`, `chainCapH`, `chainCapP`, `chainPhotoH`, `chainPhotoP`, `chainMapH`, `chainMapP`, `chainFlagH`, `chainFlagP`, `chainJudgeH`, `chainJudgeP`, `chainColH`, `chainColP`, `chainDblH`, `chainDblP`, `chainPhH`, `chainPhP`, `chainXlsH`, `chainXlsP`, `chainEndH`, `chainEndP`, `chainEnd1` to `chainEnd5`, `chainHome`.

## To translate (activity feed and sheet hand-off, January 2027)

These strings fall back to French in Wolof until a native speaker drafts them. Keep IWC, Wetlands International, DPN and iwc.wetlands.org in French.

- Feed: `fdH`, `fdEmpty`, `fdOpen`, `fdWait`, `fdWait1`, `fdPhoto`, `fdPhotos`, `fdHand`, `fdRevOk`, `fdRevBack`, `fdRevNo`, `fdRevOther`, `fdLine`, `fdAssign`, `fdAssignOff`, `fdAccNew`, `fdAccReset`, `fdAccNewOther`, `fdAccResetOther`, `fdSector`, `fdSub`, `fdChanged`, `fdFix`, `fdMineToday`, `fdMineMonth`, `fdStWait`, `fdStOk`, `fdStBack`, `fdStNo`, `fdAlert`, `fdAlertD`, `fdAlertOn`, `fdAlertOff`.
- Hand-off: `sbH`, `sbD`, `sbJan`, `sbMonth`, `sbPeriod`, `sbGo`, `sbWait`, `sbBack`, `sbDbl`, `sbEmpty`, `sbNoline`, `sbNoeye`, `sbFix`, `sbOver`, `sbNote`, `sbNeedNote`, `sbSrc`, `sbCarnet`, `sbDots`, `sbAccept`, `sbSend`, `sbAfterH`, `sbAfterP`, `sbAfterM`, `sbDone`, `sbList`, `sbNone`, `sbSent`, `sbAfter`, `sbSrcTag`.
- ctxNoMeta (photo with no EXIF, e.g. sent through WhatsApp)

## To translate (usage analytics, January 2027)

These strings fall back to French in Wolof until a native speaker drafts them. `usageNote` already has a draft in `wo.json`. Keep IWC and account codes as they are.

- Ranger: `usageNote` (draft in wo.json: usage of the tool, never photo content or typed text, sent with the work for signed-in accounts).

## To translate (map editor, January 2027)

Drafts for the new map-editor strings are in `wo.json` and still need a native speaker. Keep GPX, KML, GeoJSON, parc, secteur, colonel and serveur as they are.

- Drawing: `drawBanner`, `drawCancel`, `drawPop`, `drawPrecise`, `drawPlace`, `drawPreciseHint`, `delPt`, `editUndo`, `editRedo`, `lineGone`, `addMe`.
- Location: `gpsDenied`, `gpsNoDev`, `gpsBadAcc`, `gpsFarPark`.
- Draft and conflict: `draftUnsent`, `draftSend`, `confH`, `confMine`, `confTheirs`.
- Coordinates and files: `pasteH`, `pasteGo`, `importH`, `importGo`, `importKeep`, `exportGj`, `exportKml`.
- Split and checks: `splitH`, `splitGo`, `splitKeep`, `splitNeedCap`, `needPts`, `warnPark`, `warnCross`, `fixHull`, `chkEmpty`, `chkMoved`, `versH`, `versRestore`, `satOffline`.
- Map help questions on drawing from the office, correcting a drawing, paste or import, and sharing the sector's water.
- Admin tab and screen: `tabUsage`, `usStuck`, `usPeople`, `usFunnel`, `usErrors`, `usHelp`, `usVersions`, `usDaily`, `usActiveToday`, `usActiveRange`, `usSaved`, `usAbandoned`, `usErrN`, `usOld`, `usEmpty`, `usEmptyPeople`, `usEmptyFind`, `usEmptyErr`, `usEmptyHelp`, `usTap`, `usBack`, `usLast`, `usDays`, `usTime`, `usStart`, `usLeft`, `usMed`, `usMed100`, `usUndo`, `usLoupe`, `usAuto`, `usConfirm`, `usHelpN`, `usFail`, `usVer`, `usTut`, `usTutYes`, `usTutNo`, `usReturned`, `usReach`, `usLeftN`, `usMedStep`, `usFindLeft`, `usFindHelp`, `usFindErr`, `usFindTut`, `usFindBack`, `usFindOld`, `usStep_*`, `usKind_*`, `usSec`, `usMin`.
- auSam, auSamD, auSamDone (stratified sample of the automatic count's rings)
