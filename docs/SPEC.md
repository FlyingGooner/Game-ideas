# Game ideas – spec

## Idé
En app med flera egna spel, där huvudmenyn är navet – som en egen demoskiva: ett kort intro, en titelskärm och en meny där man bläddrar mellan spelen, ser en demo i en ruta och startar. Alla spel ska ha samma design (användaren 2026-12-25). Spelas i stående läge. Första spelet: Stålfront.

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

## Stålfront (första spelet, 0.2.0)
Eget strategispel i samma genre som robot-/basstrategispel från slutet av 90-talet (användaren ville ha den sortens strategiläge; ingen story). Egen värld, egna namn och modeller.
- Karta 52 × 96 (stående): ditt högkvarter nere (z = 40), fiendens uppe, fem utposter (mitten och fyra på sidorna), vägnät i tre filer, hus speglade (rättvist) och aldrig på vägarna. Stad på kaj med vatten runt, natt, upplysta fönster.
- Roboten: styrs som en stridsvagn (0.2.7, användaren): styrspaken åt sidan = svänga på stället (2,6 rad/s gående, 3,2 svävande), upp/ner = fram/bak i robotens riktning (bakåt 60 % fart); tangentbord A/D ←→ svänger, W/S ↑↓ fram/bak. Kameran står bakom roboten och vrids mjukt efter den (efter död: mot fiendens bas). Datorn styr fortfarande med riktning (`mx`/`mz`). Styrspak (dra var som helst), skjuter själv på närmaste fiende inom 8. Gående (4,3 m/s, starkare, tar utposter) eller svävande (9 m/s, svagare, tar 25 % mer skada) med ⇄ (mellanslag). Lagas vid eget HQ, återuppstår efter 6 s.
- Utposter: lagens närvaro inom 4 m (gående robot 1, markenheter 0,5, högst 1,5) flyttar ägandet; neutral vid 0, tagen vid ±1. Egna utposter ger krediter och skjuter.
- Enheter (köps vid HQ, högst 12): Svävare 20 (snabb, luftvärn), Stridsvagn 35 (stark, kan inte skjuta flygare), Flygare 45 (flyger fritt, tar inte utposter). De går längs vägarna till närmaste utpost som inte är lagets (stannar tills den är tagen) och sedan till fiendens HQ.
- Krediter: 40 från start, 1,2/s + 0,9/s per utpost, 6 per förstörd enhet, 20 för roboten. HQ 1100 hp med eget torn.
- Datorn: köper motdrag (mot många stridsvagnar flygare osv.), roboten tar närmaste utpost, slåss när den har övertag, drar sig hem när den är skadad. Svårighet ändrar datorns inkomst (0,75 / 1 / 1,3) och hur ofta den tänker. Dator mot dator tar 5–10 min (`tools/tests/unit.test.js`).
- Kamera (0.2.2, användaren): ▲ ▼ till höger, två fingrar upp/ner eller mushjulet. 0 = rakt ovanifrån och nära, 9 = lågt bakom roboten och långt fram (ser hela vägen till fiendens bas); sparas i `opt.stalfront.cam` (förval 4). Dimman flyttas längre bort ju lägre kameran är.
- Miljö (0.2.2): himmel med horisontglöd, stjärnor och måne (följer kameran, ingen dimma), stadssiluett på andra sidan vattnet, gatlyktor med ljuspölar, färgat ljus under egna utposter, högkvarter och robotar (`add` = ljus som läggs på).
- Detaljer (0.2.3): lysande delar ritas för sig utan ljus (robotens visir och lampor, svävkuddar, ljuslister på HQ, fyr som blinkar), radarskålar som snurrar på utposter (snabbare när de ägs) och HQ, port mot slagfältet, takkanter, vattentankar, fläktar, antenner med röd lampa och neonskyltar på husen, glitter som rör sig på vattnet, band och kjolar på stridsvagnarna.
- Effekter (0.2.4): skott som avlånga spår i flygriktningen med glöd, mynningsflammor, explosioner med eldklot, tryckvåg på marken, rök och skrot, brännmärken som bleknar (25 s, högst 40), rök från skadade enheter och HQ (under 45 %), ljuspelare i lagets färg medan en utpost tas, kameran skakar vid stora explosioner nära. Träffblink 35 %.
- Sparad match (0.2.5, användaren): matchen sparas i `gi.match` var 5:e sekund, vid paus och när appen göms. Öppnas appen igen med en sparad match går den rakt in i matchen (inget intro), pausad med rubriken "Matchen fortsätter". Slut eller Avsluta matchen tar bort den. Slumptalen ligger i tillståndet (`s.rs`) så att förloppet fortsätter likadant.
- Säkerhet (0.2.6, granskning): `restore()` godtar bara sorterna mech, hq och enheterna (inte namn från Object.prototype), levande enheter måste ha hp > 0, HQ ställs på sin plats, högst `maxUnits` enheter per lag. Fel i spelets step/draw tar bort matchen och går till menyn. Radera all data sätter `wipe()` i store.js så att inget (gi.data, gi.match) skrivs tillbaka när sidan laddas om.
- Jaktkamera (0.2.8, användaren): högt bakom roboten, `back` räknas från roboten och `ahead` är punkten kameran tittar på framför den, så att roboten hamnar ungefär en tredjedel upp från botten och vägen framåt syns. Svänger in bakom roboten med eftersläp. Rund radar uppe till höger som vrids med kameran (du = vit pil i mitten, HQ och robotar fastnar på kanten). Sikte (gröna hörn) runt det roboten skjuter på.
- Vapen (0.2.9, användaren): tre fack som väljs före matchen (`opt.w0–w2`). Kanon (skjuter själv): pulskanon, spridare (tre mål), blixtkanon (hoppar vidare). Tungt (knapp, Q): raketer (2 målsökande), slagkanon. Special (knapp, E): mörsare (båge, skada runt nedslaget), minor (bakom roboten), störpuls (fiender stannar). Ammunition fylls på med tiden, sex gånger snabbare vid eget HQ. Datorns robot väljer vapen slumpvis och använder dem.
- Demo i menyn: datorn mot datorn, kameran följer något som händer.
- Paus: ❚❚, Bakåt eller när appen göms. Slut: Seger/Förlust med tid, utposter, köpta enheter och förstörda fiender; rekord i `rec.stalfront`.

## Ett spel
En ES-modul i `games/` som läggs till i `GAMES` (`games/index.js`), `ASSETS` i `sw.js` och här:
- `id`, `name`, `genre`, `blurb`, `color` (fackets färg)
- `preview(ctx, w, h, t)` – demon i menyns ruta (gärna spelet självt med en autopilot)
- `preview(ctx, w, h, t, {canvas})` får WebGL-ytan för att rita demon och kopiera in den i rutan.
- `start(api)` → `{ step(dt), draw(w, h, t, scale), stop() }`. api: `root` (spelets DOM), `canvas` (WebGL), `sfx(namn, vol)`, `unlock`, `tr`, `pause`, `exit`, `record({win, time})`, `best()`, `opt(k, förval)`/`setOpt(k, v)`. Spelet som pågår är ett lager (`S.game` i `nav.js`): Bakåt pausar, Avsluta i pausrutan går till menyn.
- Exporteras med namn (`export const X = {…}`), inte `export default` (single-HTML-bygget klarar bara namngivna importer).

## Data
Se `docs/DATA.md`.
