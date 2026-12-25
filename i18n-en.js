// Engelska texter för Game ideas. Nyckel = svensk källtext, exakt som den visas (utan kantblanksteg).
// Mönster (regex) för texter med tal i. Saknas en text visas den svenska.
I18N.setKey('gi.lang');
I18N.add({
  // Intro och meny
  'Tryck för att starta': 'Press to start', 'Kommer snart': 'Coming soon', 'Tomt fack': 'Empty slot', 'Här kommer ett nytt spel.': 'A new game is coming here.',
  '▶ Spela': '▶ Play', 'Spelen': 'The games', 'Föregående': 'Previous', 'Nästa': 'Next', 'Inställningar': 'Settings', 'Appversion': 'App version',
  'Det här facket är tomt än så länge': 'This slot is empty for now', '—': '—',
  // Inställningar
  'Utseende och ljud': 'Look and sound', 'Ljud': 'Sound', 'Intro vid start': 'Intro at start', 'Scanlines (gammal tv)': 'Scanlines (old TV)', 'Retropixlar': 'Retro pixels',
  'Språk': 'Language', 'Hjälp': 'Help', 'Data': 'Data', 'Alla mina appar': 'All my apps', 'Om': 'About', 'Stäng': 'Close', 'Bekräfta': 'Confirm',
  'Bara inställningarna sparas, på den här enheten. När spelen kommer sparas deras rekord här också, med krypterad backup-fil.': 'Only the settings are saved, on this device. When the games arrive their records are saved here too, with an encrypted backup file.',
  'Radera all data': 'Delete all data', 'Radera all data?': 'Delete all data?', 'Inställningarna och språkvalet tas bort från den här enheten.': 'The settings and the language choice are removed from this device.',
  'Avbryt': 'Cancel', 'Radera allt': 'Delete everything',
  'Ny version finns': 'New version available', 'Ladda om': 'Reload', 'Något gick fel': 'Something went wrong',
}, [
  [/^Fack (\d+)$/, 'Slot $1'],
  [/^Tomt fack (\d+)$/, 'Empty slot $1'],
  [/^Game ideas (\S*)\. Flera egna spel på en skiva, med egen grafik som ritas i appen och ljud som skapas i koden\. Ingen data lämnar enheten\.$/, 'Game ideas $1. Several original games on one disc, with graphics drawn in the app and sounds made in code. No data leaves the device.'],
]);
