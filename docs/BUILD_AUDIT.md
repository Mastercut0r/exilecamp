# Build-Stichproben lokal prüfen

Die Entwicklungs-CLI in `packages/data-sync/src/build-audit/` prüft bereits anonymisierte
JSON-Stichproben offline. Sie liest die eingecheckten Spielkataloge aus `data/generated/`.
Weder der reguläre Daten-Sync noch die Web-App rufen sie auf.

## Reproduzieren

Für #108 und #110 siehe [historische Auswahl und zehn fachlich geprüfte Referenzen](BUILD_SAMPLES.md).

## Verbindliche Offline-Regressionen

Nach der Installation genügt `pnpm test`. Für die zehn synthetischen Fälle allein
und einen optionalen lokalen Bericht im Projektstamm ausführen

```sh
pnpm --filter @poe2-planner/data-sync test reference
pnpm builds:audit packages/data-sync/src/build-audit/fixtures/references.json packages/data-sync/reports/references.json --overrides packages/data-sync/src/build-audit/fixtures/reference-overrides.json --case case-000007
```

Die [Regressionstests](../packages/data-sync/src/build-audit/reference-regressions.test.ts)
prüfen die exportierten Rollen und Ziele, den Fokus vor und nach Belegung,
einzelne mechanische Belege, Aktiv- und Spirit-Zahlen samt Basisreservierung,
Freeze-Richtung, Sockel und Support-Ziele. Ohne Schadensziel bleibt der Fokus
bei 3, 8 und 10 offen. Fall 9 bleibt trotz dreier mechanischer Lücken fokussiert.
Bei 10 darf der fehlende Hauptskill keinen Konflikt erzeugen. Grundlage sind
die [fachlichen Erwartungen](BUILD_SAMPLES.md#fachliche-erwartungen) und die
Fokusregeln im [Konzept](CONCEPT.md). Die CLI zählt unter `expectations` nur
per `--expect` übergebene Felder. Die Vitest-Prüfungen laufen separat.

## M4 – Vom leeren Profil bis zur gespeicherten Variante

Die [beiden Planungsverläufe](../apps/web/src/planning-flow.test.tsx) starten
mit leerem lokalem Speicher und bedienen die App in Vitest mit jsdom. Sie laufen
mit `pnpm test` oder gezielt mit `pnpm --filter @poe2-planner/web test planning-flow`.
Die Kataloge sind eingecheckt, die IDs im Test reproduzierbar. Es braucht weder
private Exporte noch einen Abruf der 34 historischen Fälle. Deren rekonstruierte
Ziele und Statusverteilungen liefern keine Sollwerte für diese zwei Spielideen.

Für die Browserprüfung `pnpm dev` starten, die ausgegebene URL öffnen und EN
wählen. Pro Spalte einen neuen Build anlegen. Auf dem Board jeweils **Goal
coverage** und **Mechanical consistency** aufklappen. In der Skillsuche den
exakten Namen wählen, da auch Beschreibungstreffer erscheinen.

| Schritt | Wolf und Kälte | Zauber und Blitz |
| --- | --- | --- |
| 1. Klasse und erste Idee | Druid anlegen und Wolf wählen. | Sorceress anlegen und Spell wählen. |
| 2. Ziele ergänzen | Melee ergänzen, Wolf ausdrücklich als Primary identity wählen. Unter Damage Cold und unter Synergies Rage wählen. | Ranged ergänzen, Spell ausdrücklich priorisieren. Lightning und Shock wählen. Ranged bleibt ein separates Ziel. |
| 3. Go to Macro Board | Alle vier Ziele sind offen. Die App lädt zur Skillwahl ein. | Ebenfalls vier offene Ziele ohne mechanisches Urteil. Den optionalen Profilvorschlag unverändert lassen. |
| 4. Add Skill | Lunar Assault belegt Wolf, Melee und Cold. Rage bleibt offen. Noch kein Zusammenspiel prüfbar. | Arc belegt Spell und Lightning. Ranged und Shock bleiben offen. Die optionale Infusion hat noch keine bekannte Quelle. |
| 5. Setup hinzufügen | Frost Bomb ergänzt Cold. Exposure kann Lunar Assault helfen. Manuelles Wirken kann einen Waffen- oder Formwechsel erfordern. | Orb of Storms liefert eine mögliche Infusion für Arc. Der Hinweis auf die fehlende Quelle entfällt. Shock bleibt offen. |
| 6. Leeren Support-Sockel im ersten Slot öffnen, Support suchen und mit **+ Socket** einsetzen, zum Board wechseln | Rage I belegt Rage unter Vorbehalt. Der Wechselhinweis bleibt. | Shock Conduction suchen und Stufe II wählen. Die Übertragung setzt einen Schock voraus. Die Infusion bleibt ein eigener Befund. |

Für beide Pläne anschließend dieselben Schritte prüfen.

1. Im Support Lab des Hauptskills **+ New Variant → Smooth Clear → Create**
   wählen und die leere Variante aktivieren. Auf dem Board wird Rage bzw. Shock
   wieder offen. Der Support bleibt in Default gespeichert.
2. Unter **Build Profile → Defense** Life ergänzen, zum Board zurückkehren
   und die Seite neu laden. Life ist mangels Modell nicht beurteilbar. Beide
   Slots samt Rollen, die explizite Hauptidentität und die aktive zweite
   Variante bleiben erhalten.
3. Default aktivieren und den erneuten Beleg auf dem Board prüfen. Den Support
   aus Default entfernen. Das Ziel ist wieder offen, die Setup-Beziehung bleibt.
4. Nur beim Wolf über **Change** Lunar Assault durch Lightning Arrow ersetzen.
   Der Bogen schließt Wolf als Form für diesen Hauptangriff aus. Das Board
   nennt genau einen Konflikt. Life bleibt nicht beurteilbar und Frost Bomb
   belegt weiterhin Cold.

Die Speicherprüfung lädt Schema v1 beim erneuten Einhängen der App aus
`localStorage`. Sie prüft keine Migration und keinen PoB-Import. Ein Beleg
garantiert weder Auslösung noch Verfügbarkeit im Kampf. Ausrüstung,
Wechselablauf, DPS und Spielbarkeit bleiben ungeprüft.

## Vom lokalen Abruf zum Einzelbefund

1. Nur freigegebene lokale Exporte nach [BUILD_FETCH.md](BUILD_FETCH.md) verwenden.
   Für die historischen 34 Fälle die [private Wiederholung](BUILD_SAMPLES.md#private-wiederholung)
   einschließlich beider Fetch- und Convert-Aufrufe und der nummerierten Auswahl ausführen.
   Bei vorhandenem `real.json` direkt mit Schritt 2 beginnen. Keine Referenz-Overrides
   anwenden, da die Fallnummern in beiden Beständen unabhängig vergeben wurden.
2. Zweimal offline mit derselben Eingabe und neuen Dateinamen ausführen. Der
   Bytevergleich schließt das abschließende LF ein. `--case` begrenzt nur stdout.

```sh
pnpm builds:audit packages/data-sync/.cache/real.json packages/data-sync/reports/a.json
pnpm builds:audit packages/data-sync/.cache/real.json packages/data-sync/reports/b.json --case case-000001
node -e "const fs=require('node:fs'), p='packages/data-sync/reports/'; require('node:assert')(fs.readFileSync(p+'a.json').equals(fs.readFileSync(p+'b.json')))"
```

3. Für dieselbe ID in `reports/real/report.json` die Gruppe in
   `input.observed.groups` mit `derived.unresolved` unter `input`, den
   Auslassungen und dem Einzelplan vergleichen. Im Audit zeigen `links` die
   geprüften Richtungen und `omissions` die bei der Konvertierung ausgelassenen
   Sockel. Danach Skillbeschreibung, Skilltypen und Support-Ausdruck in
   `data/generated/` prüfen. Nur anonymisierte Einzelbefunde weitergeben.

### Erster Audit mit Katalog 1.0

Die Auswahl aus Juni und August deckt alle acht [Mechanikgruppen](BUILD_SAMPLES.md)
und 22 Ascendancies ab. Beide Berichte waren bytegleich (je 365 520 Byte).
Die zwei JSON-Zeilen der CLI umfassten zusammen rund 1,7 KiB ohne pnpm-Ausgaben.

| Bereich | Ergebnis für 34 historische Fälle ohne Overrides |
| --- | --- |
| Zuordnung | 34 Teilpläne, kein Ausfall. 28 von 1 858 Sockeln ungeklärt (22 unbekannt, 6 mehrdeutig). Bei allen 21 verlorenen von 501 aktiven Gruppen fehlt die ID am ersten Sockel. |
| Profil und Board | Je 24 offene und 10 gestreute Fokuswerte. Plausibilität offen bei je 22, plausibel bei je 6. Nur `real/case-000016` wechselt von bedingt zu gering. Automatische Identitäten verraten keine Schadensabsicht. |
| Links | 1 261 geprüfte Support-Links, 206 abgelehnt. 189-mal fehlt ein erforderlicher Typ, 14-mal doppelte Familie, 4-mal ausgeschlossener Typ (Mehrfachgründe möglich). Alle 38 erkannten Trigger-Links akzeptiert. |
| Häufige abgelehnte Paare | Ritualistic Curse → Blasphemy 6-mal, Magnified Area II → Wind Dancer und Cooldown Recovery II → Convalescence je 5-mal. |

**Fachliche Nachprüfung** anhand der Gruppen, der exportierten Varianten und des Katalogs

- **Datenlücke** bei `real/case-000003`, Gruppe 17. Der einzige Sockel ist unbekannt.
  Ohne Hauptgem ist der fehlende Slot nachvollziehbar. Kein Beleg für eine falsche Kompatibilitätsregel.
- **Fehlende Trigger-Zuordnung** bei `real/case-000001`, Gruppe 5. Pounce löst laut
  Beschreibung ein gesockeltes Mal aus. Freezing Mark auf 2 hat den Typ `Mark`.
  Der Decoder setzt Links nur bei `TriggersOtherSkill`, das Pounce trotz `Meta` fehlt.
  Dadurch fehlt 1 → 2 schon im Manifest. Die Konvertierung verwirft 2 und prüft
  Eternal Mark auf 3 nur gegen Pounce. Das erklärt den fehlenden Typ `Mark`.
  Die 38 erkannten Links messen daher keine vollständige Trigger-Abdeckung.
- **Grenze des Linkmodells** bei `real/case-000007`, Gruppe 11. Blasphemy macht
  gesockelte Flüche zu Auren. Unter anderem Temporal Chains auf 3 fehlt im Plan.
  Ritualistic Curse auf 6 verlangt `AppliesCurse`, das dem Host fehlt. Für die
  Sockel 2–5 fehlt eine Beziehung für eingebettete Skills ohne Trigger.
- **Mögliche Domain- oder Kataloglücke** bei `real/case-000005`, Gruppe 7.
  Magnified Area II auf 2 verlangt `Area` oder `MinionsCanExplode`. Wind Dancer
  hat keinen dieser Typen, beschreibt aber Gale Force als ausgelösten Schaden
  im Umkreis. Die Ablehnung passt zum Buff. Ob der Support die Teilfertigkeit
  erreicht, bleibt separat zu prüfen.

Kein bestätigter Domain-Fehler. Bei allen 34 Fällen bleibt der Patch unbekannt,
deshalb fließt kein Baum in den Coach ein. DoT hat nur einen engen Treffer.
Reiner Kältewolf, absichtliche Widersprüche und fehlende Ziele lassen sich aus
der Auswahl nicht zuverlässig ableiten. Die Hinweise sind keine Sollwerte.

### Support-Ranking gegen echte Builds [#233](https://github.com/Mastercut0r/path-of-exile-2/issues/233)

Der Audit gibt unter `summary.ranking` aus, auf welchem Platz unserer Liste die
Supports stehen, die in den 34 historischen Builds wirklich im Skill stecken.
Verglichen sind der Stand vor #231 (`acfa7a2`) und der Stand mit #231, #253, #255
und #263 (`37a49c6`).

**Die Builds sind eine Gegenprobe und keine Wahrheit.** Sie sind wenige, historisch,
folgen Trends und nutzen Ausrüstung, die der Audit nicht kennt. Die Zahlen sind
kein Zielwert, und die Gewichte wurden nicht an sie angepasst.

| 959 Supports in 34 Builds | Vor #231 | Heute | Immer das Beliebteste | Zufall |
| --- | ---: | ---: | ---: | ---: |
| Lage in der Liste (0 = vorn, 1 = hinten) | 0,42 | 0,39 | 0,19 | 0,50 |
| Mittlerer Platz (Median) | 15 | 15 | 7 | – |
| In den ersten 5 | 18 % | 18 % | 43 % | 12 % |
| In den ersten 10 | 33 % | 34 % | 63 % | 24 % |
| In den ersten 20 | 59 % | 59 % | 77 % | 44 % |

| Rolle (Supports) | Lage vorher → heute | Erste 10 vorher → heute | Erste 10 Beliebtheit | Erste 10 Zufall |
| --- | --- | --- | ---: | ---: |
| Clear (282) | 0,34 → 0,34 | 33 % → 37 % | 55 % | 20 % |
| Boss/Payoff (197) | 0,39 → 0,30 | 30 % → 39 % | 59 % | 16 % |
| Setup (169) | 0,50 → 0,44 | 33 % → 30 % | 57 % | 22 % |
| Utility (311) | 0,48 → 0,47 | 35 % → 29 % | 75 % | 36 % |

- **Etwas besser als vorher.** In 31 von 34 Builds liegen die gesockelten Supports
  jetzt weiter vorn, im Schnitt um 0,03 (95-%-Bereich über die Builds 0,02–0,05).
  Bei den ersten 10 ist kein sicherer Unterschied messbar (+1 Prozentpunkt,
  Bereich −1 bis +3).
- **Klar schwächer als reine Beliebtheit.** Eine Liste, die nur zählt, was die
  anderen 33 Builds nutzen, trifft fast doppelt so oft die ersten 10.
- **Bei Utility nicht besser als Zufall.** Das sind meist dauerhafte Buffs.
- Die Rollen sind geraten (`inferDefaultSkillFocus`). Mit derselben Rolle für alle
  Skills liegen die ersten 10 zwischen 27 % und 41 %. Der Abstand zur Beliebtheit
  bleibt also in jedem Fall.

**Die zehn größten Abweichungen**, je Support-Familie der am weitesten hinten
stehende Fall (`summary.ranking.deviations`)

| Fall, Gruppe | Skill × Support | Platz | Einordnung |
| --- | --- | ---: | --- |
| 8, 4 | Flame Wall × Spell Cascade | 131/131 | **Fehler.** Die zusätzlichen Kaskaden fehlen als Wirkung, gezählt werden nur weniger Schaden und Fläche. |
| 8, 5 | Entangle × Upheaval | 127/127 | **Fehler.** Die zusätzlichen Spalten fehlen ebenso. |
| 1, 9 | Animus Exchange × Second Wind II | 16/16 | **Fehler.** Die doppelten Einsätze fehlen als Wirkung. |
| 29, 1 | Cluster Grenade × Multishot II | 155/155 | **Fehler.** Zwei weitere Projektile sind erkannt, wiegen den Schadensnachteil aber nicht auf. |
| 21, 7 | Boneshatter × Impact Shockwave | 171/174 | **Fehler.** Gilt als unmöglich, weil der Skill keine Betäubung aufbaut. Er löst bei vorbereiteten Gegnern aber selbst eine schwere Betäubung aus (#277). |
| 10, 1 | Maul × Concentrated Area | 171/171 | **Fehlender Kontext.** Der Audit rät Setup, die Gruppe ist vermutlich der Hauptangriff. Mit Boss/Payoff steht der Support auf Platz 20. |
| 1, 7 | Mana Remnants × Direstrike I | 20/20 | **Fehlender Kontext.** Lohnt nur in einem Build, der dauerhaft bei niedrigem Leben spielt. Das weiß der Audit nicht. |
| 12, 15 | Herald of Ice × Lightning Attunement | 118/118 | **Spielerentscheidung.** Der Support halbiert den Kälteschaden. Zusammen mit Shock geht es vermutlich ums Schocken und nicht um Schaden. |
| 5, 3 | Azmerian Wolf × Meat Shield II | 22/22 | **Spielerentscheidung.** Der Begleiter soll überleben. Mit Utility steht der Support auf Platz 12. |
| 30, 8 | Emergency Reload × Efficiency II | 7/7 | **Spielerentscheidung.** Nur sieben Supports passen, der Gewinn ist klein. |

**Was sich daraus ergibt**

- Der größte Fehler betrifft viele Supports. Bei 65 von 567 normalen Supports liest
  die Pipeline nur Nachteile und keine Wirkung (`effects` leer). Familien ohne jede gelesene Wirkung,
  aber mit einem Nachteil außer Manakosten, stecken 52-mal in den Builds und
  stehen bei uns kein einziges Mal in den ersten 10. Allein Spell Cascade nutzen
  11 der 34 Builds (#275).
- Bei 75 von 154 dauerhaften Buffs belegen allgemeine Supports wie Mysticism oder
  Cool Headed alle ersten fünf Plätze. Supports, die genau diesen Skill verbessern,
  stehen dahinter, etwa Remnant Potency bei Mana Remnants auf Platz 15 von 20 (#276).
- Elemental Armament steht bei rein physischen Angriffen weit hinten, wird dort
  aber oft genutzt. Der Elementarschaden kommt dann von der Waffe. Das bleibt
  fehlender Kontext.

**Nach #276** stehen allgemeine Supports hinter allen, die den Buff selbst verbessern.
Über alle 131 Buffs im Katalog (Utility, leerer Slot) belegen sie noch bei 16 statt 68 die ersten
fünf Plätze. Zu diesen 16 passen keine anderen Supports. Die private Stichprobe wurde
dafür nicht neu gemessen.

**Nach #275** zählen zusätzliche Treffer und Einsätze mit. Die Lage verbessert sich im
Schnitt von 0,39 auf 0,37 (95-%-Bereich über die Builds 0,01–0,03), die ersten 10 bleiben bei
34 %. Spell Cascade steht bei Frost Bomb jetzt auf Platz 40–47 statt 128, Upheaval bei
Entangle auf 5–6 statt 127 und Multishot bei Cluster Grenade auf 9 statt 155. Die Tabellen
oben zeigen den Stand davor.

**Messweise**

- Jeder Slot wird so bewertet, als wäre er noch leer. Der übrige Plan bleibt
  bestehen. Sonst würden sich die gesockelten Supports gegenseitig nach vorn schieben.
- Der Platz zählt Support-Familien über die ganze Liste ohne Filter. Es zählen nur
  Supports, die der Einzelplan übernimmt. 177 Lineage-Supports haben keinen Platz,
  weil die App sie standardmäßig ausblendet (`lineage`). Zwei passen erst durch
  einen anderen Support (`notOffered`).
- `popularity` sortiert nach der Zahl der **anderen** Fälle mit dieser Familie,
  Gleichstände teilen sich den mittleren Platz. `random` ist der Erwartungswert.
- Je Fall stehen unter `ranking` nur Slot, Rolle, Listenlänge und Plätze in der
  Reihenfolge von `supportIds` des Einzelplans, bei Lineage `null`. Gem-Namen
  enthält der Bericht nicht.

**Wiederholen:** Schritt 2 oben genügt für den heutigen Stand. Für einen älteren Stand
einen Worktree auf dem alten Commit anlegen, `ranking.ts` und `audit.ts` aus
`src/build-audit/` sowie `real.json` hineinkopieren und denselben Befehl ausführen.
Seit #230 lehnt der Audit nur noch 125 statt 206 Support-Links ab.

### Aszendenz-Vorschlag gegen echte Builds [#319](https://github.com/Mastercut0r/path-of-exile-2/issues/319)

```sh
pnpm builds:ascendancy packages/data-sync/reports/real
```

Der Befehl nimmt jedem Plan seine Aszendenz und zählt, wie oft der Vorschlag die
wirklich gespielte nennt (`sole` allein, `tied` als eine von mehreren gleichwertigen,
`ties` alle Gleichstände). `expected` teilt einen Gleichstand anteilig auf und ist mit
`random` vergleichbar, dem Ergebnis beim Raten innerhalb der Klasse.

Maßgeblich ist `withoutGranted`. Dort fehlen die Skills, die nur eine Aszendenz
gewährt, denn sie verraten die Lösung. Die Ausgabe enthält keine einzelnen Builds.

Seit #334 darf der Planer schweigen (`silent`). Dann zählen nur die übrigen Builds
(`suggested`), und `random` in derselben Gruppe ist das Raten bei genau diesen Builds.
`needed` liegt zwei Standardabweichungen darüber. Erst ab so vielen Treffern (`expected`)
ist der Vorschlag kaum noch Zufall und darf in der Oberfläche erscheinen (#335).

| Stand, ohne gewährte Skills | Vorschläge | Treffer | Raten | Nötig |
| --- | ---: | ---: | ---: | ---: |
| Vor #323 | 34 | 10,17 | 12,08 | 18 |
| Nach #323 | 34 | 11,67 | 12,08 | 18 |
| Nach #334 | 24 | 10,5 | 8,42 | 14 |
| Nach #336 | 26 | 12,33 | 9,42 | 15 |
| Nach #341 | 26 | 12,33 | 9,42 | 15 |
| Nach #372 | 26 | 12,83 | 9,42 | 15 |
| Nach #375 | 27 | 13 | 9,58 | 15 |

#341 betrifft nur Assassin und Infiltrator. Unter den 34 Builds ist kein Shadow, deshalb kann
diese Stichprobe die Wirkung nicht messen.

**Die Grenze ist verfehlt, der Vorschlag bleibt unsichtbar.**

Warum der Vorschlag vor #334 falsch lag:

- **Feste Punktzahl je Aszendenz.** Invoker bekam bei jedem Monk 7 Punkte, Smith of Kitava bei
  jedem Warrior 8, Amazon bei jeder Huntress 6. 75 der 251 Punkte aller Vorschläge kamen von
  reiner Verteidigung, die jedem Build hilft. Smith erreicht mit 8 Punkten acht solche Knoten.
- **Breite Knoten zählten wie gezielte.** *Turning of the Seasons* (Shaman) stützt etwa 90 % aller
  Schadensskills, zählte aber so viel wie ein Knoten nur für Slams.
- **Gewährte Zauber zählten bei jedem Zauber-Build,** auch wenn sie keinem Skill helfen,
  z. B. *Time Snap* (Chronomancer).

Was jetzt noch fehlt:

- **Angaben, die der Planer nicht kennt.** Seit #336 ist jedes Notable gedeutet oder beschrieben.
  Einige bleiben trotzdem offen, weil ihr Nutzen von Ausrüstung, Zufall oder dem Baum abhängt,
  z. B. *Penetrate*, *Oathsworn* und *The Unseen Path*.
- **Gründe außerhalb der Skills.** Smith of Kitava, Ritualist oder Gemling Legionnaire wählt man
  oft wegen Ausrüstung, Verteidigung oder Gems. Das steht nicht im Plan.

Die Regeln in `ascendancy-relevance.ts` sind fachlich begründet und nicht an diese Builds
angepasst. Wer sie ändert, begründet das ohne die Stichprobe und misst erst danach.

### Patchwechsel und Review

Alten Bericht lokal behalten. Nach dem regulären Katalogwechsel mit derselben
Auswahl und unveränderten Vorgaben vergleichen

```sh
pnpm builds:audit packages/data-sync/.cache/real.json packages/data-sync/reports/patch.json --previous packages/data-sync/reports/a.json
```

`changes` ist Teil dieser Vergleichsdatei. Für Bytevergleiche beide Läufe ohne
`--previous` starten. Neue Exporte separat dekodieren, Auswahl und Fallidentität
erneut prüfen und unbekannte Patches nicht nachträglich raten. Bei veränderten
Referenzen zuerst den betroffenen Skill, Link oder die Profilregel nachprüfen.
Im Review Fall-ID, bisheriges und neues Soll sowie fachliche Quelle nennen.
Erst nach Prüfung Test und Fallbeschreibung gemeinsam ändern. Keine automatische
Übernahme des Istwerts. Ungeprüfte Unterschiede bleiben Hinweise.

## Synthetisches Minimalbeispiel

Nach `pnpm install --frozen-lockfile` im Projektstamm ausführen.

```sh
pnpm --filter @poe2-planner/data-sync exec tsx src/build-audit/cli.ts src/build-audit/fixtures/sample.json
pnpm --filter @poe2-planner/data-sync test build-audit
```

Der erste Aufruf schreibt das vollständige geprüfte Manifest auf stdout. Die Ausgabe
entspricht bytegenau der [synthetischen Stichprobe](../packages/data-sync/src/build-audit/fixtures/sample.json).
Die Tests prüfen auch die Wiederholung und die Fehlerpfade.

| Fall | Beobachtung | Offene Zuordnungen |
| --- | --- | --- |
| `case-000001` | Ranger, Rapid Attacks I unterstützt Lightning Arrow | 0 |
| `case-000002` | Sorceress, Cast on Critical löst Arc aus, zweite Gruppe deaktiviert | 1 |

## Datenfluss und Datenschutz

1. Lokale Quellen bleiben unter `packages/data-sync/.cache/build-audit/`. Für die CLI nur bereits bereinigte Manifeste mit neutralen Dateinamen verwenden. Die CLI nimmt keine Rohprofile entgegen.
2. Pro Stichprobe fortlaufende Nummern ab `case-000001` einmalig vergeben und bei Änderungen beibehalten. Neue Fälle erhalten die nächste freie Nummer. Niemals Spielernamen, Profil-IDs oder daraus abgeleitete Hashes verwenden.
3. Die CLI liest genau eine UTF-8-Datei, prüft Manifest und Fälle und serialisiert ausschließlich die validierten Felder. Für lokale Arbeitsberichte ist `packages/data-sync/reports/` vorgesehen. Beide Arbeitsverzeichnisse ignoriert Git. Die CLI selbst schreibt keine Dateien.
4. Nur synthetische, geprüfte Beispiele in `src/build-audit/fixtures/` ablegen. Account- und Charakternamen, Profil-URLs, Freitexte, Items und Exportcodes gehören weder in Fixtures noch in Logs oder PRs. Bei Fehlern gibt die CLI nur feste Meldungen auf stderr aus.

## Format v1

Die [Zod-Schemas](../packages/data-sync/src/build-audit/schema.ts) lehnen zusätzliche Felder auf jeder Ebene ab.
Manifest und eingebettete Fälle haben jeweils eine eigene `schemaVersion` mit dem Wert `1`.
Das Manifest enthält mindestens einen Fall in `cases`. Die Ausgabe sortiert eindeutige
Fall-IDs aufsteigend, verwendet die Feldreihenfolge des Schemas, zwei Leerzeichen
Einrückung und ein abschließendes LF. Alle übrigen Listen behalten ihre Reihenfolge.

- Herkunft pro Fall umfasst `caseId`, `source` (`synthetic`, `local` oder `poe.ninja`), `league` (`Standard`, `Hardcore`, `Runes of Aldur`, `Conquerors of Wraeclast` oder `unknown`), `patch` (etwa `1.0` oder explizit `unknown`) und `snapshot` (fester ISO-8601-Zeitpunkt in UTC). Weitere bekannte Ligen vor der Aufnahme in der Positivliste ergänzen.
- `observed` enthält Klasse, zugehörige Ascendancy oder `null`, Level 1–100, optional eindeutige `treeNodeIds` und geordnete `groups`. Gruppen-IDs sind pro Fall eindeutig, Sockelnummern pro Gruppe. Gruppe und Gem haben jeweils einen eigenen Aktivstatus `enabled`. Gerichtete Links verbinden Sockel derselben Gruppe vom Support zum Skill oder vom Trigger zum ausgelösten Skill. Wiederholt eingesetzte Gems dürfen dieselbe Katalog-ID haben.
- Gem-ID und englischer Name dürfen nur aus dem eingecheckten Katalog stammen. Ungeprüfte Bezeichnungen weglassen. Ohne ID bleibt der Sockel erhalten und benötigt einen Eintrag in `derived.unresolved` mit `groupId`, `socket` und `reason` (`unknown`, `ambiguous` oder `unsupported`). Pro Sockel ist höchstens ein solcher Eintrag erlaubt.
- `editorial.purpose` kennzeichnet optional den redaktionellen Testzweck. Die Prüfung kontrolliert das Format und die Referenzen. Sie bewertet keine Spielmechaniken.

| Exitcode | Bedeutung |
| --- | --- |
| 0 | Manifest gültig, JSON auf stdout |
| 2 | Genau ein Dateipfad erforderlich |
| 3 | Datei nicht lesbar |
| 4 | Ungültiges JSON oder Schema einschließlich doppelter IDs und ungültiger Verweise |

Der Befehl [`pnpm builds:fetch`](BUILD_FETCH.md) bereitet private Exporte für die Konvertierung vor.

## BuildPlans offline erzeugen

Im Projektstamm entweder das synthetische Manifest oder eine private `snapshot.json`
aus dem Fetch-Cache angeben. Der zweite Parameter ist ein **neues** Verzeichnis.
Für jede Wiederholung einen frischen Zielnamen wählen, damit keine alten Pläne
mit neuen Ergebnissen vermischt werden. Neutrale Pfade verwenden, da pnpm sie anzeigt.

```sh
pnpm builds:convert packages/data-sync/src/build-audit/fixtures/sample.json packages/data-sync/reports/sample
pnpm builds:convert packages/data-sync/.cache/build-audit/local_Standard_1.0_2026-01-01T000000Z_30/snapshot.json packages/data-sync/reports/local
```

Die CLI akzeptiert UTF-8-JSON bis 64 MiB pro Datei. Für private Snapshots läuft
derselbe begrenzte Decoder wie in der [Decoder-Dokumentation](BUILD_DECODE.md).
Nur die einzelnen `case-XXXXXX.json` sind für den manuellen JSON-Import bestimmt.
Jeder Plan durchläuft `validateBuildPlan` und einen verlustfreien Export/Import
mit `serializeBuildPlanJson` und `parseBuildPlanJson`. Es gibt keinen Profilzugriff.

### Zuordnung und Grenzen

- Fallnummer als technische ID und Name, Klasse, Ascendancy, Level und vorhandene Baumknoten aus der Beobachtung. Ohne Baum bleibt die technische Liste leer. Jede aktive Gruppe erhält anhand der Gruppennummer einen eigenen Slot und eine aktive Variante namens `Default`, auch bei wiederholtem Skill.
- Support-Ziel und Trigger-Quelle müssen denselben Hauptskill bezeichnen. Ohne Links gilt der einzige Sockel bzw. bei mehreren Sockeln PoB-Sockel 1. Kein Nachrücken bei fehlendem Hauptskill. Deaktivierte oder ungeklärte Gems bleiben im Bericht.
- Zuerst prüft `checkMetaSocketSkillCompatibility` verlinkte Zauber, dann `evaluateSupportTargets` die Supports einschließlich ihrer Wirkung auf eingebettete Skills. Pro Art gilt die beobachtete Reihenfolge, zusammen höchstens fünf Zusatzsockel. Bei Konflikten innerhalb der Variante bleibt die erste akzeptierte Belegung. Gruppenübergreifende Mehrfachnutzung derselben Support-Familie bleibt in beiden Varianten sichtbar.
- `getSkillBoardCategory` bestimmt Aktiv oder Spirit. Nur aktive Hauptskills liefern über `skillMatchesFocusTag` Identitätsvorschläge in Katalogreihenfolge. Das schließt Kampfstile ein. Weder Schaden noch Prioritäten werden geraten. Die Pflichtrolle ist ohne Override ein unsicherer technischer Standard aus `inferDefaultSkillFocus`. Die Gruppenposition sagt nichts über Setup oder Rotation aus.

Als dritten Parameter kann man eine lokale JSON-Datei mit manuellen Korrekturen
übergeben. `focusTags` ersetzt alle Vorschläge (auch durch `[]`), `roles` nur die
genannten Gruppen. Erlaubt sind eindeutige Katalog-Tags und die vier Skill-Fokusse.
Unbekannte Fälle, fehlende Slots, doppelte Schlüssel in den Listen und Zusatzfelder
führen zum Abbruch.

```json
[{"caseId":"case-000001","focusTags":["Ranged","Lightning"],"roles":[{"groupId":1,"role":"payoff"}]}]
```

### Begleitbericht

`report.json` trennt je Fall die unveränderte anonymisierte Eingabe (`input`),
Vorschläge mit Quellen (`profile`, `groups[].role`), `overrides`, ausgelassene
Sockel samt Gründen (`groups[].omitted`) und gruppenübergreifende `conflicts`.
Auch abgelehnte Links bleiben unter `input.observed.groups` prüfbar.
`decoder` enthält bei Snapshots die Zähler und Fehlercodes, niemals Exportcodes.

- `complete` bezeichnet eine vollständige Zuordnung, keine bestätigte Spielabsicht.
- `partial` bedeutet offene Zuordnungen, Konflikte oder ausgelassene aktive Gems. Im Beispiel ist der Ranger vollständig, der Trigger mit Arc wegen eines ungeklärten deaktivierten Sockels teilweise zugeordnet.
- `unmapped` bedeutet kein nutzbarer Slot. Wie bei Decoderfehlern entsteht dafür kein Plan.

stdout enthält nur Zähler. Exit 0 erlaubt teilweise zugeordnete Pläne, 5 meldet
Fälle ohne Plan, 2 falsche Argumente und 1 einen Eingabe- oder Ausgabefehler.

## Coach, Board und Links offline prüfen

Im Projektstamm dasselbe Manifest oder dieselbe private `snapshot.json` wie bei
`builds:convert` angeben. Der Audit ruft die Konvertierung im Speicher auf. So stehen
auch die Links zur Verfügung, die im exportierten Einzelplan fehlen. Für jeden Lauf
eine neue Berichtsdatei wählen. Ein bestehender Bericht bleibt unverändert.

```sh
pnpm builds:audit packages/data-sync/src/build-audit/fixtures/sample.json packages/data-sync/reports/audit.json
pnpm builds:audit packages/data-sync/src/build-audit/fixtures/sample.json packages/data-sync/reports/next.json --previous packages/data-sync/reports/audit.json --case case-000002
```

Die Stichprobe ergibt zwei Pläne, zwei aktive Gruppen ohne Slotverlust, einen
geprüften Support und einen geprüften Trigger. Einer von fünf Sockeln ist ungeklärt.
Beide Profile bleiben ohne Schadensvorgabe offen.

- Die Konsole zeigt die Zusammenfassung und höchstens zehn Hinweise.
  `--previous` zeigt stattdessen geänderte Fall-IDs und Bereiche. Im JSON enthält
  `changes` auch hinzugekommene und entfernte Fälle. `--case` zeigt die Details
  eines Falls. Beide Optionen lassen die Gesamtauswertung bestehen.
- `--overrides datei.json` übernimmt dieselben Profil- und Rollenvorgaben wie die
  Konvertierung. Ohne Vorgaben bleiben die Zuordnungen heuristisch.
- `--expect datei.json` prüft ausschließlich explizite Erwartungen. Eine Zeile pro
  Fall, nur geprüfte Felder angeben. Beispiel für die Stichprobe

```json
[
  {"caseId":"case-000001","active":1,"rejectedSupports":0},
  {"caseId":"case-000002","spirit":1,"reserved":100,"triggerSockets":1}
]
```

Weitere optionale Felder sind `profileFocus`, `boardFocus`, `profilePlausibility`,
`boardPlausibility` (jeweils Domain-Status) und etwa
`"combo":{"setup":1,"payoff":2,"mechanic":"ArmourBreak"}` mit Gruppennummern.
Fehlende Kombo-Belege, niedrige Plausibilität und abgelehnte Links sind für sich
keine Erwartungsverletzungen. `violations` enthält Soll und Ist je geprüftem Feld.

### Nenner und Interpretation

- `total` umfasst auch Decoderfehler. Zuordnung und Patch beziehen sich auf
  dekodierte Fälle. Fokus und Plausibilität werden je Plan einmal mit Profil allein
  und einmal mit Board bewertet. Nur bei exakter Übereinstimmung mit der
  Baumversion, bekannten Knoten und passenden Klassen- und Ascendancy-Verweisen
  fließen importierte Knoten in die Board-Bewertung ein. Die Regel ist konservativ,
  auch bei Unterversionen. Sie prüft keine vollständigen Pfade.
- `gems` zählt alle Sockel einschließlich deaktivierter. `groups` zählt aktivierte
  Gruppen und deren Slotverluste. `macro` enthält Aktiv- und Spirit-Slots,
  Basisreservierung, übernommene Trigger-Sockel, gerichtete Beziehungen und
  fehlende Kernmechaniken.
- `supports` und `triggers` zählen beobachtete Links in aktiven Gruppen mit beiden
  Enden aktiviert. Ungeklärte Enden bleiben im Nenner, haben `compatible: null`
  und zählen nicht als Ablehnung. Jeder Support wird gegen die übrige beobachtete
  Belegung geprüft. Ein Konflikt kann daher beide Links betreffen. Ein Link kann
  mehrere Ablehnungsgründe haben. Auslassungen bei der Konvertierung stehen
  gesondert unter `omissions`.
- `ranking` zeigt die Plätze der gesockelten Supports in unserer Liste, gesamt und
  je Rolle. Nenner und Vergleichswerte stehen unter
  [Support-Ranking gegen echte Builds](#support-ranking-gegen-echte-builds-233).

Exit 0 bedeutet alle Fälle mit Plan und alle gesetzten Erwartungen erfüllt.
Exit 5 meldet mindestens einen Fall ohne Plan (einschließlich Decoderfehler),
Exit 6 verletzte Erwartungen bei vollständiger Planabdeckung. Beide erzeugen einen
Bericht. Exit 2 meldet fehlende oder überzählige Positionsargumente, Exit 1 sonstige
Argument-, Eingabe- oder Dateifehler. Eingabedateien sind auf je 64 MiB begrenzt.
