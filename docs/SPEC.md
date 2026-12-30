# Game ideas – spec

## Idé
En app med flera egna spel, där huvudmenyn är navet – som en egen demoskiva: ett kort intro, en titelskärm och en meny där man bläddrar mellan spelen, ser en demo i en ruta och startar. Alla spel ska ha samma design (användaren 2026-12-25). Fack 1 Kungsdrag (schack), fack 2 Matchboll (tennis) och fack 3 Skruvskott (frisparkar); övriga fack är tomma.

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

## Skruvskott (fack 3, 0.6.0)
- Användaren: "Gör ett freekick spel utifrån tennis spelet. Som funkar på ett liknande sätt fast för frisparkar som en arkad", "På plats tre", "man sveper så går han fram och sparkar så följer det ungefär [svepets] sträckor som i tennis spelet". Eget namn och egen grafik, inget från andra fotbollsspel.
- Kameran bakom bollen mot målet (`camera()` i `art.js`): bollen nederst, målet så stort det får plats i bredden. Under skottet följer kameran bollen en bit.
- Svep uppåt var som helst (`gesture()` i `engine.js`): riktningen på skärmen pekar ut punkten i målet (`aimX()`: strålen från bollen skär linjen mellan stolparna), längre svep = högre, snärten i slutet = fart (61–119 km/h), ett böjt svep = skruv (bollen buktar åt samma håll som svepet och skruvar tillbaka). Skytten tar sats (0,42 s) och sparkar. Skottet räknas fram så att det når punkten (`solve()` i `physics.js`) och får sedan slump: hårdare och mer skruv = större spridning – det är ungefärligt, som i Matchboll. Siktet visar början av banan och ett ungefärligt område i målet medan man sveper (kan stängas av).
- Fysik (`physics.js`): 1/120 s, tyngdkraft, luftmotstånd, skruv (Magnus), vind, studs; stolpar och ribba är cylindrar; nätet är en låda med lutande baksida som buktar ut.
- Muren (3–5 spelare efter avståndet) står 9,15 m bort och täcker den närmaste stolpen; den hoppar när man skjuter (chans per nivå), så ett lågt skott kan gå under. Målvakten läser bollen efter en reaktionstid, med fel som växer med skruv och vind, gissar ibland fel håll, kliver, hoppar eller dyker (räckvidd och fart per nivå) och kan fånga lösa skott. Nivåer: Lätt, Medel, Svår.
- Måltavlor (användaren: "måltavlor i hörnen i målet som ger mer poäng av er träffa så går de sönder"): fyra tavlor i målets hörn, 200 poäng uppe i krysset, 150 nere. En träffad tavla splittras (bitar som flyger in i nätet) och är borta resten av omgången; alla fyra ger +500 och nya tavlor. Vilka som är kvar sparas i omgången (`boards`, bitar 0–3).
- Lägen: Arkad (10 frisparkar som blir längre bort och snedare, vind från nummer 6) och Mål i rad (tills man missar). Poäng: mål 100, krysset +100, måltavla +150/+200, under muren +100, skruv +50, över 100 km/h +50, stolpe/ribba in +50; mål i rad ger ×2 och ×3. Rekord per läge och nivå. Frisparkarnas platser räknas ur ett frö, så omgången kan sparas efter varje skott och fortsätta med en paus.
- 3D (`gl3d.js`, samma WebGL2-grund som Matchboll): plan med klippta ränder och linjer, mål med nät, reklamskyltar som lyser, läktare med publik som jublar vid mål, strålkastare, fotografer, hörnflaggor; spelarna är mjuka former på leder (`rig.js`), bollen har egen dekor och snurrar. Utan WebGL2 ritar `art.js` en enkel 2D-bild. Effekter: gräs vid skottet, gnistor vid stolpträff, konfetti och blixt vid mål, skak. Ljud: skott, stolpe, nät, block, glas som går sönder, slutsignal. 60 bilder/s som Matchboll.

## Data
Se `docs/DATA.md`.
