# Chronica Athleta

*Flexibler Multisport-Trainingsplaner* – Teil der Chronica-Tools.

Mobil-optimierte Web-App (PWA, am Desktop mit Seitenleiste und zwei Spalten) für Laufen, Rad, Schwimmen, Kraft, Teamsport, Yoga/Mobility und Wiedereinstieg nach Verletzung.
Ein **Wizard** erfasst dein Ziel (frei formuliert, die KI füllt vor und fragt nach), erstellt einen Plan für den von dir gewählten Zeitraum –
und der Plan bleibt danach **flexibel**: Einheiten tauschen (z. B. Cardio statt Kraft), verschieben, kürzen, auslassen oder Spontanes eintragen –
der Rest der Woche rechnet sich automatisch neu.

## Funktionen

| | |
|---|---|
| **Plan-Wizard** | Freitext-Ziel → die KI füllt aus, was sie erkennt; gefragt wird nur noch, was fehlt → Zusammenfassung zum Bestätigen → Vorschau mit Phasen und erster Einheit. Ohne Freitext/KI der volle Ablauf |
| **Phasen & Last** | Grundlage → Aufbau → Spezifisch → Tapering (bei Event) bzw. Fundament/Aufbau/Festigung; Entlastungswoche alle 4 Wochen; Wochenlast steigt höchstens ~10 % |
| **Flexibel** | Tauschen (Kraft ↔ Cardio …), Verschieben, Kürzer/Länger, Auslassen, Hinzufügen, „Woche anpassen“ (nur bestimmte Tage frei). Ausgefallene Kraft wird als 20-Min-Kraft-Snack nachgeholt, verpasste Last höchstens +25 % auf lockere Einheiten verteilt, zu viel Last kürzt den Rest der Woche, keine harten Einheiten hintereinander |
| **Dauerhafte Änderungen** | Per Coach-Chat oder Einheit → „Diese Art dauerhaft ersetzen“: Einheitsarten (z. B. Fußballtraining) bis zu einem Datum aus dem Plan nehmen; wird bei jeder Anpassung beachtet, unter Plan jederzeit entfernbar |
| **Sportarten ausschließen** | Unter Plan → „Sportart ausschließen“ (oder per Coach-Chat): eine oder mehrere Sportarten für den ganzen Plan oder einen Zeitraum aus dem Plan nehmen; Einheiten werden ersetzt, Yoga entfällt, beim Entfernen der Regel kommt alles zurück. Neu: Bouldern / Klettern als Sportart (Technik- und Projekt-Einheiten, Garmin-Import) |
| **Übungsanleitungen** | Zu jeder Kraftübung ein aufklappbares „So geht's“: benötigtes Material, Ausführung in Schritten, typische Fehler und ein Tipp (z. B. Rumänisches Kreuzheben) |
| **Übungen beim Loggen hinzufügen** | Beim Training loggen lassen sich Übungen aus der Bibliothek (passend zu deinem Equipment), eigene Übungen und Ausdauer (Joggen/Rad fahren, indoor und outdoor, mit Zeit und Distanz) ergänzen; sie werden mit Sätzen gespeichert, vom Coach ausgewertet und gehen in die Progression ein |
| **Garmin zählt automatisch** | Von Garmin erfasste Aktivitäten (Laufen, Rad, Schwimmen, Yoga …) werden beim Öffnen/Sync der passenden Einheit zugeordnet oder als zusätzliche Einheit angelegt und zählen in Wochenlast, Statistik, Fortschritt und Auszeichnungen. Manuell beim Loggen eingetragenes Joggen/Rad zählt ebenfalls, aber nie doppelt neben einer Garmin-Aktivität desselben Tags |
| **Spielelemente (optional)** | Im Profil einschaltbar, standardmäßig aus. Unter Fortschritt: Level mit Erfahrungspunkten (Erholung zählt mit), drei Wochen-Quests aus deinem Plan, Wochen-Serie mit Schonfrist (eine ausgefallene Woche pro Monat bricht die Serie nicht), persönliche Bestwerte (mit Hinweis nach dem Training), Fähigkeiten je Sportart und die Reise durch die Planphasen mit Countdown. Alles wird aus deinen Daten berechnet, keine Strafen |
| **Streckenreise & Gewichtsvergleiche (Spielelemente)** | Deine Gesamtstrecke (Laufen, Rad, Schwimmen …) wandert auf einer bekannten Route (Jakobsweg, Sylt–Zugspitze, einmal um die Erde, zum Mond) mit Etappen und Meldung beim Erreichen. Das insgesamt bewegte Kraft-Gewicht wird mit Dingen verglichen (Klavier, Elefant, Blauwal, Eiffelturm …), ebenso dein schwerstes Gewicht |
| **Abwechslungsreiche Pläne** | Teamsport-Pläne (Fußball) bestehen aus Technik, Ausdauer, Schnelligkeit/Agilität, intensiver Kondition und Kraft (Beine/Ganzkörper im Wechsel, mit Nordic Curl und Copenhagen Plank); die Gewichtung folgt den Phasen, auch im Wiedereinstieg. Yoga/Mobility kommt immer als Ergänzung, wenn ein Tag frei ist |
| **Sportartspezifischer Aufbau & KI-Wochenentwurf** | Lauf (Fahrtspiel, Bergläufe, Tempo, Intervalle), Rad (Trittfrequenz/Kraftausdauer), Schwimmen, Bouldern (Ausdauer) und Kraft (Rotation Ober-/Unterkörper/Ganzkörper/Rumpf) wechseln von Woche zu Woche. Im Assistenten schlägt die KI (`plan_design`) den Wochenaufbau je Phase vor; die Engine prüft jede Woche (Sportarten, Anzahl Tage, harte Einheiten je Level/Phase, Wiedereinstieg ohne Intensität) und fällt bei ungültigen Phasen auf den regelbasierten Planer zurück. |
| **Training selbst bauen** | „Training hinzufügen“ → „Selbst bauen“: Name, Datum, Dauer, beliebige Übungen (Kraft, Körpergewicht, Zeit, Joggen/Rad mit Zeit & Distanz) mit Sätzen/Wiederholungen und Reihenfolge. Der Inhalt bleibt bei Plananpassungen unverändert, die Belastung fließt ins Wochenziel. |
| **Muskel-Schema** | Schematische Körperansicht (vorn/hinten) mit den beanspruchten Muskeln: beim Planen und im Selbst-bauen-Modus nach den geplanten Sätzen, nach dem Training nach den tatsächlich geloggten Sätzen. Ausdauer- und Teamsport nach Sportart. Eigene Übungen werden über den Namen zugeordnet. |
| **Coach ändert den Plan** | Der Coach kennt den Wochenplan und die Bausteine der nächsten 4 Wochen und schlägt konkrete Änderungen vor: Einheiten wiederkehrend aufnehmen, einzelne Einheit hinzufügen, Art ersetzen oder ausschließen, Plan mit anderen Tagen/Sportarten/Dauer neu aufsetzen. Übernommen wird erst nach deiner Bestätigung |
| **Entwürfe** | Eingaben beim Loggen werden laufend gespeichert und nach versehentlichem Schließen wiederhergestellt |
| **Garmin zuerst** | Dauer/Distanz alternativer Einheiten (Laufen, Rad …) werden aus den eigenen Garmin-Aktivitäten vorgeschlagen; nur Kraft wird manuell erfasst |
| **Empfehlungen** | Nach mindestens 5 Einheiten (und danach alle 5) erscheint ein Pop-up mit gezielten Verbesserungen aus Verlauf und Garmin-Daten, optional mit KI-Fokus |
| **Mehrere Pläne** | Pläne umbenennen, löschen, speichern; immer nur einer aktiv (Profil → Trainingspläne) |
| **KI-Coach nach dem Training** | Mehr Gewicht / mehr Wiederholungen / halten / reduzieren pro Übung, Hinweise zu Tempo, Pausen, Erholung. Regeln (Double Progression, Schmerz-/RPE-/Garmin-Bremsen) sind immer aktiv; KI-Vorschläge werden darauf begrenzt (max. +10 % Gewicht) |
| **Coach-Chat** | Fragen zu Training, Erholung und Plan; der Coach kennt nächste und letzte Einheiten, Erholung, Belastung, VO₂max und Kraftziele. Er kann Änderungen an der nächsten Einheit **vorschlagen** (tauschen, auslassen, kürzen/verlängern, heute machen) – ausgeführt wird nur nach deiner Bestätigung |
| **Yoga/Mobility** | Wird automatisch eingeplant, wenn sinnvoll (Wiedereinstieg/Gesundheit, Entlastungswochen, viel Kraft oder viele Schlüsseleinheiten, bei niedriger Erholung statt Training), mit Ablauf aus Positionen, Dauer und Hinweisen |
| **Anpassung an Alltag und Erholung** | Garmin-Aktivitäten werden automatisch übernommen (die Woche passt sich an); eigene Trainingsbereitschaft aus Schlaf, HRV, Ruhepuls, Body Battery, Schritten und Belastung passt die heutige Einheit an. Der Fokus liegt auf der nächsten Einheit, Späteres ist vorläufig |
| **Statistiken und Auszeichnungen** | Summen, Vergleich zum Vormonat, Belastungsverhältnis, Intensitätsverteilung, Kraft-Volumen und Steigerungen, Schritte, Schlaf, Ruhepuls, VO₂max. Auszeichnungen werden nur angezeigt, wenn sie erreicht sind |
| **Garmin (eigener Account)** | Jeder Nutzer trägt im Profil seinen *eigenen* Garmin **Personal API Key** ein (offizielle API, kein Passwort). Der Key wird geprüft und verschlüsselt gespeichert; die App holt Aktivitäten, Trainingseffekt, Schlaf, HRV, Ruhepuls und Body Battery. Auffällige Erholung bremst Steigerungen; nicht geplante Aktivitäten lassen sich mit einem Tipp übernehmen. **Stand:** gebaut und mit Fake-Garmin getestet, aber noch nicht gegen einen echten Account bestätigt (Diagnose-Button im Profil) |
| **Konten** | Supabase Auth (E-Mail/Passwort), Daten per Row Level Security strikt je Konto getrennt, Export als JSON, Konto löschen |
| **Nur kostenlose Dienste** | Supabase Free, Vercel Hobby, KI über kostenlose Anbieter (Groq/Gemini/OpenRouter), keine Bezahl-APIs |

## Architektur

```
Browser (statisch, kein Build)                 Vercel (kostenlos)                 Supabase (kostenlos)
  index.html · js/ · engine/ · styles/   ──►   api/ai.js      (KI-Proxy)    ──►   Auth · Postgres + RLS
  Preact+htm lokal in vendor/                  api/garmin.js  (Personal API)      garmin_links (verschlüsselter Key)
        │                                              │
        └── supabase-js (Konto, Daten) ────────────────┴──► KI-Anbieter (Groq/Gemini/…)
```

* `engine/` – reine Logik ohne UI (Planung, Anpassung, Auswertung, Garmin-Auswertung); mit Tests.
* `js/` – Store, Datenadapter (Supabase / lokaler Demo-Modus), Oberfläche.
* `api/` – serverlose Funktionen: `ai.js` (KI-Proxy: feste Prompts, Login-Pflicht, Tageslimit) und `garmin.js` (Garmin Personal API: Key prüfen, verschlüsselt speichern, Daten abrufen, Diagnose). `_lib.js`/`_garmin-map.js` = Helfer.
* `supabase/migrations` – Schema + Zeilenschutz; `supabase/tests` – Prüfung gegen lokales Postgres.
* `tools/` – Garmin-Export-Skript (Fallback) und archivierte inoffizielle Garmin-Anbindung.

## Schnellstart

* **Ohne Einrichtung (Demo-Modus):** `config.js` leer lassen → App läuft mit lokalen Daten, regelbasiertem Coach und Datei-Import für Garmin. Lokal starten: `python3 -m http.server 8000` → <http://localhost:8000>.
* **Mit Konten, KI & Garmin:** siehe **[docs/SETUP.md](docs/SETUP.md)** (ca. 20 Minuten, alles kostenlos).

## Tests

```bash
npm test                              # Engine, KI-Proxy, Store/Adapter (Node ≥ 20)
# optional (archivierte inoffizielle Garmin-Anbindung): python -m unittest tools/garmin_unofficial/test_garmin_api.py
./supabase/tests/run-local.sh         # Migration + Zeilenschutz gegen lokales PostgreSQL
```

## Grenzen / ehrliche Hinweise

* **Garmin:** Pfade stammen aus der Swagger-Übersicht der Personal API; Query-Parameter und Feldnamen der Antworten sind aus dem bekannten Garmin-Connect-Datenmodell abgeleitet und **noch nicht gegen einen echten Account bestätigt**. Der Mapper liest tolerant, der Diagnose-Button im Profil zeigt die echte Struktur. **Nutzungsbedingungen:** Garmin bietet die Personal API für den *persönlichen Gebrauch* an und schließt kommerzielle Anwendungen mit mehreren Endnutzern aus – diese App ist für private, nicht-kommerzielle Nutzung gedacht (Kreis: du/Familie). Für einen öffentlichen Dienst wäre das Garmin Connect Developer Program nötig. Keys laufen nach 30/90/180/365 Tagen ab; die Access-Tokens (24 h) holt die App bei jedem Sync neu.
* **Kostenlose KI:** Kontingente und Modelle der Anbieter ändern sich; bei Ausfall/Limit arbeitet der Coach regelbasiert weiter.
* **Medizinisch:** Die App ersetzt keine Untersuchung oder Freigabe durch Arzt/Sportphysio. Im Wiedereinstiegs-Modus wird nur bei dokumentiertem Schmerzwert gesteigert.

## Aufrufe zählen

Das Tool meldet Seitenaufrufe an Vercel Web Analytics; der Hub Chronica Atrium zeigt sie an. Es werden keine Cookies gesetzt. Suchparameter, #-Teile und Kennungen in der Adresse werden vor dem Senden entfernt.

1. Vercel → Projekt → **Analytics → Enable**
2. **Deployments** → oberster Eintrag → **Redeploy**

- [ ] Nach einem Besuch der Seite erscheint in Vercel unter **Analytics** ein Aufruf.
