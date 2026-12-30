# Game ideas – data

Allt sparas i `localStorage` på enheten:
- `gi.data` – JSON, läses alltid via `validate()` i `store.js`:
  - `settings`: `sound`, `intro` (bool); `backup`: `{last, asked}` (datum `ÅÅÅÅ-MM-DD` eller null), `remind` (`week` | `month` | `off`). `crt` och `pixel` (scanlines, retropixlar) togs bort 0.4.0 och rensas vid inläsning.
  - `sel`: valt fack (heltal 0–99)
  - `cur`: id för spelet som var öppet (`schack`, `tennis`, `frispark`) eller null – öppnas igen vid start
  - `chess` (Kungsdrag):
    - `game`: partiet eller null: `mode` (`ai` | `two`), `lvl` (0–7), `me` (0 vit, 1 svart), `clock` (0–5, se SPEC), `flip` (bool), `moves` (drag som `e2e4`/`e7e8q`, högst 1000; spelas om från start och slutar vid första ogiltiga), `t` (ms kvar för vit och svart), `started` (bool), `over` (null eller `{res: '1-0' | '0-1' | '½-½', why: 'mate' | 'stalemate' | 'fifty' | 'rep' | 'material' | 'time' | 'resign' | 'agree'}`)
    - `opt`: senaste val för nytt parti: `mode`, `lvl`, `color` (0 vit, 1 svart, 2 slump), `clock`, `flip`
    - `stats`: per nivå `"0"`–`"7"`: `[vinster, remier, förluster]` mot datorn
  - `tennis` (Matchboll, 0.5.0):
    - `opt`: senaste val för ny match: `surf` (`hard` | `clay` | `grass`), `lvl` (0–2), `len` (2, 4 eller 6 game), `mark` (visa studspunkten, bool), `vib` (vibration vid träff, bool, 0.5.2), `mode` (`free` eller `tour`, 0.5.4)
    - `match`: matchen som pågår eller null: `surf`, `lvl`, `len` och `m` = ställningen `{g: [game du, game datorn], p: [poäng i gamet eller tiebreaken], tb (bool), tbs (0/1, vem som servade först i tiebreaken), srv (0/1, vem som servar), over: -1}`. Bara ställningen sparas (inte bollen); en avslutad match sparas inte. `rival` (0.5.4): motståndaren i turneringen (0–3), −1 = fri match.
    - `stats`: per nivå `"0"`–`"2"`: `[vinster, förluster]`
    - `tips`: antal startade matcher (0–99); tipsen på banan visas de första gångerna
    - `tour` (0.5.4): turneringen `{r: omgången du är på 0–3, best: bästa omgång du nått 0–4, cups: vunna turneringar}`
  - `frispark` (Skruvskott, 0.6.0):
    - `opt`: `mode` (`arcade` = 10 frisparkar med poäng, `streak` = mål i rad), `lvl` (0–2, målvakt och mur), `guide` (visa siktet medan du sveper, bool), `vib` (bool)
    - `best`: rekord per nivå: `arcade` `[poäng, poäng, poäng]`, `streak` `[mål i rad …]`
    - `stats`: `kicks` (skott), `goals` (mål), `runs` (startade omgångar)
    - `run`: omgången som pågår eller null: `mode`, `lvl`, `seed` (frisparkarnas platser räknas fram ur den), `n` (nästa frispark, 0-baserat; arkad < 10), `score`, `combo` (mål i rad just nu), `goals`
    - `tips`: antal startade omgångar (0–99); tipsen visas de första gångerna
- `gi.pwd` – koden till backup-filerna (skapas av appen, eller egen).
- `gi.lang` – valt språk. `gi.install` – installationsradens läge (`install.js`).
- `sessionStorage` `gi.bootfix` – bara startskyddets flagga.

Andra `gi.`-nycklar (från spelversionerna 0.2–0.3.35, t.ex. `gi.match`) tas bort vid start (`dropOld()`, 0.3.36).

## Backup (U5)
Kortet Data: krypterad backup-fil (`backup.js`, delad), kuvertet `{app: 'game-ideas', format: 1, exported, data}` med `data` = `gi.data`. Import ersätter allt efter bekräftelse och kan ångras. Radera all data tar bort alla `gi.`-nycklar.
