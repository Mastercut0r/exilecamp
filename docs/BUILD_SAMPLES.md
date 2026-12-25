# Stichprobe und Referenzfälle für #110

Die beiden Bestände haben eigene Fallnummern. Bei Vergleichen immer den Bestand
(`real` oder `references`) mit angeben. Nur die synthetischen Fälle haben Sollwerte.

## Zehn synthetische Referenzen offline prüfen

Nach `pnpm install --frozen-lockfile` im Projektstamm ausführen. Für jeden Lauf
ein neues Ausgabeverzeichnis wählen.

```sh
pnpm --filter @poe2-planner/data-sync test references
pnpm builds:convert packages/data-sync/src/build-audit/fixtures/references.json packages/data-sync/reports/references packages/data-sync/src/build-audit/fixtures/reference-overrides.json
```

Das [Manifest](../packages/data-sync/src/build-audit/fixtures/references.json) beschreibt
eigene Minimalbeispiele für Katalog 1.0. Datum, Klasse und Level 80 sind feste
Testparameter. Die [Overrides](../packages/data-sync/src/build-audit/fixtures/reference-overrides.json)
geben die beabsichtigten Ziele und Rollen vor. Für die Prüfung automatischer
Vorschläge den letzten Parameter weglassen und ein anderes Ziel wählen.
Eine übernommene Vorgabe belegt keine erfolgreiche automatische Erkennung.
Beide Läufe liefern neun vollständige Pläne und einen Teilplan.

### Fachliche Erwartungen

Grundlage sind die englischen Beschreibungen, Tags und Waffenanforderungen der
[Skills](../data/generated/skills.json) und [Supports](../data/generated/supports.json)
sowie die [Profil- und Board-Konventionen](CONCEPT.md). Rollen beschreiben den
gewählten Spielplan. Die Zahlen kürzen `case-000001` bis `case-000010` ab.
Nur ausdrücklich genannte Spirit-Gruppen reservieren Spirit. Die verfügbare Menge
ist unbekannt. Nur Fall 7 hat einen verknüpften Zauber. Alle anderen bekannten
Gruppen sind eigenständige Slots. Keine Aussage zu DPS oder einer exakten Coach-Stufe.

| Fall | Profil und Rollen mit Begründung | Erwarteter Befund und offene Fragen |
| --- | --- | --- |
| 1 Wolf | Gestaltwandlung, Wolf, Nahkampf und Kälte. Lunar Assault trifft als Wolf einen Bogen vor dem Spieler (Clear). Shred nutzt eingefrorene Gegner für Eisfragmente (Payoff). Herald of Ice ist ein dauerhafter Spirit-Buff (Utility). | Die Klauen sind Nahkampf. Fragmente begründen kein Fernkampfziel. Einfrieren und Zersplittern durch einen geeigneten Angriff bleiben Bedingungen. Der Herald ist kein gesockelter Zauber. |
| 2 Bogen | Fernkampf und Blitz. Lightning Arrow streut Blitzstrahlen auf weitere Gegner (Clear). Rapid Attacks I beschleunigt Angriffe und gehört von Sockel 2 an 1. | Den Support am Bogenangriff erhalten. Weder Ketten noch Blitzschaden belegen garantierten Schock. |
| 3 Betäubung | Nahkampf und Stun. Boneshatter nutzt für Betäubung vorbereitete Gegner und erzeugt bei schwerer Betäubung eine Schockwelle (Payoff). | Ein gesondertes Setup für den vorbereiteten Zustand fehlt. Die Schockwelle ist kein Beleg für das Blitzleiden Schock. |
| 4 Direkter Zauber | Zauber und Blitz. Frost Bomb pulsiert für elementare Exposure (Setup), Arc springt zwischen Zielen (Clear). | Arc wird separat gewirkt. Die Kälte der Bombe ist kein zweites Hauptziel. Treffer im Wirkfenster und eine Blitzinfusion bleiben offen. |
| 5 Schaden über Zeit | Zauber, Chaos und DoT. Essence Drain legt beim Treffer einen anhaltenden Chaos-Debuff auf Gegner (Clear durch wiederholtes Wirken). | Der Debuff belegt DoT ohne Gift. Automatische Ausbreitung auf weitere Ziele ist unbelegt. |
| 6 Minions | Minion und Feuer. Wiederkehrende Skeletal Arsonists werfen Bomben als primäre Schadensquelle (Clear). Die dauerhafte Beschwörung belegt Spirit. | Kein eigener Fernkampfangriff des Spielers. Für die befohlene Detonation fehlt ein weiterer belegter Diener. |
| 7 Trigger | Zauber, Blitz und Crit. Spark liefert Treffer (Clear). Cast on Critical sammelt bei kritischen Treffern Energie (Spirit, Payoff). In Gruppe 2 führt der Trigger von 1 zu Arc auf 2. Controlled Destruction auf 3 unterstützt über den Host auf 1 den treffenden Zauber. | Arc bleibt eingebettet. Der Support verhindert kritische Treffer von Arc, er betrifft den separaten Spark nicht. Kritchance und Auslösefrequenz bleiben offen. |
| 8 Totem | Totem und Slam. Shockwave Totem schlägt wiederholt in seiner Umgebung zu (Clear). Die zeitlich begrenzte Aufstellung ist aktiv. | Den Slam führt das Totem aus. Es erzeugt selbst keinen Jagged Ground für die zusätzliche Eruption. |
| 9 Negativkontrolle | Absichtlich Wolf, Gestaltwandlung, Fernkampf, Feuer und Schock. Shred soll allein den Clear tragen. | Die Klauen verfehlen den verlangten Hauptstil. Für Feuer und Schock fehlen Belege. Weder Sprung noch Eisfragmente lösen diese Lücken. |
| 10 Unvollständig | Wind Dancer ist als dauerhafte defensive Hilfe eingeplant (Spirit, Utility). Der zweite Hauptsockel ist unbekannt. Ziele und zweite Rolle bleiben offen. | Gruppe 2, Sockel 1 als ungeklärt erhalten. Kein Ersatzslot, kein erfundener Angriff und kein mechanischer Widerspruch aus fehlenden Daten. |

## Historische Stichprobe

Lokale Auswertung zweier öffentlicher Dateistände von
`data/builds-runesofaldur.json` aus POE2-Builds-Scraper. Liga Runes of Aldur,
Patch in beiden Fällen unbekannt. Die Zeitpunkte stammen aus den Dateien.
Die Auswahllisten sind keine Grundgesamtheit für Aussagen über die Meta.

| Stand (UTC) | Version | Auswahlliste | Exporte | Behalten |
| --- | --- | ---: | ---: | ---: |
| [4. August 2026](https://github.com/frankthetank001/POE2-Builds-Scraper/tree/44fb8422094b39d5c692fa97308b31fb4e9b69f5/data) 08:15:55 | 0646-20260804-18501 | 305 | 30 | 25 |
| [4. Juni 2026](https://github.com/frankthetank001/POE2-Builds-Scraper/tree/7dfd92c41ed4d1e1643f3daefd50e08b056842e6/data) 10:53:46 | 0339-20260604-30257 | 100 | 30 | 9 |

Beide Dateien enthielten je 30 verschiedene, decodierbare Exporte. Ein Vorabvergleich
mit dem 3. August ergab dieselben prägenden Gruppen wie am Folgetag. Dieser Stand
geht nicht in die 60 Kandidaten ein. Die Auswahl ist gezielt und manuell.
Zuerst pro Ascendancy und prägender Kombination einen Vertreter wählen. Dabei
aktivierte Hauptgems mit mindestens vier belegten Sockeln in der Gruppe bevorzugen.
Gleiche Ascendancy und gleicher Kern bleiben zusammen, auch wenn Buffs, Supports
oder Nebenfertigkeiten wechseln. Andere Ascendancies mit ähnlichem Kern sind
bewusste Vergleichsfälle. Unterschiede in der Spielabsicht sind nicht beobachtbar.

- August entfielen 7 und 23 wegen unklarem offensiven Kern sowie 24, 28 und 29 als weitere Ice-Shot-, Twister- und Spark-Varianten derselben Ascendancy.
- Juni ergänzt Twister, Ember Fusillade, Comet, zwei Granatenkonzepte, Banner, Flicker Strike, ein Angriffstotem und Ice Nova. 16 und 29 bleiben zu unklar. Die übrigen 19 wurden als weitere Varianten oder wegen bereits abgedeckter Mechaniken zurückgestellt. Beispiel 3 wiederholt den Titan mit Bear Rampage und Lunar Assault. Für die Bannergruppe genügt 15 statt zusätzlich 30.

**Verteilung der 34 Fälle über 22 Ascendancies**

| Fälle je Ascendancy | Ascendancies |
| ---: | --- |
| 3 | Gemling Legionnaire, Martial Artist, Oracle |
| 2 | Disciple of Varashta, Infernalist, Pathfinder, Stormweaver, Tactician, Titan |
| 1 | Abyssal Lich, Amazon, Blood Mage, Chronomancer, Deadeye, Invoker, Lich, Ritualist, Shaman, Smith of Kitava, Spirit Walker, Warbringer, Witchhunter |

Die folgenden engen Indikatoren zählen Fälle mit aktivierter Gruppe und aktiviertem
Hauptgem auf Sockel 1 bei mindestens vier Sockeln. Mehrfachzählung zwischen Zeilen
ist beabsichtigt. Die IDs beziehen sich auf die unten neu nummerierte Auswahl.

| Mechanik | Indikator | Fälle von 34 |
| --- | --- | --- |
| Formwechsel | WolfShred oder LunarAssault | 2 (1, 10) |
| Fernkampf | IceShot oder LightningSpear | 5 (1, 9, 12, 15, 18) |
| Nahkampf | ShieldWall, Boneshatter oder FlickerStrike | 5 (16, 20, 21, 32, 33) |
| Eigenständige Zaubergruppe | Spark oder Arc als Hauptgem | 5 (2, 3, 4, 6, 19) |
| DoT | EssenceDrain | 1 (13) |
| Minions | SkeletalArsonist oder SkeletalReaver | 2 (11, 24) |
| Trigger | CastOnCriticalStrike mit Link zu aktivem bekanntem Ziel | 11 (2, 3, 6, 7, 13, 14, 17, 22, 27, 28, 34) |
| Totems | MetaSpellTotem oder AncestralWarriorTotem | 3 (8, 23, 33) |

Alle acht Gruppen sind vertreten. Eigenständige Gruppen belegen keine tatsächliche
Tastenbelegung. Insbesondere DoT ist dünn besetzt. Ein reiner Kältewolf, eine
bewusst widersprüchliche Zielwahl und die Absicht hinter fehlenden Daten sind
hier nicht gesichert. Die synthetischen Kontrollen zählen separat.

### Private Wiederholung

Keine Weitergabelizenz ersichtlich. Ausschließlich berechtigte lokale Kopien nach
[BUILD_FETCH.md](BUILD_FETCH.md) verwenden. Keine Abfrage von Spielerprofilen
oder internen APIs. Für die Eingabe genügen Liga, Aufnahmezeit, Version,
Listengröße und die Exportfelder in Originalreihenfolge. Alle Zwischenstände
unter den ignorierten Verzeichnissen belassen. Keine Berichte veröffentlichen.

```sh
pnpm builds:fetch --offline --source local --league "Runes of Aldur" --snapshot 2026-08-04T08:15:55Z --limit 30 --file packages/data-sync/.cache/0.json
pnpm builds:fetch --offline --source local --league "Runes of Aldur" --snapshot 2026-06-04T10:53:46Z --limit 30 --file packages/data-sync/.cache/2.json
pnpm builds:convert packages/data-sync/.cache/build-audit/local_Runes-of-Aldur_unknown_2026-08-04T081555Z_30/snapshot.json packages/data-sync/reports/0
pnpm builds:convert packages/data-sync/.cache/build-audit/local_Runes-of-Aldur_unknown_2026-06-04T105346Z_30/snapshot.json packages/data-sync/reports/2
```

Die beiden Berichte in obiger Reihenfolge zusammenführen. Folgenden Python-Code
im Projektstamm ausführen. Die einbasierten Positionen gelten nur für diese
beiden Versionen. Bei einem Patchwechsel die Auswahl erneut fachlich prüfen.

```python
import json
from pathlib import Path

root = Path("packages/data-sync")
cases = []
for folder, positions in [
    ("0", [1,2,3,4,5,6,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,25,26,27,30]),
    ("2", [1,5,7,11,14,15,17,19,26]),
]:
    rows = json.loads((root / "reports" / folder / "report.json").read_text(encoding="utf-8"))["results"]
    assert len(rows) == 30
    for pos in positions:
        case = rows[pos - 1]["input"]
        cases.append({**case, "caseId": f"case-{len(cases)+1:06d}"})
(root / ".cache/real.json").write_text(json.dumps({"schemaVersion": 1, "cases": cases}), encoding="utf-8")
```

```sh
pnpm builds:convert packages/data-sync/.cache/real.json packages/data-sync/reports/real
```

Ergebnis für #110 ist `packages/data-sync/reports/real` mit 34 Plänen,
34 Teilzuordnungen und keinem Ausfall. Beispiel `real/case-000013` enthält
Essence Drain und einen Crit-Trigger. Das allein belegt keine Verknüpfung
zwischen beiden. Die konkreten Links und Auslassungen in `report.json` prüfen.
Decoderzähler verbleiben in den ersten beiden Berichten.
