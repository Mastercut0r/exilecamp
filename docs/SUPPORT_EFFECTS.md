# Support Lab · Was ändert dieser Support an meinem Skill?

Entscheidungsvorlage für [#154](https://github.com/Mastercut0r/path-of-exile-2/issues/154) · Stand 27.12.2026 · Konzept zur Diskussion

**Empfehlung für den ersten Test** — Spieler folgen einem einzelnen Einsatz ihres Skills und sehen dort, wo der Support eingreift, den Unterschied zu einem Einsatz ohne diesen Gem. Bei einer offenen Bedingung dürfen sie genau diese eine Annahme ändern. Der Test soll zeigen, ob sie danach die Wirkung in einer neuen Situation selbst vorhersagen können.

## Wo das heutige Labor aufhört

„Mit Multishot feuere ich zwei Projektile mehr. Feuert der Ring von Fireball jetzt 14 statt 12 Feuerblitze ab?“ Wer nur die Support-Beschreibung liest, kann diese Frage kaum beantworten. Die entscheidende Regel steht beim **Ring**. Seine Projektilzahl ist fest.

[Die Kompatibilitätsprüfung](../packages/domain/src/support-compatibility.ts) klärt, ob der Gem in die Belegung passt. [#148](https://github.com/Mastercut0r/path-of-exile-2/issues/148) gewichtet unter anderem Hauptangriff und Auslöser. [#149](https://github.com/Mastercut0r/path-of-exile-2/issues/149) erklärt den wichtigsten Grund für die angezeigte Stufe auf der [Support-Karte](../apps/web/src/components/SupportFamilyCard.tsx). Die offene Frage lautet, **welcher Moment im Spiel sich dadurch verändert**. Die beste Erklärung kann auch „Hier bleibt es bei zwölf“ sein.

## Leitfall · Wie viel länger hält Lunar Blessing?

Im [Skill-Katalog](../data/generated/skills.json) stehen bei `WolfLunarBlessing` 5 s Basisdauer und 0,2 s pro verbrauchter Wut. Der [Support-Katalog](../data/generated/supports.json) nennt für Prolonged Duration I und II 30 % bzw. 35 % mehr Dauer und jeweils 20 % höhere Manakosten. Beide passen über `Duration`. Die [Skill-Rohdaten][lunar] führen beide Zeitanteile getrennt, der [Support][duration] verwendet `MORE`.

**Die Reihenfolge entscheidet.** Laut Spielbeobachtung in #154 wird erst die Basis verlängert und dann die Wut addiert. Die genannten Felder belegen die Werte, lassen die Reihenfolge aber offen. Folgende Rechnung illustriert diese Beobachtung ohne weitere Modifikatoren. Sie ist keine im Spiel bestätigte Messung.

| Verbrauchte Wut | Ohne Support | Mit I | Mit II | Gewinn durch II gegenüber leerem Sockel |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 5,00 s | 6,50 s | 6,75 s | 1,75 s · 35 % |
| 10 | 7,00 s | 8,50 s | 8,75 s | 1,75 s · 25 % |
| 30 | 11,00 s | 12,50 s | 12,75 s | 1,75 s · rund 16 % |

Bei 30 Wut ergibt `5 × 1,35 + 30 × 0,2` genau **12,75 s**. Würde der Support beide Anteile verlängern, ergäbe `(5 + 30 × 0,2) × 1,35` dagegen **14,85 s**. Wer bereits I gesockelt hat und II erwägt, gewinnt im ersten Modell nur **0,25 s**. Diese Differenz beantwortet eine andere Kauf- oder Sockelfrage als die 1,75 s gegenüber einem leeren Sockel.

**So lässt sich die Beobachtung prüfen.** Für denselben Patch, Charakter und Skill ohne weitere Dauerboni die Zeit vom Erscheinen bis zum Ende des Buffs per Video messen. Jeweils ohne Support, mit I und mit II bei 0 und 30 tatsächlich verbrauchter Wut wiederholen. Die Nullprobe prüft die Basis, erst der zweite Versuch trennt die Modelle. Bei II wären das 6,00 oder 8,10 zusätzliche Sekunden durch die Wut. Patch, Gem-Stufen, Wut und Messungen dokumentieren. Bei unklarer Messung oder abweichenden Werten bleibt die Zuordnung offen.

**Bis dahin mögliche Spielerantwort** — „Mondsegen hat 5 s Basisdauer. Jede verbrauchte Wut bringt 0,2 s dazu. Ob Verlängerte Dauer II auch diesen Zusatz verlängert, ist noch ungeklärt.“ Keine exakte Gesamtdauer für den eigenen Charakter anzeigen.

## Welche Überraschungen wiederkehren

Die folgenden Paare bestehen einzeln die Kompatibilitätsprüfung im leeren Slot. Die Verweise führen zu den jeweiligen PoB2-Einträgen. Jede Zeile benennt eine Entscheidung und die Grenze der Aussage.

| Frage beim Planen | Beispiel und Beleg | Was der Spieler daraus mitnehmen kann |
| --- | --- | --- |
| Welcher Teil bleibt gleich? | [Fireball][fireball] × [Multishot I][multi] | Zwei zusätzliche Projektile beim Hauptgeschoss kosten Tempo und Schaden. Jeder Ring nach einer Feuerinfusion bleibt bei zwölf Feuerblitzen (`number_of_projectiles_cannot_be_modified`). Wie viele treffen, bleibt offen. |
| Was löst den Effekt aus? | [Shred][shred] × [Ice Bite I][ice] oder [Biting Frost I][bite] | Shred kann selbst nicht einfrieren (`never_freeze`). Für Ice Bite müsste Shred das Ziel selbst einfrieren. Biting Frost kann genau diesen Zustand für mehr Schaden verbrauchen. Ob das Ziel beim Treffer noch gefroren ist, hängt vom Ablauf ab. |
| Gilt der Bonus für den ersten Treffer? | [Essence Drain][drain] × [Swift Affliction I/II][swift] | Die 30 % mehr Schaden über Zeit betreffen den Debuff. Der Projektiltreffer erhält diesen Bonus nicht. Die Dauer sinkt mit I um 20 %, mit II um 10 %. Eine längere Lücke bis zum nächsten Einsatz kann also zählen. |
| Welche Uhr läuft schneller? | [Lunar Blessing][lunar] × [Cooldown Recovery II][recovery] | Die Abklingzeit von 22 s erholt sich 40 % schneller. Die Buffdauer hat eine eigene Uhr. Laut [Versionsverlauf bei PoE2DB](https://poe2db.tw/us/Lunar_Blessing) läuft die Erholung seit 0.4.0c während des Buffs. Daraus folgt keine garantierte lückenlose Abdeckung. |
| Welche Dauer ist gemeint? | [Frost Bomb][bomb] × [Prolonged Duration II][duration] | 4 s bis zur Detonation und 8 s Exposure stehen in unterschiedlichen Feldern. Aus `Duration` allein lässt sich keine pauschale Verlängerung beider Zeiten ableiten. |
| Was gehört zum ausgelösten Skill? | [Lunar Blessing][gem] × [Prolonged Duration I][duration] | Während des Buffs können Werwolf-Nahkampftreffer [Moonbeam][beam] auslösen. Der Strahl ist ein eigener, versteckter Angriff. Ein längeres Zeitfenster sagt weder etwas über Schaden pro Strahl noch über die Anzahl tatsächlicher Auslösungen aus. |
| Was verliere ich an Reichweite? | [Fireball][fireball] × [Concentrated Area][area] | Die Explosion hat 50 % weniger Fläche und 30 % mehr Flächenschaden. Für eine ideale Kreisfläche blieben rund 71 % des Radius (√0,5). Das veranschaulicht die Größenordnung ohne einen exakten Spielradius oder mehr getroffene Gegner zu versprechen. |
| Was zahle ich beim Wirken? | [Arc][arc] × [Lifetap][life] | Die Manakosten werden vollständig zu Lebenskosten. Leere Listen für `effects` und `drawbacks` im Katalog bedeuten hier keineswegs „kostenlos“. Ob die Lebensversorgung ausreicht, bleibt offen. |
| Was ändert der Stufenwechsel? | [Shred][shred] × [Rage I/III][rage] | I bringt 3 Wut je Nahkampftreffer. III bringt 5 und erhöht das Angriffstempo um 10 %, solange die Wut unter dem Maximum liegt. Die Vorschau von III darf diesen Vorteil nicht der gesockelten I zuschreiben. |

### Wie breit trägt der Katalog?

Am [Projektstand 62a4be5](https://github.com/Mastercut0r/path-of-exile-2/tree/62a4be580321b8499453dd6f65ae7dc160d5cf88) ergeben 587 Skill- und 657 Support-Einträge **92.239 kompatible Paare**. Gezählt wird je Eintrag und Stufe mit `isSupportCompatible(skill, support, [])`, ohne Filter, Familiengruppierung oder zusätzliche Meta-Sockel. Das ist die Größe des Suchraums. Sie misst weder die Zahl sinnvoller Empfehlungen noch die Häufigkeit von Problemen.

- Von 258 Treffern für Prolonged Duration II haben nur 130 direkt in `constantStats` einen Eintrag `base_skill_effect_duration`. Bei Essence Drain stehen die 4 s im zweiten Rohdatenabschnitt und im beschrifteten Effekttext. Eine fehlende Zahl im Hauptabschnitt bedeutet „weiter prüfen“.
- 43 der 83 Treffer für Multishot I haben mehrere `coreEffects`-Abschnitte. Das hilft bei der Auswahl von Prüffällen. Es beweist für sich genommen keine Ausnahme.
- Eine manuelle Erklärung für jedes Paar wäre teuer. Wiederkehrende Aussagen wie „muss selbst einfrieren“ lassen sich aus bestehenden Regeln übernehmen. Sonderfälle wie eine feste Projektilzahl brauchen den Beleg am betroffenen Skillteil.

## Vier Wege zum Verständnis

### A · Einem Einsatz folgen

Der Spieler verfolgt die Ereignisse vom Tastendruck bis zum letzten Effekt. Er kann die Frage „Wo wirken die zwei zusätzlichen Projektile?“ direkt am Ablauf beantworten.

> **Fireball mit Multishot I**
>
> **Abschuss** · Zwei zusätzliche Hauptprojektile. Der Zauber wird langsamer.
>
> **Einschlag** · Explosion. Für den Ring wird eine Feuerinfusion benötigt.
>
> **Ring** · 12 Feuerblitze je Ring, mit und ohne Multishot. Die Anzahl ist fest.

Bei Mondsegen könnte man die Zeitanteile nach einer Bestätigung des ersten Modells direkt untereinanderlegen. Ein Zeichen entspricht hier 0,25 s.

~~~text
30 Wut     █ Basis   + Support   ░ Wut
ohne Gem   ████████████████████░░░░░░░░░░░░░░░░░░░░░░░░         11,00 s
mit II     ████████████████████+++++++░░░░░░░░░░░░░░░░░░░░░░░░  12,75 s
~~~

Die sieben Pluszeichen zeigen den Gewinn von 1,75 s. Der Wutanteil von 6 s bleibt gleich.

Der Ablauf verbindet jede Wirkung mit ihrem Auslöser. Abzweigungen können schnell unleserlich werden. Dann nur den Pfad zur aktuellen Frage verfolgen. Unbekannte Übergänge bleiben sichtbar offen.

### B · Eine Bedingung ausprobieren

Der Spieler verändert genau einen Umstand eines Beispiels. Beim Wechsel bleiben Skill und Support gleich. So kann er Ursachen prüfen, ohne seinen Build umzubauen.

> **Shred trifft auf ein …**
>
> **ungefrorenes Ziel** · Biting Frost hat hier kein Einfrieren zu verbrauchen.
>
> **bereits gefrorenes Ziel** · Biting Frost kann es verbrauchen. Ice Bite löst auch jetzt nicht aus, weil Shred selbst nicht einfrieren kann.

Nach Klärung der Dauerregel könnte man 0 und 30 Wut gegenüberstellen und beobachten, welcher Zeitanteil wächst. Dieses Experiment fördert eigene Vorhersagen. Jede weitere veränderbare Größe erhöht jedoch die Erwartung einer vollständigen Simulation.

### C · Vom Spielziel aus vergleichen

Der Spieler beginnt mit seiner Entscheidung, etwa „Ich möchte länger von Mondsegen profitieren“. Er vergleicht Alternativen für **denselben freien Platz** nach einer gemeinsamen Frage. Die aktuelle Belegung bleibt der Bezugspunkt.

| Wahl | Was verändert sich? | Was muss ich dafür in Kauf nehmen? |
| --- | --- | --- |
| Platz frei lassen | Bisherige Buffdauer und Erholung | Kein zusätzlicher Effekt, Platz bleibt frei |
| Prolonged Duration II | Längeres Wirkfenster, genauer Wutanteil offen | 20 % höhere Manakosten |
| Cooldown Recovery II | Frühere erneute Verfügbarkeit | 30 % höhere Manakosten, Wut muss erneut bereitstehen |

Wer bereits Stufe I verwendet, sieht beim Wechsel den Unterschied zu I. Der Vergleich eignet sich für knappe Sockel. Ein gemeinsamer Sieger wäre irreführend, weil ein längerer Einsatz und schnelleres Wiederverwenden unterschiedliche Probleme lösen.

### D · Aus einer Spielbeobachtung lernen

Der Einstieg ist eine Irritation aus dem Spiel. Zu wenigen gut belegten Fällen gibt es eine kurze Erklärung mit Gegenprobe und Patchstand. Ein Fall darf ausdrücklich ungelöst sein.

> **„Warum verliere ich beim Wirken von Arc Leben?“**
>
> Prüfe, ob Lifetap gesockelt ist. Dann bezahlst du den Zauber mit Leben. Vergleiche unter gleichen Bedingungen einen Einsatz mit und einen ohne Lifetap und achte auf beide Ressourcen.

Bei Mondsegen wäre die Gegenprobe der Zeitunterschied zwischen zwei Wutständen. Diese Sammlung kann seltene Sonderregeln verständlich erklären, bevor sich eine allgemeine Regel lohnt. Sie muss auffindbar sein und nach Patches redaktionell geprüft werden.

## Abwägung und Entscheidung

Die Einschätzungen sind Hypothesen für den Nutzertest. Bei der Pflege zählt, welche Aussagen nach einer Änderung erneut geprüft werden müssen.

| Ansatz | Anschaulichkeit | Bedienung und Denklast | Pflege nach Patches | Abstand zu PoB2 |
| --- | --- | --- | --- | --- |
| A · Ablauf | Hoch bei Teilwirkungen und Triggern | Ein Einsatz ist schnell lesbar, viele Verzweigungen überfordern | Mittel. Beziehungen und Ausnahmen je Teil prüfen | Groß. Erklärt eine Ereignisfolge |
| B · Experiment | Hoch bei Bedingungen und Schwellen | Ein Wechsel ist leicht, mehrere Regler erschweren die Zuordnung | Mittel bis hoch. Jedes Szenario braucht geprüfte Regeln | Groß bei festen Beispielen, gering bei freier Konfiguration |
| C · Zielvergleich | Hoch bei der Sockelwahl, schwächer bei Ursachen | Zwei Optionen sind überschaubar, viele Achsen kosten Platz | Mittel. Bezugsgröße und Kosten für jede Stufe prüfen | Groß, solange Ziele getrennt bleiben und kein Gesamtscore entsteht |
| D · Beobachtung | Hoch bei konkreten Irrtümern, geringe Breite | Leicht zu lesen, setzt eine passende Frage voraus | Hoch pro Fall. Quellen, Patch und beide Sprachen pflegen | Sehr groß. Erklärt Beobachtungen und Prüfwege |

**Zuerst A testen, B nur bei einer entscheidenden Bedingung ergänzen.** Fireball braucht vor allem die Zuordnung zum Ring. Bei Shred wird der Unterschied zwischen „selbst einfrieren“ und „schon gefroren“ erst beim Gegenversuch deutlich. Für Mondsegen bleibt der Rechenweg eine Prüffrage aus D, solange die Reihenfolge offen ist. C lohnt sich als nächster Schritt, falls Spieler die Wirkung verstehen, aber beim Wechsel der Stufe den falschen Vergleich ziehen.

### Grenzen für die spätere Gestaltung

- Die bestehende Begründung aus #149 bleibt beim Durchsehen der Karten lesbar. Ein Detail erklärt nur den zusätzlichen Zusammenhang am gewählten Skill, der sichtbaren Stufe und gegebenenfalls dem eingebetteten Skill. Ein Wechsel darf keine Erklärung des vorigen Kontexts stehen lassen. Die Vorschau verändert weder Sockel noch Ranking. Kompatible Gems bleiben wählbar.
- Nach dem [Designsystem](DESIGN_SYSTEM.md) bleiben statische Angaben flach. Nur ein echter Wechsel sieht bedienbar aus. Text benennt Wirkung und Grenze auch ohne Farbe, Maus oder Animation. Auf schmalen Flächen muss die Reihenfolge von oben nach unten verständlich bleiben. Beispiele auf Englisch und Deutsch prüfen.
- Der Client verwendet vorhandene Katalogdaten und Regeln. Bei offenen Fragen genügt die belegte Teilaussage. Bei fehlender Grundlage entfällt die Vertiefung. Weder ein fehlender Wert noch eine fehlende Übersetzung rechtfertigt eine erfundene Wirkung.
- Für jede Sonderregel müssen Quelle, betroffener Skillteil, Support-Stufe und geprüfter Stand nachvollziehbar sein. Nach Änderungen an diesen Grundlagen die abgeleitete Aussage zurückhalten, bis sie erneut geprüft ist. Eine geänderte Zahl lässt sich neu ablesen, eine geänderte Zuordnung verlangt eine neue Gegenprobe.
- Ausgeschlossen bleiben Charakter-, Gear- und Baumsimulation, DPS, garantierte Trefferzahlen, Ressourcenverläufe und optimale Rotationen. Die Entscheidung über Darstellung, Datenformat und technische Umsetzung bleibt offen.

## Kleinster aussagekräftiger Test

Für eine Folgestory reichen drei Papierbeispiele. Fünf Spieler, darunter Einsteiger, sehen zunächst die heutige Erklärung und danach den Entwurf. Reihenfolge der Fälle variieren. Erst frei vorhersagen lassen, dann nach der Begründung fragen. Die Gegenfrage verändert jeweils eine Einzelheit.

| Aufgabe | Gegenfrage | Woran erkennt man Verständnis? |
| --- | --- | --- |
| Fireball mit Multishot I verfolgen | „Wie viele Feuerblitze hat ein Ring mit Multishot II?“ | Zwölf. Der Spieler zeigt auf die feste Anzahl am Ring. |
| Shred mit Ice Bite I und Biting Frost I vergleichen | „Was ändert sich, wenn ein anderer Skill vorher einfriert?“ | Der Spieler trennt eigene Auslösung und vorhandenen Zielzustand. |
| Mondsegen mit Prolonged Duration II betrachten | „Kannst du bei 30 Wut die Gesamtdauer sicher nennen?“ | Der Spieler benennt Basis und Zusatz und erkennt die ungeklärte Reihenfolge. |

**Vorgeschlagene Entscheidungsschwelle** — Je Fall sollen mindestens vier von fünf Personen die Gegenfrage ohne Hilfe richtig begründen. Zusätzlich festhalten, ob jemand Vorschau und Belegung verwechselt, eine Sperre vermutet oder eine Beispielzahl als Garantie liest. Bei solchen Missverständnissen den betreffenden Entwurf überarbeiten. Falls die heutige Erklärung ebenso gut funktioniert, für diesen Fall auf zusätzliche Bedienung verzichten. Der kleine Test dient der Richtungsentscheidung.

### Offene Fragen an den Product Owner

1. Ist für den Einstieg das Verstehen eines einzelnen Skills wichtiger als die Wahl zwischen zwei Supports? Bei Vorrang der Sockelwahl würde C den ersten Test anführen.
2. Sollen unbestätigte Beobachtungen mit einer Gegenprobe für Spieler sichtbar sein? Empfehlung ist, nur die gesicherte Teilaussage und die offene Frage zu zeigen. Die Modellrechnung bleibt bis zur Bestätigung intern.
3. Welcher Nachweis reicht für Sonderregeln, und wer prüft sie nach Patches? Vorschlag für die Dauerregel ist ein dokumentierter, wiederholbarer Ingame-Vergleich oder eine eindeutige Primärquelle.

**Mögliche Folge-Stories nach Entscheidung** — Erst die Dauerregel mit Patchbezug prüfen. Unabhängig davon den Verständnistest für die drei Fälle durchführen. Danach nur für die erfolgreichen Fälle eine kleine clientseitige Umsetzung mit Stufenwechsel, unbekannter Wirkung sowie englischer und deutscher Fassung planen. Weitere Effektklassen erst anhand beobachteter Verständnisprobleme auswählen.

## Quellenstand

Der Katalog nennt `dev` und Baumversion `1_0`. Die sieben für die Beispiele geprüften Lua-Dateien aus dem lokalen Cache stimmen nach Vereinheitlichung der Zeilenenden mit [PoB2-Stand b5948e2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data) überein. Die Links in den Beispielen zeigen auf diesen festen Vergleichsstand. Für die Unterscheidung der Freeze-Bedingungen gibt es außerdem einen [Regressionstest zu #148](../packages/domain/src/support-explorer.test.ts). Die Beobachtung zur Wut stammt aus #154. Eine eigene Messung im Spiel steht aus.

[lunar]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_str.lua#L13287-L13410
[duration]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_str.lua#L5936-L6005
[fireball]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L7917-L8206
[multi]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_dex.lua#L3174-L3260
[shred]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/other.lua#L16050-L16317
[ice]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_int.lua#L5690-L5730
[bite]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_int.lua#L849-L884
[drain]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L7037-L7259
[swift]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_dex.lua#L5391-L5470
[recovery]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_dex.lua#L1538-L1568
[bomb]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L9578-L9719
[gem]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Gems.lua#L18332-L18340
[beam]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_str.lua#L13411-L13420
[area]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_int.lua#L2040-L2079
[arc]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/act_int.lua#L9-L23
[life]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_str.lua#L5346-L5376
[rage]: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/b5948e2ac3163693d5680280f2b21b8484d77600/src/Data/Skills/sup_str.lua#L6084-L6185
