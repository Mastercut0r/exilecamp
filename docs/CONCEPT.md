# PoE 2 Hybrid Build & Support Planner – Konzept

> **Status:** Konzept v0.2 (MVP-Weiterentwicklung)  
> **Zielgruppe:** Erst für den eigenen Einsatz beim ersten PoE-2-Durchlauf, architektonisch vorbereitet für Open Source.

---

## 1. Vision & Problemstellung

*Path of Exile 2* bietet enorme Freiheiten bei Skills, Support-Gems und dem passiven Skillbaum – lässt Spieler bei der Auswahl aber weitgehend allein. Bestehende Tools bedienen andere Bedürfnisse:

| Tool-Typ | Beispiel | Fokus |
| :--- | :--- | :--- |
| **Build-Guides** | Maxroll, Mobalytics | Fertige Meta-Builds zum Nachbauen |
| **Meta-Statistiken** | poe.ninja | Was die Top-Spieler im Endgame nutzen |
| **Min-Max-Rechner** | Path of Building 2 (PoB2) | Exakte DPS-/EHP-Optimierung bis ins letzte Prozent |
| **Diese App** | **Hybrid Build & Support Planner** | **Exploratives Build-Design (Makro) + fundierte Support- & Notable-Entscheidungen inkl. Spielgefühl (Mikro)** |

**Kernprinzip:** Die App schränkt Kreativität nicht ein, sondern strukturiert Entscheidungen – mit **DPS als einem Indikator unter mehreren** (neben AoE/Clear, Spielgefühl/Speed, Kontrolle/Ailments, Synergien und Kosten/Trade-offs).

---

## 2. Architektur-Leitplanken

1. **Client-Only Web-App (kein Backend nötig):**
   - Alle Berechnungen (PoB2-Code-Import, Support-Kompatibilität, Kombo-Graph, Varianten-Vergleich, Skillbaum-BFS) laufen komplett im Browser.
   - **0 € Hosting** (GitHub Pages / Cloudflare Pages / Vercel), `localStorage` + JSON-/URL-Export.
   - Lokal mit einem Befehl startbar (`pnpm install && pnpm dev`).
2. **Automatisierte Spieldaten aus Open-Source-Quellen:**
   - Ein `data-sync`-Skript bezieht Skillbaum, Gems, Skill-Tags und Support-Regeln direkt aus dem Open-Source-Repository [`PathOfBuildingCommunity/PathOfBuilding-PoE2`](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) und kompiliert sie in kompaktes JSON.
   - Kein manuelles Nachpflegen von hunderten Gems bei neuen Patches.
3. **Regelbasierte + kuratierte „Spielgefühl“-Schicht (PR-freundlich):**
   - ~80–85 % der Effekte und Kombo-Beziehungen werden regelbasiert aus den Spieldaten abgeleitet.
   - Eine dünne, menschenlesbare YAML-Schicht (`data/curated/`) ergänzt qualitative Bewertungen (*Spielgefühl, Clear-Qualität, spezielle Trade-offs, Kombo-Tipps*) – per Schema validiert und ideal für spätere Community-PRs.

---

## 3. User Journey & Kern-Workflows

Die App arbeitet als **hybrider Planner mit zwei verbundenen Zoom-Ebenen (Makro ↔ Mikro)** plus **Notable-Advisor** für den passiven Skillbaum.

### Phase 1: Kontext & Build-Profil
- **Einstieg A (Neuer Charakter):** Klasse und grobe Ausrichtung wählen. Die Aszendenz kann warten (*Später entscheiden*).
- **Einstieg B (Import):** PoB2-Export-Code einfügen → Vorschau → neues Build mit Klasse, Aszendenz, Level, geskilltem Baum sowie Skills und Supports. Aus den Werten der geskillten Knoten leitet der Planer Fokus-Tags ab, die man vor dem Anlegen und später im Profil ändern kann. Was nicht übernommen wird (z. B. unbekannte Knoten oder Gems, weitere Bäume, Ausrüstung), steht in der Vorschau. Ein vorhandenes Build überschreibt der Import nie. Links ruft er nicht ab.
- **Ergebnis:** Ein transparentes, **editierbares Build-Profil** (z. B. *Shapeshift · Cold · Melee · Armour/ES*), das Vorschläge vorsortiert, aber niemals Optionen sperrt.
- **Vier Profilbereiche & explizite Prioritäten:** Alle 38 Katalog-Tags sind eindeutig den vier Bereichen **Identität** (Archetyp/Form + `Melee`/`Ranged`/`Spell`), **Schaden** (5 Schadenstypen), **Synergien** (Ailments/Synergien + ergänzende Spielstil-Eigenschaften) und **Defensive** (6 Defensiv-Tags) zugeordnet. Über das optionale Schema-v1-Feld `profilePriorities` (`primaryIdentity`, `primaryDamage`) lassen sich Hauptziele explizit speichern, ohne `focusTags` umzusortieren; fehlende Prioritäten werden deterministisch abgeleitet (konkrete Form vor Oberbegriff, dann feste Katalogreihenfolge).

**Planungsablauf für M4** Im frei editierbaren Profil beschreibe ich, was ich spielen möchte. Klasse und Wolf reichen für den Einstieg. Schaden, Synergien, Defensive und Prioritäten kann ich später ergänzen oder ganz offenlassen. Wer möchte, prüft hier die Breite der offensiven Ziele. Die Anzeige fasst die Domain-Stufen neutral zusammen. Offen bleibt offen, „focused“ ergibt „Klarer Schwerpunkt“, alle weiteren Stufen „Mehrere Schwerpunkte“. Nur Ziele, Prioritäten und der feste Katalog fließen ein. Begriffshilfen erklären ausgewählte Tags. Das Board prüft die Umsetzung. Es gibt keinen Pflichtassistenten und keine Mindestzahl an Zielen. Auch mit leerem Profil kann ich direkt auf dem Board planen.

Vom Board kann ich jederzeit ins Profil zurückkehren. Direkte Auswahlen im Profil gelten sofort. Vorschläge im Board-Coach erfordern eine Bestätigung und lassen sich dort verwerfen. Slots, Rollen, Spirit, Varianten, Supports und importierte Baumknoten bleiben erhalten. Weder ein Vorschlag noch die Auswertung einer Belegung setzt automatisch Ziele. Bestehende Pläne bleiben clientseitig im Schema v1 erhalten.

### Phase 2: Makro-Board (Build-Architektur & Kombo-Loop)
Auf der oberen Ebene wird der **Gameplay-Loop** des Builds entworfen – orientiert an realen PoE-2-Builds (typischerweise **7–12 Skills**, z. B. Werwolf: *Shred*, *Lunar Assault*, *Cross Slash*, *Arctic Howl*, *Pounce*, *Frost Bomb*, *Herald of Ice*, *Overwhelming Presence*):
- **Zwei natürliche PoE-2-Bereiche statt starrer Rollen-Schubladen:**
  - **Aktive Skills (`active`):** Frei hinzufügbare Hotbar-Skills (Angriffe, Zauber, Kriegsschreie, Male, Flüche, Totems, Utility) ohne starre Obergrenze.
  - **Spirit & Dauerhafte Buffs (`spirit`):** Automatisch aus den Spieldaten erkannt (`spiritReservation > 0`, `Persistent`, `Aura`, `Herald`, `Meta`), inkl. **Spirit-Budget-Summe** aller belegten Spirit-Skills im Build.
- **Automatisch vorgeschlagener, frei änderbarer Support-Fokus pro Skill:**
  - Jeder Skill (in **beiden** Bereichen) erhält beim Hinzufügen deterministisch genau **1 primären Support-Fokus** (`clear`, `setup`, `payoff`, `utility`), der das Support-Ranking steuert und jederzeit manuell geändert werden kann (z. B. *Herald of Ice* als Spirit-Skill mit Fokus `payoff` oder `clear`, *Overwhelming Presence* mit `utility`).
  - Perspektivisch erweiterbar für spätere kombinierbare Multi-Fokus-Tags pro Skill.
- **Top-Down-Skill-Auswahl:** Geführter Trichter über Archetyp/Form (z. B. *Druid → Shapeshift → Bear / Wolf / Wyvern*), Schadenstyp und optionalen Bereichs-Hinweis (`active` / `spirit`) – ohne Pflicht-Rolle.
- **Producer → Consumer Kombo-Beziehungen:**
  - Jeder Skill trägt Mechanik-Schnittstellen (`Produces`, z. B. `Freeze`, `Armour Break`, `Rage`, `Charges` und `Consumes / ScalesWith`, z. B. `SkillConsumesFreeze`, `ConsumesFullyBrokenArmour`, `Payoff`).
  - Die App erkennt offene Bedingungen (*„Dein Payoff-Skill braucht `Freeze` – passende Setup-Skills oder Supports anzeigen“*).

#### Zwei unabhängige Fragen auf dem Board (M4)

1. **Zielerfüllung – Welche meiner Ziele kommen im Plan vor?** [#119](https://github.com/Mastercut0r/path-of-exile-2/issues/119) betrachtet jedes gewählte Ziel einzeln. Ein **Katalogtreffer** wie Lunar Assault ist eine Möglichkeit. Erst der eingeplante Skill belegt Wolf und Kälte. Auch ein Support der aktiven Variante kann ein Ziel belegen. Die Erklärung nennt Slot und Quelle sowie etwaige Bedingungen. Mehrere Quellen für dasselbe Ziel zählen einmal. Primärziele bleiben erkennbar.
2. **Mechanische Stimmigkeit – Wie greifen die eingeplanten Teile ineinander?** [#120](https://github.com/Mastercut0r/path-of-exile-2/issues/120) prüft nur belastbare Zusammenhänge der Belegung. Ein Payoff ohne bekannte Quelle lässt eine **Planungsaufgabe** offen. Ein manueller Setup-Zauber in Wolfsgestalt liefert einen **bedingten Hinweis**, wenn der nötige Setwechsel ungeklärt ist. Ein **konkreter Widerspruch** liegt etwa vor, wenn der eingeplante Hauptangriff die ausdrücklich dafür gewählte Form ausschließt. Der Angriff kann trotzdem das Schadensziel belegen.

**Offen** bedeutet, dass für ein prüfbares Ziel noch eine Quelle fehlt, etwa Kälte vor der Skillwahl. **Nicht beurteilbar** bedeutet, dass Daten oder Regeln fehlen, etwa bei einer unbekannten Skill-ID, eigenen Tags oder unmodellierter Defensive. Beides ist kein Widerspruch. Eine typische Quelle aus den [Profilregeln](PROFILE_RULES.md) allein belegt keine Anwendung. Es gibt keine Gesamtpunktzahl, DPS-Prognose oder Spielbarkeitsgarantie.

#### Entscheidungstabelle für die Vorwärtsplanung

| Planstand | Sichtbare Aussage | Mögliche Aktion | Zurückzuhaltendes Urteil |
| --- | --- | --- | --- |
| Leeres Profil und leeres Board | Noch keine Ziele oder Belege | Spielidee formulieren oder direkt Skills wählen | Keine Quote wie 0/0 oder 100 %, keine Mechaniknote |
| Nur Klasse und Wolf | Wolf ist gewünscht, der Hauptangriff bleibt offen | Wolf-Skills ansehen oder frei weitersuchen | Keine unterstellte Schadensart oder Warnung wegen fehlender Skills |
| Ziele ohne belegte Slots | Wolf und Kälte sind offen. Lunar Assault ist eine Option. | Skill einplanen oder Ziele überarbeiten | Leere Slots und Katalogtreffer zählen nicht. Keine mechanische Bewertung oder Warnung |
| Erster belegter Slot | Lunar Assault belegt Wolf und Kälte. Nur Beziehungen mit Bezug zum Slot sind prüfbar. | Setup ergänzen oder den Skill im Mikro öffnen | Kein Gesamturteil über übrige Ziele oder den ganzen Loop |
| Aktive Support-Variante | Ein passender Support kann Schock bedingt belegen. Beim Wechsel entfällt sein Beitrag. | Varianten vergleichen, aktivieren oder die Quelle entfernen | Keine Anrechnung inaktiver Varianten oder garantierte Auslösung |
| Fehlende Katalogdaten | Der Beitrag des unbekannten Skills ist nicht beurteilbar. Andere Belege bleiben sichtbar. | Zuordnung prüfen oder weiterplanen | Kein Konflikt aus der Datenlücke |
| Optionaler Baum | Ohne bekannte Rauschquelle bleibt die Versorgung offen. Ein validierter importierter Knoten kann sie unter passender Bedingung belegen. | Skill, Support oder freiwillig Baum als Quelle prüfen | Keine Importpflicht, keine Aussage über unbekannte Ausrüstung oder Häufigkeit |
| Spätere Zieländerung | Nach Bestätigung wird dieselbe Belegung gegen die neuen Ziele geprüft. | Zum Profil zurückkehren, Änderung bestätigen oder verwerfen | Keine automatische Anpassung der Belegung oder Umdeutung der Absicht |

#### Zwei Nutzerwege

- **Wolf und Kälte.** Ich starte als Druide mit Wolf, ergänze Kälte und plane Lunar Assault als Hauptangriff ein. Beide Ziele sind belegt. Für Frost Bomb als Setup erklärt das Board den möglichen Nutzen von Exposure und lässt den manuellen Wechsel bei aktivem Talisman offen. Im Mikro vergleiche ich Supports für Lunar Assault. Zurück im Profil bestätige ich Einfrieren als weiteres Ziel. Beide Slots und ihre Varianten bleiben erhalten. Das Board kann Lunar Assault als Quelle nennen, die tatsächliche Auslösung bleibt offen.
- **Zauber und Blitz.** Ich wähle Zauber und Blitz und finde Arc im Katalog. Erst im Slot belegt Arc beide Ziele. Ich ergänze Schock im Profil und bestätige. Blitz allein garantiert keinen Schock. Im Mikro vergleiche ich Arc mit und ohne Shock Conduction II. Der Support kann Schock auf nahe Gegner übertragen, wenn ich bereits ein Ziel schocke. Nur solange die Variante mit Shock Conduction II aktiv ist, zählt ihr Support als Beleg. Zurück im Profil erwäge ich Feuer statt Blitz und verwerfe die Änderung. Blitz bleibt Ziel. Auch bei einer späteren Bestätigung bliebe Arc samt Varianten erhalten und Feuer ohne passende Quelle offen.

### Phase 3: Mikro-Workbench (Skill & Support-Gem Labor)
Per Klick auf einen Skill im Makro-Board öffnet sich die Mikro-Ansicht **mit dem Makro-Kontext**:
- **Rahmenbedingungen:** Anzahl Support-Sockets (2–5), Filter nach `Tier` / `isLineage` sowie direkter Zugriff auf den **Support-Fokus** (`clear`, `setup`, `payoff`, `utility`) für aktive **und** Spirit-Skills.
- **Kompatible Supports nach Absicht gruppiert:**
  - *Schaden / Skalierung* (More Damage, Speed, Crit, Penetration)
  - *Fläche & Clear* (AoE, Splash, Chain/Fork, Projektile)
  - *Kontrolle & Synergien* (Freeze/Stun/Shock-Buildup, Exposure, Armour Break)
  - *Komfort & Defensive* (Mana, Leech, schnellerer Wind-up, Movement)
  - Gruppierung nach `gemFamily` (z. B. *Rapid Attacks I / II* zusammengefasst, um Duplikat-Rauschen zu vermeiden).
  - Kontext-Priorisierung: Für einen `Setup`-Skill rücken Buildup/Speed/AoE nach oben, für einen `Payoff`-Skill Burst/Multiplikatoren – unabhängig davon, ob es ein aktiver Skill oder ein offensiver Spirit-Skill (z. B. *Herald of Ice*) ist.
  - **Gewinn am Skill:** Die Reihenfolge folgt dem geschätzten relativen Gewinn für genau diesen Skill, der Fokus gewichtet nur die Bereiche. Die Karte zeigt eine grobe Klasse mit kurzem Grund, keine DPS. Modell und Annahmen stehen in `docs/SUPPORT_EVIDENCE.md` (#231).
- **Side-by-Side Varianten-Vergleich (2–3 Varianten):**
  - Vergleich über mehrere Dimensionen: *relativer Schadens-Faktor (Orientierungswert)*, *Speed/Spielgefühl*, *AoE/Clear*, *Kontrolle/Synergie*, *Mana-Kosten & Trade-offs*.
- **Rückkopplung ins Makro-Board:**
  - Aktive Variante fließt direkt ins Makro-Board zurück.
  - Supports, die neue Mechaniken hinzufügen (z. B. `Armour Break` oder `Exposure`), aktualisieren den Makro-Kombo-Loop automatisch.
  - Build-weite Übersicht bereits vergebener Supports.

### Phase 4: Passive Skill Tree – Baum-Planer (Entdecken → Merken → Route)
- Der Baum ist eine optionale Quelle für die Board-Prüfung. Alle Planungsphasen bleiben ohne Baumimport zugänglich. Das verbindliche Gesamtkonzept samt Arbeitspaketen steht in [#209](https://github.com/Mastercut0r/path-of-exile-2/issues/209).
- **1. Entdecken:** Notables und Keystones stehen mit Icon, Effekt-Tooltip und nachvollziehbarer Begründung im Mittelpunkt – getrennt in **Skill-/Kombo-Passung** (aus den gewählten Skills, aktiven Support-Varianten, Bedingungen und Profilprioritäten) und **Überleben** (aus den Defensivzielen des Profils). „Überleben“ steht als eigener Bereich vor „Schaden & Skills“, mit einer Gruppe und dem Abdeckungsstand pro Defensivziel. Unpassende Knoten bleiben unter *„Würde passen, wenn …“* samt fehlender Bedingung sichtbar.
  - **Suche nach Namen (#249):** Findet Notables und Keystones auf Deutsch und Englisch und nennt zu jedem genau ein Urteil mit Grund: *Passt gut*, *Passt teilweise*, *Allgemein nützlich*, *Würde passen, wenn …*, *Nicht beurteilbar* oder *Passt nicht*. „Allgemein nützlich“ heißen Knoten für Mana, Attribute, Bewegungstempo, Flasks, Charms oder Spirit, die fast jedem Build helfen, aber keinen Skill gezielt stützen. Sie erscheinen nur in der Suche, nicht in den Vorschlägen (#271). „Passt nicht“ gibt es nur, wenn etwas, worauf das Notable baut, im ganzen Build nachweislich fehlt – auch in Zweit-Skills, gesockelten Skills und Supports. Die Suche prüft strenger als die Vorschläge, ob ein Effekt den Skill wirklich erreicht.
- **2. Merken:** Spieler sammeln relevante Knoten in einer Merkliste mit zwei Stufen (*Muss* / *Wäre schön*) und sehen auf einen Blick, ob ihre Defensivziele abgedeckt sind. Geskillte Notables aus einem importierten Baum zählen dabei mit.
- **3. Route:** Ausgehend vom Klassen-Startknoten (oder importierten Baum) berechnet der Planer den günstigsten gemeinsamen Streckenplan zu den gemerkten Zielen (Steinerbaum: bis 9 Ziele exakt, darüber näherungsweise). Die Nummern zeigen die Reihenfolge beim Skillen: erst *Muss*, dann *Wäre schön*, und was auf dem Weg zum nächsten Ziel liegt, kommt vorher dran (#264). Dazu gibt es ein optionales **Punktelimit** (z. B. 20, 40 oder alle Punkte) und eine kompakte Positionskarte statt eines vollständigen Baum-Editors. Keine DPS- oder EHP-Schätzungen; nicht deutbare Effekte bleiben offen.
  - **Obergrenze für erhöhten Schaden (#279):** Der Tooltip nennt je Skill, was der erhöhte Schaden eines Knotens neben den übrigen Knoten der Route **höchstens** bringt: `Bonus / (100 % + Summe der übrigen Boni)`. Damit die Grenze gilt, zählen nur Boni, die den ganzen Treffer sicher betreffen und dieselbe Bedingung haben. Boni auf eine Schadensart zählen nur neben einem Bonus auf dieselbe Schadensart, weil Ausrüstung andere Schadensarten hinzufügen kann. Bekannter verringerter Schaden wird immer abgezogen. Urteil und Reihenfolge bleiben unberührt.

#### Aszendenz als Teil des Ablaufs (#321)

Die Aszendenz ist keine Startfrage. Der Weg führt so durch die Tabs:

1. **Build-Profil:** Ohne Wahl steht dort *Später entscheiden*. Wer schon entschieden hat, wählt sie gleich.
2. **Makro-Board:** Gibt es einen Skill mit Schaden, aber noch keine Aszendenz, führt ein neutraler Hinweis zum Vergleich.
3. **Passiver Baum, Bereich „Aszendenz“:** Alle Aszendenzen der Klasse stehen nebeneinander. Zu jedem Knoten stehen Grund, Voraussetzung, verliehener Skill und Nachteil. Jeder Knoten bekommt ein klares Urteil, auch ohne Bezug zu einem Skill oder Ziel („Allgemein nützlich“ oder „Würde passen, wenn …“ mit Bedingung). Der Originaltext lässt sich aufklappen. Ohne Skills richten sich die Hinweise nur nach den Zielen, das steht dabei.
4. **Wählen und planen:** Die Wahl setzt dasselbe Feld wie das Profil. Danach merkt man Knoten, ordnet sie und sieht den Stand nach 2, 4, 6 und 8 Punkten.

**Keine Empfehlung:** Die Reihenfolge ist fest und hängt nicht vom Build ab. Es gibt keine Hervorhebung, keine Punktzahl, keinen Rang und keine Zahl passender Knoten. Die Oberfläche nutzt deshalb nur die Bewertung je Knoten, nicht `suggestion` und `score` aus `ascendancy-suggestion.ts`. Über einen Vorschlag entscheidet #335.

**Wechsel:** Würde ein Wechsel von Klasse oder Aszendenz geplante Knoten entfallen lassen oder ihre Wirkung ändern, nennt der Planer sie vorher und fragt nach, im Profil wie im Baum.

**Gewährte Skills (#324):** Gewährt ein geplanter Knoten einen Skill aus dem Katalog, lässt er sich per Klick ins Makro-Board übernehmen, nie automatisch und nie doppelt. Die Karte dort nennt ihn „Von der Aszendenz gewährt“. Fällt der Knoten weg, bleibt der Skill im Board. Planer und Karte weisen darauf hin.

### Fachliche Referenz aus M3

Die folgenden Regeln, Schwellenwerte und Profilinteraktionen beschreiben den bisherigen Stand. M4 trennt die Darstellung nach Planungsphase. Die rohe Auswertung bleibt unverändert prüfbar. Eine intern berechnete Plausibilitätsstufe aus Katalogoptionen reicht für ein Urteil auf dem Board nicht aus. Die [Stichproben aus dem Build-Audit](BUILD_AUDIT.md) rekonstruieren Profile ohne bestätigte Spielabsicht. Ihre Statusverteilungen sind keine Sollwerte für die Vorwärtsplanung.

- **Offensiver Fokus (anpassbare UX-Heuristik, unabhängig von mechanischer Plausibilität):**
  Die Domain misst ausschließlich, wie breit die offensiven Ziele gestreut sind – keine Spielregel, kein DPS-/Stärkeurteil und unabhängig von der mechanischen Plausibilitätsprüfung. Die zentralen Startwerte (`PROFILE_FOCUS_FREE_ALLOWANCES` und `PROFILE_FOCUS_THRESHOLDS` in `packages/domain/src/profile-focus.ts`) sind bewusst als **anpassbare UX-Heuristik** für erste Einsteigertests angelegt:
  - **Freimengen pro offensiver Gruppe (nur Überschüsse werden summiert)** Je eine Form bzw. ein Archetyp und ein Kampfstil sowie bis zu drei Spielstil-Eigenschaften passen zu einer Ausrichtung. Gestaltwandeln zählt mit der konkreten Form zusammen. Defensive und eigene Tags tragen stets null bei.
  - **Verbundene Schadenstypen** Eine teilweise Umwandlung in einem zur Identität und zum Kampfstil passenden Skill zählt als ein Schadensziel. Ein Teil der Ausgangsart muss erhalten bleiben. Das gilt etwa für physische Angriffe mit Kälte, Feuer oder Blitz. Mehrere unabhängige Katalogtreffer werden nicht verkettet. Ohne Beleg zählt jede Schadensart einzeln.
  - **Funktionen der Mechaniken** Pro Funktion ist ein Ziel frei. Kontrolle (Einfrieren, Betäubung), Schaden über Zeit (Entzünden, Bluten, Gift), Schwächung (Schock, Rüstungsbruch) und Ressourcen (Rausch, Ladungen) können einander ergänzen. Zwei Ziele derselben Funktion verbreitern den Fokus. Ob die einzelnen Effekte tatsächlich ausgelöst werden können, prüft die Mechanikanalyse separat.
  - **Stufen-Schwellen:** Ab 10 zusätzlichen Zielen → `extreme` (doppelte Überlastungsschwelle, damit einzelne Hybridideen Abstand zum Extrem behalten). Sonst 5–9 zusätzliche Ziele oder alle `5` Schadenstypen → `overloaded`; `2–4` zusätzliche Ziele → `scattered`; sonst ohne Identität oder Schaden → `open`; `1` zusätzliches Ziel → `balanced`; `0` zusätzliche Ziele → `focused`.

#### Historische Coach-Regeln (M3)

Der Coach beantwortet zwei unabhängige Fragen.

1. **Wie viele offensive Ziele verfolge ich gleichzeitig?** Alle fünf Schadensarten überladen das Profil. Rüstung, Leben und eigene Tags ändern die Bewertung nicht.
2. **Wie greifen meine Ziele mechanisch ineinander?** Die Plausibilitätsanalyse prüft Skills, aktive Varianten und Quellen. Ein Wolf mit Gestaltwandeln, Fernkampf, Feuer und Schock ist fokussiert, aber mechanisch wenig plausibel. Shreds Eisfragmente ersetzen keinen primären Fernkampfangriff. Ein direkter Feuerpfad fehlt im Wolf-Katalog und Schock braucht eine Quelle. Ein aktiver Schock-Support klärt nur den letzten Punkt. Bei Lunar Assault kann die teilweise Umwandlung von physischem Schaden in Kälte beide Schadensziele begründen.

**Ergänzende Kampfstile (PoE 2, Datenstand 1.0)**

- Ein direkter Katalogtreffer bleibt eine direkte Option. Fehlt er, braucht ein ergänzender Stil einen anderen, zum Archetyp passenden Hauptstil. Clear- und Payoff-Slots haben dabei Vorrang vor der festen Katalogreihenfolge. Die Klickreihenfolge spielt keine Rolle. Ein alleiniger, ausdrücklich priorisierter oder als Clear/Payoff eingeplanter Stil bleibt ein Hauptziel. Ein zusätzlicher Zauber kann vorbereiten, ein zweiter Angriffsstil braucht dafür eine Setup-Rolle. Fehlende Katalogdaten bleiben neutral.
- [Gestaltwandlung](https://poe2db.tw/us/Shapeshifting) erlaubt bei inkompatiblen Skills grundsätzlich die Rückkehr zur Menschenform. Ein aktiver [Talisman](https://poe2db.tw/us/Talismans) bindet den Charakter jedoch an seine Form. Für einen inkompatiblen, manuell gewirkten Zauber braucht es ein passendes Set ohne Talisman und anschließend den Wechsel zurück. Ausgelöste und dauerhafte Skills folgen eigenen Regeln und belegen keinen manuellen Wechsel.
- [Frost Bomb](https://poe2db.tw/us/Frost_Bomb) muss im Katalog Exposure erzeugen. Ihre Pulse senken Elementarwiderstände. Erst ein Setup-Slot und ein separater Clear- oder Payoff-Angriff mit passendem Element und Treffer belegen den indirekten Plan. Beispiele sind Lunar Assault mit Kälte und Molten Crash mit Feuer. Ausrüstung, Stufenlimit des Ziels und Treffer im Wirkfenster bleiben ungeprüft. Deshalb höchstens „Plausibel“. Arc allein belegt keine Verbindung. Exposure-Supports der aktiven Variante zeigen ihre Auslösebedingung, deren Erfüllung offen bleibt.
- Separate Schadenspfade können mehr Investitionen erfordern. Der Fokus bewertet weiterhin die Breite unabhängig von der Mechanik. Die Auswertung verändert weder Tags noch Slots oder Varianten.

**Plausibilität** Die Domain wertet die Befunde in dieser Reihenfolge aus (`PROFILE_PLAUSIBILITY_THRESHOLDS` in `profile-plausibility.ts`). Prioritäten sortieren die Erklärungen. Ein explizit als Hauptidentität gewählter Kampfstil bleibt ein Hauptziel.

- **Stark widersprüchlich** ab vier unabhängigen Konflikten. So bleibt selbst ein Spielstilkonflikt mit zwei weiteren Lücken von einer Häufung unterscheidbar. Jede unvereinbare Kombination aus Form und Kampfstil, jeder fehlende Schadenspfad und jede ungeklärte Mechanik zählen einmal. Dreierprüfungen setzen erfolgreiche Paare voraus und liefern höchstens einen bedingten Hinweis.
- **Geringe Plausibilität** bei mindestens einem unvereinbaren Hauptspielstil oder zwei Lücken. Ein fehlender Hauptangriff betrifft die ganze Spielweise, während ein einzelner Schadens- oder Effektpfad oft ergänzt werden kann.
- **Bedingt plausibel** bei einer Lücke, einer offenen Bedingung oder teilweise fehlenden Daten neben belegten Verbindungen. Ohne auswertbare Verbindung bleibt die Anzeige **Noch offen**. Datenlücken zählen nie als Konflikt.
- **Plausibel** bei mindestens einer belegten Verbindung ohne offene Befunde. Dafür reichen Katalogoptionen oder typische Quellen aus den Profilregeln.
- **Sehr plausibel** erfordert zusätzlich Identität und Schaden sowie aktive Belege für alle geprüften Verbindungen. Für Ressourcen zählt auch ein passender belegter Knoten im importierten Baum. Offene Ressourcenplanung schließt diese höchste Stufe aus.

**Ressourcen im Planungsverlauf** Beim Entwurf eines Nahkampfprofils mit Rausch nennt der Coach beispielsweise die passive Quelle „Rage on Melee Hit“. Diese Möglichkeit zählt erst als eingeplant, wenn ein entsprechender Knoten im importierten Baum steht und die Bedingung zum Profil passt. Aktive Skills und Supports haben Vorrang. Ein Verbraucher ohne erkannte Quelle gibt nach einem Baumimport einen bedingten Hinweis. Ohne Baum bleibt die Quelle eine Planungsaufgabe. Ausgewertet werden ausgewählte direkte Gewinnbedingungen im Datensatz, keine Boni auf Maximum oder Verfall. Der Coach prüft weder die Erreichbarkeit noch die Häufigkeit der Auslösung.

Katalogoptionen sind keine aktiven Quellen. Fehlende Daten bleiben offen. Ausrüstung, Sonderregeln und Umwandlungen sind nur teilweise modelliert. Der Coach bewertet weder DPS noch Spielbarkeit.

Mit Wolf als Priorität lässt sich Nahkampf, Kälte und Einfrieren vorab vergleichen. Erst die Bestätigung speichert die angezeigten Tag- und Prioritätsänderungen. Ein Prüfhinweis ändert nichts. Beibehalten klappt den Hinweis vorübergehend ein. Rückgängig stellt auf dem Board die letzte Auswahl samt expliziten Prioritäten wieder her. Beim Verlassen des Boards oder Wechsel des Builds, der Slots oder der Auswahl verfällt dieser lokale Schritt. Es gibt keine dauerhafte Historie.

---

## 4. Datenarchitektur (Ergebnisse des PoB2-Realitätschecks)

Validiert gegen `PathOfBuildingCommunity/PathOfBuilding-PoE2` (Branch `dev`, **PoE 2 `1.0`**):

| Datenquelle im PoB2-Repo | Format | Enthaltene Daten | Wichtige technische Hinweise |
| :--- | :--- | :--- | :--- |
| `src/TreeData/1_0/tree.json` | JSON (2,5 MB) | 10 Klassen (inkl. Druid: `Oracle`, `Shaman`), 5.443 Nodes, 1.049 verbundene Main-Notables, 17 reine Anoint-Notables (`recipe`), 38 Keystones, fertige `stats[]`, Koordinaten | **Kanten in `connections` sind einseitig gespeichert** → beim Graph-Aufbau zwingend symmetrisieren! Ascendancy-/Class-Start-Grenzen bei BFS beachten. |
| `src/Data/Global.lua` | Lua | `SkillType`-Enum (330+ Flags) | Enthält native PoE-2-Kombo-Flags (`Payoff`, `Detonator`, `SkillConsumesFreeze`, `ConsumesFullyBrokenArmour`, `ConsumesRage`, `GeneratesCharges`, `Shapeshift`, `Bear`, `Wolf`, `Wyvern`, …). |
| `src/Data/ModCache.lua` | Lua (ca. 12.000 Zeilen) | Wirkung einzelner Stat-Zeilen (Name, Art, Wert, Flags, nötige Skilltypen) und der Text, den PoB2 nicht deuten konnte | Nur vollständig gedeutete Zeilen übernehmen. Für den Baum-Planer zählt nur, **was** eine Zeile bewirkt, nicht die Berechnung. |
| `src/Data/Gems.lua` | Lua (685 KB) | 1.248 Einträge (~664 aktive Skills, ~660 Supports), `Tier`, `gemFamily`, `weaponRequirements`, `tagString`, `grantedEffectId` | 1:1-Join über `grantedEffectId` zu `Skills/*.lua`. `Tier` & `reqStr/Dex/Int` direkt nutzbar für späteren Progression-Filter. |
| `src/Data/Skills/act_*.lua`, `sup_*.lua` | Lua | `description`, `skillTypes`, `requireSkillTypes`, `excludeSkillTypes`, `addSkillTypes`, `manaMultiplier`, `isLineage`, `constantStats` | **`requireSkillTypes` & `excludeSkillTypes` nutzen RPN (Postfix-Logik)** mit `AND` / `OR` / `NOT` → eigener Stack-Evaluator sichert 100 % spieltreue Kompatibilität. |

### Zwei-Schichten-Datenmodell

```text
Layer 1 (generiert, nicht manuell editieren):
  data/generated/
    skills.json      # Aktive Skills + normalisierte Tags + abgeleitete Produces/Consumes
    skill-levels.json # Werte je Gem-Stufe (Schaden, stufenabhängige Stats, Abklingzeit, Mana) für Skills + Zweit-Skills
    supports.json    # Supports + RPN-Regeln + gemFamily + Tier + auto-klassifizierte Effekte
    tree.json        # Kompakter, symmetrisierter Graph + Notables + Keystones + Koordinaten + gedeutete Stat-Zeilen (`statEffects`)

Layer 2 (kuratiert, PR-freundlich, per Zod-Schema validiert):
  data/curated/
    supports.yaml    # Spielgefühl-Tags, qualitative Hinweise, spezielle Trade-offs
    combos.yaml      # Ergänzende Producer/Consumer-Beziehungen & Archetyp-Hinweise
```

---

## 5. High-Level Domain-Modell

```ts
// Statische Spieldaten (Domain-Sicht)
SkillDefinition     // id, name, gemType, tier, spiritReservation?, weaponReqs[], tags[], skillTypes[],
                    // produces[], consumes[], description, secondarySkills[]?
SkillLevelTable     // effectId, maxLevel, cooldownSeconds?, manaCost?, parts[] (damageMultiplier?, stats[]);
                    // compareSkillLevels vergleicht zwei Gem-Stufen samt Zweit-Skills und Sprüngen
SupportDefinition   // id, name, gemFamily, tier, isLineage, requireExpr(RPN), excludeExpr(RPN), addSkillTypes[],
                    // manaMultiplier, intents[], effects[], drawbacks[], addsProduces[], curatedNotes?
PassiveTreeGraph    // classes[], nodesById, adjacencyList (symmetrisch), notableIds[], keystoneIds[], anointOnlyIds[]

// Abgeleitete Skill-Klassifikation (deterministisch, rein aus Spieldaten)
SkillBoardCategory  // "active" | "spirit" (via getSkillBoardCategory / isSpiritBoardSkill)
SkillFocus          // "clear" | "setup" | "payoff" | "utility" (Vorschlag via inferDefaultSkillFocus)
BuildSpiritSummary  // totalReservedSpirit, spiritSkillCount, reservingSkillCount, slots[]

// Nutzer-Zustand (clientseitig, JSON-serialisierbar, Schema v1 abwärtskompatibel)
BuildPlan           // Makro-Dokument
  ├── meta          // name, class, ascendancy, level?, importedNodeIds[]
  ├── focusTags     // aus Baum abgeleitet + manuell übersteuerbar (Reihenfolge ohne Prioritätssemantik)
  ├── profilePriorities? // optional: explizite primaryIdentity / primaryDamage (v1-abwärtskompatibel)
  ├── skillSlots[]  // role (primärer SkillFocus; Legacy "spirit" kompatibel & normalisierbar;
                    // erweiterbar für spätere Multi-Fokus-Tags), skillId, activeVariantId,
                    // variants: SupportVariant[1..3], grantedByAscendancy? (aus der Aszendenz übernommen)
  ├── comboLinks[]  // automatisch erkannte + manuell gepinnte Producer -> Consumer Links
  ├── passivePlan?  // optional: marks[] (nodeId + "must" | "nice", nach nodeId sortiert), pointLimit? (1–200);
  │                 // die Route wird immer berechnet, nie gespeichert (v1-abwärtskompatibel)
  └── ascendancyPlan? // optional: picks[] (nodeId + choiceId?) in der Reihenfolge des Skillens (v1-abwärtskompatibel).
                    // Wege, Kosten und der Stand nach 2, 4, 6 und 8 Punkten werden berechnet (planAscendancyPoints),
                    // getrennt vom pointLimit. Knoten einer anderen Aszendenz bleiben gespeichert und kosten nichts.
```

---

## 6. Tech-Stack & Projektstruktur

**Stack:** Reines **TypeScript-Monorepo** (ein gemeinsames Typsystem für Pipeline, Domain-Engine, Schema-Validierung und UI; nur Node.js als lokale Voraussetzung):

- **Package Manager / Workspace:** `pnpm` Workspaces
- **Frontend (`apps/web`):** React + TypeScript + Vite + Tailwind CSS
- **Domain & Tests (`packages/domain`):** Reines TypeScript + Vitest (RPN-Matcher, Kombo-Graph, Support-Scoring, BFS-Pfadsuche, PoB2-Code-Parser)
- **Data Sync (`packages/data-sync`):** Node/TypeScript CLI zum Laden, Parsen (`PoB2` Lua/JSON), Auto-Taggen und Mergen mit `data/curated/*.yaml` (inkl. `zod`-Validierung)

```text
.
├── docs/
│   └── CONCEPT.md
├── data/
│   ├── curated/         # Menschlich gepflegte Spielgefühl- & Kombo-Overrides (YAML)
│   └── generated/       # Kompiliertes JSON-Bundle für den Client
├── packages/
│   ├── domain/          # Kernlogik & gemeinsame Typen (framework-frei, unit-getestet)
│   └── data-sync/       # PoB2-Importer, Lua-Parser, Auto-Tagger, Schema-Validator
└── apps/
    └── web/             # Client-Only React SPA
```

---

## 7. Roadmap

- **Meilenstein 0 – Daten-Pipeline & Core-Engine (Vertikaler Spike):**
  - Monorepo aufsetzen, `data-sync` bauen, RPN-Kompatibilitäts-Engine + Multi-Source-BFS implementieren und per Unit-Tests (u. a. am Beispiel *Druid / Shapeshift*) verifizieren.
- **Meilenstein 1 – MVP (Makro-Board + Mikro-Workbench):**
  - Einstieg über Klasse/Archetyp, Makro-Kombo-Board (Rollen + Producer→Consumer), Mikro-Support-Discovery & 2–3-Varianten-Vergleich, lokales Speichern & JSON-Export.
- **Meilenstein 2 – Notable-Advisor & PoB2-Import:**
  - Clientseitiger PoB2-Code-Import (Baum → Build-Profil), BFS-Notable-Empfehlungen mit Punktkosten, kompakte Pfad-Vorschau und interaktives Einplanen.
- **Meilenstein 3 – Optionaler Zukunftsausbau:**
  - Progression-/Kampagnen-Filter (Gem-Tier / Level), direkter GGG OAuth-Import über schlanken Serverless-Proxy, Open-Source-Release & Community-PR-Workflow für `data/curated/`.

---

## 8. Lizenz & Attribution (Hinweis für späteres Open Source)

- Eigener Code: z. B. MIT-Lizenz.
- Datenquelle: `PathOfBuildingCommunity/PathOfBuilding-PoE2` (MIT-Lizenz).
- *Path of Exile 2* sowie alle zugehörigen Spieldaten, Namen und Texte sind Eigentum von **Grinding Gear Games** (nicht-kommerzielle Fan-Tool-Nutzung, entsprechende Kennzeichnung im README/Footer).
