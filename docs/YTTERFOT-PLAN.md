# Ytterfot: plan för bättre fysik och grafik

Användaren 2026-12-30: "Jag vill att du förbättrar fysiken och grafiken avsevärt. Skriv först en spec för hur man kan göra och vad som krävs."

Läget: fas 1 (bollen) klar i 0.8.1, fas 2 (kontakter och nät) och 3 (målvakten) i 0.8.2. Spelarna byggs i kod (väg A).

Det här var planen innan något var byggt. Den beskriver läget i 0.8.0, vad som begränsar det och vad som krävs för ett tydligt lyft. Ramarna i `CLAUDE.md` gäller:
- inga bibliotek och inget byggsteg;
- inget hämtas från nätet;
- egen grafik ritad i kod, eller modeller som användaren själv lämnar (`.glb`);
- WebGL2 med 2D-reserv;
- 60 bilder/s på en vanlig telefon.

## 1. Läget i 0.8.0

### Fysiken (`physics.js`, 76 rader)
- **Tyngdkraft, inget luftmotstånd.** Bollen tappar ingen fart i luften, så hårda skott går lika fort hela vägen och banan blir en ren parabel. Riktiga skott bromsas med ungefär 20–30 % på 25 m och dyker.
- **Skruven är en konstant sidokraft till första studsen.** Den beror inte på farten och ändrar inte riktning med bollens rörelse. Det finns ingen överskruv eller underskruv (dyk, flytande boll) och ingen "knuckleball".
- **Studs och rullning.** Studsen är en enkel faktor (0,55 upp, 0,82 framåt), och rullningen bromsas jämnt. Bollens rotation påverkar inte studsen.
- **Bollen mot kroppar.** Spelare är punkter med en radie: `pickup` tar bollen under 0,95 m och `bodyBlock` (muren) studsar den. Det finns ingen huvudnick, bröstmottagning eller hand.
- **Målvakten.** Han väljer en dykpunkt i förväg (`planSave`), och om han räddar avgörs av en tärning. Bollen studsar inte mot hans händer.
- **Spelarna.** De rör sig mot ett mål med enkel utjämning, utan riktig acceleration, svängradie eller tröghet. Benen glider ofta på marken.
- **Nätet.** Det bucklas ut med en formel från träffpunkten; det är ingen simulering.
- **Fördelen att behålla.** Allt är förutsägbart: siktet visar exakt den bana bollen sedan tar (`loft`/`shot` räknar fram starthastigheten med en formel).

### Grafiken (`gl3d.js` 353 rader, byggd på Matchbolls 502)
- **Belysning:** en ljuskälla, enkel diffus belysning med glans, en skuggkarta på 2048 px och dimma.
- **Spelarna:** byggda av ellipsoider och cylindrar (`segment`), med tröjor från en tröjatlas. Det finns ingen hud som böjer sig i lederna, inga händer och inga ansikten, och siluetten blir "dockig".
- **Rörelserna:** ställningarna räknas fram med sinusvågor (`poses()` i engine.js och `rig.js`). Det finns inga riktiga löpcykler och ingen ansats eller stödfot vid skott.
- **Gräset:** en platt textur med klippmönster och glans. Det finns inga strån och ingen djupkänsla nära kameran.
- **Läktaren:** publiken består av små figurer i fasta rader. De rör sig bara som en helhet vid mål.
- **Efterbehandling:** ingen. Det finns ingen tonmappning, inget ljussken (bloom) och ingen rörelseoskärpa, och kantutjämningen kommer bara från webbläsarens `antialias`.

## 2. Mål

1. **Fysik:**
   - Bollen ska bete sig som en riktig fotboll: luftmotstånd, skruv som beror på farten, dyk, flytande skott, och studs som påverkas av rotationen.
   - Siktet ska fortfarande visa exakt var bollen tar.
2. **Kroppar:**
   - Spelare och målvakt får kroppar som bollen kan träffa: ben, bål, huvud och händer.
   - Målvakten räddar med händerna på riktigt, med returer som följer av träffen.
3. **Rörelse:** spelarna accelererar, svänger och sätter fötterna i marken. Vid skottet tar de ansats och sätter ned stödfoten.
4. **Grafik:**
   - Mjuka, sammanhängande figurer med leder som böjer sig.
   - Gräs med djup nära kameran, mjukare skuggor, efterbehandling (tonmappning, ljussken från strålkastarna), ett nät som rör sig som tyg och en levande publik.
5. **Prestanda:**
   - 60 bilder/s på en mellanklasstelefon, med kvalitetsnivåer som väljs automatiskt.
   - 2D-reserven finns kvar.

## 3. Fysik: hur

### 3.1 Bollen i luften
- **Krafter per tidssteg (1/120 s, fast steg som nu):**
  - **Tyngdkraft.**
  - **Luftmotstånd:** `F = ½·ρ·Cd·A·v²` mot rörelsen (ρ 1,2, A = π·0,11², m 0,43 kg).
    - Cd sjunker från ungefär 0,45 till 0,2 över en kritisk fart (ungefär 12–15 m/s, "drag crisis").
    - Det ger att hårda skott håller farten bättre än halvhårda, och att ett skott kan "fladdra" när farten passerar gränsen.
  - **Magnuskraft:** `F = ½·ρ·Cl·A·v²·(ω̂ × v̂)`, där Cl beror på spinnkvoten `R·|ω|/v` (ungefär 0,0–0,3).
    - Bollen får en rotationsvektor ω (sidoskruv, överskruv, underskruv) i stället för dagens `ax/az`.
    - Rotationen avtar långsamt, ungefär 1–2 % per sekund.
  - **Flytande boll:** med nästan ingen rotation och hög fart läggs en liten slumpmässig sidokraft till som byter riktning några gånger per sekund.
    - Kraften kommer från en fast seed per skott, så att siktet och bollen fortfarande stämmer.
- **Siktet ska fortfarande stämma.**
  - Med luftmotstånd finns ingen sluten formel. Starthastigheten tas i stället fram genom att simulera banan och rätta (skjutmetoden).
  - Gissningen kommer från dagens formel, och sedan görs 3–6 varv Newton- eller sekanträttning på (x, y) vid mållinjen.
  - Varje varv är en simulering på ungefär 1–2 s, alltså 120–240 steg. Totalt några tusen steg, under 1 ms.
  - Siktet visar sedan `predict()` med samma steg, alltså exakt samma bana.
- **Svepet styr rotationen.**
  - Ett böjt svep ger sidoskruv, som nu.
  - Svepets slut ger över- eller underskruv: ett svep som "lyfter" på slutet blir underskruv, och ett som "trycker ned" blir överskruv (dyker).
  - Ett rakt och snabbt svep utan böj blir ett flytande skott.

### 3.2 Bollen mot marken
- **Studsen med friktion och rotation:**
  - Kontaktpunktens fart (v + ω × r) bromsas av friktion. Överskruv ger en studs som tar fart framåt, underskruv en som stannar upp.
  - Rotationen ändras efter studsen.
- **Rullning med glidning först.**
  - Bollen glider tills rotationen stämmer med farten och övergår sedan till ren rullning med lägre motstånd.
  - Det ger realistiska markpassningar. Formeln i `groundPass` får lösas på samma sätt som skotten.
- **Underlaget:** gräset kan få en "fukt"-parameter (studs och fart) för variation mellan frisparkarna.

### 3.3 Kroppar och kontakter
- **Spelarnas kroppar som kapslar** i världen, räknade varje steg från ledpositionerna i `rig.js`:
  - underben och lår (2 + 2), bål, huvud, överarm och underarm;
  - händer för målvakten.
- **Kontakt boll–kapsel:**
  - Normal och studs (ungefär 0,4–0,6 mot kropp, 0,3 mot målvaktshandske) plus friktion som ändrar rotationen.
  - Det ersätter `bodyBlock` och delvis `pickup`. Mottagning blir att bromsa bollen mot foten eller bröstet när spelaren "vill ha" den.
- **Muren:** bollen kan träffa ben, bål eller huvud, och ett hopp gör att den kan gå under muren.
- **Målvakten:**
  - Dyket blir en riktig rörelse: fart ut från stödbenet, en tyngdpunkt som flyger, och händer som kapslar i änden av armarna.
  - Han siktar händerna mot den förutsagda bollen.
  - Om han räddar eller tar bollen avgörs av om händerna når fram och av bollens fart och vinkel mot handflatan: ta, boxa eller tippa.
  - Nivån styr reaktionstid, startfart och precision i stället för en tärning.
- **Stolpar och ribba:** de blir cylindrar med rätt kontaktnormal och lite friktion (bollen kan gå in via stolpen).
- **Nätet** blir ett gitter med fjädrar, ungefär 24 × 10 punkter:
  - bollen trycker nätet och nätet bromsar bollen;
  - det svänger tillbaka efteråt;
  - det räknas bara när bollen är nära eller nätet rör sig.

### 3.4 Spelarnas rörelse
- **Rörelse som en kropp med massa:** begränsad acceleration och inbromsning, svängradie som beror på farten, och vändning med inbromsning först. Det gör dribbling och försvar mer läsbart.
- **Stegplanering:** fötterna sätts ned på punkter som räknas fram av farten, så att de inte glider, och benen ställs in med IK (två leder: höft, knä, fot).
- **Skottet:**
  - en ansats med 2–4 steg mot bollen;
  - stödfoten bredvid bollen;
  - ett sparkben vars fotfart vid träffen ger bollens fart.
  - Svepet startar ansatsen, och bollen lämnar foten när den träffas, ungefär 0,25–0,4 s senare.
  - Det kräver att direktspelet och siktet räknar med fördröjningen, som Matchbolls slagtajming.
- **Mottagning och nick:** första touchen beror på bollens fart och höjd: fot, lår, bröst eller huvud, med en egen kort rörelse.

### 3.5 Tester
- **Node-tester** (`tools/tests/fotboll.node.mjs`):
  - luftmotstånd mot kända värden: en boll i 30 m/s tappar ungefär 25 % på 25 m;
  - skruvens avvikelse;
  - att skjutmetoden träffar målpunkten inom 2 cm;
  - studs med överskruv och underskruv;
  - kontakt med kapslar;
  - att nätet stannar;
  - att målvaktens räddningsgrad per nivå ligger inom spannet;
  - balanssimuleringen som nu.
- **Fast tidssteg och seedad slump**, så att samma svep alltid ger samma bana. Det krävs för både siktet och testerna.

## 4. Grafik: hur

### 4.1 Spelarna
Två vägar, och de går att kombinera:
- **A. Egna procedurmodeller med "skinning"** (ingen extern fil):
  - Kroppen byggs som ett sammanhängande nät av ringar längs skelettet, ungefär 1 500–3 000 trianglar per spelare: bål, höfter, ben, armar, hals, huvud, händer och skor.
  - Hörnen följer 1–2 leder var (`skinning` i vertex-shadern, upp till ungefär 20 leder skickade som uniform).
  - Formen kommer från profiler (bröst, axlar, vader), och kläderna är en del av samma nät: tröjan med ärmar, shorts och strumpor med UV för tröjatlasen.
  - Det kräver en liten nätbyggare och en ny shader, men inga beroenden.
- **B. Användarens egna modeller** (`.glb`, tillåtet enligt `CLAUDE.md` från 2026-12-25):
  - GLB-inläsaren och verktyget finns i git-historiken (commit 1483202) och tas tillbaka.
  - Kräver att användaren lämnar en riggad människomodell (helst med löpning och skott), högst 12 MB, utan Draco/KTX2.
  - Ger den största skillnaden men beror på modellen.
- **Detaljer i båda fallen:**
  - enkelt ansikte (ögon, ögonbryn och hår som egen form);
  - nummer och namn på ryggen;
  - smuts på knän och strumpor;
  - lätt subsurface-ton på huden (wrap-belysning).
- **Detaljnivå:** spelare långt bort ritas med ett grövre nät.

### 4.2 Animering
- **Löpcykel** med kontakt, stöd och avtryck, blandad efter fart: gång, jogg, sprint.
  - Den drivs av stegplaneringen (3.4) så att fötterna sitter fast.
- **Egna rörelser:** ansats och skott (insida, vrist, chip), vänd, mottagning, nick, mur (hopp, skyddande händer), målvaktsdyk med landning, och jubel (knäglid, armarna upp).
- **Övergångar:** mjuka blandningar på 0,1–0,2 s mellan ställningarna, och lite överbalans i bålen vid svängar.

### 4.3 Belysning och skuggor
- **Fysikbaserad belysning i en lätt variant** (GGX-glans, Fresnel, råhet per material: gräs, tyg, hud, plast, metall), plus ett enkelt himmelsljus (halvklotsljus) och fyra strålkastare som extra glans.
- **Skuggor:**
  - två kaskader: en skarp på 2048 px kring bollen och spelarna nära den, och en grov för hela planen;
  - mjuka kanter med 4–8 PCF-prov;
  - kontaktskuggor (ambient occlusion) under fötterna som enkla mörka fläckar som följer fötterna.
- **Tonmappning (ACES) och sRGB-utgång,** så att ljust gräs och vita tröjor inte bränns ut.

### 4.4 Gräset
- **Skal-teknik nära kameran:** gräsytan ritas 8–16 gånger i lager med stigande höjd, och en brustextur avgör var strån finns. Det ger gräs med djup nära bollen till låg kostnad. Längre bort används texturen som nu.
- **Klippmönster** i två riktningar, slitage vid straffpunkten och i målområdet, och vita linjer som syns som målade på strån.
- **Bollen** trycker ned gräset litet där den ligger, och gräsfläckar sprätter vid skott (finns delvis).

### 4.5 Bollen, nätet och arenan
- **Bollen:**
  - panelmönster i en egen design på en UV-sfär med normalmapp för sömmarna;
  - lätt rörelseoskärpa i flygriktningen vid hög fart (skuggning med fart, inget extra pass);
  - skuggan visar höjden.
- **Nätet:** gittret från 3.3 ritas som linjer eller tunna band med alfa. Det svajar med fjädrarna.
- **Arenan:**
  - tak med bärverk;
  - strålkastare med ljussken;
  - publik som instansierade figurer i 3–4 storlekar som reser sig, hoppar, viftar med halsdukar och reagerar på chanser och mål;
  - LED-skyltar med rörlig text;
  - avbytarbänkar och fotografer bakom målet.
  - Allt ritas i några få anrop med instansiering.
- **Efterbehandling (ett halvupplöst pass):** ljussken från strålkastare och glans, lite vinjett, och kantutjämning med FXAA eller den inbyggda MSAA.

### 4.6 Kameran
- Frisparkskameran blir som en TV-sändning: lätt skakig handkamera, och tydligare djupskärpa bakom målet som valfri effekt.
- Repriser från en andra vinkel: bakom målet eller från sidan.

## 5. Prestanda och kvalitetsnivåer
- **Budget per bild (16,7 ms) på en mellanklasstelefon:**
  - fysik under 1 ms;
  - spelare (8–15 st × 3 000 trianglar) cirka 3 ms;
  - gräsets skal cirka 3 ms;
  - skuggor cirka 2 ms;
  - efterbehandling cirka 2 ms;
  - resten (arena, publik) cirka 3 ms.
- **Tre nivåer,** Hög, Medel och Låg: antal grässkal, skuggkaskader, efterbehandling på eller av, och upplösningen (devicePixelRatio 2 / 1,5 / 1).
  - Nivån väljs automatiskt genom att mäta de första sekunderna och sänks om bilderna tar för lång tid.
  - Den kan ändras i Inställningar och sparas som `opt.gfx` i `validate()` och `DATA.md`.
- **Mätning:** en enkel bildtidsmätare i testbygget. Playwright med SwiftShader säger inget om telefonens prestanda, så det kräver test på användarens telefon.

## 6. Vad som krävs

| Del | Omfattning | Risk |
|---|---|---|
| 1. Bollfysik (luft, Magnus, rotation, studs, skjutmetod för siktet) | ungefär 300 rader + tester | låg–medel: siktet måste stämma |
| 2. Kroppar och kontakter (kapslar, mottagning, mur, stolpar) | ungefär 250 rader | medel |
| 3. Målvakt med riktigt dyk och händer | ungefär 200 rader + balans | medel–hög: svår att balansera |
| 4. Rörelse: tröghet, stegplanering, IK, ansats och skott | ungefär 400 rader | hög: påverkar känslan och direktspelet |
| 5. Nät som fjädergitter | ungefär 120 rader | låg |
| 6. Spelarmodeller med skinning (väg A) | ungefär 500 rader + ny shader | medel–hög |
| 6b. Användarens GLB-modell (väg B) | återställ inläsaren, ungefär 300 rader rigg och animering | beror på modellen |
| 7. Belysning, skuggkaskader, tonmappning | ungefär 250 rader shader | medel (telefonens GPU) |
| 8. Gräs med skal | ungefär 120 rader | låg–medel (fyllnadskostnad) |
| 9. Arena, publik, boll, efterbehandling | ungefär 400 rader | medel |
| 10. Kvalitetsnivåer och mätning | ungefär 100 rader + sparformat | låg |

- **Ny kod:** ungefär 2 500–3 500 rader, sannolikt i nya filer:
  - `games/fotboll/ball.js` för bollfysiken;
  - `games/fotboll/body.js` för kroppar och IK;
  - `games/fotboll/anim.js` för animeringen;
  - `games/fotboll/skin.js` för nätbyggaren;
  - `games/fotboll/post.js` för efterbehandlingen.
  - Varje fil läggs till i `ASSETS` och `modulepreload`.
- **Inga beroenden och inget från nätet.** Allt ritas och räknas i koden.
- **Användaren behöver:**
  1. Välja väg för spelarna: A (egna i kod), B (din egen GLB) eller båda.
  2. Testa på telefonen efter varje fas: bildfrekvens, värme och känsla.
  3. Säga om siktet får bli lite mindre exakt med de nya effekterna (dyk, flytande boll). Rekommendationen är att det förblir exakt med skjutmetoden, men att den flytande bollens fladder inte syns i siktet.

## 7. Förslag på ordning (en version per fas)
1. **0.8.1 Bollen:**
   - luftmotstånd, Magnus med rotationsvektor, över- och underskruv från svepet;
   - studs med rotation, skjutmetod för siktet;
   - tester och balans.
   - Störst skillnad i känsla för minst risk.
2. **0.8.2 Kontakter, mur och nät:** kapslar, mottagning, stolpar, fjädernät.
3. **0.8.3 Målvakten:** riktigt dyk, händer, ta, boxa eller tippa.
4. **0.8.4 Ljus och gräs:**
   - tonmappning, fysikbaserad belysning i en lätt variant;
   - skuggkaskader, kontaktskuggor, gräsets skal;
   - kvalitetsnivåer.
5. **0.8.5 Spelarna:** sammanhängande modeller med skinning (eller GLB), ansikte och hår.
6. **0.8.6 Rörelsen:** löpcykel med stegplanering och IK, ansats och skott, mottagning och nick, jubel.
7. **0.8.7 Arenan:** publik som reagerar, tak, ljussken, repris från en andra vinkel.

Varje fas:
- höjer versionen;
- uppdaterar manualen och SPEC;
- kör alla tester och kontrolleras i webbläsaren (400 px, ljust och mörkt);
- redovisar ärligt vad som inte är testat på en riktig telefon.
