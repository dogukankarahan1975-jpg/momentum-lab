# Einrichtung auf dem iPhone (einmalig, ca. 20 Minuten)

Du brauchst: Safari, die Datei `momentum-lab.zip` (in „Dateien“ gespeichert) und ein kostenloses GitHub-Konto.

## 1. Projekt anlegen
1. Safari: **github.com/new** öffnen (angemeldet).
2. Repository name: `momentum-lab`
3. **Public** auswählen.
4. Haken bei **Add a README file** setzen.
5. **Create repository** antippen.

## 2. Code hochladen
1. In Safari links in der Adressleiste **aA** antippen → **Desktop-Website anfordern**.
2. Im Projekt: **Add file** → **Upload files** → **choose your files** → **Datei auswählen** → `momentum-lab.zip`.
3. Unten **Commit changes** antippen.

## 3. Website einschalten
1. Im Projekt oben **Settings** → links **Pages**.
2. Bei **Build and deployment → Source** die Option **GitHub Actions** wählen.

## 4. Datenlauf einrichten
1. Zurück zu **Code** → **Add file** → **Create new file**.
2. Als Dateiname eintippen: `.github/workflows/momentum-lab.yml`
3. Den Workflow-Text einfügen (aus dem Chat oder `docs/workflow/momentum-lab.yml`).
4. **Commit changes…** → **Commit changes**.

Der erste Lauf startet sofort (Reiter **Actions**). Er dauert 20–40 Minuten, weil alle Kurse seit 2000 geladen und der Backtest gerechnet wird. Ein grüner Haken bedeutet fertig.

## 5. App installieren
1. Safari: `https://DEIN-BENUTZERNAME.github.io/momentum-lab/`
2. **Teilen** → **Zum Home-Bildschirm** → **Hinzufügen**.
3. Die App **nur über das neue Symbol** öffnen (Safari und App haben getrennte Speicher).
4. In der App: Zahnrad → **Dauerhaften Speicher anfordern**.

## Alltag
- **Haltedauer:** Beim Erfassen eines Kaufs wählst du „Wie lange willst du halten?“ (Verkaufssignal der App, 6 oder 12 Monate) und ob im Minus bis ±0 gewartet wird. Depot → „Verkaufstermine in den Kalender“ legt Kalender-Erinnerungen an. Am Termin zeigt das Depot „Verkaufen“ oder „Halten bis ±0“.
- **Kauf-Rechner** (Depot → Kauf-Rechner): Einstand und Gutschrift der Verkäufe eintragen, dazu neues Geld. Der Rechner zeigt den Gewinn und den Betrag je neuer Aktie nach 1 € Gebühr.
- **Monats-Screening-Erinnerung:** Einstellungen → Erinnerungen.
- **Top 10 → Backtest → Simulator:** Strategien antippen, Budget, Dynamik, Gebühren, Spread und Haltedauer einstellen. Darunter steht, was aus dem Geld geworden wäre (vor und nach Steuern), Jahr für Jahr mit Bestand, und welche Aktien in jedem Monat auf der Liste standen.
- **Aufbau der App:** Unten vier Reiter: **Übersicht** (Chart und „Markt heute“), **Top 10** (Listen, „Screening starten“ und „Backtest“), **Depot**, **Signale**. Längere Erklärungen stehen hinter „ⓘ …“ zum Aufklappen.
- **Übersicht:** Oben wählst du MSCI World, All World, S&P 500 oder „Mein Depot“ und den Zeitraum (1M bis 10J). „Markt heute“ fasst den letzten Handelstag in einfachen Worten zusammen (nur gemessene Zahlen); „Details“ zeigt Gewinner, Verlierer und alle Branchen.
- **Top 10 → Screening starten** prüft den neuesten Datenstand, zeigt Stage 1 und Stage 2 und bewertet dein Depot.
- **Top 10 → Backtest → Simulator → „Beste Kombination finden“:** Strategie wählen (z. B. „Minimum Score ab 3“; den Wert stellst du oben bei „Mindest-Score“ ein). Die App rechnet alle Kombinationen aus Screening-Häufigkeit und Haltedauer und sortiert nach der Rendite pro Jahr nach allem. „Vorsichtig“ sortiert nach dem schlechtesten Startmonat, also ohne Timing-Glück. Eine Zeile antippen übernimmt die Kombination oben.
- **Simulator → „In roten Phasen“:** testet, was passiert wäre, wenn du in schwachen Marktphasen nicht screenst und stattdessen den S&P-500- oder MSCI-World-ETF besparst. Danach siehst du in Rangliste und Robustheit, ob es geholfen hätte.
- **Verkaufen, wenn der Momentum-Score fällt:** Im Simulator bei „Wie lange werden Aktien gehalten?“ → „Bis der Momentum-Score unter die Verkaufsgrenze fällt“, darunter die Grenze (z. B. 3). Im Depot beim Kauf bzw. Position → „Bearbeiten“ → Haltedauer „Bis der Momentum-Score unter eine Grenze fällt“. Die App zeigt dann „VERKAUFEN“, sobald der Score am letzten Monatsende unter der Grenze liegt. Am besten einmal im Monat nach dem Monatsende ins Depot schauen, dann stimmt die Wirklichkeit mit dem Backtest überein.
- **Simulator → „Kauftag“:** „Am 15.“ rechnet so, als würdest du die Liste vom Monatsende erst am 15. kaufen und verkaufen.
- **Simulator → „Robustheit“:** zeigt für die eingestellte Kombination jeden Zeitraum ab 3 Jahren gegen den S&P-500- oder MSCI-World-ETF (grün = besser, rot = schlechter). Seitlich wischen für weitere Endjahre.
- **Robustheit → „Rangfolge berechnen“:** alle Kombinationen nach der Zahl der gewonnenen Zeiträume sortiert (umschaltbar auf „um ≥ 3 %“). „Mit anderen Monaten“ zeigt, ob der Platz nur am Kaufmonat hing.
- **Aktuelle Daten:** Der Datenlauf rechnet von selbst jede Nacht von Montag bis Freitag nach US-Börsenschluss (fertig meist zwischen 0 und 2 Uhr; einmal im Monat und nach Updates 1–2 Stunden später), auch wenn du die App wochenlang nicht öffnest. Öffnest du das Screening (Top 10 → Screening starten) und es gibt neuere Kurse als bei deinem letzten Screening, startet es von selbst. Kommt die App aus dem Hintergrund zurück, lädt sie neue Daten automatisch nach (in Eingabemasken erscheint stattdessen oben „Neue Daten – tippen zum Anzeigen“).
- **Top 10 → Stage 2 Rangfolge**: dieselben Top-10-Kandidaten, sortiert nach der Chance, dass das Momentum weiterläuft (Score 0 bis 10). Die ersten 5 tragen „Top 5 – kaufen“. Tippe eine Aktie an, um jedes Signal mit Studie zu sehen. **Top 10 → Stage 1** zeigt die ursprüngliche Momentum-Liste. Die App merkt sich die zuletzt gewählte Ansicht.
- **Aktie antippen**: Stage-2-Details mit aufklappbaren Abschnitten (Momentum, Gewinne, Trend, Fundamentaldaten, Bewertung und Risiko), Begründungen und Quellen.
- **Nach dem Update auf Stage 2 v2**: Bis der nächste Datenlauf fertig ist, zeigt Stage 2 einen Hinweis statt einer Rangfolge. Fehlen bei einer Aktie Analystendaten, steht „nur Kursteil“ dabei.
- **Backup**: Zahnrad → **Backup exportieren** → **In Dateien sichern** (iCloud Drive). Die App erinnert dich.
- **Wiederherstellen**: Zahnrad → **Backup importieren**.

## Updates
Neue Version = neue `momentum-lab.zip` wie in Schritt 2 hochladen. Der Datenlauf installiert sie automatisch und veröffentlicht die App neu. Deine Depotdaten bleiben unberührt, denn sie liegen nur auf dem iPhone.

## Wenn etwas nicht klappt
- **Actions zeigt ein rotes ×:** Lauf antippen → fehlgeschlagenen Schritt öffnen → Screenshot an Claude schicken.
- **App zeigt „Datenlauf fehlgeschlagen“:** Die App zeigt die letzten gültigen Daten mit Warnung. Meist erledigt sich das beim nächsten Lauf. Manuell starten: Actions → Momentum Lab → **Run workflow**.
- **Zeitplan pausiert (60 Tage ohne Aktivität):** Actions → Momentum Lab → **Enable workflow**.
- **Aktie gibt es bei Trade Republic nicht:** Aktie öffnen → ganz unten „Gibt es bei Trade Republic nicht“. Sie verschwindet aus Top 10, Stage 2 und Simulator, der nächste Kandidat rückt nach. Wieder einblenden unter Einstellungen.
- **Zurück zu nur Industrieländern (MSCI World):** Im Repository `config/universe.txt` öffnen → Stift-Symbol → `acwi` durch `world` ersetzen → Commit changes. Der nächste Datenlauf startet automatisch.
- **Aktie im Depot ohne Kurs:** Sie ist nicht im untersuchten Index. Trage ihr Yahoo-Symbol in `config/watchlist.txt` ein (Projekt → Datei → Stift-Symbol) oder pflege den Kurs manuell in der App.
