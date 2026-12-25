# Build-Stichproben lokal prüfen

Die Entwicklungs-CLI in `packages/data-sync/src/build-audit/` prüft bereits anonymisierte
JSON-Stichproben offline. Sie liest die eingecheckten Spielkataloge aus `data/generated/`.
Weder der reguläre Daten-Sync noch die Web-App rufen sie auf.

## Reproduzieren

Für #108 und #110 siehe [historische Auswahl und zehn fachlich geprüfte Referenzen](BUILD_SAMPLES.md).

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

## Geplante Root-Befehle

Diese Befehle werden erst mit ihrer jeweiligen Implementierung freigeschaltet.

| Befehl | Geplanter Schritt |
| --- | --- |
| `pnpm builds:audit` | BuildPlans offline auswerten und einen kompakten Prüfbericht erstellen |
