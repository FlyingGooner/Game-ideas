# Game ideas – data

Allt sparas i `localStorage` på enheten:
- `gi.data` – JSON, läses alltid via `validate()` i `store.js`:
  - `settings`: `sound`, `music`, `intro`, `crt` (bool), `fps` (30 | 60 | 0 = obegränsad), `res` (`low` | `mid` | `high`; gamla `pixel: false` blir `high`), `gen` (`gen5` | `gen6` | `gen7` | `gen8` (0.3.11), förval `gen6`, sedan 0.3.10), `meter` (bool, visa bilder/s, sedan 0.3.10), `backup` { `last`, `asked` (ÅÅÅÅ-MM-DD eller null), `remind` (`week`|`month`|`off`) }
  - `sel`: valt fack (heltal 0–99)
  - `rec`: per spel-id (`[a-z0-9-]`, högst 30) { `wins`, `losses`, `best` (snabbaste seger i s, 0 = ingen) }
  - `opt`: per spel-id, spelets egna val som små heltal 0–9 (Stålfront: `cam` kamera, `w0`–`w2` vapen, `sens` styrkänslighet − 1, `map` karta 0–4, `diff` från äldre versioner)
- `gi.match` – matchen som pågår: `{ id, data }`, `data` från `snapshot()` i spelets `sim.js` (Stålfront format `v: 2` sedan 0.3.0, med `map` sedan 0.3.6 – saknas den blir det Centrum; äldre kastas) och läses bara via `restore()` (allt kontrolleras, trasigt → kastas). Sparas var 5:e sekund, vid paus och när appen göms; tas bort när matchen är slut eller avslutas. Inte i backupen.
- `gi.pwd` – koden till backup-filerna (skapas av appen).
- `gi.lang` – valt språk. `gi.install` – installationsradens läge (`install.js`).
- `sessionStorage` `gi.bootfix` – bara startskyddets flagga.

Backup-fil (U5): kuvertet `{ app: "game-ideas", format: 1, exported, data }`, krypterat av `backup.js`. Högst 200 000 tecken. Matcher som pågår sparas inte.
