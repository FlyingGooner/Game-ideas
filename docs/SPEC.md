# Game ideas – spec

## Idé
En app med flera egna spel, där huvudmenyn är navet – som en egen demoskiva: ett kort intro, en titelskärm och en meny där man bläddrar mellan spelen, ser en demo i en ruta och startar. Alla spel ska ha samma design (användaren 2026-12-25). Spelas i vågrätt läge (användaren 2026-12-25, 0.3.3; före det stående): manifestet låser vågrätt. Står en telefon ändå upp (rotationslås, eller en installerad app som ännu har den gamla stående inställningen – 0.3.3 fastnade då på en uppmaning att vrida) vrids hela sidan 90° medsols (`html.rot`, `setRot()` i app.js, `rotated()` i ui.js), så att man bara lägger ner telefonen; pekare räknas om (styrkorset, svep i menyn) och spelets storlek tas från sidans egna mått. Menyn: demorutan till vänster, namn, fack och Spela till höger. Första spelet: Stålfront.

## Intro och titel
- Introt (ca 2,4 s, `drawIntro` i `render.js`): punkter flyger ihop till en ikosaeder i trådmodell, kanterna tänds, det blixtrar. Sedan titelskärmen med loggan GAME IDEAS och "Tryck för att starta" som blinkar.
- Tryck var som helst (eller Enter) hoppar över och startar menyn med ett startackord (ljud kräver en tryckning, därför spelas det först då). Intro kan stängas av (`intro`).

## Huvudmenyn
- Bakgrund: stjärnfält, golvrutnät som rör sig och en ikosaeder som snurrar i det valda fackets färg (`drawBg`). Varje fack har en egen färg (`--accent`).
- Rutan (4:3, ram i fackets färg): spelets demo (`preview`) med en blinkande DEMO-etikett, eller brus och "Kommer snart" för ett tomt fack.
- Under: genre, namn och kort text; sex fack (01–06) i en rad; ▶ Spela. Byt med ‹ ›, svep i rutan, piltangenter eller tryck på ett fack; tryck på valt fack igen = spela. Tomt fack: rutan skakar, nej-ljud.
- Valt fack sparas (`sel`).

## Stil (gemensam för alla spel)
- PS1-nivå (användaren 2026-12-25): lågpolygon med plana ytor och ett solljus, dimma, hörn som avrundas till den låga upplösningen (darrar lite), 15-bitars färger med rastrering. Egen stil; inget kopieras från riktiga konsoler eller spel (namn, logotyper, ljud, grafik, menyer).
- Den gemensamma motorn `games/engine.js` (WebGL 1, inga bibliotek): `Mesh` (box, cyl, disc, quad), `createRenderer(canvas)` → `upload`, `frame`, `draw` (tint, unlit, alpha), `model()`, `toScreen()`. Alla spel ritar med den. Menyn ritas med Canvas 2D.
- Grafikinställningar (användaren): Bilder/s 30 (förval) / 60 / Obegränsad; Upplösning Låg (0,5 × CSS-pixlar, pixlig, förval) / Mellan (1×) / Hög (telefonens punkter, högst 2×); Scanlines.

## Stålfront (första spelet; byggt om 0.3.0 efter användarens speldesign)
Eget action-strategispel (användarens spec "Precinct Assault-inspirerat"): du styr en robot själv och är samtidigt befälhavare som köper enheter. Spelidéerna kommer från specen; namn, karta, modeller och repliker är egna (inga namn, platser eller figurer från förebilden).
- **Vinst:** en av dina stridsvagnar kör in i fiendens bas (inom 4,6 m). Baserna kan inte skadas; deras kanon (räckvidd 13, 45 skada var 0,5 s) stoppar en ensam stridsvagn men inte en grupp.
- **Karta** 52 × 96 (lång, kameran följer bakom roboten): din bas nere (z = 40), fiendens uppe. Två vägar (väster och öster) från bas till bas, tvärväg genom mitten. Tre neutrala torn: på västra vägen, på plattan i mitten och på östra vägen. Två floder tvärs över kartan (z ±8–12) med broar där vägarna går. Upphöjd platta i mitten (1,4 m) med ramper åt väster och öster. Hus speglade (rättvist), aldrig på vägar, floder, plattan eller stationer.
- **Roboten** (lag 0): styrs som en stridsvagn (åt sidan svänga, upp/ner fram/bak; A/D W/S). Gående 4,3 m/s: tar ramperna upp på plattan, inte över vatten. Svävande 9 m/s: glider (lite grepp), åker över vatten, kommer inte upp på plattan eller ramperna, tar 25 % mer skada. ⇄ (mellanslag) växlar; inte till svävare uppe på plattan, inte till gående i vatten. Lagas vid egen bas, tillbaka efter 6 s.
- **Låsning:** spelarens kanon låser bara på mål inom ±40° framför roboten (röd laser och gröna hörn); datorn låser åt alla håll. Utan låsning går det tunga vapnet rakt fram och mörsaren slår ned 11 m framför.
- **Vapen** (väljs före matchen, `opt.w0–w2`): kanon (skjuter själv: pulskanon, spridare, blixtkanon), tungt (Q: raketer, slagkanon), special (E: mörsare, minor, störpuls). Alla tre kan skjuta samtidigt. Ammunition fylls på med tiden, sex gånger snabbare vid egen bas.
- **Enheter** (köps vid basen): Stridsvagn 30 (högst 8) kör sin väg mot fiendens bas, stannar och skjuter på markmål (inte drönare eller farkosten). Stridsvagnar köpta inom 4 s kör samma väg, annars byts vägen. Drönare 20 (högst 6) cirklar kring egen bas och anfaller fiender inom 20 m från den.
- **Torn:** neutralt torn (grönt) tas av en hjälte som står inom 3,6 m ensam i 2,5 s. Ägt torn skjuter (räckvidd 9). Fiendens torn kan skjutas sönder (320 hp), ligger nere 8 s och kommer tillbaka neutralt.
- **Poäng:** 30 från start, 0,6/s grund (så att spelet alltid kommer igång), stridsvagn 10, drönare 6, hjälte 25, torn 12.
- **Stationer** (sex, speglade): gul fyller på ammunition, grön lagar 60 %, vit ger dubbel skada i 15 s. Den första hjälten som kommer fram tar den; tillbaka efter 45 s.
- **Motståndaren** "Vråken": flygande farkost (lag 1) som flyger över hus och vatten. Repliker i rutan (med radiosprak) vid start, när den kommer tillbaka, skjuter ner dig, tar eller förlorar torn, vinner och förlorar. Varje gång den skjuts ner kommer den tillbaka en nivå starkare (+15 % hp, +12 % skada per nivå, högst 12). Matchen börjar på nivå = vinster − förluster (sparade rekord). Datorn: laga sig vid basen under 35 %, slåss när den har övertag, stoppar stridsvagnar nära sin bas, tar torn, hämtar stationer, köper drönare mot hot och stridsvagnar i grupper om 2–4. Dator mot dator tar 3–10 min (`tools/tests/unit.test.js`).
- **Skärmen (vågrätt, 0.3.3):** uppe: paus, poäng, mätare för hur långt lagens främsta stridsvagn kommit, radar till höger; under poängen livmätaren och kamerans ▲ ▼. Nere till vänster styrkorset (◀ ▶ svänger, ▲ ▼ fram/bak, diagonalt båda; tummen kan glida mellan pilarna). Nere till höger tungt vapen, special och ⇄. Köpknapparna nere i mitten. Ingen styrspak på planen längre; två fingrar på planen ändrar fortfarande kameran. Vågrätt står kameran närmare och lägre (×0,7) med smalare synfält.
- Kamera (0.2.2/0.2.8): jaktkamera högt bakom roboten, ▲ ▼ eller två fingrar ändrar vinkeln (`opt.stalfront.cam`). Miljö, detaljer och effekter (0.2.2–0.2.4): himmel, stadssiluett, gatlyktor, neon, glitter på vattnet, spår, explosioner, rök, brännmärken, kameraskak.
- Sparad match (0.2.5): `gi.match` var 5:e sekund, vid paus och när appen göms; öppnas pausad. Format `v: 2` (äldre sparade matcher kastas). `restore()` kontrollerar allt (kända sorter, tal, tak per sort, basen på sin plats).
- **Grafik (0.3.1, användarens grafikspec "PS1-estetik"):** mörk, smutsig 90-talsstad. Dämpad palett (asfaltgrått, mörkblått, brunt, oliv), lagen blått/cyan mot rött/orange, neutralt och stationer klart grönt/gult. Motorn (`games/engine.js`): låg upplösning med skarpa pixlar (förval Låg), hörn som darrar, ljus per hörn, tät mörk dimma, 15-bitars färg med Bayer-rastrering, små texturer (32 px, `makeAtlas()` ritar dem i koden: jord, asfalt, betong, plåt, fasad, tegel, varningsränder, galler) med närmaste pixel och affin mappning (`Mesh.mat`/`with()`, koordinaterna tas från modellen, inga uv). Platta sprites mot kameran (`R.sprite`): explosion i 8 bilder (läggs på som ljus), pixlig rök i 8 bilder, mynningsflamma. Vitgul blixt vid träff, mörk rök vid lågt liv (tätare under 20 %), skuggfläckar under enheter, blinkande låsningslaser.
- **HUD (0.3.1):** industriell, halvgenomskinlig, tunna ramar och avfasade hörn, typsnitt med fast bredd (systemets, inga externa). Fyrkantig radar 64 px förstorad med skarpa pixlar (röda fiender blinkar, blå egna, gröna neutrala torn, gula stationer). Segmenterade mätare; fiendens anfall blinkar rött över 75 %, livet under 30 %. Stort poängtal med ikoner för stridsvagn och drönare som tänds när du har råd.
- **Styrkänslighet (0.3.1, användaren):** reglage 1–10 i genomgången (`opt.stalfront.sens` sparas 0–9, förval 5). Högre = snabbare sväng (×0,56–1,55, styrkorset och tangentbordet).
- **Ljud (0.3.2, användarens grafikspec, avsnitt ljud):** allt skapas i `sound.js` med Web Audio, inga filer. 22 kHz samplingsfrekvens (om enheten tillåter), lätt bitkross och lågpass 7 kHz på allt. Tunga metalliska steg (två per gångcykel för den gående roboten), turbinvin när den svävar (tonen stiger med farten; `loop()` hålls vid liv varje bild och tystnar själv). Radioröster: formantröst som "pratar" lika många stavelser som repliken, genom ett smalt radiofilter med brus och knapp; mörk för Vråken, ljusare för din ledning (Torn taget, Stridsvagn på väg, larm). Ingen talsyntes (den kan hämta röster från nätet). Musik: egen loop i 132 slag/min (bastrumma, virvel, hi-hat, syrlig bas i a-moll med filtersvep, metallslag, mörk matta), bara medan matchen spelas (`music()` hålls vid liv, tystnar vid paus). Av/på: Inställningar → Ljud och Musik i spelen (`settings.music`).
- Demo i menyn: datorn mot datorn (gående robot mot farkosten). Paus: ❚❚, Bakåt eller när appen göms. Slut: Seger/Förlust med tid, torn, köpta enheter, förstörda fiender och en replik; rekord i `rec.stalfront`.

## Ett spel
En ES-modul i `games/` som läggs till i `GAMES` (`games/index.js`), `ASSETS` i `sw.js` och här:
- `id`, `name`, `genre`, `blurb`, `color` (fackets färg)
- `preview(ctx, w, h, t)` – demon i menyns ruta (gärna spelet självt med en autopilot)
- `preview(ctx, w, h, t, {canvas})` får WebGL-ytan för att rita demon och kopiera in den i rutan.
- `start(api)` → `{ step(dt), draw(w, h, t, scale), stop() }`. api: `root` (spelets DOM), `canvas` (WebGL), `sfx(namn, vol)`, `unlock`, `tr`, `pause`, `exit`, `record({win, time})`, `best()`, `opt(k, förval)`/`setOpt(k, v)`. Spelet som pågår är ett lager (`S.game` i `nav.js`): Bakåt pausar, Avsluta i pausrutan går till menyn.
- Exporteras med namn (`export const X = {…}`), inte `export default` (single-HTML-bygget klarar bara namngivna importer).

## Data
Se `docs/DATA.md`.
