# Game ideas – data

Allt sparas i `localStorage` på enheten:
- `gi.data` – JSON, läses alltid via `validate()` i `store.js`:
  - `settings`: `sound`, `music`, `intro`, `crt` (bool), `fps` (30 | 60 | 0 = obegränsad), `res` (`low` | `mid` | `high`; gamla `pixel: false` blir `high`), `gen` (`gen5` | `gen6` | `gen7` | `gen8` (0.3.11, Hög) | `gen9` (0.3.20, Mobil max), förval `gen6`, sedan 0.3.10), `meter` (bool, visa bilder/s, sedan 0.3.10), `backup` { `last`, `asked` (ÅÅÅÅ-MM-DD eller null), `remind` (`week`|`month`|`off`) }
  - `sel`: valt fack (heltal 0–99)
  - `rec`: per spel-id (`[a-z0-9-]`, högst 30) { `wins`, `losses`, `best` (snabbaste seger i s, 0 = ingen) }
  - `opt`: per spel-id, högst 10 egna värden som heltal 0–1 000 000 (före 0.3.13: 0–9). Stålfront: `cam` kamera, `w0`–`w2` vapen, `sens` styrkänslighet − 1, `map` karta 0–4, `diff` från äldre versioner. Blixtbana: `track` bana 0–4, `ctl` styrning (0 = knappar på var sida, 1 = en hand; äldre 2–3 läses som 0), `flip` vänd sidorna (0/1), `best0`–`best4` bästa varv per bana i hundradels sekunder, `rv` rekordversion (1 = rekorden nollställda efter de större banorna i 0.3.26). Tekniklabbet: `scene` scen (0 soldaten, 1 Neo-Tuna, 2 Stålfront), `night` (0/1, före 0.3.31), `tod` tid på dygnet (0 sol/dag, 1 solnedgång, 2 natt, 3 mulet), `dir` kamera i Storstaden (0 följ, 1 regi), `res` upplösning i procent (0 = Auto), `score` bästa benchmarkpoäng
- `gi.match` – matchen som pågår: `{ id, data }`, `data` från `snapshot()` i spelets `sim.js` (Stålfront format `v: 2` sedan 0.3.0, med `map` sedan 0.3.6 – saknas den blir det Centrum; äldre kastas) och läses bara via `restore()` (allt kontrolleras, trasigt → kastas). Blixtbana: `{ race, track }`, `race` från `snapshot()` i `games/blixtbana/track.js`, läses via `restore()` (siffror begränsas, fel antal farkoster → kastas). Sparas var 5:e sekund, vid paus och när appen göms; tas bort när matchen är slut eller avslutas. Inte i backupen.
- `gi.pwd` – koden till backup-filerna (skapas av appen).
- `gi.lang` – valt språk. `gi.install` – installationsradens läge (`install.js`).
- `sessionStorage` `gi.bootfix` – bara startskyddets flagga.

Backup-fil (U5): kuvertet `{ app: "game-ideas", format: 1, exported, data }`, krypterat av `backup.js`. Högst 200 000 tecken. Matcher som pågår sparas inte.
