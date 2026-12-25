# Game ideas – data

Allt sparas i `localStorage` på enheten:
- `gi.data` – JSON, läses alltid via `validate()` i `store.js`:
  - `settings`: `sound`, `intro` (bool); `backup`: `{last, asked}` (datum `ÅÅÅÅ-MM-DD` eller null), `remind` (`week` | `month` | `off`). `crt` och `pixel` (scanlines, retropixlar) togs bort 0.4.0 och rensas vid inläsning.
  - `sel`: valt fack (heltal 0–99)
  - `cur`: id för spelet som var öppet (t.ex. `schack`) eller null – öppnas igen vid start
  - `chess` (Kungsdrag):
    - `game`: partiet eller null: `mode` (`ai` | `two`), `lvl` (0–7), `me` (0 vit, 1 svart), `clock` (0–5, se SPEC), `flip` (bool), `moves` (drag som `e2e4`/`e7e8q`, högst 1000; spelas om från start och slutar vid första ogiltiga), `t` (ms kvar för vit och svart), `started` (bool), `over` (null eller `{res: '1-0' | '0-1' | '½-½', why: 'mate' | 'stalemate' | 'fifty' | 'rep' | 'material' | 'time' | 'resign' | 'agree'}`)
    - `opt`: senaste val för nytt parti: `mode`, `lvl`, `color` (0 vit, 1 svart, 2 slump), `clock`, `flip`
    - `stats`: per nivå `"0"`–`"7"`: `[vinster, remier, förluster]` mot datorn
- `gi.pwd` – koden till backup-filerna (skapas av appen, eller egen).
- `gi.lang` – valt språk. `gi.install` – installationsradens läge (`install.js`).
- `sessionStorage` `gi.bootfix` – bara startskyddets flagga.

Andra `gi.`-nycklar (från spelversionerna 0.2–0.3.35, t.ex. `gi.match`) tas bort vid start (`dropOld()`, 0.3.36).

## Backup (U5)
Kortet Data: krypterad backup-fil (`backup.js`, delad), kuvertet `{app: 'game-ideas', format: 1, exported, data}` med `data` = `gi.data`. Import ersätter allt efter bekräftelse och kan ångras. Radera all data tar bort alla `gi.`-nycklar.
