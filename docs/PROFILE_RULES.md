# Curated Build-Coach Profile Rules (`profile-rules.yaml` -> `profile-rules.json`)

This document describes the declarative profile-rule catalog introduced in Issue `#80` and its handoff contract for downstream Build-Coach analysis (such as `#81`).

## 1. Source & Generated Files

- **Curated source (PR-friendly YAML):** `data/curated/profile-rules.yaml`
- **Generated bundle (deterministic JSON, never edit manually):** `data/generated/profile-rules.json`
- **Pure domain types:** `packages/domain/src/data-types.ts` (`ProfileRule`, `GeneratedProfileRulesDataset`, `ProfileRuleProvenance`, `PROFILE_RULE_KINDS`, `PROFILE_RULE_APPLICATION_MODES`, `PROFILE_RULE_PROVENANCE_SOURCES`)

## 2. Schema Summary

`data/curated/profile-rules.yaml` uses `schemaVersion: 1` and a `rules` map keyed by stable kebab-case rule IDs (`^[a-z][a-z0-9-]*$`):

| Field | Type | Constraints / Semantics |
| :--- | :--- | :--- |
| `kind` | `"typicalAilmentSource"` | Declarative rule category (no executable expressions or deny lists). |
| `targetFocusTag` | `string` | Valid ID from `FOCUS_TAG_CATALOG` (`category === "synergy"` for `typicalAilmentSource`). Unique per `kind`. |
| `mechanicTag` | `MechanicTag?` | Optional valid ID from `MECHANIC_TAGS` matching `targetFocusTag` when both represent the same mechanic. Unique per `kind`. |
| `typicalSourceFocusTags` | `string[]` | Non-empty OR-list of unique damage focus tag IDs from `FOCUS_TAG_CATALOG` (`category === "damage"`). Never contains `targetFocusTag`. |
| `applicationMode` | `"hitContribution" \| "explicitChanceRequired"` | Verified PoE 2 mechanics: elemental hits contribute to buildup/chance (`hitContribution`), whereas Bleed and Poison require explicit chance sources (`explicitChanceRequired`). |
| `allowAlternativeSources` | `boolean` | Declares that explicit mechanic evidence (e.g. a skill's `produces`, a support's `addsProduces`, ground effects, conversion, gear/passives) overrides the typical damage-tag heuristic. |
| `rationale` | `{ en: string; de: string }` | Required bilingual player-facing explanation (non-empty `en` and `de`). |
| `provenance` | `{ source, keywordIds, exampleSupportIds?, note }` | Auditable game-data basis. `keywordIds` are validated against `data/generated/keywords.json` and `exampleSupportIds` against `data/generated/supports.json`. |

## 3. Validation & CLI Loading Path

1. **Validate curated YAML & references:**
   ```bash
   pnpm validate-curated
   ```
   Loads `data/curated/profile-rules.yaml` via `loadCuratedData()` -> `parseCuratedProfileRulesYaml()` (strict Zod schema + duplicate/contradiction checks with dot-path error messages) and verifies `keywordIds` / `exampleSupportIds` in `validateCuratedReferences()`.
2. **Generate deterministic JSON:**
   ```bash
   pnpm sync-data --offline
   ```
   Builds `GeneratedProfileRulesDataset` via `buildProfileRulesDataset(meta, curated.profileRules)` sorted deterministically by `rule.id` (with `typicalSourceFocusTags`, `keywordIds`, and `exampleSupportIds` canonically sorted and no volatile timestamps) and writes `data/generated/profile-rules.json`.
3. **Domain consumption (no runtime I/O in `@poe2-planner/domain`):**
   `@poe2-planner/domain` never reads YAML or JSON at runtime. Callers (e.g. `apps/web` or unit tests) load `data/generated/profile-rules.json` at the app/test boundary and pass `readonly ProfileRule[]` (or `GeneratedProfileRulesDataset`) as an explicit parameter into domain analysis functions.

## 4. Handoff Contract for Build-Coach Analysis (`#81`)

- **Typical paths are heuristics, never prohibitions:** A rule defines typical source damage tags as an OR-list, never an exclusive requirement (e.g. never assume "Fire can never Shock").
- **Damage tag != proof of application:** Matching a tag in `typicalSourceFocusTags` only signals a typical scaling/buildup path. Actual application still depends on Hit mechanics, threshold/buildup, drawbacks (`cannotInflictAilment`), and—for `applicationMode === "explicitChanceRequired"` (`Bleed`, `Poison`)—an explicit chance/application source.
- **Precedence of explicit evidence:** When `allowAlternativeSources` is `true` and `mechanicTag` is present, downstream analyzers should distinguish:
  1. **Catalog option** (typical path from `typicalSourceFocusTags`),
  2. **Active source** (explicit skill `produces` or support socketed in the active variant `addsProduces` matching `mechanicTag`, or other explicit evidence), and
  3. **Consumer** (skills/supports consuming `mechanicTag`),
  weighting explicit active sources above the typical-path heuristic.
- **Unchecked combinations stay unknown:** Any focus-tag combination not covered by a rule must be treated as unknown rather than invalid or unplayable.

### M4 planning and presentation

The [planning flow and decision table](CONCEPT.md#entscheidungstabelle-für-die-vorwärtsplanung) describe how to present existing findings. Rule semantics and M3 thresholds stay unchanged. Players can freely edit their intended play style, optionally inspect offensive breadth and go straight to the board. Changing goals requires confirmation and preserves slots and variants.

- **Goal evidence ([#119](https://github.com/Mastercut0r/path-of-exile-2/issues/119)).** Check only selected goals. A catalog match is a possibility. A slotted skill, a support in its active variant or a validated imported passive can supply evidence. Cite the source and any conditions. Arc supports a Lightning goal. The Lightning tag alone cannot prove Shock application. Empty slots and inactive variants supply no evidence. Keep open goals separate from goals that missing data or rules prevent us from assessing.
- **Mechanical consistency ([#120](https://github.com/Mastercut0r/path-of-exile-2/issues/120)).** Without occupied slots, withhold warnings and mechanical ratings. Assess only relationships supported by the current plan. A consumer with no known source leaves a planning task. An unresolved trigger warrants a conditional explanation. Reserve conflicts for demonstrated incompatibilities, even when individual goals have evidence. A missing tree or unknown equipment proves no conflict.

The micro workbench lets players refine individual skills and compare variants. Tree import remains optional. Neither board assessment implies an overall score or guarantees playability.

### Multi-Source Example (`ailment-source-poison`)

```json
{
  "id": "ailment-source-poison",
  "kind": "typicalAilmentSource",
  "targetFocusTag": "Poison",
  "mechanicTag": "Poison",
  "typicalSourceFocusTags": ["Chaos", "Physical"],
  "applicationMode": "explicitChanceRequired",
  "allowAlternativeSources": true,
  "rationale": {
    "en": "Both Physical and Chaos Hit damage typically contribute to Poison magnitude, but neither inherently inflicts Poison — you always need an explicit source of Poison chance or application (such as a Poison skill, Poison Support, passives, or gear). Alternative mechanics (like Malady Support or conversion effects) can also supply Poison.",
    "de": "Sowohl physischer als auch Chaos-Trefferschaden tragen typischerweise zur Gift-Stärke bei, lösen Gift aber nicht von selbst aus – du brauchst immer eine explizite Quelle für Giftchance oder -anwendung (z. B. einen Gift-Skill, Gift-Support, Passives oder Ausrüstung). Alternative Mechaniken (z. B. Malady-Support oder Umwandlungen) können Gift zusätzlich ermöglichen."
  },
  "provenance": {
    "source": "poe2Keywords",
    "keywordIds": ["Contributes", "Poison"],
    "exampleSupportIds": [
      "MaladySupport",
      "PoisonSupport",
      "PoisonSupportThree",
      "PoisonSupportTwo"
    ],
    "note": "Verified against keywords.json (Poison, Contributes) and supports.json: Physical or Chaos Hit damage contributes to Poison magnitude (OR-list), while an explicit source of Poison chance is required."
  }
}
```
