# Agent Guidelines

## Orientierung & Source of Truth
- **Architektur & Fachkonzept:** Lies zuerst `docs/CONCEPT.md` für Vision, Makro/Mikro-Workflow, Domain-Modell und bewusste Scope-Grenzen.
- **UI Design System:** Lies `docs/DESIGN_SYSTEM.md` („Wraeclast Brass & Smoked Umber“) vor jeder Arbeit an `apps/web` – dort sind Farb-/Ebenen-Tokens, die 4-Klassen-Affordance-Grammatik, Radien (`3/4/8 px`, keine ovalen Pills) und alle UI-Primitives verbindlich definiert.
- **Backlog & Tasks:** **GitHub Issues** sind die einzige Source of Truth für offene Stories (`gh issue list`, `gh issue view <nr>`).
- **Workflow pro Issue:** 1 Issue = 1 isolierter Branch/Worktree = 1 Pull Request mit `Closes #<nr>` im PR-Body. Halte dich strikt an die Akzeptanzkriterien und den Out-of-Scope-Abschnitt des jeweiligen Tickets. Merge per Squash (schließt das Issue automatisch).

## Architektur-Leitplanken
- **Client-Only Web-App (M0–M2):** Kein Backend, keine Datenbank. Alle Berechnungen laufen im Browser.
- **Schichtung:**
  - `packages/domain`: Reine TypeScript-Fachlogik & gemeinsame Typen, **0 React-/Browser-Abhängigkeiten**, vollständig mit Vitest unit-getestet.
  - `packages/data-sync`: Deterministische PoB2-Daten-Pipeline + Zod-Validierung für `data/curated/*.yaml`.
  - `data/generated/`: Im Repo eingecheckt für Zero-Setup-Offline-Start, **niemals manuell editieren** – nur durch `pnpm sync-data` erzeugen. Keine volatilen Zeitstempel in generierten JSONs; alle Listen deterministisch sortieren.
  - `data/curated/`: Menschenlesbare YAML-Overrides (PR-freundlich, per Schema validiert).
  - `apps/web`: React + TypeScript + Vite + Tailwind CSS v4 SPA. Alle neuen UI-Features und Umbauten nutzen verpflichtend die zentralen Tokens aus `apps/web/src/index.css` und die UI-Primitives aus `apps/web/src/components/ui/` gemäß `docs/DESIGN_SYSTEM.md` (keine neuen Ad-hoc-Button-Styles oder ovalen `rounded-full`-Text-Pills).
- **Keine exakte PoB-DPS-Engine nachbauen:** Support-Vergleiche nutzen transparente, erklärbare Orientierungsfaktoren und mehrdimensionale Spielgefühl-Profile.

## Monorepo- & Code-Konventionen
- **Workspace-Packages:** Interne Packages (`@poe2-planner/domain`) exportieren TypeScript direkt (`src/index.ts`) – kein separater Vorab-Build nötig.
- **Keine Phantom-Dependencies:** Jedes Package deklariert alle genutzten `dependencies` und `devDependencies` explizit in seiner eigenen `package.json` (z. B. `vitest` in jedem getesteten Package).
- **Strict TypeScript & Tests:** Gemeinsame Basis `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`). In Vitest-Tests `describe`, `it`, `expect` explizit aus `"vitest"` importieren (kein `vitest/globals`).
- **Mehrsprachigkeit (i18n):** Englisch (`en`) ist verpflichtende Basissprache, Deutsch (`de`) ist die erste alternative Sprache (`LocalizedText` + `resolveLocalizedText` aus `@poe2-planner/domain`). Kuratierte Texte in `data/curated/*.yaml` pflegen `en` immer und `de` nach Möglichkeit mit.
- **Zeilenenden:** `.gitattributes` normiert Textdateien auf `LF`.

## Bekannte PoB2-Daten-Fallstricke (verifiziert gegen PoE 2 `1.0`)
- **`tree.json` Gruppenindex ab 1:** `raw.groups` ist ein 0-basiertes Array, `node.group` zählt aber ab 1 – Positionen zwingend über `groups[node.group - 1]` berechnen.
- **`tree.json` Kanten sind einseitig:** Beim Aufbau des Graphen Kanten zwingend symmetrisieren (`u ↔ v`), sonst erscheinen ~240 reguläre Notables als unerreichbar.
- **Deko-Knoten (`isOnlyImage`):** 434 Mastery-Symbol-Knoten tragen `isOnlyImage: true` – als `decorative: true` ohne Kanten speichern und aus allen Nachbarlisten ausschließen, sonst entstehen illegale Abkürzungen.
- **Freischalt-Bedingungen (`unlockConstraint`):** 212 Main-Tree-Knoten (u. a. 197 Oracle-Knoten über `5571` *The Unseen Path*) tragen `unlockConstraint: { ascendancy?, nodes[] }` – Wegsuche darf sie nur betreten, wenn alle `nodeIds` geskillt sind oder `ascendancyName` passt.
- **Klassenvarianten (`options`):** 156 Main-Tree-Knoten (38 Notables) tragen `isSwitchable` und `options[Klasse]` mit eigenem Namen/Stats (z. B. `5777` *Deadly Swarm* → Druide *Natural Essence*); über `resolvePassiveNodeForClass` auflösen. Multi-Choice-Knoten nutzen dagegen Array-`options`.
- **Aszendenzknoten:** `kind` bleibt `"ascendancy"`, Notables tragen zusätzlich `ascendancyNotable`. Auswahloptionen stehen in `choices`. PoB2 speichert sie als Array-`options` (Name und Stats ersetzen die des Knotens) oder als eigene Nachbarknoten (`ownNode`, z. B. *Path Seeker*), diese beim Zählen nicht doppelt werten. *Abyssal Lich* hat keine eigenen Knoten, nur `classVariants` bei Lich. `grantedSkills` ordnet „Grants Skill: …“-Zeilen der Skill-ID zu. Abdeckung: `pnpm --filter @poe2-planner/data-sync ascendancy-report`.
- **Kosten der Aszendenzpunkte:** Rechnet allein `ascendancy-points.ts`, nach den Regeln von PoB2 (`CountAllocNodes`). `freeAllocate`-Knoten und Optionen mit eigenem Knoten sind kostenlos. Knoten mit `choiceRequirement` gibt es nur mit der passenden Option (z. B. *Deadly Current* nur mit Brinerot), ohne `choiceId` sind es Platzhalter. Von `onePerWeaponSet`-Knoten geht einer je Waffenset. *Sacred Unity* ist frei, braucht über `unlock` aber drei andere Notables.
- **Bewertung von Aszendenzen:** `ascendancy-fit.ts` wendet die Regeln des Hauptbaums unverändert an, `ascendancy-suggestion.ts` vergleicht die Notables, die mit 8 Punkten zusammen erreichbar sind. Wie viel ein Notable dabei zählt, bestimmt allein `ascendancy-relevance.ts`: Anteil der Skills des Builds, die es stützt, mal wie wenige Schadensskills des Katalogs es sonst erreicht. Die Gewichte nie an die Beispiel-Builds anpassen. Ohne tragfähigen Grund gibt es keinen Vorschlag (`notEnoughBasis`). „Offen“ heißt, dass der Planer den Knoten nicht versteht, und senkt keine Wertung. Nach Änderungen an diesen Regeln mit `pnpm builds:ascendancy` nachmessen (`docs/BUILD_AUDIT.md`).
- **Von Hand beschriebene Knoten:** `data/curated/passives.yaml` geht der automatischen Bewertung vor, gerechnet wird in `curated-passives.ts` (Format am Dateianfang, bisher nur Aszendenz-Notables, Hauptbaum folgt mit #272). Einträge folgen dem Spieltext, nie den Beispiel-Builds. Regeln, die dort nicht stehen, brauchen eine Quelle in `sources`. Was von Ausrüstung abhängt, bleibt ohne `helps` offen. Gleichnamige Optionen (*Target: Cadigan's Forge*) unterscheidet `choiceId`. Ändert ein Patch Name oder Zeilen, meldet das `pnpm validate-curated`.
- **Boni des Baums für Supports:** `passive-gain-sources.ts` liest gemerkte Notables und geplante Aszendenzknoten nach denselben Regeln. Bei der Aszendenz zählen alle bezahlten Knoten, auch kleine auf dem Weg. Boni von `onePerWeaponSet`-Knoten zählen nicht, weil der Planer das Waffenset der Skills nicht kennt.
- **Orbit-Winkel im Baum:** `tree.json` liefert vorberechnete Winkel unter `constants.orbitAnglesByOrbit` – diese direkt nutzen statt eigener Winkel-Tabellen.
- **Anoint-Only Notables:** 17 Main-Tree-Notables haben keine Graph-Kanten und sind nur per Liquid-Emotion-`recipe` erreichbar (`anointOnly: true`).
- **BFS-Grenzen:** Multi-Source BFS darf niemals fremde `classesStart`-Knoten oder Ascendancy-Inseln durchqueren.
- **`Gems.lua` Duplikat-Keys:** PoB2 erzeugt teils doppelte `Metadata/...`-Keys in `Gems.lua` – beim Parsen zwingend Lua-Tabellen-Semantik (*last key wins*) anwenden.
- **Zweit-Skills (`additionalGrantedEffectId1…`):** 131 Gems gewähren weitere aktive Skills als eigene Effekte (z. B. Mondstrahlen von *Lunar Blessing*). Sie stehen in `secondarySkills`, teilen die Gem-Stufe und haben eigene Skilltypen und Stufenwerte. Support-Effekte in denselben Feldern (Sockelregeln) gehören nicht dazu.
- **Stufenwerte (`skill-levels.json`):** Die Zeile des Skillteils (`statSets[].levels`) überschreibt je Stufe die des Skills. Ein nur auf einzelnen Stufen fehlender `baseMultiplier` bedeutet 100 % (Mondstrahl Stufe 6). Hat ein Skillteil nur eine Zeile, gelten ihre Stats für alle Stufen. `attackSpeedMultiplier` ist ein Zuschlag in Prozent (`-25` = 75 % Tempo).
- **Gedeutete Stat-Zeilen (`ModCache.lua` → `statEffects`):** Nur vollständig gedeutete Zeilen von Notables, Keystones und allen Aszendenzknoten werden gespeichert. Was ein PoB2-Name für den Baum-Planer heißt, steht allein in `passive-stat-effects.ts`. Ein Name ohne Eintrag bleibt offen, dann gelten die Textmuster in `passive-fit.ts`. PoB2 lässt manche Einschränkung ohne Rest weg (z. B. „Lightning Skills“, „Enemies you Electrocute“). Bedingungen kommen deshalb immer aus dem Text, Sonderfälle prüft `isLimitLost`.
- **Sätze über zwei Stat-Zeilen:** Manche Sätze gehen in der nächsten Zeile klein weiter (z. B. *Demolitionist*), oft steht die Bedingung erst dort. Zeilen eines Knotens deshalb für Bewertungen mit `parsePassiveStatLines` lesen, nicht einzeln. Unter einer Überschrift mit Doppelpunkt (*Wildsurge Incantation*) steht jede Zeile für sich.
- **Nachteile von Baumknoten:** Ob eine Zeile ein Nachteil ist, entscheidet allein der Parser in `passive-fit.ts` (`isDrawback`), für Vorschläge, Namenssuche und Aszendenzen gleich. Neue Muster nur dort ergänzen, sie ändern auch die Reihenfolge der Vorschläge.
- **Support-Kompatibilität (RPN):** `requireSkillTypes` und `excludeSkillTypes` in `sup_*.lua` verwenden Postfix-/RPN-Logik (`SkillType.AND`, `SkillType.OR`, `SkillType.NOT`) – Reihenfolge der Arrays niemals sortieren.
- **Wen ein Notable erreicht:** Das entscheidet allein `passive-reach.ts`, für Vorschläge und Namenssuche gleich. Jeder Zweit-Skill zählt für sich, z. B. sind die Wölfe von *Pounce* Kreaturen, *Pounce* selbst nicht. Bedingungen wie „while you have a Totem“ darf ein anderer Skill des Builds erfüllen. Aufspießen und zündbare Skills haben keinen verlässlichen Skilltyp und werden aus der Beschreibung gelesen (`TOPIC_TEXTS`), ein Test listet alle Treffer.
- **Verstärkte Angriffe (Empowered Attacks):** Welche Angriffe ein Skill mit `EmpowersOtherSkill` verstärkt, steht nur in seiner Beschreibung (z. B. *Infernal Cry*: nur Nahkampf, *Unleash*: nur Zauber). Neue Skills und Supports deshalb in `empowered-attacks.ts` eintragen, ein Test meldet fehlende. Ausgelöste Angriffe, Totems und Herolde zählen nicht.
- **Supports über Zweit-Skills:** Ein Support passt, wenn er den Hauptskill oder einen Zweit-Skill unterstützt. Alle Stellen leiten das aus `getSupportedSkillEffects` ab und übergeben den ganzen Skill, nicht nur `skillTypes`. `addSkillTypes` wirkt nur auf den Skill, zu dem der Support passt. Meta-Skills (`metaSocketRules`) zählen nur mit ihrem Hauptskill.

## Qualitäts-Check vor Abschluss / nach Review-Fixes
- `pnpm test` (alle Unit- & Daten-Tests grün)
- `pnpm typecheck` & `pnpm build` (alle Packages + Produktions-Bundle grün)
- Bei Daten-Pipeline-Änderungen: `pnpm sync-data --offline` (nutzt lokalen Cache unter `packages/data-sync/.cache/`) und Determinismus prüfen
- Bei Änderungen an `data/curated/`: `pnpm validate-curated`
