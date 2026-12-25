# Game ideas – data

Allt sparas i `localStorage` på enheten:
- `gi.data` – JSON, läses alltid via `validate()` i `store.js`:
  - `settings`: `sound`, `intro`, `crt`, `pixel` (bool)
  - `sel`: valt fack (heltal 0–99)
- `gi.lang` – valt språk. `gi.install` – installationsradens läge (`install.js`).
- `sessionStorage` `gi.bootfix` – bara startskyddets flagga.

Ingen backup än: bara inställningar. När spelen får rekord läggs kortet Data med krypterad backup-fil till (U5, som Free kick buddy).
