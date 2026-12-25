# Game ideas

Mobil-först PWA: flera egna spel på en "skiva", med huvudmenyn som nav (intro, titelskärm, fack med demo). Spec: `docs/SPEC.md` (läs bara berört avsnitt). Arbetsflöde, säkerhet och artifact: `../CLAUDE.md` (FlyingGooner). Standard: `../STANDARD.md`. Stil: `../STIL.md`. Struktur som Free kick buddy.

## Projektets regler
- Publicering: GitHub Pages byggs från `main`. Ändringar committas och pushas direkt till `main`, med höjd version.
- Grenar: arbeta lokalt direkt på `main`. Skapa eller pusha aldrig `ccr-`-grenar eller andra arbetsgrenar, även om sessionen föreslår det.
- Svar till användaren efter en ändring: skriv alltid den nya versionen sist (t.ex. "Version: 0.1.1").
- Egna spel: egna namn, egen grafik som ritas i kod, ljud som skapas i koden. Inget kopieras från andra spel eller konsoler (namn, logotyper, menyer, ljud, figurer, banor). Alla spel i samma retro-3D-stil (SPEC "Stil").
- Egna 3D-modeller (godkänt av användaren 2026-12-25, tillbaka 0.3.36): modeller som användaren själv lämnar (glTF 2.0 binär `.glb`, t.ex. gjorda med bildverktyg från användarens egna referensbilder) får användas. De läggs i appen som moduler (`models/namn.js`, base64; appen hämtar aldrig något) och importeras av spelet som använder dem; ny fil → `modulepreload` och `ASSETS`. Inläsaren (`games/glb.js`, verktyget `tools/glb2js.mjs` och testet `tools/tests/glb.node.mjs`) finns i git-historiken (commit 1483202) och tas tillbaka när ett spel behöver den. Ingen Draco/KTX2 (kräver externa bibliotek), högst 12 MB per modell. Aldrig modeller som liknar figurer från andra spel.
- Helt lokalt: inga nätverksanrop, ingen extern data, inga nycklar (`connect-src 'none'`). Data bara i `localStorage`, prefix `gi.` (`gi.data`, `gi.lang`); cache-prefix `gi-`. `sessionStorage` bara för startskyddets flagga `gi.bootfix`.
- Inga beroenden, inget byggsteg. ES-moduler: `app.js` (faser, meny, slinga, ark, Bakåt, start), `render.js` (bakgrund, intro, brus), `sound.js` (Web Audio), `store.js` (`validate()`), `ui.js` (`S`, `el()`), `nav.js`, `help.js` (byggs), `games/index.js` (spelen och facken), `views/menu.js` (Inställningar). Vanliga skript: `version.js` och de gemensamma filerna. `CONFIG` överst i `app.js`. Rendering med `textContent`/`el()`, aldrig HTML. Aldrig blank skärm vid fel.
- Prestanda och batteri: 30 bilder/s, inget ritas när appen är dold, Retropixlar ritar i halv upplösning.
- Nytt spel: se SPEC "Ett spel". Ändras sparformatet: ändra `validate()` och `docs/DATA.md` tillsammans; när spelen får rekord läggs kortet Data med krypterad backup till (U5).
- Bakåt: varje lager (`sheet2`, `sheet`, `game`) = ett steg via `nav.js`, test i `tools/tests/nav.node.mjs`.
- Språk: källtexten svenska; ny text i UI → `i18n-en.js`. Valt språk i `gi.lang`.
- Nyckelfärg cyan `#36d6e7` på nattblått `#05061a`; varje fack har egen färg (`--accent`).
- Ny fil som appen behöver → `ASSETS` i `sw.js`. Version bara i `version.js`: höj patch i varje ändring som påverkar appen. Relativa sökvägar.
- Manualen: `docs/MANUAL.md` och `docs/MANUAL.en.md`; Hjälp byggs med `node tools/build-help.mjs`.
- Omstart (0.3.36, användaren: "skrota allting i repot … demo skiva, men lodrätt format … utan spel", "Jag ska komma på nya spel"): appen är tillbaka på 0.1.0 – menyn som demoskiva, lodrätt, sex tomma fack. Spelen, 3D-motorn, Tekniklabbet, GLB-inläsaren och kortet Data (0.2.0–0.3.35) finns kvar i git-historiken. Gamla `gi.*`-nycklar tas bort vid start (`dropOld()` i `store.js`).
- Tester (`tools/tests/`): `unit.test.js` (`node tools/node-unit.mjs tools/tests/unit.test.js`), `nav.node.mjs`, `imports.node.mjs` (namngivna importer finns som export) och `i18n-games.node.mjs` (spelens svenska texter har engelska) (`node --test tools/tests/*.node.mjs`), `ui.test.js` (`node ../template/tools/ui-run.js $PWD game-ideas.html`). Testerna använder aldrig nätet.
- HTML-fil: `game-ideas.html` = hela appen i en fil. Bygg om den själv i varje commit: `node tools/build-single.mjs --out game-ideas.html`.
- Gemensamma filer från `template/` (kopieras oförändrade, ändra bara där): `apps.js`, `boot-guard.js`, `i18n.js`, `install.js`, `tools/build-single.mjs`, `tools/minify.mjs`.
