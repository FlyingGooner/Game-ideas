# Game ideas – spec

## Idé
En app med flera egna spel, där huvudmenyn är navet – som en egen demoskiva: ett kort intro, en titelskärm och en meny där man bläddrar mellan spelen, ser en demo i en ruta och startar. Alla spel ska ha samma design (användaren 2026-12-25). Fack 1 Kungsdrag (schack) och fack 2 Matchboll (tennis); övriga fack är tomma.

## Intro och titel
- Introt (ca 2,4 s, `drawIntro` i `render.js`): punkter flyger ihop till en ikosaeder i trådmodell, kanterna tänds, det blixtrar. Sedan titelskärmen med loggan GAME IDEAS och "Tryck för att starta" som blinkar.
- Tryck var som helst (eller Enter) hoppar över och startar menyn med ett startackord (ljud kräver en tryckning, därför spelas det först då). Intro kan stängas av (`intro`).

## Huvudmenyn
- Bakgrund: stjärnfält, golvrutnät som rör sig och en ikosaeder som snurrar i det valda fackets färg (`drawBg`). Varje fack har en egen färg (`--accent`).
- Rutan (4:3, ram i fackets färg): spelets demo (`preview`) med en blinkande DEMO-etikett, eller brus och "Kommer snart" för ett tomt fack.
- Under: genre, namn och kort text; sex fack (01–06) i en rad; ▶ Spela. Byt med ‹ ›, svep i rutan, piltangenter eller tryck på ett fack; tryck på valt fack igen = spela. Tomt fack: rutan skakar, nej-ljud.
- Valt fack sparas (`sel`).

## Stil (gemensam för alla spel)
- Egen retro-3D-stil i nivå med konsolerna kring 1996–2000: lågpolygon, trådmodeller och plana ytor med glöd, 30 bilder/s. Scanlines och retropixlar togs bort 0.4.0 (användaren). Ett spel får ha egen stil när idén kräver det (Kungsdrag: 2D i trä och mässing, användarens val). Inget kopieras från riktiga konsoler eller spel (namn, logotyper, ljud, grafik, menyer).
- Allt ritas i koden (Canvas 2D nu; WebGL utan bibliotek när ett spel behöver fyllda 3D-ytor), ljud med Web Audio.

## Ett spel
En ES-modul i `games/` som läggs till i `GAMES` (`games/index.js`), `ASSETS` i `sw.js` och här:
- `id`, `name`, `genre`, `blurb`, `color` (fackets färg)
- `preview(ctx, w, h, t)` – demon i menyns ruta (gärna spelet självt med en autopilot)
- `data` – nyckeln i `gi.data` som spelet sparar i (t.ex. `chess`)
- `start(api)` → `{ draw(), sync(), resize(), hide(), stop() }`. `api`: `root` (spelets yta `#game`), `data()`/`save()`, `sound(namn)`, `unlock()`, `panel(lager | null)`, `panelKind()`, `exit()`.
- Spelet som pågår är ett lager (`S.game`), och spelets egna rutor ett lager ovanpå (`S.gp`), båda i `nav.js`. Bakåt stänger rutan, sedan spelet (till menyn).
- Var ett spel öppet när appen stängdes (`cur` i `gi.data`) öppnas det direkt vid nästa start, utan intro.
- Partier och resultat i `gi.data` (`validate()` och `docs/DATA.md`); kortet Data har krypterad backup (U5).

## Kungsdrag (fack 1, 0.4.0)
- Schack i 2D, mörkt med trä och mässing: bräde i valnöt och lönn med mässingslist, egna pjäser i buxbom och ebenholts (ritade i kod, `art.js`), ljud av trä mot trä.
- Mot datorn (8 nivåer: Nybörjare, Lätt, Medel, Klubbspelare, Stark, Expert, Mästare, Max) eller två spelare på samma telefon (brädet kan vändas efter varje drag).
- Schackklocka: ingen, 3+2, 5+0, 10+0, 15+10, 30+0. Klockan pausas när appen döljs och när partiet öppnas igen. Tiden ute = förlust, eller remi om motståndaren inte kan göra matt.
- Tryck–tryck eller dra, möjliga drag som prickar, senaste draget och schack markerade, förvandling med val, Ångra och Tips (bara utan klocka), Vänd, dragen i en rad (tryck för att se en tidigare ställning), Ge upp, Remi (två spelare).
- Analys efter partiet: kurva över ställningens värde och misstag (värdet föll ≥ 120 centibönder) och grova misstag (≥ 300).
- Motorn (`chess.js`, egen): 0x88, Zobrist, PVS med transpositionstabell, nollmove, LMR, killers, historik, kviescens; utvärdering med material och fältvärden (avsmalnande mot slutspel), bondestruktur, torn på öppen linje, löparpar, rörlighet, kungsskydd. Låga nivåer väljer med slump bland bra drag. Körs i en Worker (`worker.js`, via Trusted Types-policy); i HTML-filen (file:) i huvudtråden med kortare tid. Testas med perft (`tools/tests/chess.node.mjs`).

## Matchboll (fack 2, 0.5.0)
- Arkadtennis i en egen arena sedd snett bakifrån (kameran högre i stående format), Canvas 2D med egen perspektivprojektion. Grafiken (0.5.1): arenan ritas en gång per storlek i en egen canvas (natthimmel, läktare i trappsteg, strålkastare, skyltar med appens egna namn, sarger, banans struktur, slitet gräs, sopat grus, nätets skugga, ljus i mitten); publiken ritas varje bild och jublar efter poäng (med kamerablixtar). Domarstol, nät med maskor och mittband. Spelarna är lådor med platt skuggning (ljus snett bakifrån), knän och skor, lutar när de springer, något större än verkligheten; nyckelbilder för forehand, tvåhandsfattad backhand, volley och serve (uppkast), svepets båge efter träffen, jubel och hängande huvud när matchen är slut. Bollen med skugga, glöd när den är snabb, svans i skruvens färg (gul överskruv, blå slice, vit lobb, lila stoppboll, röd kraftslag). Effekter: blixt vid träff, eld, skak och zoom vid kraftslag och MAX-serve, ringar, gräs och damm vid studs, bollmärken på grus. Texter på ett snett band som glider in, poängtavla, servefart, kraftmätare i tio delar. Eget namn, egen grafik och egna ljud – inget från andra tennisspel.
- Underlag: hårdbana (blå), grus (långsam, hög studs, dammoln) och gräs (snabb, låg studs, ränder). Mot datorn i tre nivåer (Lätt, Medel, Svår: fart, reaktionstid, precision, vinklar, misstag). Längd: 2, 4 eller 6 game, minst två games marginal, tiebreak till 7 vid lika.
- Styrning: spelaren springer själv till bollen. Du väljer slaget med ett svep var som helst: uppåt = grundslag med överskruv (snett = riktning, snabbt och långt = hårdare och djupare, men mer risk), uppåt i en båge = lobb, nedåt = slice, kort nedåt = stoppboll, tryck = säkert slag. Svepet gäller när bollen är framme; bäst tajming 0,2–0,8 s innan (`timing()`), sent svep ger ett sent slag åt fel håll. Serve: tryck kastar upp bollen, svep uppåt när den är högst upp (MAX), snett svep väljer hörn. Perfekta slag fyller kraftmätaren; full mätare gör nästa svep uppåt till ett kraftslag. Tangentbord: pilar, Q, E, mellanslag.
- Regler: ute, nät, fel, dubbelfel, ess, två studsar. Texter på banan (UTE!, ESS!, LIKA, FÖRDEL, MATCHBOLL …), poängtavla överst, servefart, studspunkt som hjälp (kan stängas av).
- Fysik (`physics.js`): fasta tidssteg 1/120 s, inget luftmotstånd, skruven ändrar tyngdkraften i luften och studsen; slagen räknas fram exakt mot en punkt (`solve()`) med marginal över nätet, så att förutsägelsen (`predict()`) stämmer. Matchen (`engine.js`) är fri från DOM; `art.js` ritar, `index.js` är skärmen. Demon i menyn: datorn mot sig själv, underlaget byts varje match.
- Ställningen sparas efter varje poäng; matchen fortsätter med en paus när spelet öppnas igen. Resultat per nivå.

- Svepen (0.5.2): svepet läses medan fingret rör sig (spår, slagnamn, kraftmätare, båge till ett ungefärligt målområde som växer med kraft och vinkel). Kraften ur toppfarten de sista 140 ms (`vmax`), rakt fram inom ±5°. Ett svep som pågår används när bollen kommer (`holding`). Tajmingring runt spelaren, betyg PERFEKT/BRA/TIDIGT/SENT, servemätare, träffstopp och vibration (`opt.vib`). Runt banan: bollkallar, linjedomare, bänkar, fotografer.
- Skruv och arena (0.5.3): svepets båge med tecken (`side`) ger sidoskruv (`ax`, högst `CURVE` m/s² fram till studsen); `solve()` räknar med den så att bollen landar där den siktar, och siktbågen böjer sig lika. Lobb först vid stor båge (> 0,22). Arenan: slutna väggar med egna skyltar, läktare på tre sidor, högre kamera, gräset randigt även utanför linjerna.
- Turnering och 60 bilder/s (0.5.4): `RIVALS` (ELSA, BO, KIM, MALTE) i `engine.js` med nivå, underlag, utseende och spelstil (`STYLES`: fart, räckvidd, serve, slagfart, misstag, chans att gå mot nätet, hur långt bak). `gi.data.tennis.tour` = omgång, bästa och vunna turneringar; `match.rival`. Matchboll ritar i 60 bilder/s (användaren 2026-12-29), resten av appen 30. Publiken i vila ritas i den förritade arenan; bara jublet ritas varje bild. Texter på banan krymps eller radbryts så att de får plats.
- Riktig 3D (0.5.6, användaren: "allt ska vara 3d och hög kvalite"): `games/tennis/gl3d.js` ritar arenan, publiken (jublar i skuggaren), nätet, domarstolen, folket runt banan, spelarna och bollen med WebGL2, utan bibliotek: mjukt skuggade former (ellipsoider, cylindrar, torus för racketen), skuggkarta 2048² med mjuka kanter, huvudljus + himmel/mark + motljus + kantljus, filmisk tonkurva, kantutjämning, texturer ritade i kod (marken, skyltarna, nätet). Kameran är samma som `camera()` i `art.js`, så 2D-lagret ovanpå (texter, tavla, svep, sikte, ringar, bollens svans) hamnar rätt. Saknas WebGL2 eller tappas sammanhanget ritar `art.js` i 2D som förut. Menyns demo ritas också i 3D.
- Svårare motståndare (0.5.5): datorn gör färre egna fel (`miss`, `press`, siktar 0,5 m innanför linjen), springer och reagerar snabbare och slår hårdare (`pace`) men färre omöjliga vinklar; dina hårda, vassa och skruvade slag har större risk, och din spelare springer lite fortare (5,8 m/s). Simulerat (12 matcher, 2 game): en jämn spelare vinner 12/12 mot ELSA, 11/12 mot BO, 5/12 mot KIM och 2/12 mot MALTE; en slarvig 7/12 mot ELSA och sedan inget.

## Skruvskott (borttaget)
- Frisparksspelet Skruvskott låg i fack 3 i 0.6.0 och togs bort i 0.6.1 (användaren valde "Skrota hela spelet", 2026-12-30, och har en ny idé). Koden finns kvar i git-historiken (commit 16c24bc). Fack 3 är tomt igen.

## Ytterfot (fack 3, 0.7.0)
Plan för bättre fysik och grafik (2026-12-30, inte byggd): `docs/YTTERFOT-PLAN.md`.
Användaren 2026-12-30: "Gör ett fotbolls spel baserat på tennis spelet istället, exakt samma fysik etc. 11 vs 11. Man passar runt bollen i laget och skjuter när det passar." "spelarna rör sig när man inte har bollen, det blir nästan turn baserat fast live, precis som i tennis spelet". "målet blir som när man skjuter i tennisen bara att siktet typ går upp mot målet". "Precis som i tennis spelet ska man kunna göra sitt svep innan man får bollen, vilket ger motståndaren mindre tid att ta den."
- 11 mot 11 (4-4-2), du anfaller uppåt. Bollens fysik som Matchboll (gravitation, studs, rullfriktion, skruv som kompenseras så att luftbollen landar där du siktar); `games/fotboll/physics.js`.
- Bollhållaren dribblar själv. Svep = passning (till lagkamraten närmast svepets riktning, kort = marken, långt = luften, böjt = skruv) eller skott (svep mot målet: längd = höjd, fart = kraft och spridning). Siktet: prickar längs banan och ring där bollen tar.
- Direktspel: svep medan passningen är på väg; mottagaren spelar bollen när den kommer (`queued` i engine.js).
- Försvar: laget håller formen efter bollen, en eller två pressar. Svep = glidtackling, under datorns passning = spurt in i passningen (BRYT!).
- 0.7.1: tryck på lagkamrat = passning, tryck i försvar = byt spelare (`userTap`), tiden går i 55 % medan du sveper, mål i slow motion med inzoomning och firande, pilar för lagkamrater utanför bild, kameran stannar före målet så att läktaren inte fyller skärmen, bättre målvakter.
- 0.7.2: djupledslöpningar bakom backlinjen för båda lagen (`planRun`, pil för din löpare), publiken suckar och NÄRA! vid skott strax utanför.
- 0.7.3: publikens sorl (starkare nära målet), tipset om skott visas först nära målet.
- 0.7.4 (användaren: "Man ska också kunna göra nästa skott innan man får bollen som i tennis spelet"): svepet sparas också vid lös boll, retur och datorns passning (din spelare spurtar in och spelar bollen direkt när han når den). Grafik: egen shader (gräs som skiftar med blickvinkeln, fint gräsbrus, dis, glans från fyra strålkastare), tröjor med krage, sidoränder och ryggnummer (textur `kitAtlas`), domare, läktare i lagfärg med halsdukar och ljusremsor, sken runt strålkastarna, vinjett, glödande skottspår, mindre minikarta, kortare slow motion och kameran visar först nätet, sedan målskytten.
- 0.7.5: tydligare nät, olika frisyrer och skofärger, texter som inte hamnar över skyltarna.
- 0.7.6 (spelkänsla): håll och dra = styrspak för dribblingen och försvararen (`userSteer`), snärt på slutet passar eller skjuter; träffstopp vid hårda skott och vunna tacklingar, egna ljud för passning och mottagning, vibrationsmönster, kraftmätare under slagnamnet, kameran ligger före bollen och vidgas vid snabba bollar.
- 0.7.7: repris i slow motion efter varje mål (tryck hoppar över), datorn tacklar långsammare så att du hinner tänka (Lätt ca 7 s, Medel ca 4 s, Svår ca 2 s med bollen om du inte gör något).
- 0.8.0 (användaren: "Jag tror att det blir bättre att göra om spelet till en free kick spel där man även kan passa och skjuta, så finns det försvarare"): Ytterfot är nu ett frisparksspel, `games/fotboll/frispark.js` (`FreeKick` bygger på `Match`; 11 mot 11 finns kvar i engine.js men visas inte).
  - En serie med 10 frisparkar (`TRIES`), 18–31 m från mål utanför straffområdet. Ditt lag: skytten, en kort passningsmöjlighet och två i straffområdet. Datorn: målvakt, mur på 9,15 m mot den närmaste stolpen (2–6 spelare efter avstånd och nivå), markerare (1/2/3 efter nivå, den korta passningen bara på Svår) och på Medel/Svår en som täcker ytan framför målet.
  - Muren hoppar vid skott (60/82/95 %); bollen studsar på försvarare den träffar i kroppen (`bodyBlock`), låga bollar tas eller blockeras som förut (`pickup`).
  - Efter frisparken fritt spel i 10 s: dina spelare löper in i straffområdet, markerarna följer sina spelare, en (två på Svår) pressar. Försöket slutar vid mål, räddning (målvakten tar bollen), rensning (en försvarare tar bollen), boll ut eller tiden ute.
  - Poäng (`POINTS`): mål direkt 3, efter passning 2, i krysset +1. Rekord per nivå i `fk` (DATA.md).
  - Kameran står lågt bakom bollen med blicken mot målet när frisparken ska tas och följer bollen högre upp i det fria spelet (`fkCamera` i art.js). Tavlan visar poäng, frispark nr och avstånd; ingen minikarta.
- 0.8.1 (fas 1 i `docs/YTTERFOT-PLAN.md`, användaren: "förbättrar fysiken och grafiken avsevärt"): bollen har luftmotstånd (Cd 0,45 → 0,22 över ungefär 13 m/s), rotation ω med magnuskraft (sidskruv, överskruv som dyker, underskruv som flyter), flytande skott utan rotation (fladdret slumpas när bollen sparkas och syns inte i siktet), studs och rullning med friktion mellan rotation och gräs. `loft`/`shot` använder skjutmetoden (simulera med samma steg, rätta starthastigheten) så siktet är exakt; `groundPass` söker starthastigheten för rullningen. Svepet väljer rotationen: böjt = skruv, hårt = dyk, mjukt eller långt = lyft, rakt och mycket hårt = fladder (visas efter farten i slagnamnet). Muren når 1,85 m + 0,38 m hopp.
- 0.8.2 (fas 2 och 3 i planen; användaren: "Kör fas 2, bygg spelarna i kod", "Även målvakten behöver nu kod"):
  - Kroppar (`body.js`): kapslar mellan lederna i rig.js (underben, lår, bål, huvud, armar); bollen studsar mot den kapsel den går djupast in i (studs 0,35–0,55). Gäller bollar över 0,95 m och alla bollar mot en spelare som hoppar (låga bollar under en hoppande mur går förbi). Mottagaren tar en passning upp till 1,75 m med bröstet eller låret (`trap`).
  - Nätet (`net.js`): ett gitter med drygt 300 punkter (bakstycke, tak, sidor) med fjädrar mot viloplatsen och grannarna; bollen trycker undan punkterna som den har nått längs nätets riktning utåt, nätet bromsar bollen på väg ut men trycker knappt tillbaka och bromsar bollen på marken – bollen stannar i målet. Ritas från simuleringen (`netMesh` i gl3d.js), också i repriserna.
  - Målvakten: läser skottet med ett fel efter nivån (större vid fladderskott och när muren skymmer, `screen`), reaktionstid 0,23/skicklighet s, och dyker så att händerna (rig.js, samma som ritas) når punkten – rotation och höftens plats söks fram (`diveP`). Räddningen avgörs av kontakten: handskarna (fånga om bollen träffar handflatorna och inte går för fort, annars boxa ut eller tippa över ribban eller runt stolpen) eller kroppen. Ingen tärning för om han räddar.
  - Spelarna byggs i kod (väg A i planen) i fas 5.
- 0.8.3 (användaren: "samma fart på bollen som i tennis appen och 60 fps"): spelet går alltid i verklig fart som Matchboll – ingen inbromsning medan du sveper eller efter mål (reprisen är kvar i slow motion). 3D-ytan ligger direkt i spelet under 2D-lagret (`.tn-gl`) i stället för att kopieras dit varje bild (kopieringen fick grafikkretsen att vänta), och ritas i högst 1,6× upplösning; 2D-lagret är skarpt. Menyns demo kopierar som förut.
- 0.8.4 (användaren 2026-12-30):
  - Bara skott ("Jag vill inte kunna passa … bara skjuta på mål"): ditt lag är bara skytten, datorn bara mur och målvakt. Ett skott per frispark (svep mot målet), svep åt sidan och tryck gör ingenting; returen avslutar frisparken, annars nästa efter 3,5 s (INGET MÅL).
  - Snabbare boll ("det ska vara liknande som i tennis spelet"): skott 23–38 m/s (förut 17–32), datorns skott 25–33. Kontakten med kropparna kollas i mellanlägen när bollen går fort, så att hårda skott inte smiter igenom muren.
  - Tavlor i kryssen ("tavlor vid kryssen som går sönder när man träffar"): `TARGET` i frispark.js, 0,75 m, hänger i ribban strax bakom mållinjen. Mål genom en tavla krossar den (skärvor, skakning, ljudet `shatter`): 2 extra poäng (+1 för krysset och 3 för målet). Hela igen vid nästa frispark.
  - Olika vibrationer (`BUZZ` i index.js): mål tre jublande stötar, stolpe en hård duns, ribba två korta, tavlan ett sprakande krasch och sedan målet.
- Nivåer Lätt/Medel/Svår (fart, press, tackling, målvakt, precision). Inkast, hörnor, inspark automatiskt. 60 bilder/s som Matchboll.
- 3D med WebGL2 (`gl3d.js` bygger på Matchbolls), 2D-reserv i `art.js`. Matchen sparas inte, bara val och resultat.

## Data
Se `docs/DATA.md`.
