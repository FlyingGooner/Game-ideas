# Game ideas – spec

## Idé
En app med flera egna spel, där huvudmenyn är navet – som en egen demoskiva: ett kort intro, en titelskärm och en meny där man bläddrar mellan spelen, ser en demo i en ruta och startar. Alla spel ska ha samma design (användaren 2026-12-25). Inga spel är klara än; menyn visar tomma fack.

## Intro och titel
- Introt (ca 2,4 s, `drawIntro` i `render.js`): punkter flyger ihop till en ikosaeder i trådmodell, kanterna tänds, det blixtrar. Sedan titelskärmen med loggan GAME IDEAS och "Tryck för att starta" som blinkar.
- Tryck var som helst (eller Enter) hoppar över och startar menyn med ett startackord (ljud kräver en tryckning, därför spelas det först då). Intro kan stängas av (`intro`).

## Huvudmenyn
- Bakgrund: stjärnfält, golvrutnät som rör sig och en ikosaeder som snurrar i det valda fackets färg (`drawBg`). Varje fack har en egen färg (`--accent`).
- Rutan (4:3, ram i fackets färg): spelets demo (`preview`) med en blinkande DEMO-etikett, eller brus och "Kommer snart" för ett tomt fack.
- Under: genre, namn och kort text; sex fack (01–06) i en rad; ▶ Spela. Byt med ‹ ›, svep i rutan, piltangenter eller tryck på ett fack; tryck på valt fack igen = spela. Tomt fack: rutan skakar, nej-ljud.
- Valt fack sparas (`sel`).

## Stil (gemensam för alla spel)
- Egen retro-3D-stil i nivå med konsolerna kring 1996–2000: lågpolygon, trådmodeller och plana ytor med glöd, hörn avrundade till hela pixlar, låg upplösning som skalas upp (Retropixlar), 30 bilder/s, valfria scanlines. Inget kopieras från riktiga konsoler eller spel (namn, logotyper, ljud, grafik, menyer).
- Allt ritas i koden (Canvas 2D nu; WebGL utan bibliotek när ett spel behöver fyllda 3D-ytor), ljud med Web Audio.

## Ett spel
En ES-modul i `games/` som läggs till i `GAMES` (`games/index.js`), `ASSETS` i `sw.js` och här:
- `id`, `name`, `genre`, `blurb`, `color` (fackets färg)
- `preview(ctx, w, h, t)` – demon i menyns ruta (gärna spelet självt med en autopilot)
- `start(api)` → `{ step(dt), draw(ctx, w, h, t), down/move/up(x, y), stop() }`. Spelet som pågår är ett lager (`S.game` i `nav.js`): Bakåt pausar/går till menyn.
- Rekord per spel i `gi.data` (`validate()` och `docs/DATA.md`), och då kortet Data med krypterad backup (U5).

## Data
Se `docs/DATA.md`.
