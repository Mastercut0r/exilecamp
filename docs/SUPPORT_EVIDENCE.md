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
- **Fachlich offen.** Kein Nachweis für Verfügbarkeit, Trefferreihenfolge oder Buffdauer im eigenen Build. Auch die Reihenfolge von Basisdauer, Wutzusatz und Verlängerung bei Mondsegen bleibt unbestätigt. Daraus folgt kein Spielwert.

## Kleinster Schritt für den Pilot

Den vorhandenen [Rankinggrund aus #148](../packages/domain/src/support-ranking.ts) auf der Karte aus #149 beibehalten. In der Domain die Bedingung mit dem passenden Effekt der **sichtbaren** Stufe verbinden. Für eigenes Einfrieren `selfTriggerMechanics` gegen `blockedMechanics` des Zielskills prüfen. Für Verbrauch `targetStateMechanics` und `explicitConsumes` nutzen. Das Verbot des Supports verhindert das eigene Einfrieren, nicht den Verbrauch. Die [Wirkungsfilter aus #147](../packages/domain/src/support-effects.ts) kennen Tempo, Wut und Nahdistanz. Keiner trifft hier zu.

Für beide Skills genügt dieselbe Regel ohne Namensabfrage. Bei unklarer Reichweite nur die belegte Voraussetzung nennen. Fehlt auch die Zuordnung zum Effekt, bleibt der bisherige Grund ohne Zusatz, Zahl oder Sperre. Keine zweite Stat-Auswertung in React. Beim Wechsel von Ziel, Variante oder Stufe neu zuordnen. Kein Eingriff in Ranking oder Belegung. Die Gegenfrage „Was ändert sich, wenn ein anderer Skill vorher einfriert?“ mit Mondangriff als Transfer im eigenen Labor prüfen. Diese Abnahme steht aus.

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
