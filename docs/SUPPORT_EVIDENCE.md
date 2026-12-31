# Support Lab · Wer muss einfrieren?

**Empfehlung für [#158](https://github.com/Mastercut0r/path-of-exile-2/issues/158) — eine Bedingung direkt am Kartenwert erklären.** Ice Bite verlangt, dass der unterstützte Skill selbst einfriert. Biting Frost verbraucht eine bereits vorhandene Einfrierung. Im [moderierten PO-Durchlauf](SUPPORT_COMPREHENSION.md) blieb der +25-%-Buff sogar nach einem Wechsel des Zielzustands vermeintlich immer aktiv. Erst die Gegenüberstellung klärte den Unterschied. Deshalb für den [MVP](https://github.com/Mastercut0r/path-of-exile-2/issues/160) zuerst einen kurzen Satz je Karte erproben. Ob er allein genügt, ist offen.

## Was sollte ich vor dem Sockeln vorhersagen können?

Jeweils **eine** Alternative am selben Skill, ohne laufenden Buff. Gefragt ist, was dieser Treffer auslöst. Ein anderer Skill kann das Ziel vorher eingefroren haben.

| Skill und sichtbare Stufe | Ziel zunächst ungefroren | Ziel beim Treffer bereits eingefroren |
| --- | --- | --- |
| Zerfetzen (Shred) × Erfrierung I (Ice Bite) | Kein neuer +25-%-Kältebuff. Shred kann selbst nicht einfrieren. | Ebenfalls kein neuer Buff. Fremdes Einfrieren reicht nicht. |
| Shred × Beißender Frost I (Biting Frost) | Kein Mehrschaden aus dem Verbrauch. | Verbraucht der Treffer die Einfrierung, verursacht er 40 % mehr Schaden. |
| Mondangriff (Lunar Assault) × Ice Bite I | Der +25-%-Buff entsteht nur, wenn Mondangriff selbst einfriert. Aufbau allein reicht nicht. | Der vorhandene Zustand allein löst keinen Buff aus. |
| Mondangriff × Biting Frost I | Kein Verbrauchsbonus. Mit diesem Support kann Mondangriff selbst nicht mehr einfrieren. | Derselbe Bonus von 40 % beim Verbrauch. Die Einfrierung muss von anderswo kommen. |

**Gegenprobe ohne Einfrierverbot** — Auch Mondangriff mit erhöhtem Einfrierungsaufbau kann treffen, ohne einzufrieren. Dann löst Ice Bite nichts aus. Umgekehrt sperrt Shreds Verbot keinen der beiden Sockel. Ob nach dem Verbrauch weitere Treffer oder Eisfragmente ein gefrorenes Ziel vorfinden, bleibt offen.

## Reichweite im Katalog

[Projektstand 996a2cb](https://github.com/Mastercut0r/path-of-exile-2/tree/996a2cba2851e79262ff6bbeb0175a684a27d13e), Schema 1, Baum `1_0`. Die eingecheckten [Skills](../data/generated/skills.json) und [Supports](../data/generated/supports.json) enthalten 587 bzw. 657 Einträge. Von 385.659 Kombinationen sind **92.239** am leeren Hauptskill kompatibel (587 Skill-IDs, 655 Support-IDs). Das stimmt hier mit [#154](https://github.com/Mastercut0r/path-of-exile-2/blob/2f03ce512d5c97f1da867a0653af686b5ec7c3ad/docs/SUPPORT_EFFECTS.md) überein. Bei einem neuen Stand neu zählen.

Ein Paar zählt je Skill-ID und Support-ID. I und II zählen separat, unabhängig vom Freischalt-Tier. Keine weiteren Supports, Meta-Ziele, Filter oder Familiengruppierung. Jede Zeile zählt Skill-IDs nur einmal.

| Befund | Paare | Skills | Was lässt sich sagen? |
| --- | ---: | ---: | --- |
| Eigenes Einfrieren oder gefrorenes Ziel im Ranking erkannt | 4.154 | 587 | 14 Support-Einträge mit Signal. Davon bleiben 2.888 Paare außerhalb der Detailprüfung. |
| Beide regulären Familien zusammen | 1.266 | 331 | Für alle vier Stufen sind Auslöser und zugehöriger Kartenwert belegt. Keine unklare Zuordnung innerhalb dieser Auswahl. |
| Ice Bite I und II | 628 | 314 | Je 314 Paare. Eigene Auslösung erforderlich, Buffwert 25 bzw. 30 %. |
| ↳ Eigenes Einfrieren ausgeschlossen | 14 | 7 | Kein neuer Buff durch den Skill. Alle seine Stat-Sets geprüft. |
| ↳ Eigene Auslösung offen | 614 | 307 | Kein erkanntes Verbot. Keine Zusage, dass der Skill einfriert. |
| Biting Frost I und II | 638 | 319 | Je 319 Paare. 40 % mehr beim Verbrauch. Ob das Ziel dann gefroren ist, bleibt für alle 638 offen. |

**Zahlenvergleich** — Für die 638 Verbrauchspaare lässt sich derselbe betroffene Treffer mit und ohne diesen einzelnen Faktor vergleichen. Beim Verbrauch gilt 1,40 statt 1,00, sonst 1,00. Das ist kein Vergleich aller Folgen eines Sockelwechsels. Bei den 628 Buffpaaren gibt es keinen belegten prozentualen Gesamtschadensgewinn. Der Buff gewährt zusätzlichen Kälteschaden, keinen pauschalen Multiplikator. Für **0 von 1.266** Paaren folgt ein effektiver Gewinn über die gesamte Skillfolge. Die Abfrage ordnet auch keinem einzelnen Schlag oder Fragment einen garantierten Bonus zu.

## Belege und Grenzen

Die Katalogmetadaten nennen den beweglichen PoB2-Branch `dev`. Für die Stichprobe stimmen die Git-Blob-IDs der lokal geprüften Lua-Dateien mit dem verlinkten PoB2-Stand `b5948e2` überein. Zuordnung über `grantedEffectId`.

- **Auslöser.** [Ice Bite I/II][ice] verlangt laut Beschreibung eigenes Einfrieren. Die `statMap` führt `DamageGainAsCold` als Buff unter `FrozenEnemyRecently`. Erst die Beschreibung klärt, wer einfrieren muss. [Biting Frost I/II][bite] prüft dagegen `enemy.Frozen` für `Damage MORE`, verbraucht Freeze und setzt selbst `never_freeze`. II hinterlässt zusätzlich Unterkühlung. Die Lua-Bedingungen stehen so nur im Rohdatensatz.
- **Skillteile.** [Shred][shred] führt `never_freeze` bei Normal Strikes, Fast Strikes und Final Strike (Zeilen 16132, 16200, 16270). Das Auslösen von Eisfragmenten am gefrorenen Ziel ist ein eigener Stat. Shreds `consumes`-Hinweis ersetzt nicht die RPN-Prüfung auf `SkillConsumesFreeze`. [Mondangriff][lunar] hat im einzigen Set 80 % physische Umwandlung zu Kälte und einen Multiplikator für Einfrierungsaufbau. Auch `produces: Freeze` belegt nur eine mögliche Quelle.
- **Kontrolle aller sieben Verbote.** Zusätzlich zu Shred tragen [Glacial Cascade][cascade] (2/2), [Icestorm][storm] (2/2), [Snap][snap] (3/3), [Snipe][snipe] (3/3) und [Tasalio’s Charge][charge] (3/3) in jedem Set `never_freeze`, [Frost Darts][darts] (3/3) entsprechend `never_freeze_or_chill`. Der [Parser](../packages/data-sync/src/lua-ast.ts#L612-L616) übernimmt flache Stats aus dem ersten Set. [#144](../packages/data-sync/src/stat-translator.ts#L635-L662) entfernt in `coreEffects` wiederholte Zeilen. „Cannot Freeze“ nur bei Shreds erster Gruppe beweist daher keine Ausnahme für die anderen. Bei neuen oder widersprüchlichen Teilen die Reichweite erneut prüfen.
- **Gegenfall zur Familienwahl.** Auch Sevira’s Malice gehört zu Biting Frost, verbraucht Freeze aber für Corrupted Blood. Die 40 % folgen weder aus dem Familiennamen noch aus dem Verbrauch allein. Lineage-Einträge bleiben in der Gesamtsuche, außerhalb des Stufenvergleichs.
- **Fachlich offen.** Kein Nachweis für Verfügbarkeit, Trefferreihenfolge oder Buffdauer im eigenen Build. Die Spielmessung für Mondsegen × Verlängerte Dauer I steht separat im Abschnitt unten; Stufe II ist noch nicht direkt gemessen. Daraus folgt kein Spielwert.

## Mondsegen × Verlängerte Dauer [#200](https://github.com/Mastercut0r/path-of-exile-2/issues/200) · [#202](https://github.com/Mastercut0r/path-of-exile-2/issues/202)

Im Katalog besitzt Mondsegen (`WolfLunarBlessing`) eine Basisdauer von `5,00 s` (`base_skill_effect_duration = 5000`) plus `0,2 s` je verbrauchtem Rausch (`skill_lunar_blessing_extend_buff_by_X_ms_per_rage = 200`). Verlängerte Dauer I (`ProlongedDurationSupport`) und II (`ProlongedDurationSupportTwo`) liefern `+30 %` bzw. `+35 %` über `support_more_duration_skill_effect_duration_+%_final`.

Für den PO-Spieltest wurden ganze Sekunden der beobachteten Buffdauer gemeldet:

| Verbrauchter Rausch | Ohne Gem gemessen | Mit Verlängerte Dauer I gemessen | Rechnung bei I nur auf Basis (`5 × 1,30 + Rausch × 0,2`) | Alternative Rechnung bei I auf Gesamtdauer (`(5 + Rausch × 0,2) × 1,30`) |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 5 s | 7 s | 6,50 s | 6,50 s |
| 48 | 15 s | 16 s | 16,10 s | 18,98 s |

- **Einordnung:** Bei 48 Rausch sprechen die gemessenen `16 s` klar für das Basisdauer-Modell (`16,10 s`) und gegen eine Skalierung des Rauschanteils (`18,98 s`). Bei 0 Rausch unterscheiden sich die beiden Modelle rechnerisch nicht (`6,50 s`). Die alternative Rechnung auf die Gesamtdauer verbleibt ausschließlich hier in der Dokumentation und wird nicht in der Spieleransicht gezeigt.
- **Grenzen der Evidenz:** Für Verlängerte Dauer II (`+35 %`, rechnerisch `+1,75 s` auf die Basis bzw. `16,35 s` bei 48 Rausch; `19,71 s` bei alternativer Skalierung der Gesamtdauer) liegt noch keine separate Spielmessung vor. Patchstand und Messgenauigkeit (Anzeige/Rundung in ganzen Sekunden im Spiel) wurden nicht dokumentiert. Dauerboni aus dem Baum zählen seit #288 mit, solche aus Ausrüstung oder zusätzlichen Supports nicht.

## Mondsegen × +1 Stufe [#229](https://github.com/Mastercut0r/path-of-exile-2/issues/229)

Kältebeherrschung hebt Mondsegen um eine Stufe. Von 20 auf 21 ändern sich laut PoB2 der Buff (59 → 60 % Schaden als Kälte), der Mondstrahl (235 → 251 %) und seine Zusatzstrahlen (5 → 6). Der Zusatzstrahl kommt nur auf einzelnen Stufen dazu.

Grobe Rechnung für die Referenzfälle in `support-ranking-reference.test.ts`, keine Messung:

- **Annahmen:** Mondsegen mit 22 s Abklingzeit und 48 Rausch hält 14,6 s. Der Hauptangriff verursacht 250 % Waffenschaden pro Sekunde. Der Mondstrahl löst einmal pro Sekunde aus. Mana ist nie knapp.
- **Spanne:** Untergrenze mit einem treffenden Strahl je Auslösung, Obergrenze mit allen Strahlen (6, ab Stufe 21 7).

| Support | Dauerkampf | Buff läuft ohnehin durch |
| --- | ---: | ---: |
| Abklingzeit II | +23 bis 35 % | 0 % |
| Kältebeherrschung | +3 bis 21 % | +4 bis 22 % |
| Verlängerte Dauer II (nur Basisdauer) | +7 bis 10 % | 0 % |
| Effizienz | 0 % | 0 % |

Belastbar ist daraus nur die Reihenfolge zu Effizienz und im Dauerkampf Abklingzeit vor Kältebeherrschung. Zwischen Kältebeherrschung und Verlängerte Dauer entscheidet, wie viele Strahlen treffen.

## Kleinster Schritt für den Pilot

Den vorhandenen [Rankinggrund aus #148](../packages/domain/src/support-ranking.ts) auf der Karte aus #149 beibehalten. In der Domain die Bedingung mit dem passenden Effekt der **sichtbaren** Stufe verbinden. Für eigenes Einfrieren `selfTriggerMechanics` gegen `blockedMechanics` des Zielskills prüfen. Für Verbrauch `targetStateMechanics` und `explicitConsumes` nutzen. Das Verbot des Supports verhindert das eigene Einfrieren, nicht den Verbrauch. Die [Wirkungsfilter aus #147](../packages/domain/src/support-effects.ts) kennen Tempo, Wut und Nahdistanz. Keiner trifft hier zu.

Für beide Skills genügt dieselbe Regel ohne Namensabfrage. Bei unklarer Reichweite nur die belegte Voraussetzung nennen. Fehlt auch die Zuordnung zum Effekt, bleibt der bisherige Grund ohne Zusatz, Zahl oder Sperre. Keine zweite Stat-Auswertung in React. Beim Wechsel von Ziel, Variante oder Stufe neu zuordnen. Kein Eingriff in Ranking oder Belegung. Die Gegenfrage „Was ändert sich, wenn ein anderer Skill vorher einfriert?“ mit Mondangriff als Transfer im eigenen Labor prüfen. Diese Abnahme steht aus.

## Welche Skillteile ändern sich? [#165](https://github.com/Mastercut0r/path-of-exile-2/issues/165)

Die lokalen Dateien stimmen per Git-Blob-ID mit [act_int.lua][parts] und [sup_dex.lua][multi] aus PoB2 `b5948e2` überein. Vor dem Import enthielt der Katalog die Supportwerte als `effects`, `drawbacks` und `constantStats`. Bei Skills stammen die flachen Stats nur aus dem ersten Set. Die übersetzten Gruppen in `coreEffects` lassen wiederholte Zeilen aus. So war bei Feuerball zwar „+12“ sichtbar, die feste Anzahl aber nicht strukturiert zugeordnet.

| Skill | Befund je Stat-Set | Reichweite der Karte |
| --- | --- | --- |
| [Essence Drain][drain] | „Projectile“ enthält den direkten Chaostreffer. Erst „Damage over Time“ enthält Chaosschaden pro Minute, Verfall und 4 s Basisdauer. | 30 % mehr Schaden über Zeit. Der anfängliche Projektiltreffer erhält diesen Bonus nicht. |
| [Contagion][contagion] | Ein Set mit Chaosschaden pro Minute, Verfall und 5 s Basisdauer. | Derselbe Zeitbonus. Keine Aussage zu weiteren übertragenen Effekten. |
| [Feuerball][fireball] | „Projectile“ und „Explosion“ ohne Mengensperre. Nur „Firebolts“ enthält sowohl `base_number_of_projectiles = 12` als auch `number_of_projectiles_cannot_be_modified`. Die Beschreibung verknüpft den Ring mit Feuerinfusion. | Zwei zusätzliche Projektile beim Abschuss. Entsteht ein Ring, bleiben es zwölf Feuerblitze je Ring. Die Explosion ist kein weiterer Abschuss. |
| [Spark][spark] | „Base“ und „Cold-Infused“ enthalten eine stufenabhängige Projektilzahl, beide ohne Mengensperre. Das zweite Set hat zusätzlich `projectiles_nova`. | Zwei zusätzliche Projektile auch bei Kälteinfusion. Keine feste Ringgröße aus Feuerball übernehmen. |

[Schneller Verfall I und II][swift] haben jeweils ein Set mit 30 % mehr Schaden über Zeit und separat 30 % mehr Wirkung schädigender Beeinträchtigungen. Die Dauer von Fertigkeitseffekten und schädigenden Beeinträchtigungen sinkt um 20 bzw. 10 %. Die beiden Boni werden nicht addiert. [Mehrfachschuss I und II][multi] haben jeweils ein Set mit +2 Projektilen, 35 bzw. 25 % weniger Schaden und jeweils 20 % weniger Tempo. Daraus folgen weder Ring- oder Trefferzahlen noch ein Gesamtschadensgewinn.

Der [Import](../packages/data-sync/src/sync.ts) hält vor der Textübersetzung nur zwei optionale Belege fest. `timedChaosDoT` verlangt Chaosschaden über Zeit, Verfall und Basisdauer im selben Set. Auch [Profane Ritual][ritual] erfüllt dies mit 2 s. `projectileLaunch` erkennt ausschließlich die beiden geprüften Set-Folgen anhand der Teilbezeichnungen und Stats. Es gibt keinen allgemeinen Ablaufgraphen. Bei geänderten Set-Folgen, fehlenden Werten oder mehreren möglichen Zielen entfällt der jeweilige Zusatz. Bei einer Aktualisierung die Bedeutung der Teilbezeichnungen und Infusionen erneut gegen die Beschreibungen prüfen.

[parts]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua
[drain]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L7037
[contagion]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L3949
[fireball]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L7917-L8206
[spark]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L20449
[ritual]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L16561
[swift]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_dex.lua#L5391-L5470
[multi]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_dex.lua#L3174-L3261

## Offline nachzählen

Nach `pnpm install --frozen-lockfile` im Projektstamm in PowerShell ausführen (geprüft mit Node 24 und pnpm 10). Die Ausgabe nennt Paare, verschiedene Skills und verschiedene Support-Einträge. Die sieben Skill-IDs führen zur obigen Rohdatenprüfung. Fehlende Zeilen wie `Filter` und `unklar` bedeuten null.

```powershell
@'
const { skills } = require('../../data/generated/skills.json')
const { supports } = require('../../data/generated/supports.json')
const { isSupportCompatible, getSupportDesiredEffects } = require('../domain/src/index.ts')
const { analyzeSupportRankingSignals, buildTargetSkillProfile } =
  require('../domain/src/support-ranking.ts')
const rows = new Map()
function count(key, s, t) {
  if (!rows.has(key)) rows.set(key, [0, new Set(), new Set()])
  const r = rows.get(key)
  r[0]++
  r[1].add(s.id)
  r[2].add(t.id)
}
const signals = supports.map(analyzeSupportRankingSignals)
for (const s of skills) {
  const blocked = buildTargetSkillProfile(s, 'main').blockedMechanics.has('Freeze')
  for (const [i,t] of supports.entries()) {
    if (!isSupportCompatible(s,t,[])) continue
    count('alle',s,t)
    const r = signals[i]
    const self = r.selfTriggerMechanics.has('Freeze')
    const target = r.targetStateMechanics.has('Freeze')
    if (self || target) count('Signal',s,t)
    if (t.isLineage || !['Ice Bite','Biting Frost'].includes(t.gemFamily)) continue
    count(t.name,s,t)
    count('beide Familien',s,t)
    if (getSupportDesiredEffects(t).length) count('Filter',s,t)
    const ice = t.gemFamily === 'Ice Bite'
    const id = ice ? 'support_ice_bite_buff_grant_%_added_cold_attack_damage'
                   : 'support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final'
    const ok = ice ? self && !target : target && !self && r.explicitConsumes.has('Freeze')
    if (!ok || !t.effects.some(e => e.statId === id && Number.isFinite(e.value))) {
      count('unklar',s,t)
      continue
    }
    count(ice ? blocked ? 'Verbot' : 'offen' : 'Verbrauch',s,t)
    if (ice && blocked) console.log(s.id,t.name)
  }
}
console.log(skills.length,supports.length)
for (const [key,[n,s,t]] of rows) console.log(key,n,s.size,t.size)
'@ | pnpm --dir packages/data-sync exec node -r tsx/cjs
```

[ice]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_int.lua#L5690-L5771
[bite]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_int.lua#L849-L921
[shred]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/other.lua#L16050-L16317
[lunar]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_str.lua#L13164-L13286
[cascade]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L11475-L11688
[storm]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L13772-L14005
[snap]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L19594-L19897
[snipe]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_dex.lua#L7229-L7531
[charge]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/other.lua#L38865-L39121
[darts]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L9720-L10014

## Supports über Zweit-Skills [#230](https://github.com/Mastercut0r/path-of-exile-2/issues/230)

Ein Support passt, wenn er den Hauptskill oder einen Zweit-Skill der Gemme unterstützt. Bei Mondsegen kommen dadurch 162 Supports ohne Lineage hinzu, darunter Kälte-Einstimmung. Sie wirken nur auf den Mondstrahl.

- **Im Spiel bestätigt:** Kälte-Einstimmung lässt sich in Mondsegen sockeln (PO, 30.12.2026).
- **Indiz aus den Spieldaten:** Die im Spiel hinterlegten Support-Empfehlungen (`recommended_supports` in RePoE) passen bei den 131 Gemmen mit Zweit-Skill 991-mal zum Hauptskill und 513-mal nur zu einem Zweit-Skill. 88 passen zu keinem von beiden, meist Befehle beschworener Kreaturen.
- **Im Spiel bestätigt (zweiter Skill):** Der Tooltip von Kältebeherrschung führt Zerfetzen als unterstützbar auf, mit „Eisfragmente“ als passendem Teil (PO, 30.12.2026). Alle zehn dort gelisteten Skills stimmen mit unserer Regel überein, auch Solarsphäre, Kreuzschlitzer und Überwältigende Präsenz als nicht unterstützbar.
- **Offen:** Bei Sprung listet der Tooltip auch die Zweit-Skills „Mal des Raubtiers“ und „Wolf beschwören“ einzeln, hier beide als nicht unterstützbar. Das Spiel prüft sie also vermutlich auch bei Meta-Skills. Unsere Regel lässt sie dort bewusst außen vor.

## Ranking nach Gewinn am Skill [#231](https://github.com/Mastercut0r/path-of-exile-2/issues/231)

Das Ranking schätzt je Support den relativen Gewinn in sieben Bereichen (Schaden, Wirkungsdauer, Tempo, Fläche, Kontrolle, Kosten, Überleben). Der Fokus gewichtet nur diese Bereiche, keine einzelnen Supports. Umsetzung in [support-gain.ts](../packages/domain/src/support-gain.ts). Auslöser, Konflikte und Build-Tags aus `support-ranking.ts` kommen wie bisher dazu.

**Aus den Daten**

- **+1 Stufe:** Mittel der Schadenswerte des Skills von Stufe 20 auf 21, z. B. Mondangriff 5 %, Herold des Eises 8 %, Arktisches Geheul 15 %. Der Varianten-Vergleich rechnet mit demselben Wert.
- **Dauer und Abklingzeit** eines Schaden-Buffs zählen nur, bis der Buff dauerhaft läuft. Dauer wirkt nur auf den Basisanteil (siehe #200). Arktisches Geheul (8 von 8 s) und die Male Freezing Mark und Voltaic Mark laufen schon ohne Support durch, dort bringt beides nichts (#299).
- **Dauer anderer Skills** zählt ohne diese Grenze, denn sie meint etwas anderes: Bei Frost Wall und Elemental Storm können mehrere Wirkungen nebeneinander stehen. Bloodstalker (8 s Verstohlenheit, 9 s Abklingzeit) läuft nie dauerhaft, weil sich Abklingzeiten in Verstohlenheit nicht erholen (Stichwort `Stealth` in [keywords.json](../data/generated/keywords.json)).
- **Kosten** zählen je Sekunde. Bei langer Abklingzeit oder kostenlosen Skills bleibt fast nichts übrig.
- **Rausch aus Nahkampftreffern** zählt als Schaden ohne Zahl, denn jeder Punkt gibt 1 % mehr Angriffsschaden. Ausnahme sind Angriffe mit Abklingzeit im Boss-Fokus.
- **Schadensarten** zählen mit ihrem Anteil nach der eigenen Umwandlung des Skills (siehe unten). Ziele des Builds spielen dabei keine Rolle.
- **Gesperrtes Tempo** (z. B. Supergeladener Hieb) ergibt keinen Tempo-Gewinn.

**Gesetzte Annahmen, nicht gemessen**

| Annahme | Wert |
| --- | --- |
| Ausgangsstufe / verbrauchter Rausch | 20 / 48 |
| Zusätzlicher Strahl oder Projektil durch eine Stufe | Mitte zwischen „einer trifft“ und „alle treffen“ (Mondstrahl: 16 %) |
| Bonus nur unter einer Bedingung | 80 %, bei fehlender Voraussetzung im Build 40 % |
| Bonus nur bei niedrigem Leben | 40 % |
| Erhöhter statt mehr Schaden | 40 %, siehe [Gain und erhöhter Schaden aus dem Skillbaum](#gain-und-erhöhter-schaden-aus-dem-skillbaum-287) |
| Mehr maximaler Schaden (Heft) | 50 %, weil nur das obere Ende der Spanne steigt |
| Weniger Schaden nur bei Wiederholungen (Unleash) | 0 %, die Wiederholungen kommen zum normalen Zauber dazu |
| Zusätzliche Treffer durch einen Support | jeder zählt halb, siehe [Zusätzliche Treffer](#zusätzliche-treffer-275) |
| Support wirkt nur auf einen Zweit-Skill | 60 % der Punkte |
| Effekt ohne vergleichbare Zahl | 60 % der Punkte eines 25-%-Gewinns, Durchdringung 85 % |

**Klassen auf der Karte:** groß ab 20 %, mittel ab 10 %, klein ab 1 %. Nachteile verringern die Klasse. Zählt ein Bereich im gewählten Fokus kaum, bleibt auch ein hoher Wert klein oder mittel. Ohne belastbare Zahl steht dort „nicht bezifferbar“.

**Nicht belegter Auslöser:** Der daran hängende Bonus wird nicht beziffert, und ein solcher Support steht nie auf Platz 1. In der Suche gilt das nicht.

**Offen:** Die Gewichte je Fokus sind an den Referenzfällen in `support-ranking-reference.test.ts` ausgerichtet. Die Spielsituation (kurzer Kampf oder Dauerkampf) fehlt noch (#232). Der [Abgleich mit echten Builds](BUILD_AUDIT.md#support-ranking-gegen-echte-builds-233) zeigt, welche Wirkungen das Ranking noch übersieht.

### Schadensbuffs durch schwere Betäubung [#311](https://github.com/Mastercut0r/path-of-exile-2/issues/311) · [#277](https://github.com/Mastercut0r/path-of-exile-2/issues/277)

Überwältigende Wut und Practical Magic geben ihren Bonus erst, wenn eine unterstützte Fertigkeit einen Gegner schwer betäubt.

- **Werte (Spieldaten):** Überwältigende Wut gibt 5 s lang 25 % des Schadens zusätzlich als physischen Schaden („Gain 25% of Damage as Physical Damage for 5 seconds on Heavy Stunning an enemy with Supported Skills“) und senkt den Betäubungsaufbau um 50 %. Practical Magic gibt 8 s lang 15 % bzw. 40 % mehr Zauberschaden.
- **Auslöser:** Nur Treffer bauen Betäubung auf, und zwar nach Schaden (Spielbegriff „Schwere Betäubung“). Mondsegen selbst trifft nicht, nur sein Mondstrahl. Die Karte nennt deshalb den Skill, der betäuben muss.
- **Ranking:** Wie oft ein Skill schwer betäubt, steht nicht in den Daten. Der Bonus gilt nur bei Skills als belegt, die vorbereitete Gegner („Primed for Stun“) schwer betäuben (`crushing_blow`), sonst als nicht bezifferbar. Mehr Zauberschaden zählt nur bei Zaubern.
- **Betäuben ohne Aufbau:** Knochenbrechen und Wing Blast haben neben `crushing_blow` auch `cannot_heavy_stun`, bauen also selbst keine Betäubung auf. Ihre Beschreibungen sagen beide, dass vorbereitete Gegner trotzdem schwer betäubt werden.

### Explosionen beim Tod von Gegnern [#328](https://github.com/Mastercut0r/path-of-exile-2/issues/328)

Fünf Supports lassen Gegner explodieren, die in einem bestimmten Zustand sterben. Umsetzung in [kill-explosions.ts](../packages/domain/src/kill-explosions.ts).

| Support | Auslöser | Schaden (PoB2, `additionalGrantedEffectId1`) |
| --- | --- | --- |
| Gefrorene Bosheit | der Skill tötet einen eingefrorenen Gegner | 3 × 10 % des maximalen Lebens als Kälte, nach 1,5 s |
| Feuriger Tod | ein vom Skill entzündeter Gegner stirbt | mit 60 % Chance 10 % als Feuer |
| Eonyrs Donner | ein vom Skill elektrisierter Gegner stirbt | 15 % als Blitz, nach 0,4 s |
| Knochensplitter | der Skill tötet einen festgesetzten Gegner | keine Angabe in den Spieldaten, PoB2 nimmt 25 % an |
| Pestausbruch | ein vom Skill vergifteter Gegner stirbt | hängt vom Gift ab |

- **Ranking:** Die Explosion hilft gegen Gruppen und zählt deshalb als Fläche. Den Skill selbst verstärkt sie nicht. Schadensart und Zustand geben darum keine Punkte dafür, dass sie zum Skill passen. Ein gewähltes Zustandsziel wie Einfrieren zählt weiter.
- **Zustand:** Er muss aus dem Build kommen. Kann die Schadensart des Skills ihn grundsätzlich auslösen (Kälte und Einfrieren), kostet die fehlende Angabe bei „der Skill tötet“ keine Punkte.
- **Noch nicht enthalten:** Überschneidungen mit anderen Skills wie Herold des Eises ([#329](https://github.com/Mastercut0r/path-of-exile-2/issues/329)).

### Zusätzliche Treffer [#275](https://github.com/Mastercut0r/path-of-exile-2/issues/275)

Manche Supports geben zusätzliche Treffer und senken dafür den Schaden. Beides zählt zusammen. Die Frage ist, ob ein zusätzlicher Treffer **dasselbe Ziel** trifft oder nur **weitere Ziele** erreicht.

| Art | Dasselbe Ziel | Beleg |
| --- | --- | --- |
| Weitere Projektile | nein | Stichwort `Projectile` in [keywords.json](../data/generated/keywords.json): Von gleichzeitig abgefeuerten Projektilen trifft nur eines dasselbe Ziel. |
| Weitere Projektile eines Armbrust-Skills | ja | Stichwort `Crossbow`: Alle Projektile eines Armbrust-Skills können dasselbe Ziel treffen. Im Kreis abgefeuerte (Burst Nova) zählen trotzdem nicht. |
| Zweite Explosion derselben Granate (Payload) | ja | Die Granate liegt noch an derselben Stelle. |
| Kaskaden | nein, vorsichtige Annahme | Laut Beschreibung entstehen sie neben dem Zielgebiet. Ob sie sich überlappen, steht nicht in den Daten. |
| Weitere Spalten | nein, vorsichtige Annahme | Mehrere Spieler berichten, dass sich gleichzeitig ausbrechende Spalten am selben Ziel nicht addieren ([Test vom Mai 2026](https://www.pathofexile.com/forum/view-thread/3930910), [Upheaval mit Sunder](https://www.pathofexile.com/forum/view-thread/3625180)). Einzelne widersprechen, eine offizielle Aussage fehlt. |

**So wird gerechnet**

- Jeder zusätzliche Treffer zählt halb, also als Mitte zwischen „keiner trifft“ und „alle treffen“. Bei Projektilen zählt er im Verhältnis zu denen, die der Skill schon abfeuert.
- Am selben Ziel erhöht er den Schaden. Weitere Ziele zählen im Bereich Fläche.
- Nachteile, die nur für die zusätzlichen Treffer gelten, senken den Skill selbst nicht. Das betrifft Gabelung, Verketten, Durchbohren, abzweigende Spalten und Nachbeben. Der Varianten-Vergleich hält es genauso.
- Der Varianten-Vergleich zeigt weiterhin den Schaden je Treffer und die zusätzlichen Treffer getrennt.

| Skill × Support | Rechnung | Ergebnis |
| --- | --- | --- |
| Flame Wall × Spell Cascade | Fläche 0,8 × (1 + 2 × 0,5 × 0,8 × 1), Schaden 0,7 | +44 % Fläche, −30 % Schaden |
| Cluster Grenade × Multishot II | Schaden 0,75 × (1 + 2 × 0,5) | +50 % Schaden am selben Ziel |
| Ice Shot × Multishot II | ein Projektil trifft das Ziel | −25 % Schaden, doppelt so viele Ziele |
| Entangle × Branching Fissures II | 1 + 2 × 0,5 × 0,65 × 0,7 | +45,5 % Fläche |

**Ohne Zahl:** Doppelte Einsätze (Second Wind) und ihre langsamere Erholung gleichen sich über längere Kämpfe etwa aus, der Vorteil hängt von der Kampfdauer ab. Auch ein höheres Limit (Overabundance), frühere Zündung (Short Fuse) und spektrale Projektile (sie feuern erst in einer Angriffspause) sind nur benannt.

**Bewusst offen**

- **Nachteil in Zahlen, aber kein vergleichbarer Nutzen:** Multitrap (jede Falle verbraucht einen eigenen Einsatz), Skitterbots (Fallen laufen selbst), Splinter Totem I/II (nur noch ein Totem, das sich teilt), Fortress I/II (Wand im Kreis und länger). Ein Test meldet jeden weiteren Support dieser Art.
- **Keine Wirkung gelesen, aber auch kein Abzug:** Weitere 92 Familien, etwa Auslöser (Blade Eruption, Volcanic Eruption), Zustände (Blind, Pin), Ladungen (Charge Profusion) und dauerhafte Buffs (Mysticism). Sie zählen über ihre Kategorie als „nicht bezifferbar“. Allgemeine Boni stehen dabei hinten, siehe [Dauerhafte Buffs](#dauerhafte-buffs-276).

### Dauerhafte Buffs [#276](https://github.com/Mastercut0r/path-of-exile-2/issues/276)

Manche Supports verbessern den Buff selbst, andere nutzen ihn nur als Träger für einen eigenen Bonus (z. B. Mysticism).

- **Regel:** Verlangt ein Support genau „dauerhaft“ und „Buff“ (`requireSkillTypes: Persistent, Buff, AND`), passt er zu jedem dauerhaften Buff. Er kann also nichts verbessern, was einen bestimmten Buff ausmacht. Wer den Skill verbessert, verlangt eine weitere Eigenschaft, etwa `GeneratesRemnants` oder `Banner`.
- **Rang:** Allgemeine Boni zählen ein Viertel der Punkte, höchstens 9. Das liegt unter einem Effekt ohne Zahl an einem Buff wie Mana Remnants, auch wenn die Ziele des Builds zum Bonus passen. Beide Werte sind gesetzt, nicht gemessen.
- **Karte:** Sie nennt den „allgemeinen Bonus“ statt eines Gewinns.
- **Empfohlen:** Dauerhafte Buffs zeigen dort mindestens die fünf besten Familien mit positiver Punktzahl. Sonst bliebe die Liste oft leer, denn manche Buffs haben nur allgemeine Supports.
- **Abklingzeit:** Trägt ein Skill `cooldown_recovery_modifiers_also_apply_to_repeat_interval` (z. B. Ghost Dance), verkürzt Abklingzeiterholung den Abstand seiner Wirkung und zählt voll. Zusätzliche Einsätze (Second Wind) bringen dort nichts, nur die langsamere Erholung bleibt.

### Überreste [#303](https://github.com/Mastercut0r/path-of-exile-2/issues/303)

Supports für Überreste (Remnants) zählen in einem eigenen Bereich. Er wiegt in jeder Rolle gleich viel, auch hier sind die Gewichte gesetzt und nicht gemessen.

| Wirkung | Stat | Wertung |
| --- | --- | --- |
| Stärkere Überreste (Remnant Potency) | `remnant_effect_+%` | steigt mit dem Wert |
| Mehr Überreste (Abundant Remnants) | `chance_%_to_create_additional_remnant` | steigt mit dem Wert, 25 % zählen wie 25 % stärkere |
| Größere Reichweite (Harmonic Remnants, Magnetism) | `remnant_pickup_range_+%` | fester, kleinerer Wert, weil die Überreste selbst gleich bleiben |
| Wirkung auf Verbündete (Selfless Remnants) | `remnants_affect_allies_in_presence_instead` | Verlust, weil der eigene Charakter nichts mehr erhält |
| Buff beim Einsammeln (Khatal's Rejuvenation) | `support_lineage_remnants_grant_cdr_buff_on_collection` | fester, kleinerer Wert wie bei der Reichweite |

- **Ohne Zahl auf der Karte:** Wie viel ein Überrest zum Skill beiträgt, geht aus den Daten nicht hervor.
- **Reichweite ohne Nutzen:** Frost Bomb, Living Bomb und Orb of Storms tragen `infusions_have_infinite_pickup_range`. Mehr Reichweite bringt dort nichts.
- **Verzögerung:** Remnant Resonance und Remnant Potency III wirken 5 bzw. 3 s später. Die Karte nennt das als Nachteil, der Rang berücksichtigt es nicht.
- **Buff ohne Zahl** ([#309](https://github.com/Mastercut0r/path-of-exile-2/issues/309)): Laut Stichwort `KhatalsRejuvenation` im Spiel gibt jeder Stapel 5 % erhöhte Abklingzeiterholung, bis zu 8 Stapel für je 10 s. Die Stats des Supports enthalten diese Werte nicht. Wie viele Stapel aktiv sind, hängt davon ab, wie oft du Überreste einsammelst. Die Karte nennt deshalb nur den Buff.

### Umgewandelter Schaden [#253](https://github.com/Mastercut0r/path-of-exile-2/issues/253)

**Beleg aus dem Spiel:** Das Stichwort „Schadensumwandlung“ (`Conversion` in [keywords.json](../data/generated/keywords.json)) sagt, dass umgewandelter Schaden mit Modifikatoren der neuen Art skaliert und nicht mehr mit denen der alten. „Schadenserhalt als extra X“ (`Gain`) skaliert ebenfalls nur mit der neuen Art. Umwandlung und Erhalt durch den Skill kommen vor allen anderen Quellen. PoB2 rechnet genauso (`calcConvertedDamage` und `calcDamage` in `CalcOffence.lua`, Stand `1c42e59`).

| Skill × Support | Anteile | Rechnung | Schaden |
| --- | --- | --- | ---: |
| Cluster Grenade × Brutality II | 80 % physisch, 20 % Feuer | 0,8 + 0,2 × 0,5 + 0,3 | +20 % |
| Mondangriff × Heavy Swing | 20 % physisch, 80 % Kälte | 0,2 × 1,35 + 0,8 | +7 % |
| Mondangriff × Brutality II | 20 % physisch, 80 % Kälte | 0,2 + 0,8 × 0,5 + 0,3 | −10 % |
| Funken × Brutality II | 100 % Blitz | 0,5 + 0,3 | −20 % |

- **Konflikt:** „Unterdrückt eine primäre Schadensart“ gilt erst, wenn der Support mindestens die Hälfte des Schadens trifft und unterm Strich keiner dazukommt. Sonst steht dort ein Nachteil, der den betroffenen Teil nennt.
- **Ohne Umwandlungswerte** zählt jede genannte Schadensart gleich viel. Angriffe ohne Angabe gelten als physisch. Bei Angriffen mit Element, aber ohne Umwandlungswert zählen physische Boni weiter voll, weil der Waffenschaden unbekannt bleibt.
- **Grenze der Daten:** Gelesen werden nur die Werte des ersten Skillteils. Die Minigranaten von Cluster Grenade wandeln 40 % statt 20 % um, das fehlt hier.
- **Nicht enthalten:** Umwandlung durch Ausrüstung, Baum oder andere Supports.

**Varianten-Vergleich [#255](https://github.com/Mastercut0r/path-of-exile-2/issues/255):** Der Treffer-Multiplikator nutzt dieselbe Berechnung (`computeDamageFactor`). Die Aufschlüsselung nennt zu jedem Bonus den Wert des Supports und den Anteil am Schaden, auf den er wirkt. Dieser Anteil bezieht den zusätzlichen Schaden der Supports ein: Bei Cluster Grenade × Brutality II treffen die 50 % weniger Elementarschaden 15 % statt 20 % des Schadens.

- **Dauerhafter Zusatzschaden** in Prozent (z. B. Brutality, Cold Attunement, Extraction) zählt mit. Sonst stünde bei Cluster Grenade × Brutality II ein Verlust statt +20 %.
- **Zusatzschaden mit Auslöser, je Stapel oder als fester Wert** bleibt ein Hinweis ohne Zahl.
- **Boni, die nur einem Zweit-Skill helfen,** bleiben ebenfalls ein Hinweis, z. B. Elemental Focus für die Eissplitter von Shred.
- **Unterschied zu den Karten:** Bedingte Boni zählen im Vergleich voll und sind markiert, die Karten rechnen mit 80 %.

### Eigener Gain-Buff [#285](https://github.com/Mastercut0r/path-of-exile-2/issues/285)

„Schadenserhalt als extra X“ (Gain) aus mehreren Quellen addiert sich. „Mehr Schaden“ (more) multipliziert dagegen alles, auch den erhaltenen Schaden. Ein weiterer Gain-Bonus ist deshalb umso weniger wert, je mehr davon schon da ist.

**Beleg:** PoB2 addiert die Gain-Werte je Zielart (`gainTable` in `CalcOffence.lua`). Was Gain bedeutet, erklärt das Stichwort `Gain` in [keywords.json](../data/generated/keywords.json).

**Mondsegen:** Der Buff gibt auf Stufe 20 59 % des Schadens als Kälte ([skill-levels.json](../data/generated/skill-levels.json)). Mondstrahlen gibt es laut Beschreibung nur, solange er läuft. Für sie gilt der Buff also immer.

| Support am Mondstrahl | Rechnung | Schaden |
| --- | --- | ---: |
| Elementarfokus (25 % more) | 1,59 × 1,25 / 1,59 | +25 % |
| Kälte-Einstimmung (25 % Gain) | (1 + 0,59 + 0,25) / 1,59 | +15,7 % |

- **Wann der Buff zählt:** Die Gemme ist ein zeitlich begrenzter Buff mit Gain-Wert, und der Zweit-Skill wird von ihr selbst ausgelöst (Skilltyp `InbuiltTrigger`). Das trifft derzeit auf Mondsegen, Blessing of Lunaris (53 % Kälte, nur Zauber) und Walking Calamity (30 % Feuer, auf allen Stufen gleich) zu. Bei Infernal Cry gilt der Bonus nur für verstärkte Angriffe, dort zählt er nicht.
- **Gleiche Punktzahl:** „more“ steht vor Gain, weil es neben weiteren Gain-Quellen seinen vollen Wert behält. Andere Supports behalten ihren Platz.
- **Ziel Einfrieren oder Unterkühlen:** Kältetreffer können beides von sich aus (Stichwörter `Freeze` und `Chill`). Für Zweit-Skills nennen die Daten das nicht. Ist eines davon als Ziel gewählt, bekommt ein Support, der es am Zweit-Skill verhindert, denselben Abzug wie bei einem Hauptskill. Ein Bedarf anderer Skills allein reicht dafür nicht.
- **Noch nicht enthalten:** Gain aus der Ausrüstung.

### Gain-Buffs anderer Skills im Build [#286](https://github.com/Mastercut0r/path-of-exile-2/issues/286)

Buffs aus anderen Skill-Slots zählen genauso als vorhandener Gain, aber nur anteilig: Wert × Laufzeit ÷ Abklingzeit, höchstens der volle Wert.

**Annahmen:** Gemmenstufe 20, bei Mondsegen 48 Rausch (0,2 s je Punkt) und Einsatz, sobald die Abklingzeit vorbei ist. Sie beginnt mit dem Einsatz. Supports am Buff selbst, etwa für Dauer oder Abklingzeit, sind nicht eingerechnet. Boni aus dem Baum zählen seit #288 mit.

| Buff | Reichweite | Laufzeit | Zählt mit |
| --- | --- | --- | ---: |
| Mondsegen | alle Schadensarten, Angriffe und Zauber | (5 + 9,6) von 22 s | 59 % × 0,66 = 39,2 % Kälte |
| Segen von Lunaris | nur Zauber | 10 von 20 s | 53 % × 0,5 = 26,5 % Kälte |

| Support an Mondangriff (80 % Kälte) | ohne Mondsegen | mit Mondsegen |
| --- | ---: | ---: |
| Kälte-Einstimmung (25 % Gain) | +25 % | 0,25 / 1,392 = +18 % |
| Elementarfokus (25 % more für Elementarschaden) | +20 % | 0,25 × 1,192 / 1,392 = +21,4 % |

- **Reichweite aus den Daten:** Der Stat-Name nennt sie (`all_damage`, `attack_damage` oder `spell_damage`). Enthält er weitere Einschränkungen, zählt der Buff nicht.
- **Nicht belegte Bedingung:** Male (Freezing Mark, Voltaic Mark) brauchen ein eingefrorenes oder elektrisiertes Ziel, Walking Calamity braucht Glory. Mana Tempest, Oaksworn Flame und Archmage hängen von Standort oder Mana ab, Infernal Cry und Mantra of Destruction gelten nur für verstärkte Angriffe. Wie oft das zutrifft, sagen die Daten nicht. Diese Buffs zählen bei anderen Skills nicht.
- **Diener und Totems:** Die Buffs gelten für den Spieler. Bei Skills, deren Schaden Diener oder Totems machen, zählen sie nicht.
- **Hinweis auf der Karte:** Er erscheint, wenn die vorhandenen Quellen den Schadensgewinn um mindestens einen Prozentpunkt senken oder erhöhen. Das gilt auch für den eigenen Buff.
- **Varianten-Vergleich:** Er nutzt dieselben Quellen. Bei reinen Buffs wie Mondsegen rechnet er mit dem ausgelösten Skill, weil der Buff selbst keinen Treffer macht.

### Gain und erhöhter Schaden aus dem Skillbaum [#287](https://github.com/Mastercut0r/path-of-exile-2/issues/287)

Auch Gain aus dem geplanten Skillbaum zählt als vorhandener Gain, und zwar voll, weil er immer gilt. Umsetzung in [passive-gain-sources.ts](../packages/domain/src/passive-gain-sources.ts).

**Welche Notables zählen:** Nur Notables der Stufe „Muss“, die die empfohlene Route innerhalb des Punktelimits erreicht oder die der Import schon enthält. Die Route ist dieselbe wie im Baum-Planer.

**Welche Zeilen zählen:** Nur von PoB2 gedeutete Zeilen (`statEffects`), die dem Spieler selbst gelten. Die einzige erlaubte Bedingung ist die Gestalt: „while Shapeshifted“ zählt bei Skills in Tiergestalt. Wie oft andere Bedingungen zutreffen, sagen die Daten nicht („while on Chilled Ground“, „against Frozen targets“, „while you have a Totem“, verbrauchte Ladungen). Ein zufälliges Element zählt zu je einem Drittel als Feuer, Kälte und Blitz.

**Beispiel Mondstrahl:** Frozen Claw, Molten Claw, Electrified Claw (je 8 %) und Bond of the Owl (6 %) geben 30 % Gain, dazu kommen 59 % von Mondsegen.

| Support am Mondstrahl | nur Mondsegen | mit Mondsegen und Baum |
| --- | ---: | ---: |
| Elementarfokus (25 % more) | +25 % | +25 % |
| Kälte-Einstimmung (25 % Gain) | +15,7 % | (0,25 − 0,08) / 1,89 = +9 % |

Der Gain allein ergäbe 0,25 / 1,89 = +13,2 %. Kälte-Einstimmung halbiert aber Feuer- und Blitzschaden, also auch die 16 %, die der Baum davon gibt.

- **Totems und Kreaturen:** Totem-Skills profitieren laut Stichwort `Totem` in [keywords.json](../data/generated/keywords.json) von den Werten des Spielers, der Baum zählt für sie. Kreaturen und Gefährten haben eigene Werte, dort zählt er nicht.
- **Erhöhter Schaden:** Die Pauschale von 40 % entspricht 150 % erhöhtem Schaden aus allen Quellen: 100 / (100 + 150). Ausrüstung und kleine Knoten kennt der Planer nicht, die Summe der Notables ist deshalb nur eine Untergrenze. Sie ersetzt die Pauschale erst, wenn sie allein über 150 % liegt. Darunter ist die Pauschale die bessere Schätzung.
- **Was in diese Summe eingeht:** „Erhöht“ mit vergleichbarer Zahl geben derzeit nur Direstrike I und II. Sie wirken als Buff auf alle Angriffe. Deshalb zählen nur Boni, die jeder Angriff ohne Bedingung bekommt. Boni für eine Schadensart, Waffe oder Skillart bleiben außen vor. Upwelling erhöht den Schaden von Kreaturen und behält die Pauschale.
- **Noch nicht enthalten:** Keystones, kleine Knoten des Hauptbaums und Ausrüstung. Die Aszendenz zählt seit [#322](https://github.com/Mastercut0r/path-of-exile-2/issues/322) mit.

### Abklingzeit, Dauer und Konflikte aus dem Skillbaum [#288](https://github.com/Mastercut0r/path-of-exile-2/issues/288)

Es zählen dieselben Notables wie bei [#287](https://github.com/Mastercut0r/path-of-exile-2/issues/287).

**Laufzeit von Schaden-Buffs:** Laufzeit = (Basisdauer × (1 + Dauer aus dem Baum) + Rauschanteil) × (1 + Abklingzeit aus dem Baum) ÷ Abklingzeit, höchstens 100 %. Sie gilt für den Buff selbst und für seinen Gain bei anderen Skills.

- **Addition:** Erhöhte Abklingzeitrate aus Baum und Support addiert sich. Mit 16 % aus dem Baum bringt ein Support mit 30 % noch 30 / 1,16 = 25,9 %. Dauer-Supports wirken als „mehr“ auf die erhöhte Basisdauer.
- **Obergrenze:** Kein Support bringt mehr, als bis zum dauerhaften Buff fehlt. Danach zählt auch die eigene Abklingzeit des ausgelösten Zweit-Skills nicht als Gewinn. Wie in #229 angenommen, löst der Mondstrahl einmal pro Sekunde aus.
- **Welche Zeilen zählen:** Nur Boni ohne Bedingung und ohne „je …“. Skillarten (z. B. Kriegsschreie) und die Gestalt werden am Skill geprüft. „Buffs on you expire 10% slower“ zählt wie in PoB2 als 10 % erhöhte Dauer.

**Beispiel Mondsegen** (14,6 von 22 s):

| Support | ohne Baum | 16 % Abklingzeitrate (Temporal Mastery) |
| --- | ---: | ---: |
| Abklingzeit I (30 %) | +30 % | +25,9 % |
| Verlängerte Dauer II (35 % auf die Basis) | +12 % | +12 % |

**Konflikte:** Verhindert ein Support einen Zustand, den ein Notable stärkt („increased Freeze Buildup“) oder voraussetzt („against Frozen Enemies“, „Enemy you've Frozen“), nennt die Karte das Notable.

- **Eigene Auslösung:** Der Hinweis setzt voraus, dass der unterstützte Skill den Zustand sonst auslösen kann ([#184](https://github.com/Mastercut0r/path-of-exile-2/issues/184)). Bei Herold des Eises und Zerfetzen erscheint er deshalb nicht. Eine andere Quelle im Build hebt den Verlust nicht auf.
- **Belegte Fälle** gelten als Konflikt und senken die Punktzahl wie ein gewähltes Ziel. Bei Zweit-Skills wie dem Mondstrahl nennen die Daten Einfrieren nicht ausdrücklich. Dort steht der Hinweis als offene Frage und kostet keine Punkte.
- **Gruppen:** Stärkt ein Notable mehrere Zustände gemeinsam („Ailments“, „Immobilisation“), erscheint der Hinweis nur, wenn der Support alle davon verhindert.
- **Reichweite:** Ein Bonus auf eigene Zustände zählt nur für Skills, die er erreicht, z. B. nicht „with Quarterstaves“ bei Skills in Tiergestalt.

### Geplante Aszendenzknoten [#322](https://github.com/Mastercut0r/path-of-exile-2/issues/322)

Geplante Aszendenzknoten zählen nach denselben Regeln wie die Notables aus #287 und #288: Gain, erhöhter Schaden, Abklingzeit, Dauer und Konflikte. Die Karte nennt den Knoten beim Namen.

- **Welche Knoten zählen:** Alle, die der Punkteplan mit 8 Punkten bezahlt, auch die kleinen auf dem Weg. Die Wahl der Aszendenz allein ändert nichts. Knoten einer anderen Aszendenz und solche über dem Limit zählen nicht.
- **Auswahlknoten:** Es gilt der Text der gewählten Option. Ohne Wahl gilt nur, was der Knoten selbst gibt.
- **Weapon Mastery:** Sie gilt nur mit einem Waffenset. Welche Skills es nutzen, weiß der Planer nicht, deshalb zählen ihre Boni nicht (z. B. 20 % Abklingzeitrate von *Pinpoint*).

**Beispiel:** *Turning of the Seasons* gibt 10 % Gain eines zufälligen Elements, also je 3,33 % Feuer, Kälte und Blitz. Kälte-Einstimmung (25 % Gain, halbiert Feuer und Blitz) bringt am Mondangriff statt +25 % noch (0,25 − 0,033) / 1,1 = +19,7 %.
