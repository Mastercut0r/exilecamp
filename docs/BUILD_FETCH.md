# Exporte für die Konvertierung sammeln

## Grenzen des Live-Zugriffs

Stand 25.12.2026 erlaubt die [API-Dokumentation von poe.ninja](https://poe.ninja/docs/api)
Drittanwendungen ausschließlich die dokumentierten Economy-Übersichten. Die CLI bricht
bei `--source poe.ninja` vor der ersten Anfrage ab. Das gilt für alle drei Stufen.

| Stufe | Ergebnis der Prüfung |
| --- | --- |
| Liga | Der [Build-Index](https://poe.ninja/poe2/api/data/build-index-state) war technisch erreichbar (HTTP 200). Er liefert Gesamtzahlen und Klassenanteile. Als interner Endpunkt ist er für Drittanwendungen gesperrt. |
| Auswahl | Der aktuelle Index enthielt keine `snapshotVersions` für die historische Suche. Eine unversionierte Suche für Standard lieferte HTTP 404. Es gibt keine freigegebene Build-Liste. |
| Charakterdetails | Eine unversionierte Anfrage ohne Spielerangaben lieferte HTTP 404. Profil- und PoB-Abrufe sind ausdrücklich ausgeschlossen. Kein Profil wurde angefragt. |

Die Zugriffsvorgaben sind entscheidend. Es gibt weder einen automatischen Ligawechsel
noch einen Login oder einen Ausweichdienst. Nur eigene oder zur Nutzung freigegebene
Exporte verarbeiten. Keine Proxys zu internen APIs verwenden.

## Lokal ohne Netzwerk

Eine UTF-8-Datei mit einem PoB2-Code je Zeile unter
`packages/data-sync/.cache/input.txt` ablegen. Neutrale Dateinamen verwenden,
denn pnpm kann Befehlsargumente anzeigen. Vom Projektstamm aus ausführen und
Liga, Patch und Aufnahmezeit auf die tatsächliche Quelle setzen.

```sh
pnpm builds:fetch --offline --source local --league Standard --patch 1.0 --snapshot 2026-01-01T00:00:00Z --limit 30 --file packages/data-sync/.cache/input.txt
pnpm builds:fetch --offline --source local --league Standard --patch 1.0 --snapshot 2026-01-01T00:00:00Z --limit 30
```

Der zweite Aufruf liest nur den Cache. Fehlende Daten führen zu einem Fehler.
Alternativ akzeptiert `--file` JSON mit `builds[].pob_export`. Falls vorhanden, müssen
`league`, `patch` und `scraped_at` mit dem Aufruf übereinstimmen. Ohne bekannten Patch
`--patch` weglassen. Die optionale Quellversion `snapshot_version` im Format
`NNNN-NNNNNNNN-NNNNN` und `roster_size` werden übernommen. Alle weiteren Profilfelder
werden verworfen. Die CLI liest höchstens 16 MiB und prüft nur die äußere
Base64url-Form (höchstens 1 MiB pro Code). Die Dekodierung erfolgt separat.

Für eine ausdrücklich freigegebene statische Datei die HTTPS-Adresse lokal als
`BUILD_SNAPSHOT_URL` setzen und `--source https` ohne `--file` verwenden. Adressen
mit Anmeldedaten, poe.ninja und Weiterleitungen sind gesperrt. Ein Download je
Cache-Fehltreffer, höchstens drei sequenzielle Versuche mit je 10 s Timeout.
Bei 403 sofortiger Abbruch, bei 429 mindestens `Retry-After` warten. Bei ungültiger
oder über 60 s langer Wartezeit endet der Lauf ohne erneuten Versuch.
`--offline` sendet auch bei dieser Quelle keine Anfrage.

## Ergebnis und Wiederholung

Unter `packages/data-sync/.cache/build-audit/<Quelle>_<Liga>_<Patch>_<UTC ohne Doppelpunkte>_<Limit>/`
liegen zwei Dateien. Leerzeichen im Liganamen werden durch Bindestriche ersetzt.
Die Kombination ist der feste Schlüssel einer Stichprobe. Pro Aufnahme einen eindeutigen
Zeitpunkt verwenden. Ein Cache-Treffer fragt auch bei geänderter URL keine neue Datei an.

- `manifest.json` enthält die Herkunft, Version, Auswahlregel und Zähler. stdout ergänzt `cacheHit`.
- `snapshot.json` ist die **private** Eingabe für die Konvertierung. Sie enthält `schemaVersion: 1` und `cases` mit den Herkunftsfeldern aus v1 und `code` anstelle von Beobachtung und Auswertung. Bereitgestellte Dateien erhalten pro Fall `source: local`. Der Transportweg steht im Manifest. Keine Codes veröffentlichen oder einchecken.

Die CLI zählt ungültige Zeilen bzw. Einträge und Wiederholungen in der ganzen Datei.
Leerzeilen entfallen. Sie vergleicht Codes ohne abschließende Padding-Zeichen und
übernimmt die ersten 1 bis 1000 eindeutigen Exporte in Eingabereihenfolge gemäß
`--limit`. Verschiedene Exporte derselben Figur bleiben getrennt. Bei null verwendbaren
Einträgen bricht sie ab. `population` bezeichnet ausschließlich die gemeldete Größe der
Auswahlliste oder bleibt `null`. Weder Ranglisten noch Klassenanteile erlauben hier
Aussagen über die Beliebtheit von Skill-Kombinationen.

## Historischer Offline-Test

Für den lokalen Test wurden aus der [historischen Stichprobe](https://github.com/frankthetank001/POE2-Builds-Scraper/tree/44fb8422094b39d5c692fa97308b31fb4e9b69f5/data)
nur die genannten Metadaten und Exportfelder übernommen. Eine Weitergabelizenz
war nicht ersichtlich. Die Datei wird weder mitgeliefert noch automatisch abgerufen.
Mit einer berechtigten lokalen Kopie lässt sich der Lauf so wiederholen.

```sh
pnpm builds:fetch --offline --source local --league "Runes of Aldur" --snapshot 2026-08-04T08:15:55Z --limit 30 --file packages/data-sync/.cache/example.json
```

Version `0646-20260804-18501`, Patch unbekannt, Auswahlliste 305, Eingabe 30,
ausgewählt 30, ungültig 0, Duplikate 0. Die Wiederholung ergab `cacheHit: true`.
