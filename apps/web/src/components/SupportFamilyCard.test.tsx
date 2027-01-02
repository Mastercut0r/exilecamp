// @vitest-environment jsdom
import {
  MECHANIC_TAXONOMY,
  SUPPORT_RANKING_REASON_CODES,
  type ExploredSupportGroup,
  type ExploredSupportVariant,
  type MechanicTag,
  type SkillDefinition,
  type SupportDefinition,
  type SupportGain,
  type SupportRankingReason,
  type SupportRankingReasonCode,
  type SupportRankingReasonKind,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getUiMessages } from "../i18n/messages";
import { getCoveredText, getSupportGainText } from "../i18n/support-gain";
import {
  formatSupportRankingReason,
  formatSupportRankingReasonTarget,
  formatSupportRankingStageAttribution,
  getSupportRankingReasonHeading,
  getSupportRankingReasonKindLabel,
} from "../i18n/support-ranking-reasons";
import { SupportFamilyCard } from "./SupportFamilyCard";

const REASON_KIND_BY_CODE: Readonly<
  Record<SupportRankingReasonCode, SupportRankingReasonKind>
> = {
  targetBlocksSelfTriggerMechanic: "provenConflict",
  supportBlocksTargetDamageType: "provenConflict",
  supportBlocksTargetOrFocusAilment: "provenConflict",
  supportBlocksTargetPrimedFreeze: "provenConflict",
  targetBlocksSpeedModification: "provenConflict",
  supportBlocksTargetOwnAilmentTradeoff: "localTradeoff",
  supportBlocksTargetPrimedFreezeTradeoff: "localTradeoff",
  supportCutsPartOfTargetDamage: "localTradeoff",
  supportCutsFocusDamageType: "localTradeoff",
  cooldownLimitedAttackSpeed: "localTradeoff",
  conditionalSpeedWhileNotAtMaxRage: "openCondition",
  cooldownLimitedRageGeneration: "openCondition",
  unprovenSelfTriggerMechanic: "openCondition",
  targetStateProfileGoalOnly: "openCondition",
  supportBlocksUncertainTargetAilment: "openCondition",
  unmetTargetStateMechanic: "openCondition",
  farRangeOnMeleeTarget: "openCondition",
  closeRangeOnRangedTarget: "openCondition",
  dotSupportOnNonDotTarget: "openCondition",
  usageOrCooldownCondition: "openCondition",
  unknownRuntimeCondition: "openCondition",
  freezePrimedWithoutBuildup: "conditionalSynergy",
  freezePrimedTarget: "conditionalSynergy",
  freezeBuildupOnly: "conditionalSynergy",
  requiresFrozenTarget: "conditionalSynergy",
  noFreezeBuildup: "provenConflict",
  fillsMissingComboMechanic: "provenSynergy",
  provenSelfTriggerMechanic: "provenSynergy",
  provenTargetStateMechanic: "provenSynergy",
  focusRageGenerationMatch: "provenSynergy",
  directAttackSpeedForAttack: "directBenefit",
  directCastSpeedForSpell: "directBenefit",
  closeRangeDamageForMelee: "directBenefit",
  farRangeDamageForRanged: "directBenefit",
  rageGenerationOnMeleeHit: "directBenefit",
  directPrimaryDamageMatch: "directBenefit",
};

function makeReason(
  params: Omit<SupportRankingReason, "priority"> & { priority?: number },
): SupportRankingReason {
  return {
    priority: params.priority ?? 100,
    ...params,
  };
}

function makeSupport(overrides: Partial<SupportDefinition> = {}): SupportDefinition {
  return {
    id: "TestSupportOne",
    name: "Test Support I",
    localizedName: { en: "Test Support I", de: "Test-Unterstützung I" },
    gemId: "Metadata/Items/Gems/SupportGemTest",
    grantedEffectId: "TestSupportOne",
    gemFamily: "Test Support",
    tier: 1,
    isLineage: false,
    reqStr: 0,
    reqDex: 0,
    reqInt: 0,
    tagString: "Attack",
    tags: ["attack"],
    description: "Supports attack skills.",
    manaMultiplier: 10,
    requireSkillTypes: ["Attack"],
    excludeSkillTypes: [],
    addSkillTypes: [],
    ignoreMinionTypes: false,
    constantStats: [],
    stats: [],
    intents: ["damage"],
    effects: [{ kind: "moreDamage", label: "20% more Damage" }],
    drawbacks: [],
    addsProduces: [],
    addsConsumes: [],
    isCurated: false,
    ...overrides,
  };
}

function makeVariant(
  support: SupportDefinition,
  overrides: Partial<ExploredSupportVariant> = {},
): ExploredSupportVariant {
  return {
    support,
    stageLabel: "I",
    isSocketed: false,
    compatibilityWithOtherSocketed: {
      compatible: true,
      reasons: [],
      conflictingSupportIds: [],
    },
    usedInOtherSlots: [],
    matchedFocusTags: [],
    desiredEffects: [],
    recommendationScore: 40,
    gain: { gainClass: "none", areas: [] },
    rankingReasons: [],
    supportTargets: {
      supportsMainSkill: true,
      supportedSocketedSkillIds: [],
      totalSocketedSkillCount: 0,
      scope: "mainOnly",
    },
    ...overrides,
  };
}

function makeGroup(
  variants: readonly ExploredSupportVariant[],
  overrides: Partial<ExploredSupportGroup> = {},
): ExploredSupportGroup {
  const first = variants[0]!;
  return {
    gemFamily: first.support.gemFamily,
    variants,
    matchedSupportIds: variants.map((v) => v.support.id),
    defaultSelectedSupportId: first.support.id,
    isLineageOnly: false,
    hasLineage: false,
    recommendationScore: first.recommendationScore,
    rankingSupportId: first.support.id,
    rankingReasons: first.rankingReasons,
    ...(first.primaryRankingReason
      ? { primaryRankingReason: first.primaryRankingReason }
      : {}),
    categories: ["damage"],
    fillsMissingMechanics: [],
    matchedFocusTags: [],
    matchedDesiredEffects: [],
    usedInOtherSlots: [],
    supportTargets: first.supportTargets,
    ...overrides,
  };
}

describe("support-ranking-reasons formatter (#149)", () => {
  it("formats every SupportRankingReasonCode cleanly in both DE and EN without numeric DPS claims", () => {
    const target = {
      skillId: "WolfShred",
      skillName: { en: "Shred", de: "Zerfetzen" },
      targetKind: "main" as const,
    };

    for (const code of SUPPORT_RANKING_REASON_CODES) {
      const reason = makeReason({
        kind: REASON_KIND_BY_CODE[code],
        code,
        target,
        mechanic: "Freeze",
      });

      const deText = formatSupportRankingReason(reason, "de");
      const enText = formatSupportRankingReason(reason, "en");

      expect(deText.trim().length).toBeGreaterThan(8);
      expect(enText.trim().length).toBeGreaterThan(8);
      expect(deText).not.toMatch(/\bDPS\b/i);
      expect(enText).not.toMatch(/\bDPS\b/i);
      expect(deText).not.toMatch(/\d+\s*%/);
      expect(enText).not.toMatch(/\d+\s*%/);
      expect(deText).not.toContain("?");
      expect(enText).not.toContain("?");
      expect(deText).not.toMatch(/^Offen, ob\b/i);
      expect(enText).not.toMatch(/^Open whether\b/i);
    }

    // Verify all kind labels & helper formatters in DE and EN
    for (const locale of ["de", "en"] as const) {
      const messages = getUiMessages(locale);
      expect(getSupportRankingReasonKindLabel("provenConflict", messages)).toBe(
        locale === "de" ? "Bedingung unerfüllbar" : "Cannot apply",
      );
      expect(getSupportRankingReasonKindLabel("localTradeoff", messages)).toBe(
        locale === "de" ? "Lokaler Trade-off" : "Local trade-off",
      );
      expect(
        getSupportRankingReasonHeading(
          makeReason({
            kind: "provenConflict",
            code: "supportBlocksTargetOrFocusAilment",
            target,
            mechanic: "Freeze",
          }),
          messages,
        ),
      ).toBe(locale === "de" ? "Konflikt" : "Conflict");
      expect(
        getSupportRankingReasonHeading(
          makeReason({
            kind: "provenConflict",
            code: "supportBlocksTargetPrimedFreeze",
            target,
            mechanic: "Freeze",
          }),
          messages,
        ),
      ).toBe(locale === "de" ? "Konflikt" : "Conflict");
      expect(getSupportRankingReasonKindLabel("openCondition", messages)).toBe(
        locale === "de" ? "Wirkt unter Bedingung" : "Works under a condition",
      );
      expect(getSupportRankingReasonKindLabel("conditionalSynergy", messages)).toBe(
        locale === "de" ? "Bekannte Voraussetzung" : "Known prerequisite",
      );
      expect(getSupportRankingReasonKindLabel("provenSynergy", messages)).toBe(
        locale === "de" ? "Belegte Synergie" : "Proven synergy",
      );
      expect(getSupportRankingReasonKindLabel("directBenefit", messages)).toBeTruthy();
      expect(
        formatSupportRankingStageAttribution("III", false, messages),
      ).toBe(
        locale === "de"
          ? "Familienrang über Stufe III"
          : "Family rank from Stage III",
      );
      expect(
        formatSupportRankingStageAttribution("Elemental Confluence", false, messages),
      ).toBe(
        locale === "de"
          ? "Familienrang über Elemental Confluence"
          : "Family rank from Elemental Confluence",
      );
      expect(
        formatSupportRankingStageAttribution("Lineage", true, messages),
      ).toContain(locale === "de" ? "Abstammung" : "Lineage");
      expect(
        formatSupportRankingReasonTarget(
          makeReason({
            kind: "directBenefit",
            code: "directAttackSpeedForAttack",
            target: {
              skillId: "FreezingMark",
              skillName: { en: "Freezing Mark", de: "Einfrierendes Mal" },
              targetKind: "socketed",
            },
          }),
          locale,
          messages,
        ),
      ).toContain(locale === "de" ? "Eingebettet" : "Socketed");
    }
  });
});

describe("clear statements instead of doubts (#377)", () => {
  const arc = { skillId: "Arc", skillName: { en: "Arc", de: "Lichtbogen" } };
  const spark = { skillId: "Spark", skillName: { en: "Spark", de: "Funke" } };
  const format = (
    code: SupportRankingReason["code"],
    overrides: Partial<SupportRankingReason> = {},
  ) => {
    const reason = makeReason({
      kind: REASON_KIND_BY_CODE[code],
      code,
      target: { ...arc, targetKind: "main" },
      ...overrides,
    });
    return [formatSupportRankingReason(reason, "de"), formatSupportRankingReason(reason, "en")];
  };

  it("never says that something is unproven or unknown", () => {
    const doubts =
      /beleg|bestätig|bekannte|nicht eindeutig|bleibt offen|einschätz|prove|confirm|known|predictable|uncertain/i;
    for (const code of SUPPORT_RANKING_REASON_CODES) {
      for (const mechanic of [undefined, ...Object.keys(MECHANIC_TAXONOMY)] as const) {
        for (const text of format(code, mechanic ? { mechanic: mechanic as MechanicTag } : {})) {
          expect(text, `${code} ${mechanic}`).not.toMatch(doubts);
        }
      }
    }
  });

  it("says that the damage of the skill can trigger the effect", () => {
    expect(format("unprovenSelfTriggerMechanic", { mechanic: "Shock", preparationSources: [arc] })).toEqual([
      "Lichtbogen muss selbst schocken. Das geht, weil die Treffer Blitzschaden verursachen.",
      "Arc must shock the enemy itself. It can, because its hits deal Lightning damage.",
    ]);
    expect(format("unprovenSelfTriggerMechanic", { mechanic: "Ignite" })).toEqual([
      "Lichtbogen muss selbst entzünden. Dafür brauchen die Treffer Feuerschaden.",
      "Arc must ignite the enemy itself. That takes hits with Fire damage.",
    ]);
  });

  it("names the skills of the plan that cause a required state", () => {
    expect(format("unmetTargetStateMechanic", { mechanic: "Shock", preparationSources: [arc, spark] })).toEqual([
      "Benötigt Schock am Ziel. Im Plan können Lichtbogen und Funke das mit Treffern verursachen.",
      "Requires Shock on the target. In this plan, hits of Arc and Spark can cause it.",
    ]);
    expect(format("unmetTargetStateMechanic", { mechanic: "Pin" })).toEqual([
      "Benötigt Festsetzen am Ziel. Plane dafür einen Skill oder Support ein, der das verursacht.",
      "Requires Pin on the target. Plan a skill or support that causes it.",
    ]);
  });

  it("does not look for your own charges on the enemy", () => {
    expect(format("unmetTargetStateMechanic", { mechanic: "EnduranceCharge" })).toEqual([
      "Benötigt eine Widerstands-Ladung. Plane dafür einen Skill oder Support ein, der sie erzeugt.",
      "Requires an Endurance Charge. Plan a skill or support that generates it.",
    ]);
    expect(format("unmetTargetStateMechanic", { mechanic: "Rage" })).toEqual([
      "Benötigt Rausch. Plane dafür einen Skill oder Support ein, der ihn erzeugt.",
      "Requires Rage. Plan a skill or support that generates it.",
    ]);
  });

  it("states the distances of Longshot and Close Combat", () => {
    for (const text of format("farRangeOnMeleeTarget")) expect(text).toMatch(/3[.,]5 m.* 7 m/);
    for (const text of format("closeRangeOnRangedTarget")) expect(text).toMatch(/1 m.*3[.,]5 m/);
  });
});

describe("effects that another skill covers (#329)", () => {
  const ice = { en: "Herald of Ice", de: "Herold des Eises" };
  const plague = { en: "Herald of Plague", de: "Herold der Seuche" };

  it("names one or more skills in the language of the app", () => {
    expect(getCoveredText([], "de")).toBeUndefined();
    expect(getCoveredText([ice], "de")).toBe("Herold des Eises deckt das weitgehend ab.");
    expect(getCoveredText([ice, plague], "de")).toBe(
      "Herold des Eises und Herold der Seuche decken das weitgehend ab.",
    );
    expect(getCoveredText([ice], "en")).toBe("Herald of Ice already covers most of this.");
    expect(getCoveredText([ice, plague], "en")).toBe(
      "Herald of Ice and Herald of Plague already cover most of this.",
    );
  });

  it("adds the sentence to the gain on the card", () => {
    const gain: SupportGain = { gainClass: "none", areas: [] };
    const plain = getSupportGainText(gain, "de");
    expect(getSupportGainText({ ...gain, coveredBy: [ice] }, "de")).toBe(
      `${plain} Herold des Eises deckt das weitgehend ab.`,
    );
  });
});

describe("SupportFamilyCard ranking reason presentation (#149)", () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    host?.remove();
    host = null;
  });

  function mountCard(group: ExploredSupportGroup, locale: "de" | "en" = "de") {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    const onSocketSupport = vi.fn();
    const onUnsocketSupport = vi.fn();
    const supportsById = new Map<string, SupportDefinition>(
      group.variants.map((variant) => [variant.support.id, variant.support]),
    );
    supportsById.set(
      "ConflictingGem",
      makeSupport({
        id: "ConflictingGem",
        name: "Conflicting Gem",
        localizedName: { en: "Conflicting Gem", de: "Konflikt-Gem" },
      }),
    );

    act(() => {
      root!.render(
        <SupportFamilyCard
          group={group}
          mainSkillName={locale === "de" ? "Zerfetzen" : "Shred"}
          socketLimit={5}
          socketedCount={0}
          skillsById={new Map()}
          supportsById={supportsById}
          locale={locale}
          messages={getUiMessages(locale)}
          onSocketSupport={onSocketSupport}
          onUnsocketSupport={onUnsocketSupport}
        />,
      );
    });

    return { container: host, onSocketSupport, onUnsocketSupport };
  }

  it("omits the ranking reason row completely when the active variant has no reason and no other stage lifts the family rank", () => {
    const support = makeSupport();
    const variant = makeVariant(support, {
      rankingReasons: [],
      primaryRankingReason: undefined,
    });
    mountCard(makeGroup([variant]), "de");

    expect(host?.querySelector('[data-testid="support-ranking-reason"]')).toBeNull();
    expect(host?.querySelector('[data-testid="support-ranking-stage-note"]')).toBeNull();
  });

  it("shows the rough gain of the visible stage without numbers (#231)", () => {
    const gains: readonly [SupportGain, string, string][] = [
      [
        {
          gainClass: "medium",
          primary: { area: "damage", reason: "gemLevelBreakpoint", percent: 15.7 },
          areas: [],
        },
        "Mittlerer Gewinn: Ab Stufe 20 bringt die höhere Stufe mehr Schaden",
        "Medium gain: From level 20, the higher gem level raises the damage",
      ],
      [
        { gainClass: "unquantified", primary: { area: "control", reason: "control" }, areas: [] },
        "Gewinn nicht bezifferbar: Verstärkt Kontrolle",
        "Gain not quantifiable: Strengthens control",
      ],
      [
        {
          gainClass: "none",
          primary: { area: "duration", reason: "buffUptime", percent: 0 },
          areas: [],
        },
        "Kaum Gewinn: Die Stärkung hält schon jetzt",
        "Hardly any gain: The buff already lasts",
      ],
      [
        {
          gainClass: "none",
          primary: { area: "damage", reason: "damage", percent: 20 },
          areas: [],
        },
        "Kaum Gewinn: Der Nachteil überwiegt.",
        "Hardly any gain: The drawback outweighs the benefit.",
      ],
      [
        {
          gainClass: "medium",
          primary: { area: "damage", reason: "damage", percent: 18 },
          areas: [
            {
              area: "damage",
              reason: "damage",
              percent: 18,
              reducedBy: [
                {
                  percent: 39,
                  gainedType: "cold",
                  types: new Set(),
                  origin: "buildBuff",
                  skillName: { en: "Lunar Blessing", de: "Mondsegen" },
                },
              ],
            },
          ],
        },
        "Mehr Schaden. Weniger Schadensgewinn, weil Mondsegen schon Schaden als Kälte gibt.",
        "More damage. Less damage gain, because Lunar Blessing already grants damage as Cold.",
      ],
      [
        {
          gainClass: "medium",
          primary: { area: "damage", reason: "damage", percent: 13 },
          areas: [
            {
              area: "damage",
              reason: "damage",
              percent: 13,
              reducedBy: [
                {
                  percent: 59,
                  gainedType: "cold",
                  types: new Set(),
                  origin: "ownBuff",
                  skillName: { en: "Lunar Blessing", de: "Mondsegen" },
                },
                ...(["cold", "lightning", "fire"] as const).map((gainedType) => ({
                  percent: 8,
                  gainedType,
                  types: new Set<never>(),
                  origin: "passiveTree" as const,
                })),
              ],
            },
          ],
        },
        "Weniger Schadensgewinn, weil Mondsegen schon Schaden als Kälte gibt und der Skillbaum schon Schaden als Kälte, Blitz und Feuer gibt.",
        "Less damage gain, because Lunar Blessing already grants damage as Cold and the passive tree already grants damage as Cold, Lightning, and Fire.",
      ],
      [
        {
          gainClass: "low",
          primary: { area: "damage", reason: "damage", percent: 6 },
          areas: [
            {
              area: "damage",
              reason: "damage",
              percent: 6,
              raisedBy: [
                { percent: 30, gainedType: "cold", types: new Set(), origin: "passiveTree" },
              ],
            },
          ],
        },
        "Mehr Schadensgewinn, weil der Skillbaum schon Schaden als Kälte gibt.",
        "More damage gain, because the passive tree already grants damage as Cold.",
      ],
      [
        {
          gainClass: "low",
          primary: { area: "damage", reason: "conditionalDamage", percent: 9 },
          areas: [
            {
              area: "damage",
              reason: "conditionalDamage",
              percent: 9,
              reducedByTreeIncrease: true,
            },
          ],
        },
        "Weniger Schadensgewinn, weil der Skillbaum den Angriffsschaden schon stark erhöht.",
        "Less damage gain, because the passive tree already increases attack damage a lot.",
      ],
      [
        {
          gainClass: "high",
          primary: { area: "duration", reason: "buffUptime", percent: 26, reducedByTreeUptime: true },
          areas: [
            { area: "duration", reason: "buffUptime", percent: 26, reducedByTreeUptime: true },
          ],
        },
        "Die Stärkung ist öfter aktiv. Weniger Gewinn, weil der Skillbaum die Laufzeit schon verbessert.",
        "The buff is active more often. Less gain, because the passive tree already improves the uptime.",
      ],
      [
        {
          gainClass: "none",
          primary: { area: "duration", reason: "buffUptime", percent: 0, reducedByTreeUptime: true },
          areas: [
            { area: "duration", reason: "buffUptime", percent: 0, reducedByTreeUptime: true },
          ],
        },
        "Die Stärkung hält schon jetzt bis zum Ende der Abklingzeit. Weniger Gewinn, weil der Skillbaum die Laufzeit schon verbessert.",
        "The buff already lasts until the cooldown is over. Less gain, because the passive tree already improves the uptime.",
      ],
      [
        {
          gainClass: "medium",
          primary: { area: "damage", reason: "damage", percent: 19 },
          areas: [
            {
              area: "damage",
              reason: "damage",
              percent: 19,
              reducedBy: (["fire", "cold"] as const).map((gainedType) => ({
                percent: 3,
                gainedType,
                types: new Set<never>(),
                origin: "ascendancy" as const,
                nodeName: { en: "Turning of the Seasons", de: "Wechsel der Jahreszeiten" },
              })),
            },
          ],
        },
        "Weniger Schadensgewinn, weil der Aszendenzknoten „Wechsel der Jahreszeiten“ schon Schaden als Feuer und Kälte gibt.",
        "Less damage gain, because the ascendancy node “Turning of the Seasons” already grants damage as Fire and Cold.",
      ],
      [
        {
          gainClass: "low",
          primary: { area: "damage", reason: "conditionalDamage", percent: 9 },
          areas: [
            {
              area: "damage",
              reason: "conditionalDamage",
              percent: 9,
              reducedByTreeIncrease: true,
              reducedByAscendancyIncrease: [{ en: "Attack Damage", de: "Angriffsschaden" }],
            },
          ],
        },
        "weil der Skillbaum und der Aszendenzknoten „Angriffsschaden“ den Angriffsschaden schon stark erhöhen.",
        "because the passive tree and the ascendancy node “Attack Damage” already increase attack damage a lot.",
      ],
      [
        {
          gainClass: "high",
          primary: { area: "duration", reason: "buffUptime", percent: 26 },
          areas: [
            {
              area: "duration",
              reason: "buffUptime",
              percent: 26,
              reducedByAscendancyUptime: [
                { en: "Expert Planning", de: "Planungsexperte" },
              ],
            },
          ],
        },
        "Weniger Gewinn, weil der Aszendenzknoten „Planungsexperte“ die Laufzeit schon verbessert.",
        "Less gain, because the ascendancy node “Expert Planning” already improves the uptime.",
      ],
      [
        {
          gainClass: "high",
          primary: { area: "duration", reason: "buffUptime", percent: 26 },
          areas: [
            {
              area: "duration",
              reason: "buffUptime",
              percent: 26,
              reducedByTreeUptime: true,
              reducedByAscendancyUptime: [{ en: "A" }, { en: "A" }, { en: "B" }],
            },
          ],
        },
        "Weniger Gewinn, weil der Skillbaum und die Aszendenzknoten „A“ und „B“ die Laufzeit schon verbessern.",
        "Less gain, because the passive tree and the ascendancy nodes “A” and “B” already improve the uptime.",
      ],
      [
        {
          gainClass: "independent",
          primary: { area: "damage", reason: "damage", percent: 20, reducedByTreeIncrease: true },
          areas: [
            { area: "damage", reason: "damage", percent: 20, reducedByTreeIncrease: true },
          ],
        },
        "Allgemeiner Bonus: Hängt nicht von diesem Skill ab. Jede andere dauerhafte Stärkung gibt ihn genauso.",
        "General bonus: Does not depend on this skill. Any other persistent buff provides it, too.",
      ],
    ];
    for (const [gain, de, en] of gains) {
      const group = makeGroup([makeVariant(makeSupport(), { gain })]);
      for (const [locale, expected] of [["de", de], ["en", en]] as const) {
        mountCard(group, locale);
        const line = host?.querySelector('[data-testid="support-gain"]');
        expect(line?.textContent).toContain(expected);
        expect(line?.getAttribute("data-gain-class")).toBe(gain.gainClass);
        expect(line?.textContent).not.toMatch(/%|15[.,]7/);
        act(() => root?.unmount());
        host?.remove();
      }
    }
  });

  it("names the notables that build on a state the support prevents (#288)", () => {
    const conflict = makeReason({
      kind: "provenConflict",
      code: "supportBlocksTargetOrFocusAilment",
      target: {
        skillId: "LunarAssault",
        skillName: { en: "Lunar Assault", de: "Mondangriff" },
        targetKind: "main",
      },
      mechanic: "Freeze",
      passiveNotables: [{ en: "Heavy Frost", de: "Heftiger Frost" }],
    });
    const sentences = {
      de: "Mit dieser Unterstützung kann Mondangriff nicht mehr selbst einfrieren. Im Skillbaum baut Heftiger Frost darauf auf.",
      en: "With this support, Lunar Assault can no longer freeze on its own. In the passive tree, Heavy Frost builds on it.",
    };
    const cardDisplay = {
      effectsMode: "structured",
      effectFallbackReasons: [],
      duplicateStatLabels: [],
      suppressedGenericReasons: [],
      preferredSpecificOverGeneric: false,
    } as const;
    for (const locale of ["de", "en"] as const) {
      for (const [testId, display] of [
        ["support-ranking-reason", { rankingReason: conflict }],
        ["support-passive-conflict", { passiveConflict: conflict }],
      ] as const) {
        mountCard(
          makeGroup([makeVariant(makeSupport(), { cardDisplay: { ...cardDisplay, ...display } })]),
          locale,
        );
        const callouts = host!.querySelectorAll('[data-ui="callout"][data-tone="crimson"]');
        expect([...callouts].map((entry) => entry.getAttribute("data-testid"))).toEqual([testId]);
        expect(host!.querySelector(`[data-testid="${testId}-text"]`)?.textContent).toBe(
          sentences[locale],
        );
        act(() => root?.unmount());
        host?.remove();
      }
    }

    const names = ["A", "B", "C", "D", "E"].map((en) => ({ en }));
    const format = (count: number) =>
      formatSupportRankingReason({ ...conflict, passiveNotables: names.slice(0, count) }, "de");
    expect(format(2)).toContain("Im Skillbaum bauen A und B darauf auf.");
    expect(format(4)).toContain("Im Skillbaum bauen A, B, C und D darauf auf.");
    expect(format(5)).toContain("Im Skillbaum bauen A, B, C und 2 weitere darauf auf.");

    const mixed = {
      ...conflict,
      passiveNotables: [{ en: "A" }, { en: "B", isAscendancy: true }],
    } as const;
    expect(formatSupportRankingReason(mixed, "de")).toContain(
      "Im Skillbaum baut A darauf auf. In der Aszendenz baut B darauf auf.",
    );
    expect(formatSupportRankingReason(mixed, "en")).toContain(
      "In the passive tree, A builds on it. In the ascendancy, B builds on it.",
    );
  });

  it("attributes a higher-ranked stage without assigning that stage's reason to a reason-less preview stage", () => {
    const stageOne = makeSupport({ id: "StageOne", name: "Crescendo I" });
    const stageTwo = makeSupport({ id: "StageTwo", name: "Crescendo II", tier: 3 });
    const stageTwoReason = makeReason({
      kind: "directBenefit",
      code: "directAttackSpeedForAttack",
      target: {
        skillId: "WolfShred",
        skillName: { en: "Shred", de: "Zerfetzen" },
        targetKind: "main",
      },
    });
    const v1 = makeVariant(stageOne, {
      stageLabel: "I",
      recommendationScore: 35,
      rankingReasons: [],
      primaryRankingReason: undefined,
    });
    const v2 = makeVariant(stageTwo, {
      stageLabel: "II",
      recommendationScore: 49,
      rankingReasons: [stageTwoReason],
      primaryRankingReason: stageTwoReason,
    });

    mountCard(
      makeGroup([v1, v2], {
        defaultSelectedSupportId: stageOne.id,
        recommendationScore: 49,
        rankingSupportId: stageTwo.id,
        rankingReasons: [stageTwoReason],
        primaryRankingReason: stageTwoReason,
      }),
      "de",
    );

    // Stage I itself has no reason -> no active reason callout, only explicit Stage II rank attribution
    expect(host?.querySelector('[data-testid="support-ranking-reason"]')).toBeNull();
    expect(
      host?.querySelector('[data-testid="support-ranking-stage-note"]')?.textContent,
    ).toContain("Familienrang über Stufe II");
    expect(host?.textContent).not.toContain("Beschleunigt die Angriffe.");

    // Switching to Stage II shows Stage II's own reason and hides the other-stage attribution
    const stageTwoBtn = host?.querySelector<HTMLButtonElement>(
      'button[data-option-value="StageTwo"]',
    );
    expect(stageTwoBtn).toBeTruthy();
    act(() => {
      stageTwoBtn!.click();
    });

    expect(
      host?.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
    ).toBe("Beschleunigt die Angriffe.");
    expect(host?.querySelector('[data-testid="support-ranking-stage-note"]')).toBeNull();
  });

  it("keeps an unsatisfiable condition visually and functionally distinct from a compatibility-locked socket action and preserves tooltips", () => {
    const conflictReason = makeReason({
      kind: "provenConflict",
      code: "targetBlocksSelfTriggerMechanic",
      target: {
        skillId: "WolfShred",
        skillName: { en: "Shred", de: "Zerfetzen" },
        targetKind: "main",
      },
      mechanic: "Freeze",
      conditionScope: "selfTrigger",
    });

    // Case 1: Proven trigger conflict on compatible support -> socket button stays enabled
    const compatibleSupport = makeSupport({
      id: "IceBiteMock",
      name: "Ice Bite I",
      localizedName: { en: "Ice Bite I", de: "Eisbiss I" },
    });
    const compatibleVariant = makeVariant(compatibleSupport, {
      primaryRankingReason: conflictReason,
      rankingReasons: [conflictReason],
    });
    const { onSocketSupport } = mountCard(makeGroup([compatibleVariant]), "de");

    const reasonEl = host?.querySelector('[data-testid="support-ranking-reason"]');
    expect(reasonEl?.getAttribute("data-tone")).toBe("crimson");
    expect(
      host?.querySelector('[data-testid="support-ranking-reason-kind"]')?.textContent,
    ).toContain("Bedingung unerfüllbar");
    expect(
      host?.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
    ).toBe("Zerfetzen kann selbst nicht einfrieren.");

    const socketButton = Array.from(host?.querySelectorAll("button") ?? []).find(
      (btn) => btn.textContent?.includes("+ Sockeln"),
    );
    expect(socketButton).toBeTruthy();
    expect(socketButton?.disabled).toBe(false);
    act(() => {
      socketButton!.click();
    });
    expect(onSocketSupport).toHaveBeenCalledWith("IceBiteMock");

    // Existing glossary tooltips remain rendered and interactive (Mana & Core Effect triggers)
    const glossaryTrigger = host?.querySelector<HTMLButtonElement>(
      'button[aria-label^="Erklärung zu"]',
    );
    expect(glossaryTrigger).toBeTruthy();
    act(() => {
      glossaryTrigger!.click();
    });
    expect(document.body.querySelector('[role="tooltip"]')).toBeTruthy();

    // Case 2: Actual socket compatibility conflict -> footer notice + disabled action remain separate
    act(() => {
      root?.unmount();
    });
    root = null;
    host?.remove();
    host = null;

    const lockedVariant = makeVariant(compatibleSupport, {
      primaryRankingReason: conflictReason,
      rankingReasons: [conflictReason],
      compatibilityWithOtherSocketed: {
        compatible: false,
        reasons: ["duplicateGemFamily"],
        conflictingSupportIds: ["ConflictingGem"],
      },
    });
    const { container: lockedContainer } = mountCard(
      makeGroup([lockedVariant]),
      "de",
    );

    expect(
      lockedContainer.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Zerfetzen kann selbst nicht einfrieren.");
    expect(lockedContainer.textContent).toContain("Konflikt mit: Konflikt-Gem");
    const lockedSocketButton = Array.from(
      lockedContainer.querySelectorAll("button"),
    ).find((btn) => btn.textContent?.includes("+ Sockeln"));
    expect(lockedSocketButton?.disabled).toBe(true);
  });

  it("shows the cross-slot usage notice only for exact Lineage support matches, never for regular supports", () => {
    const regularSupport = makeSupport({
      id: "IceBiteOne",
      name: "Ice Bite I",
      localizedName: { en: "Ice Bite I", de: "Eisbiss I" },
      gemFamily: "Ice Bite",
      isLineage: false,
    });
    const lineageSupport = makeSupport({
      id: "BhatairsVengeanceSupport",
      name: "Bhatair's Vengeance",
      localizedName: { en: "Bhatair's Vengeance", de: "Bhatairs Rache" },
      gemFamily: "Ice Bite",
      isLineage: true,
    });

    // Regular support used in another slot -> notice stays hidden
    const regularVariant = makeVariant(regularSupport, {
      usedInOtherSlots: [
        {
          slotId: "slot-payoff",
          role: "payoff",
          skillId: "CrossSlash",
          supportId: "IceBiteOne",
          matchKind: "exact",
        },
      ],
    });
    const { container: regularContainer } = mountCard(
      makeGroup([regularVariant]),
      "de",
    );
    expect(
      regularContainer.querySelector('[data-testid="lineage-used-in-other-slots"]'),
    ).toBeNull();
    expect(regularContainer.textContent).not.toContain("Bereits genutzt in:");

    // Unmount before next mount
    act(() => {
      root?.unmount();
    });
    root = null;
    host?.remove();
    host = null;

    // Lineage support with both a gemFamily match (regular gem in slot A) and an exact match (same lineage gem in slot B)
    // -> only the exact Lineage usage is displayed
    const lineageVariant = makeVariant(lineageSupport, {
      stageLabel: "Lineage",
      usedInOtherSlots: [
        {
          slotId: "slot-clear",
          role: "clear",
          skillId: "LunarAssault",
          supportId: "IceBiteOne",
          matchKind: "gemFamily",
        },
        {
          slotId: "slot-payoff",
          role: "payoff",
          skillId: "CrossSlash",
          supportId: "BhatairsVengeanceSupport",
          matchKind: "exact",
        },
      ],
    });
    const { container: lineageContainer } = mountCard(
      makeGroup([lineageVariant], { hasLineage: true, isLineageOnly: true }),
      "de",
    );
    const notice = lineageContainer.querySelector(
      '[data-testid="lineage-used-in-other-slots"]',
    );
    expect(notice).not.toBeNull();
    expect(notice?.textContent).toContain("Bereits genutzt in:");
    expect(notice?.textContent).toContain("CrossSlash");
    expect(notice?.textContent).not.toContain("LunarAssault");
  });

  it("scopes ailment-blocking conflict and trade-off copy strictly to the supported skill in DE and EN (#184)", () => {
    const lunarTarget = {
      skillId: "LunarAssault",
      skillName: { en: "Lunar Assault", de: "Mondangriff" },
      targetKind: "main" as const,
    };
    const howlTarget = {
      skillId: "WolfArcticHowl",
      skillName: { en: "Arctic Howl", de: "Arktisches Geheul" },
      targetKind: "main" as const,
    };

    for (const locale of ["de", "en"] as const) {
      const lunarConflict = formatSupportRankingReason(
        makeReason({
          kind: "provenConflict",
          code: "supportBlocksTargetOrFocusAilment",
          target: lunarTarget,
          mechanic: "Freeze",
        }),
        locale,
      );
      expect(lunarConflict).toContain(locale === "de" ? "Mondangriff" : "Lunar Assault");
      expect(lunarConflict).not.toMatch(/Build-Profil|build profile/i);

      const howlPrimed = formatSupportRankingReason(
        makeReason({
          kind: "localTradeoff",
          code: "supportBlocksTargetPrimedFreezeTradeoff",
          target: howlTarget,
          mechanic: "Freeze",
        }),
        locale,
      );
      expect(howlPrimed).toContain(locale === "de" ? "Arktisches Geheul" : "Arctic Howl");
      expect(howlPrimed).toContain(locale === "de" ? "vorbereitete Gegner" : "Primed for Freeze");
      expect(howlPrimed).not.toMatch(/Build-Profil|build profile/i);
    }

    const efSupport = makeSupport({
      id: "ElementalFocusSupport",
      name: "Elemental Focus",
      localizedName: { en: "Elemental Focus", de: "Elementarfokus" },
      gemFamily: "Elemental Focus",
      drawbacks: [
        {
          kind: "cannotInflictAilment",
          statId: "cannot_inflict_elemental_ailments",
          label: "Cannot Inflict Elemental Ailments",
        },
      ],
    });
    const tradeoffVariant = makeVariant(efSupport, {
      primaryRankingReason: makeReason({
        kind: "localTradeoff",
        code: "supportBlocksTargetOwnAilmentTradeoff",
        target: lunarTarget,
        mechanic: "Freeze",
      }),
    });
    const { container } = mountCard(makeGroup([tradeoffVariant]), "de");
    expect(
      container.querySelector('[data-testid="support-ranking-reason-kind"]')?.textContent,
    ).toContain("Lokaler Trade-off");
    expect(
      container.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
    ).toBe("Mit dieser Unterstützung kann Mondangriff nicht mehr selbst einfrieren.");
  });

  it("renders Herald of Ice explosion attribution for Cold Attunement, Elemental Armament I/II stage preview, Elemental Focus, and Essence Drain hit-vs-DoT in DE and EN (#185)", () => {
    const heraldOfIce: SkillDefinition = {
      id: "HeraldOfIce",
      name: "Herald of Ice",
      localizedName: { en: "Herald of Ice", de: "Herold des Eises" },
      gemId: "Metadata/Items/Gems/SkillGemHeraldOfIce",
      grantedEffectId: "HeraldOfIcePlayer",
      gemType: "Skill",
      tier: 1,
      reqStr: 0,
      reqDex: 0,
      reqInt: 0,
      weaponRequirements: [],
      tags: ["attack", "buff", "cold", "herald", "persistent"],
      tagString: "Attack, Buff, Cold, Herald, Persistent",
      skillTypes: ["Attack", "Buff", "Cold", "Herald", "Hit", "Persistent"],
      description: "",
      constantStats: [],
      stats: [],
      produces: [],
      consumes: [],
      isCurated: false,
    };
    const essenceDrain: SkillDefinition = {
      ...heraldOfIce,
      id: "EssenceDrain",
      name: "Essence Drain",
      localizedName: { en: "Essence Drain", de: "Essenzentzug" },
      skillTypes: ["Chaos", "DamageOverTime", "Hit", "Projectile", "Spell"],
    };

    const heraldReason = makeReason({
      kind: "directBenefit",
      code: "directPrimaryDamageMatch",
      target: {
        skillId: "HeraldOfIce",
        skillName: heraldOfIce.localizedName,
        targetKind: "main",
      },
    });

    const coldAttunementSupport = makeSupport({
      id: "AddedColdDamageSupport",
      name: "Cold Attunement",
      localizedName: { en: "Cold Attunement", de: "Kälte-Einstimmung" },
      gemFamily: "Cold Attunement",
      effects: [
        {
          kind: "addedDamage",
          value: 25,
          statId: "non_skill_base_all_damage_%_to_gain_as_cold",
          label: "+25% Gain as Cold Damage",
        },
      ],
      drawbacks: [
        {
          kind: "lessDamage",
          value: -50,
          statId: "support_fire_and_lightning_damage_+%_final",
          label: "-50% less Fire & Lightning Damage",
        },
      ],
    });

    const arm1Support = makeSupport({
      id: "ElementalArmamentSupport",
      name: "Elemental Armament I",
      localizedName: { en: "Elemental Armament I", de: "Elementare Bewaffnung I" },
      gemFamily: "Elemental Armament",
      effects: [
        {
          kind: "moreDamage",
          value: 20,
          statId: "support_attack_skills_elemental_damage_+%_final",
          label: "+20% more Damage",
        },
      ],
    });
    const arm2Support = makeSupport({
      id: "ElementalArmamentSupportTwo",
      name: "Elemental Armament II",
      localizedName: { en: "Elemental Armament II", de: "Elementare Bewaffnung II" },
      gemFamily: "Elemental Armament",
      tier: 2,
      effects: [
        {
          kind: "moreDamage",
          value: 25,
          statId: "support_attack_skills_elemental_damage_+%_final",
          label: "+25% more Damage",
        },
      ],
    });

    const efSupport = makeSupport({
      id: "ElementalFocusSupport",
      name: "Elemental Focus",
      localizedName: { en: "Elemental Focus", de: "Elementarfokus" },
      gemFamily: "Elemental Focus",
      effects: [
        {
          kind: "moreDamage",
          value: 25,
          statId: "support_gem_elemental_damage_+%_final",
          label: "+25% more Damage",
        },
      ],
      drawbacks: [
        {
          kind: "cannotInflictAilment",
          statId: "cannot_inflict_elemental_ailments",
          label: "Cannot Inflict Elemental Ailments",
        },
      ],
    });

    const unmountCard = () => {
      act(() => {
        root?.unmount();
      });
      root = null;
      host?.remove();
      host = null;
    };

    for (const locale of ["de", "en"] as const) {
      // 1. Cold Attunement
      const coldVariant = makeVariant(coldAttunementSupport, {
        primaryRankingReason: heraldReason,
        effectCondition: {
          kind: "heraldConvertedAttackPart",
          target: heraldOfIce,
          value: 25,
          partKind: "explosion",
          convertedTo: "Cold",
          conversionPercent: 100,
          bonus: {
            kind: "gainAsElement",
            gainElement: "Cold",
            lessElements: ["Fire", "Lightning"],
            lessPercent: 50,
          },
        },
      });
      const { container: coldEl } = mountCard(makeGroup([coldVariant]), locale);
      const coldText =
        coldEl.querySelector('[data-testid="support-effect-condition"]')?.textContent ?? "";
      expect(coldEl.querySelector('[data-testid="support-ranking-reason"]')).not.toBeNull();
      if (locale === "de") {
        expect(coldText).toContain("Explosion von Herold des Eises");
        expect(coldText).toContain("Angriffsschaden");
        expect(coldText).toContain("100 %");
        expect(coldText).toContain("25 % des Schadens als zusätzlichen Kälteschaden");
        expect(coldText).toContain("50 % weniger Feuer- und Blitzschaden");
        expect(coldText).toContain("kein pauschaler Multiplikator");
      } else {
        expect(coldText).toContain("Herald of Ice's explosion");
        expect(coldText).toContain("Attack damage");
        expect(coldText).toContain("100%");
        expect(coldText).toContain("25% of damage as extra Cold damage");
        expect(coldText).toContain("50% less Fire and Lightning damage");
        expect(coldText).toContain("not a flat total-damage multiplier");
      }

      unmountCard();

      // 2. Elemental Armament I (socketed) -> switch preview to II (20% -> 25%)
      const armV1 = makeVariant(arm1Support, {
        stageLabel: "I",
        isSocketed: true,
        primaryRankingReason: heraldReason,
        effectCondition: {
          kind: "heraldConvertedAttackPart",
          target: heraldOfIce,
          value: 20,
          partKind: "explosion",
          convertedTo: "Cold",
          conversionPercent: 100,
          bonus: { kind: "moreElemental", attackOnly: true },
        },
      });
      const armV2 = makeVariant(arm2Support, {
        stageLabel: "II",
        isSocketed: false,
        primaryRankingReason: heraldReason,
        effectCondition: {
          kind: "heraldConvertedAttackPart",
          target: heraldOfIce,
          value: 25,
          partKind: "explosion",
          convertedTo: "Cold",
          conversionPercent: 100,
          bonus: { kind: "moreElemental", attackOnly: true },
        },
      });
      const { container: armEl } = mountCard(
        makeGroup([armV1, armV2], {
          socketedSupportId: arm1Support.id,
          defaultSelectedSupportId: arm1Support.id,
        }),
        locale,
      );
      expect(
        armEl.querySelector('[data-testid="support-effect-condition"]')?.textContent,
      ).toContain(locale === "de" ? "20 % mehr Elementarschaden" : "20% more Elemental damage");

      const stageButtons = [...armEl.querySelectorAll("button")];
      const stage2Btn = stageButtons.find((btn) => btn.textContent?.trim() === "II");
      expect(stage2Btn).toBeDefined();
      act(() => {
        stage2Btn!.click();
      });
      expect(
        armEl.querySelector('[data-testid="support-card-socketed-stage-badge"]')?.textContent,
      ).toContain("I");
      expect(
        armEl.querySelector('[data-testid="support-card-preview-stage-badge"]'),
      ).not.toBeNull();
      expect(
        armEl.querySelector('[data-testid="support-effect-condition"]')?.textContent,
      ).toContain(locale === "de" ? "25 % mehr Elementarschaden" : "25% more Elemental damage");

      unmountCard();

      // 3. Elemental Focus keeps #184 tradeoff badge + shows 25% more Elemental on Explosion
      const efVariant = makeVariant(efSupport, {
        primaryRankingReason: heraldReason,
        effectCondition: {
          kind: "heraldConvertedAttackPart",
          target: heraldOfIce,
          value: 25,
          partKind: "explosion",
          convertedTo: "Cold",
          conversionPercent: 100,
          bonus: { kind: "moreElemental", attackOnly: false },
        },
      });
      const { container: efEl } = mountCard(makeGroup([efVariant]), locale);
      expect(
        efEl.querySelector('[data-testid="support-effect-condition"]')?.textContent,
      ).toContain(locale === "de" ? "25 % mehr Elementarschaden" : "25% more Elemental damage");
      expect(efEl.textContent).toContain(
        locale === "de"
          ? "Kann keine elementaren Beeinträchtigungen verursachen"
          : "Cannot Inflict Elemental Ailments",
      );

      unmountCard();

      // 4. Essence Drain hit-only vs Damage over Time
      const edColdVariant = makeVariant(coldAttunementSupport, {
        effectCondition: {
          kind: "hitOnlyPartOverDoT",
          target: essenceDrain,
          value: 25,
          bonus: {
            kind: "gainAsElement",
            gainElement: "Cold",
            lessElements: ["Fire", "Lightning"],
            lessPercent: 50,
          },
        },
      });
      const { container: edEl } = mountCard(makeGroup([edColdVariant]), locale);
      const edText =
        edEl.querySelector('[data-testid="support-effect-condition"]')?.textContent ?? "";
      if (locale === "de") {
        expect(edText).toContain("direkten Treffer von Essenzentzug");
        expect(edText).toContain("nicht für den Schaden über Zeit");
      } else {
        expect(edText).toContain("Essence Drain's direct hit");
        expect(edText).toContain("not to its Damage over Time");
      }

      unmountCard();
    }
  });

  it("falls back to localized game description (with EN fallback) for Execute II/III, suppresses generic condition notices and unjustified stage recommendations, and preserves costs/conflicts/socketing (#189)", () => {
    const executeII = makeSupport({
      id: "ExecuteSupportTwo",
      name: "Execute II",
      localizedName: { en: "Execute II", de: "Hinrichten II" },
      gemFamily: "Execute",
      tier: 4,
      manaMultiplier: 10,
      description:
        "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life.",
      localizedDescription: {
        en: "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life.",
        de: "Unterstützt Fertigkeiten, die treffen, wodurch sie mehr Schaden bei Zielen mit niedrigem Leben verursachen.",
      },
      effects: [
        {
          kind: "moreDamage",
          value: 50,
          statId: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          label: "+50% more Damage",
        },
      ],
      drawbacks: [
        { kind: "manaMultiplier", value: 10, label: "+10% Mana Cost" },
      ],
      constantStats: [
        {
          id: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          value: 50,
        },
      ],
    });
    const executeIII = makeSupport({
      id: "ExecuteSupportThree",
      name: "Execute III",
      localizedName: { en: "Execute III", de: "Hinrichten III" },
      gemFamily: "Execute",
      tier: 5,
      manaMultiplier: 10,
      description:
        "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life, as well as dealing more damage while you are on Low Life.",
      localizedDescription: {
        en: "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life, as well as dealing more damage while you are on Low Life.",
        de: "Unterstützt Fertigkeiten, die treffen, wodurch sie mehr Schaden bei Zielen mit niedrigem Leben verursachen sowie mehr Schaden verursachen, während Ihr bei niedrigem Leben seid.",
      },
      effects: [
        {
          kind: "moreDamage",
          value: 30,
          statId: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          label: "+30% more Damage",
        },
        {
          kind: "moreDamage",
          value: 30,
          statId: "support_executioner_damage_+%_final_while_on_low_life",
          label: "+30% more Damage",
        },
      ],
      drawbacks: [
        { kind: "manaMultiplier", value: 10, label: "+10% Mana Cost" },
      ],
      constantStats: [
        {
          id: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          value: 30,
        },
        {
          id: "support_executioner_damage_+%_final_while_on_low_life",
          value: 30,
        },
      ],
    });
    const genericReason = makeReason({
      kind: "openCondition",
      code: "unknownRuntimeCondition",
      target: {
        skillId: "WolfCrossSlash",
        skillName: { en: "Cross Slash", de: "Kreuzschlitzer" },
        targetKind: "main",
      },
      conditionScope: "runtimeState",
    });

    const vII = makeVariant(executeII, {
      stageLabel: "II",
      recommendationScore: 38,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
    });
    const vIII = makeVariant(executeIII, {
      stageLabel: "III",
      recommendationScore: 44,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
    });

    const { container, onSocketSupport } = mountCard(
      makeGroup([vII, vIII], {
        defaultSelectedSupportId: executeII.id,
        recommendationScore: 44,
        rankingSupportId: executeIII.id,
        rankingReasons: [genericReason],
        primaryRankingReason: genericReason,
      }),
      "de",
    );

    // Stage II: description fallback, no generic "Wirkt unter Bedingung", no unjustified Stage III attribution, no bare +50%
    expect(
      container
        .querySelector('[data-testid="support-effects-section"]')
        ?.getAttribute("data-effect-display-mode"),
    ).toBe("descriptionFallback");
    expect(container.querySelector('[data-testid="support-core-effects"]')).toBeNull();
    expect(container.querySelector('[data-testid="support-ranking-reason"]')).toBeNull();
    expect(container.querySelector('[data-testid="support-ranking-stage-note"]')).toBeNull();
    expect(container.textContent).not.toContain("Wirkt unter Bedingung");
    expect(container.textContent).not.toContain("+50% more Damage");
    expect(
      container.querySelector('[data-testid="support-game-description"]')?.textContent,
    ).toContain("niedrigem Leben");
    // Binding mana cost & socket button remain visible
    expect(container.textContent).toContain("110% Mana (+10%)");

    // Switch to Stage III -> no duplicate +30% more Damage, localized DE description shown, socketing works
    const stageIIIButton = container.querySelector<HTMLButtonElement>(
      'button[data-option-value="ExecuteSupportThree"]',
    );
    expect(stageIIIButton).toBeTruthy();
    act(() => {
      stageIIIButton!.click();
    });
    expect(container.querySelector('[data-testid="support-core-effects"]')).toBeNull();
    expect(container.querySelector('[data-testid="support-ranking-reason"]')).toBeNull();
    expect(container.textContent).not.toContain("+30% more Damage");
    expect(
      container.querySelector('[data-testid="support-game-description"]')?.textContent,
    ).toContain("während Ihr bei niedrigem Leben seid");

    const socketBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.includes("+ Sockeln"),
    );
    expect(socketBtn).toBeTruthy();
    act(() => {
      socketBtn!.click();
    });
    expect(onSocketSupport).toHaveBeenCalledWith("ExecuteSupportThree");

    // EN fallback when DE description is missing
    act(() => {
      root?.unmount();
    });
    root = null;
    host?.remove();
    host = null;

    const missingDeSupport = makeSupport({
      ...executeIII,
      localizedDescription: { en: executeIII.description },
    });
    const missingDeVariant = makeVariant(missingDeSupport, {
      stageLabel: "III",
      recommendationScore: 44,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
    });
    const { container: fallbackEl } = mountCard(
      makeGroup([missingDeVariant]),
      "de",
    );
    expect(
      fallbackEl.querySelector('[data-testid="support-game-description"]')?.textContent,
    ).toBe(executeIII.description);
    expect(fallbackEl.querySelector('[data-testid="support-core-effects"]')).toBeNull();
  });

  it("renders inline keyword triggers in support descriptions and curated notes, opens popover on focus, and falls back without matches (#195)", () => {
    const executeSupport = makeSupport({
      id: "ExecuteSupportThree",
      name: "Execute III",
      localizedName: { en: "Execute III", de: "Hinrichten III" },
      gemFamily: "Execute",
      tier: 3,
      description:
        "Supports any Skill that Hits, dealing more damage against targets on Low Life and while you are on Low Life.",
      localizedDescription: {
        en: "Supports any Skill that Hits, dealing more damage against targets on Low Life and while you are on Low Life.",
        de: "Unterstützt Fertigkeiten, die mehr Schaden bei Zielen mit niedrigem Leben und während Ihr bei niedrigem Leben seid verursachen.",
      },
      feelSummary: {
        en: "Strong finisher when targets are on Low Life.",
        de: "Starker Finisher bei Zielen mit niedrigem Leben.",
      },
      effects: [],
    });

    const { container } = mountCard(makeGroup([makeVariant(executeSupport)]), "de");
    const descEl = container.querySelector('[data-testid="support-game-description"]');
    expect(descEl?.textContent).toContain("niedrigem Leben");

    const lowLifeTriggers = descEl?.querySelectorAll<HTMLButtonElement>(
      'button[data-testid="inline-keyword-trigger-LowLife"]',
    );
    expect(lowLifeTriggers?.length).toBe(2);

    // Focus the inline trigger -> opens the official DE LowLife popover with 35% threshold
    act(() => {
      lowLifeTriggers![0]!.focus();
    });
    const tooltip = document.body.querySelector(
      '[data-testid="ingame-keyword-tooltip-LowLife"]',
    );
    expect(tooltip).toBeTruthy();
    expect(tooltip?.textContent).toContain("Niedriges Leben");
    expect(tooltip?.textContent).toContain("35%");

    // Curated feelSummary also renders inline keyword triggers
    const allLowLifeTriggers = container.querySelectorAll(
      'button[data-testid="inline-keyword-trigger-LowLife"]',
    );
    expect(allLowLifeTriggers.length).toBe(3);

    // Fallback when no keywords match: plain text, zero inline trigger buttons
    act(() => {
      root?.unmount();
    });
    root = null;
    host?.remove();
    host = null;

    const plainSupport = makeSupport({
      id: "PlainSupport",
      description: "Supports any Skill that Hits.",
      localizedDescription: {
        en: "Supports any Skill that Hits.",
        de: "Unterstützt beliebige Fertigkeiten, die treffen.",
      },
      effects: [],
    });
    const { container: plainContainer } = mountCard(
      makeGroup([makeVariant(plainSupport)]),
      "de",
    );
    const plainDesc = plainContainer.querySelector(
      '[data-testid="support-game-description"]',
    );
    expect(plainDesc?.textContent).toBe(
      "Unterstützt beliebige Fertigkeiten, die treffen.",
    );
    expect(plainDesc?.querySelector("button")).toBeNull();
  });

  it("shows separated Low-Life hit-damage conditions (35% threshold) for Execute I–III in DE & EN and keeps socketed II unchanged while previewing III (#190)", () => {
    const crossSlash: SkillDefinition = {
      id: "WolfCrossSlash",
      name: "Cross Slash",
      localizedName: { en: "Cross Slash", de: "Kreuzschlitzer" },
      gemId: "Metadata/Items/Gems/SkillGemWolfCrossSlash",
      grantedEffectId: "WolfCrossSlashPlayer",
      gemType: "Attack",
      tier: 1,
      reqStr: 0,
      reqDex: 0,
      reqInt: 0,
      weaponRequirements: [],
      tags: ["attack", "melee"],
      tagString: "Attack, Melee",
      skillTypes: ["Attack", "Melee", "Hit"],
      description: "",
      constantStats: [],
      stats: [],
      produces: [],
      consumes: [],
      isCurated: false,
      spiritReservation: 0,
    };
    const executeI = makeSupport({
      id: "ExecuteSupport",
      name: "Execute I",
      localizedName: { en: "Execute I", de: "Hinrichten I" },
      gemFamily: "Execute",
      tier: 1,
      manaMultiplier: 10,
      description:
        "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life.",
      localizedDescription: {
        en: "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life.",
        de: "Unterstützt Fertigkeiten, die treffen, wodurch sie mehr Schaden bei Zielen mit niedrigem Leben verursachen.",
      },
      effects: [
        {
          kind: "moreDamage",
          value: 40,
          statId: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          label: "+40% more Damage",
        },
      ],
      constantStats: [
        {
          id: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          value: 40,
        },
      ],
    });
    const executeII = makeSupport({
      id: "ExecuteSupportTwo",
      name: "Execute II",
      localizedName: { en: "Execute II", de: "Hinrichten II" },
      gemFamily: "Execute",
      tier: 4,
      manaMultiplier: 10,
      description:
        "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life.",
      localizedDescription: {
        en: "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life.",
        de: "Unterstützt Fertigkeiten, die treffen, wodurch sie mehr Schaden bei Zielen mit niedrigem Leben verursachen.",
      },
      effects: [
        {
          kind: "moreDamage",
          value: 50,
          statId: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          label: "+50% more Damage",
        },
      ],
      constantStats: [
        {
          id: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          value: 50,
        },
      ],
    });
    const executeIII = makeSupport({
      id: "ExecuteSupportThree",
      name: "Execute III",
      localizedName: { en: "Execute III", de: "Hinrichten III" },
      gemFamily: "Execute",
      tier: 5,
      manaMultiplier: 10,
      description:
        "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life, as well as dealing more damage while you are on Low Life.",
      localizedDescription: {
        en: "Supports any Skill that Hits, causing it to deal more damage against targets on Low Life, as well as dealing more damage while you are on Low Life.",
        de: "Unterstützt Fertigkeiten, die treffen, wodurch sie mehr Schaden bei Zielen mit niedrigem Leben verursachen sowie mehr Schaden verursachen, während Ihr bei niedrigem Leben seid.",
      },
      effects: [
        {
          kind: "moreDamage",
          value: 30,
          statId: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          label: "+30% more Damage",
        },
        {
          kind: "moreDamage",
          value: 30,
          statId: "support_executioner_damage_+%_final_while_on_low_life",
          label: "+30% more Damage",
        },
      ],
      constantStats: [
        {
          id: "support_executioner_damage_vs_enemies_on_low_life_+%_final",
          value: 30,
        },
        {
          id: "support_executioner_damage_+%_final_while_on_low_life",
          value: 30,
        },
      ],
    });
    const genericReason = makeReason({
      kind: "openCondition",
      code: "unknownRuntimeCondition",
      target: {
        skillId: crossSlash.id,
        skillName: crossSlash.localizedName,
        targetKind: "main",
      },
      conditionScope: "runtimeState",
    });

    const vI = makeVariant(executeI, {
      stageLabel: "I",
      recommendationScore: 38,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
      effectCondition: {
        kind: "lowLifeHitDamage",
        target: crossSlash,
        value: 40,
        thresholdPercent: 35,
        targetLowLifeMoreDamage: 40,
      },
    });
    const vII = makeVariant(executeII, {
      stageLabel: "II",
      isSocketed: true,
      recommendationScore: 38,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
      effectCondition: {
        kind: "lowLifeHitDamage",
        target: crossSlash,
        value: 50,
        thresholdPercent: 35,
        targetLowLifeMoreDamage: 50,
      },
    });
    const vIII = makeVariant(executeIII, {
      stageLabel: "III",
      recommendationScore: 38,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
      effectCondition: {
        kind: "lowLifeHitDamage",
        target: crossSlash,
        value: 30,
        thresholdPercent: 35,
        targetLowLifeMoreDamage: 30,
        selfLowLifeMoreDamage: 30,
      },
    });

    const group = makeGroup([vI, vII, vIII], {
      socketedSupportId: executeII.id,
      defaultSelectedSupportId: executeII.id,
      recommendationScore: 38,
      rankingSupportId: executeI.id,
      rankingReasons: [genericReason],
      primaryRankingReason: genericReason,
    });

    // 1. German (DE): Stage II socketed -> preview Stage III -> preview Stage I
    const deMount = mountCard(group, "de");
    expect(
      deMount.container.querySelector('[data-testid="support-effect-condition"]')
        ?.textContent,
    ).toContain("50 % mehr Trefferschaden gegen Ziele mit niedrigem Leben (35 % oder weniger");
    expect(
      deMount.container.querySelector('[data-testid="support-ranking-reason"]'),
    ).toBeNull();

    // Preview Stage III: socketed II stays unchanged (no onSocketSupport call)
    act(() => {
      deMount.container
        .querySelector<HTMLButtonElement>('button[data-option-value="ExecuteSupportThree"]')!
        .click();
    });
    expect(deMount.onSocketSupport).not.toHaveBeenCalled();
    expect(
      deMount.container.querySelector('[data-testid="support-core-effects"]'),
    ).toBeNull();
    expect(deMount.container.textContent).not.toContain("+30% more Damage");
    expect(deMount.container.textContent).not.toContain("60 %");
    expect(deMount.container.textContent).not.toContain("69 %");
    const deCondIII =
      deMount.container.querySelector('[data-testid="support-effect-condition"]')
        ?.textContent ?? "";
    expect(deCondIII).toContain("35 % oder weniger");
    expect(deCondIII).toContain("30 % mehr Trefferschaden gegen Ziele mit niedrigem Leben");
    expect(deCondIII).toContain("30 % mehr Trefferschaden bei eigenem niedrigem Leben");
    expect(deMount.container.textContent).toContain("Wechseln auf III");

    // Preview Stage I: shows 40%
    act(() => {
      deMount.container
        .querySelector<HTMLButtonElement>('button[data-option-value="ExecuteSupport"]')!
        .click();
    });
    expect(
      deMount.container.querySelector('[data-testid="support-effect-condition"]')
        ?.textContent,
    ).toContain("40 % mehr Trefferschaden gegen Ziele mit niedrigem Leben (35 % oder weniger");

    // 2. English (EN): Stage III preview
    act(() => {
      root?.unmount();
    });
    root = null;
    host?.remove();
    host = null;

    const enMount = mountCard(group, "en");
    act(() => {
      enMount.container
        .querySelector<HTMLButtonElement>('button[data-option-value="ExecuteSupportThree"]')!
        .click();
    });
    const enCondIII =
      enMount.container.querySelector('[data-testid="support-effect-condition"]')
        ?.textContent ?? "";
    expect(enCondIII).toContain("35% or less");
    expect(enCondIII).toContain("30% more hit damage against targets on Low Life");
    expect(enCondIII).toContain("30% more hit damage while you are on Low Life");
    expect(enMount.container.textContent).toContain("Switch to III");
    expect(enMount.container.textContent).not.toContain("+30% more Damage");
  });

  it("renders cooldown-aware Rage I–III and attack-speed explanations in DE and EN while preserving Rage cards (#191)", () => {
    const crossSlashTarget: SupportRankingReason["target"] = {
      skillId: "WolfCrossSlash",
      skillName: { en: "Cross Slash", de: "Kreuzschlitzer" },
      targetKind: "main",
    };
    const crossSlashSkill = {
      id: "WolfCrossSlash",
      name: "Cross Slash",
      localizedName: { en: "Cross Slash", de: "Kreuzschlitzer" },
    } as SkillDefinition;

    const rageCooldownReason = makeReason({
      kind: "openCondition",
      code: "cooldownLimitedRageGeneration",
      priority: 145,
      target: crossSlashTarget,
      mechanic: "Rage",
      conditionScope: "runtimeState",
    });
    const rageSpeedReason = makeReason({
      kind: "openCondition",
      code: "conditionalSpeedWhileNotAtMaxRage",
      priority: 110,
      target: crossSlashTarget,
      mechanic: "Rage",
      conditionScope: "runtimeState",
    });

    const rageI = makeSupport({
      id: "RageSupport",
      name: "Rage I",
      localizedName: { en: "Rage I", de: "Rausch I" },
      gemFamily: "Rage",
      tier: 1,
      intents: ["controlSynergy"],
      effects: [{ kind: "chargeGeneration", value: 3, statId: "gain_x_rage_on_melee_hit", label: "Generates Charges / Rage" }],
    });
    const rageIII = makeSupport({
      id: "RageSupportThree",
      name: "Rage III",
      localizedName: { en: "Rage III", de: "Rausch III" },
      gemFamily: "Rage",
      tier: 5,
      intents: ["controlSynergy", "damage"],
      effects: [
        { kind: "chargeGeneration", value: 5, statId: "gain_x_rage_on_melee_hit", label: "Generates Charges / Rage" },
        { kind: "increasedSpeed", value: 10, statId: "support_rage_attack_speed_+%_while_not_at_maximum_rage", label: "+10% increased Speed" },
      ],
    });

    const rageGroup = makeGroup([
      makeVariant(rageI, {
        stageLabel: "I",
        isSocketed: true,
        effectCondition: { kind: "rageGain", target: crossSlashSkill, value: 3 },
        rankingReasons: [rageCooldownReason],
        primaryRankingReason: rageCooldownReason,
      }),
      makeVariant(rageIII, {
        stageLabel: "III",
        isSocketed: false,
        effectCondition: { kind: "rageGain", target: crossSlashSkill, value: 5, attackSpeed: 10 },
        rankingReasons: [rageSpeedReason, rageCooldownReason],
        primaryRankingReason: rageSpeedReason,
      }),
    ], {
      gemFamily: "Rage",
      socketedSupportId: rageI.id,
      defaultSelectedSupportId: rageI.id,
      rankingSupportId: rageIII.id,
      rankingReasons: [rageSpeedReason, rageCooldownReason],
      primaryRankingReason: rageSpeedReason,
    });

    // German (DE): Stage I socketed shows Rage card + cooldown explanation; previewing III switches to III without mutating sockets
    const deMount = mountCard(rageGroup, "de");
    expect(
      deMount.container.querySelector('[data-testid="support-effect-condition"]')?.textContent,
    ).toContain("Kreuzschlitzer gewährt pro Nahkampftreffer bis zu 3 Rausch");
    expect(
      deMount.container.querySelector('[data-testid="support-ranking-reason"]')?.textContent,
    ).toContain("Kreuzschlitzer hat eine Abklingzeit");

    act(() => {
      deMount.container
        .querySelector<HTMLButtonElement>('button[data-option-value="RageSupportThree"]')!
        .click();
    });
    expect(deMount.onSocketSupport).not.toHaveBeenCalled();
    expect(
      deMount.container.querySelector('[data-testid="support-effect-condition"]')?.textContent,
    ).toContain("Angriffsgeschwindigkeit um 10 % erhöht");
    expect(
      deMount.container.querySelector('[data-testid="support-ranking-reason"]')?.textContent,
    ).toContain("solange der Rausch unter dem Maximum liegt");

    // English (EN): cooldownLimitedAttackSpeed & cooldownLimitedRageGeneration
    expect(
      formatSupportRankingReason(
        makeReason({
          kind: "localTradeoff",
          code: "cooldownLimitedAttackSpeed",
          target: crossSlashTarget,
          conditionScope: "runtimeState",
        }),
        "en",
      ),
    ).toBe("Speeds up Cross Slash's execution, but does not shorten its cooldown.");
    expect(
      formatSupportRankingReason(
        makeReason({
          kind: "localTradeoff",
          code: "cooldownLimitedAttackSpeed",
          target: crossSlashTarget,
          conditionScope: "runtimeState",
        }),
        "de",
      ),
    ).toBe("Beschleunigt die Ausführung von Kreuzschlitzer, verkürzt die Abklingzeit aber nicht.");
    expect(formatSupportRankingReason(rageCooldownReason, "en")).toBe(
      "Cross Slash has a cooldown. You hit less often and build up Rage more slowly than with freely repeatable attacks.",
    );
  });

  it("distinguishes trigger attack, shattered target, and explosion target on Herald of Ice × Biting Frost I/II in DE and EN (#192)", () => {
    const heraldOfIce: SkillDefinition = {
      id: "HeraldOfIce",
      name: "Herald of Ice",
      localizedName: { en: "Herald of Ice", de: "Herold des Eises" },
      gemId: "Metadata/Items/Gems/SkillGemHeraldOfIce",
      grantedEffectId: "HeraldOfIcePlayer",
      gemType: "Buff",
      tier: 4,
      reqStr: 0,
      reqDex: 50,
      reqInt: 50,
      weaponRequirements: ["Any Martial Weapon"],
      tags: ["area", "attack", "buff", "cold", "herald", "payoff", "persistent"],
      tagString: "Attack, Persistent, AoE, Cold, Herald, Payoff",
      skillTypes: ["Area", "Attack", "Buff", "Cold", "HasReservation", "Herald", "Hit", "Persistent"],
      description: "While active, Shattering an enemy with a non-Herald Attack Hit will cause an icy explosion.",
      castTime: 0,
      spiritReservation: 30,
      constantStats: [],
      stats: [],
      produces: [],
      consumes: ["Freeze"],
      isCurated: true,
    };

    const shred: SkillDefinition = {
      id: "Shred",
      name: "Shred",
      localizedName: { en: "Shred", de: "Zerfetzen" },
      gemId: "Metadata/Items/Gems/SkillGemShred",
      grantedEffectId: "ShredPlayer",
      gemType: "Attack",
      tier: 1,
      reqStr: 0,
      reqDex: 0,
      reqInt: 0,
      weaponRequirements: [],
      tags: ["attack", "melee", "cold"],
      tagString: "Attack, Melee, Cold",
      skillTypes: ["Attack", "Melee", "Hit", "Cold"],
      description: "Direct melee hit.",
      castTime: 0,
      constantStats: [],
      stats: [],
      produces: [],
      consumes: [],
      isCurated: false,
    };

    const bitingFrostI = makeSupport({
      id: "BitingFrostSupport",
      name: "Biting Frost I",
      localizedName: { en: "Biting Frost I", de: "Beißender Frost I" },
      gemFamily: "Biting Frost",
      tier: 3,
      description: "Supports any Skill that Hits, causing it to deal more damage to Frozen targets but consume their Freeze.",
      localizedDescription: {
        en: "Supports any Skill that Hits, causing it to deal more damage to Frozen targets but consume their Freeze.",
        de: "Unterstützt Fertigkeiten, die treffen, wodurch sie mehr Schaden bei eingefrorenen Zielen verursachen, aber deren Einfrieren verbrauchen.",
      },
      effects: [
        {
          kind: "moreDamage",
          value: 40,
          statId: "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final",
          label: "+40% more Damage",
        },
      ],
      drawbacks: [
        {
          kind: "consumesResource",
          statId: "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final",
          label: "Consumes Freeze on hit",
        },
        {
          kind: "cannotInflictAilment",
          statId: "never_freeze",
          label: "Never Freeze",
        },
      ],
    });

    const bitingFrostII = makeSupport({
      ...bitingFrostI,
      id: "BitingFrostSupportTwo",
      name: "Biting Frost II",
      localizedName: { en: "Biting Frost II", de: "Beißender Frost II" },
      tier: 5,
      effects: [
        {
          kind: "moreDamage",
          value: 55,
          statId: "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final",
          label: "+55% more Damage",
        },
      ],
    });

    const vI = makeVariant(bitingFrostI, {
      stageLabel: "I",
      isSocketed: true,
      effectCondition: {
        kind: "heraldExplosionConsumeFrozen",
        target: heraldOfIce,
        value: 40,
      },
    });
    const vII = makeVariant(bitingFrostII, {
      stageLabel: "II",
      effectCondition: {
        kind: "heraldExplosionConsumeFrozen",
        target: heraldOfIce,
        value: 55,
      },
    });
    const heraldGroup = makeGroup([vI, vII], {
      socketedSupportId: bitingFrostI.id,
      defaultSelectedSupportId: bitingFrostI.id,
    });

    // 1. German (DE): renders directly inside core effects, separates trigger/shatter/explosion, updates on stage switch
    const deMount = mountCard(heraldGroup, "de");
    const deCore = deMount.container.querySelector('[data-testid="support-core-effects"]');
    const deCondition = deCore?.querySelector('[data-testid="support-effect-condition"]')?.textContent ?? "";
    expect(deCondition).toContain("Gilt nur für die Explosion von Herold des Eises, nicht für den auslösenden Angriff");
    expect(deCondition).toContain("Das Zerschmettern eines Gegners allein reicht nicht");
    expect(deCondition).toContain("40 % mehr Schaden");
    expect(deCondition).toContain("überlebende Ziele verlieren dadurch ihre Einfrierung");
    expect(deCondition).toContain("bereits ohne diesen Support nicht einfrieren");

    act(() => {
      deMount.container
        .querySelector<HTMLButtonElement>('button[data-option-value="BitingFrostSupportTwo"]')!
        .click();
    });
    expect(deMount.onSocketSupport).not.toHaveBeenCalled();
    expect(
      deMount.container.querySelector('[data-testid="support-effect-condition"]')?.textContent,
    ).toContain("55 % mehr Schaden");

    // 2. English (EN)
    const enMount = mountCard(heraldGroup, "en");
    const enCondition =
      enMount.container.querySelector('[data-testid="support-effect-condition"]')?.textContent ?? "";
    expect(enCondition).toContain("Applies only to Herald of Ice's explosion, not the triggering attack");
    expect(enCondition).toContain("shattering one enemy alone is not enough");
    expect(enCondition).toContain("40% more damage");
    expect(enCondition).toContain("surviving targets lose their Freeze");
    expect(enCondition).toContain("already cannot freeze even without this support");

    // 3. Direct-hit counter-case: Shred keeps generic consumeFrozen copy
    const shredGroup = makeGroup([
      makeVariant(bitingFrostI, {
        stageLabel: "I",
        effectCondition: {
          kind: "consumeFrozen",
          target: shred,
          value: 40,
        },
      }),
    ]);
    const shredMount = mountCard(shredGroup, "de");
    const shredCondition =
      shredMount.container.querySelector('[data-testid="support-effect-condition"]')?.textContent ?? "";
    expect(shredCondition).toContain("Zerfetzen verursacht 40 % mehr Schaden");
    expect(shredCondition).not.toContain("Explosion");

    // 4. Unresolved fallback: omits effect-condition and falls back to localized game description
    const fallbackGroup = makeGroup([
      makeVariant(bitingFrostI, {
        stageLabel: "I",
        effectCondition: undefined,
        cardDisplay: {
          effectsMode: "descriptionFallback",
          effectFallbackReasons: ["unexplainedConditionalStat"],
          duplicateStatLabels: [],
          suppressedGenericReasons: [],
          preferredSpecificOverGeneric: false,
        },
      }),
    ]);
    const fallbackMount = mountCard(fallbackGroup, "de");
    expect(
      fallbackMount.container.querySelector('[data-testid="support-effect-condition"]'),
    ).toBeNull();
    expect(
      fallbackMount.container.querySelector('[data-testid="support-game-description"]')?.textContent,
    ).toContain("Unterstützt Fertigkeiten, die treffen");
  });
});
