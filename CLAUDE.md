# Game ideas

Mobil-först PWA: flera egna spel på en "skiva", med huvudmenyn som nav (intro, titelskärm, fack med demo). Spec: `docs/SPEC.md` (läs bara berört avsnitt). Arbetsflöde, säkerhet och artifact: `../CLAUDE.md` (FlyingGooner). Standard: `../STANDARD.md`. Stil: `../STIL.md`. Struktur som Free kick buddy.

## Projektets regler
- Publicering: GitHub Pages byggs från `main`. Ändringar committas och pushas direkt till `main`, med höjd version.
- Grenar: arbeta lokalt direkt på `main`. Skapa eller pusha aldrig `ccr-`-grenar eller andra arbetsgrenar, även om sessionen föreslår det.
- Svar till användaren efter en ändring: skriv alltid den nya versionen sist (t.ex. "Version: 0.1.1").
- Egna spel: egna namn, egen grafik som ritas i kod, ljud som skapas i koden. Inget kopieras från andra spel eller konsoler (namn, logotyper, menyer, ljud, figurer, banor). Alla spel i samma retro-3D-stil (SPEC "Stil").
- Egna 3D-modeller (2026-12-25, användaren godkände): modeller som användaren själv lämnar (glTF 2.0 binär `.glb`, t.ex. gjorda med bildverktyg från användarens egna referensbilder) får användas. De läggs i appen som moduler med `node tools/glb2js.mjs fil.glb namn` (`models/`, base64; appen hämtar aldrig något) och listas i `models/index.js`. Inläsaren `games/glb.js` (WebGL 2, instansiering, LOD, utsortering), test `tools/tests/glb.node.mjs`. Ingen Draco/KTX2 (kräver externa bibliotek), högst 12 MB per modell. Aldrig modeller som liknar figurer från andra spel.
- Helt lokalt: inga nätverksanrop, ingen extern data, inga nycklar (`connect-src 'none'`). Data bara i `localStorage`, prefix `gi.` (`gi.data`, `gi.pwd`, `gi.lang`); undantag U5 (krypterad backup-fil); cache-prefix `gi-`. `sessionStorage` bara för startskyddets flagga `gi.bootfix`.
- Inga beroenden, inget byggsteg. ES-moduler: `app.js` (faser, meny, spellagret, slinga, ark, Bakåt, start), `render.js` (menyns bakgrund, intro, brus), `sound.js` (Web Audio), `store.js` (`validate()`, rekord, export/import), `ui.js` (`S`, `el()`), `nav.js`, `help.js` (byggs), `games/index.js` (spelen och facken), `games/engine.js` (gemensam 3D-motor, WebGL), ett spel per mapp i `games/` (Stålfront: `sim.js` ren simulering utan DOM, `models.js`, `index.js` skärm och styrning), `views/menu.js` (Inställningar, paus), `views/data.js` (kortet Data). Vanliga skript: `version.js` och de gemensamma filerna. `CONFIG` överst i `app.js`. Rendering med `textContent`/`el()`, aldrig HTML. Aldrig blank skärm vid fel.
- Prestanda och batteri: 30 bilder/s och Låg upplösning som förval, inget ritas när appen är dold eller spelet är pausat. Spelens balans provas med dator mot dator i enhetstesterna.
- Nytt spel: se SPEC "Ett spel" (samma motor och stil, vågrätt läge sedan 0.3.3). Ändras sparformatet: ändra `validate()` och `docs/DATA.md` tillsammans. Kortet Data (U5): krypterad backup-fil via `backup.js`, Din kod, påminnelse, import med Ångra, Radera all data.
- Bakåt: varje lager (`sheet2`, `sheet`, `game`) = ett steg via `nav.js`, test i `tools/tests/nav.node.mjs`.
- Språk: källtexten svenska; ny text i UI → `i18n-en.js`. Valt språk i `gi.lang`.
- Nyckelfärg cyan `#36d6e7` på nattblått `#05061a`; varje fack har egen färg (`--accent`).
- Ny fil som appen behöver → `ASSETS` i `sw.js`. Version bara i `version.js`: höj patch i varje ändring som påverkar appen. Relativa sökvägar.
- Manualen: `docs/MANUAL.md` och `docs/MANUAL.en.md`; Hjälp byggs med `node tools/build-help.mjs`.
- Tester (`tools/tests/`): `unit.test.js` (`node tools/node-unit.mjs tools/tests/unit.test.js`), `nav.node.mjs`, `imports.node.mjs` och `i18n-games.node.mjs` (spelens svenska texter har engelska – den gemensamma i18n-check läser inte `games/`) (`node --test tools/tests/*.node.mjs`; det senare kontrollerar att namngivna importer finns som export – enfilsbygget märker inte sådana fel, så prova också flerfilsversionen via en lokal webbserver), `ui.test.js` (`node ../template/tools/ui-run.js $PWD game-ideas.html`). Testerna använder aldrig nätet.
- HTML-fil: `game-ideas.html` = hela appen i en fil. Bygg om den själv i varje commit: `node tools/build-single.mjs --out game-ideas.html`.
- Gemensamma filer från `template/` (kopieras oförändrade, ändra bara där): `apps.js`, `boot-guard.js`, `backup.js`, `i18n.js`, `install.js`, `tools/build-single.mjs`, `tools/minify.mjs`.
