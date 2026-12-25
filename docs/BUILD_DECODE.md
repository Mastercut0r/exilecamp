# PoB2-Exporte offline dekodieren

Nach `pnpm install --frozen-lockfile` im Projektstamm ausführen. Die Tests erzeugen
synthetische Exporte im Speicher und benötigen weder einen Snapshot noch einen Abruf.

```sh
pnpm --filter @poe2-planner/data-sync test decode
pnpm --filter @poe2-planner/data-sync exec tsx src/build-audit/decode-cli.ts .cache/build-audit/snapshot.json
```

Die private Eingabedatei liegt unter `packages/data-sync/.cache/build-audit/`.
Sie enthält `schemaVersion: 1` und ein Array `cases`. Jeder Eintrag enthält genau
`schemaVersion`, `caseId`, `source`, `league`, `patch`, `snapshot` gemäß
[Format v1](BUILD_AUDIT.md) sowie `code` als Base64url-kodierten Zlib-Export.
Codes nie als Kommandozeilenargument übergeben. Abruf und Web-App bleiben unabhängig.

Die CLI schreibt die erfolgreichen Fälle als validiertes Manifest v1 auf stdout.
Ohne erfolgreiche Fälle bleibt stdout leer. Auf stderr steht ein JSON-Bericht
mit `results` pro Fall und `totals`. Ein defekter Export erhält einen festen
Fehlergrund. Die übrigen Fälle behalten ihre Nummern.

- Exitcode 0 bedeutet Erfolg, 2 falsche Argumente, 3 Lesefehler oder zu große Datei,
  4 ungültiges Snapshot-Format und 5 mindestens einen fehlerhaften Export.
- Grenzen sind 64 MiB pro Datei, 1 MiB pro Code, 4 MiB pro entpacktem XML,
  64 XML-Ebenen und 64 Gems pro Gruppe. DTDs sind ausgeschlossen.
- Nur das ausgewählte Skill-Set und die Knoten der aktiven Baum-Spezifikation
  werden übernommen. Aktivstatus und Links bleiben strukturell erhalten.
  Support-Links zeigen zum Hauptsockel. Bei `TriggersOtherSkill` zeigt dieser
  auf eingebettete aktive Skills. Die Links bewerten keine Kompatibilität.
- `variantId`, `skillId` und `gemId` werden gegen Katalog-ID, Effekt-ID und
  Metadatenpfad geprüft. Widersprüche bleiben offen. Der Namensabgleich
  normalisiert Unicode, Apostrophe, Leerraum und Großschreibung. Römische
  Stufen bleiben erhalten. Die Gem-Stufe aus `level` entscheidet keine Variante.
- Nur aktivierte Gems in aktivierten Gruppen zählen. `matched` und `total`
  zählen Vorkommen je Typ einschließlich Wiederholungen. Offene Zuordnungen
  zählen als `ambiguous` oder `unknown`. Eindeutige Kandidatentypen, Support-IDs,
  Metadatenpfade oder der Hauptsockel bestimmen den Nenner. Unklare weitere
  Sockel zählen separat als `unclassified`, da sie aktive Skills enthalten können.
