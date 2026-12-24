import { describe, expect, it } from "vitest";
import {
  FOCUS_TAG_CATALOG,
  OFFENSIVE_PROFILE_TAG_GROUPS,
  PROFILE_FOCUS_FREE_ALLOWANCES,
  PROFILE_FOCUS_REASON_CODES,
  PROFILE_FOCUS_STATUSES,
  PROFILE_FOCUS_THRESHOLDS,
  PROFILE_SECTIONS,
  PROFILE_SECTION_META,
  PROFILE_TAG_GROUPS,
  PROFILE_TAG_GROUP_META,
  evaluateBuildProfileFocus,
  mechanicRole,
  getFocusTagsByCategory,
  getFocusTagsByProfileGroup,
  getFocusTagsByProfileSection,
  getProfileSectionMeta,
  getProfileTagGroupMeta,
  isDamagePriorityTag,
  isIdentityPriorityTag,
  resolveBuildProfilePriorities,
  sanitizeBuildProfilePriorities,
  type BuildProfilePriorities,
  type ProfileFocusStatus,
} from "./index.js";

const ALL_DEFENSE_TAGS = [
  "Armour",
  "Evasion",
  "EnergyShield",
  "Block",
  "Life",
  "Mana",
] as const;

describe("Profile sections & 38-tag catalog completeness", () => {
  it("maps every one of the 38 catalog IDs to exactly one profile section and group", () => {
    expect(FOCUS_TAG_CATALOG).toHaveLength(38);
    expect(PROFILE_SECTIONS).toEqual([
      "identity",
      "damage",
      "synergy",
      "defense",
    ]);
    expect(PROFILE_SECTION_META.map((meta) => meta.id)).toEqual(
      PROFILE_SECTIONS,
    );
    expect(PROFILE_TAG_GROUP_META.map((meta) => meta.id)).toEqual(
      PROFILE_TAG_GROUPS,
    );

    const seenSectionIds = new Map<string, number>();
    for (const section of PROFILE_SECTIONS) {
      const meta = getProfileSectionMeta(section);
      expect(meta.label.en).toBeTruthy();
      expect(meta.label.de).toBeTruthy();

      for (const tag of getFocusTagsByProfileSection(section)) {
        seenSectionIds.set(tag.id, (seenSectionIds.get(tag.id) ?? 0) + 1);
      }
    }

    expect(seenSectionIds.size).toBe(FOCUS_TAG_CATALOG.length);
    for (const tag of FOCUS_TAG_CATALOG) {
      expect(seenSectionIds.get(tag.id)).toBe(1);
    }

    const seenGroupIds = new Map<string, number>();
    for (const group of PROFILE_TAG_GROUPS) {
      const meta = getProfileTagGroupMeta(group);
      expect(meta.label.en).toBeTruthy();
      expect(meta.label.de).toBeTruthy();

      for (const tag of getFocusTagsByProfileGroup(group)) {
        expect(tag.profileSection).toBe(meta.section);
        seenGroupIds.set(tag.id, (seenGroupIds.get(tag.id) ?? 0) + 1);
      }
    }

    expect(seenGroupIds.size).toBe(FOCUS_TAG_CATALOG.length);
    for (const tag of FOCUS_TAG_CATALOG) {
      expect(seenGroupIds.get(tag.id)).toBe(1);
    }
  });

  it("assigns exact expected tags to identity, damage, synergy, and defense sections", () => {
    const identityIds = getFocusTagsByProfileSection("identity").map(
      (tag) => tag.id,
    );
    const damageIds = getFocusTagsByProfileSection("damage").map(
      (tag) => tag.id,
    );
    const synergyIds = getFocusTagsByProfileSection("synergy").map(
      (tag) => tag.id,
    );
    const defenseIds = getFocusTagsByProfileSection("defense").map(
      (tag) => tag.id,
    );

    expect(identityIds).toEqual([
      "Shapeshift",
      "Bear",
      "Wolf",
      "Wyvern",
      "Minion",
      "Totem",
      "Warcry",
      "Companion",
      "Melee",
      "Ranged",
      "Spell",
    ]);
    expect(damageIds).toEqual(["Physical", "Fire", "Cold", "Lightning", "Chaos"]);
    expect(synergyIds).toEqual([
      "Projectile",
      "Area",
      "Slam",
      "Strike",
      "Channelling",
      "DoT",
      "Crit",
      "Freeze",
      "Ignite",
      "Shock",
      "Bleed",
      "Poison",
      "Stun",
      "ArmourBreak",
      "Rage",
      "Charges",
    ]);
    expect(defenseIds).toEqual([...ALL_DEFENSE_TAGS]);

    // Existing category lookup stays aligned with the central catalog
    expect(getFocusTagsByCategory("defense").map((t) => t.id)).toEqual(
      defenseIds,
    );
    expect(damageIds).toHaveLength(
      PROFILE_FOCUS_THRESHOLDS.overloadedAllDamageTypesCount,
    );
  });

  it("exposes central priority group predicates and named heuristic constants", () => {
    expect(isIdentityPriorityTag("Wolf")).toBe(true);
    expect(isIdentityPriorityTag("Shapeshift")).toBe(true);
    expect(isIdentityPriorityTag("Ranged")).toBe(true);
    expect(isIdentityPriorityTag("Cold")).toBe(false);
    expect(isIdentityPriorityTag("Freeze")).toBe(false);
    expect(isIdentityPriorityTag("Armour")).toBe(false);
    expect(isIdentityPriorityTag("CustomTag")).toBe(false);

    expect(isDamagePriorityTag("Cold")).toBe(true);
    expect(isDamagePriorityTag("Physical")).toBe(true);
    expect(isDamagePriorityTag("Wolf")).toBe(false);
    expect(isDamagePriorityTag("Freeze")).toBe(false);
    expect(isDamagePriorityTag("CustomTag")).toBe(false);

    expect(PROFILE_FOCUS_FREE_ALLOWANCES).toEqual({
      archetype: 1,
      combatStyle: 1,
      damage: 1,
      mechanic: 1,
      playstyleTrait: 3,
    });
    expect(PROFILE_FOCUS_THRESHOLDS).toEqual({
      scatteredMinExcess: 2,
      overloadedMinExcess: 5,
      extremeMinExcess: 10,
      overloadedAllDamageTypesCount: 5,
    });
  });
});

describe("resolveBuildProfilePriorities & sanitizeBuildProfilePriorities", () => {
  it("derives concrete form before umbrella and then fixed catalog order without reordering focusTags", () => {
    const originalTags = ["Ranged", "Shapeshift", "Wolf", "Cold", "Fire"];
    const snapshot = [...originalTags];

    const resolved = resolveBuildProfilePriorities(originalTags);

    // Input array is never mutated or reordered
    expect(originalTags).toEqual(snapshot);

    expect(resolved.primaryIdentity).toEqual({
      value: "Wolf",
      explicit: undefined,
      derived: "Wolf",
      source: "derived",
      candidates: ["Shapeshift", "Wolf", "Ranged"],
    });
    expect(resolved.primaryDamage).toEqual({
      value: "Fire",
      explicit: undefined,
      derived: "Fire",
      source: "derived",
      candidates: ["Fire", "Cold"],
    });

    // Different click order yields identical derived priorities
    const permuted = resolveBuildProfilePriorities([
      "Cold",
      "Wolf",
      "Fire",
      "Ranged",
      "Shapeshift",
    ]);
    expect(permuted).toEqual(resolved);
  });

  it("handles multiple concrete forms, umbrella alone, and combat-style-only identities deterministically", () => {
    expect(
      resolveBuildProfilePriorities(["Shapeshift", "Wolf", "Bear"])
        .primaryIdentity.derived,
    ).toBe("Bear");

    expect(
      resolveBuildProfilePriorities(["Shapeshift", "Melee"]).primaryIdentity
        .derived,
    ).toBe("Shapeshift");

    expect(
      resolveBuildProfilePriorities(["Spell", "Ranged"]).primaryIdentity.derived,
    ).toBe("Ranged");

    expect(resolveBuildProfilePriorities([]).primaryIdentity).toEqual({
      value: undefined,
      explicit: undefined,
      derived: undefined,
      source: "none",
      candidates: [],
    });
  });

  it("distinguishes explicit selection from derived defaults and rejects invalid priorities", () => {
    const resolved = resolveBuildProfilePriorities(
      ["Wolf", "Shapeshift", "Ranged", "Cold", "Physical"],
      {
        primaryIdentity: "Ranged",
        primaryDamage: "Cold",
      },
    );

    expect(resolved.primaryIdentity).toEqual({
      value: "Ranged",
      explicit: "Ranged",
      derived: "Wolf",
      source: "explicit",
      candidates: ["Shapeshift", "Wolf", "Ranged"],
    });
    expect(resolved.primaryDamage).toEqual({
      value: "Cold",
      explicit: "Cold",
      derived: "Physical",
      source: "explicit",
      candidates: ["Physical", "Cold"],
    });

    // Wrong-group, unselected, or custom tags are cleaned away
    expect(
      sanitizeBuildProfilePriorities(["Wolf", "Cold", "Freeze", "CustomTag"], {
        primaryIdentity: "Cold",
        primaryDamage: "Freeze",
      }),
    ).toBeUndefined();

    expect(
      sanitizeBuildProfilePriorities(["Wolf", "Cold", "CustomTag"], {
        primaryIdentity: "CustomTag",
        primaryDamage: "Fire",
      }),
    ).toBeUndefined();

    expect(
      sanitizeBuildProfilePriorities(["Wolf", "Cold"], {
        primaryIdentity: "  Wolf  ",
        primaryDamage: "Bear",
      }),
    ).toEqual({
      primaryIdentity: "Wolf",
    });
  });
});

describe("evaluateBuildProfileFocus (table-driven heuristic & invariances)", () => {
  interface FocusCase {
    readonly name: string;
    readonly focusTags: readonly string[];
    readonly expectedStatus: ProfileFocusStatus;
    readonly expectedTotalExcess: number;
    readonly expectedReasonCodes: readonly string[];
    readonly expectedAffectedTags?: readonly string[];
  }

  const FOCUS_TABLE_CASES: readonly FocusCase[] = [
    {
      name: "empty tags -> open",
      focusTags: [],
      expectedStatus: "open",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["MISSING_IDENTITY", "MISSING_DAMAGE"],
      expectedAffectedTags: [],
    },
    {
      name: "defense tags only -> open",
      focusTags: [...ALL_DEFENSE_TAGS],
      expectedStatus: "open",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["MISSING_IDENTITY", "MISSING_DAMAGE"],
      expectedAffectedTags: [],
    },
    {
      name: "identity without damage -> open",
      focusTags: ["Wolf", "Shapeshift", "Melee"],
      expectedStatus: "open",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["MISSING_DAMAGE"],
      expectedAffectedTags: [],
    },
    {
      name: "damage without identity -> open",
      focusTags: ["Cold", "Freeze"],
      expectedStatus: "open",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["MISSING_IDENTITY"],
      expectedAffectedTags: [],
    },
    {
      name: "Wolf + Shapeshift + Melee + Cold + Freeze -> focused",
      focusTags: ["Wolf", "Shapeshift", "Melee", "Cold", "Freeze"],
      expectedStatus: "focused",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["FOCUSED_WITHIN_ALLOWANCES"],
      expectedAffectedTags: ["Wolf", "Cold", "Melee", "Freeze"],
    },
    {
      name: "Wolf + Shapeshift + Ranged + Fire + Shock -> also focused (independent of mechanical plausibility)",
      focusTags: ["Wolf", "Shapeshift", "Ranged", "Fire", "Shock"],
      expectedStatus: "focused",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["FOCUSED_WITHIN_ALLOWANCES"],
      expectedAffectedTags: ["Wolf", "Fire", "Ranged", "Shock"],
    },
    {
      name: "Bear + Shapeshift + Melee + Physical + Stun -> focused (general umbrella rule, no Wolf special-casing)",
      focusTags: ["Bear", "Shapeshift", "Melee", "Physical", "Stun"],
      expectedStatus: "focused",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["FOCUSED_WITHIN_ALLOWANCES"],
      expectedAffectedTags: ["Bear", "Physical", "Melee", "Stun"],
    },
    {
      name: "Combat style + damage + up to 3 complementary playstyle traits -> focused",
      focusTags: ["Melee", "Cold", "Area", "Strike", "Crit"],
      expectedStatus: "focused",
      expectedTotalExcess: 0,
      expectedReasonCodes: ["FOCUSED_WITHIN_ALLOWANCES"],
      expectedAffectedTags: ["Cold", "Melee", "Area", "Strike", "Crit"],
    },
    {
      name: "Cold Wolf + Physical -> balanced",
      focusTags: ["Wolf", "Shapeshift", "Melee", "Cold", "Freeze", "Physical"],
      expectedStatus: "balanced",
      expectedTotalExcess: 1,
      expectedReasonCodes: ["EXCESS_DAMAGE_TYPES"],
      expectedAffectedTags: ["Physical", "Cold"],
    },
    {
      name: "Shapeshift + Bear + Wolf + Melee + Cold -> balanced (umbrella subsumed, 2 concrete forms = 1 excess)",
      focusTags: ["Shapeshift", "Bear", "Wolf", "Melee", "Cold"],
      expectedStatus: "balanced",
      expectedTotalExcess: 1,
      expectedReasonCodes: ["EXCESS_ARCHETYPES"],
      expectedAffectedTags: ["Bear", "Wolf"],
    },
    {
      name: "4 complementary playstyle traits -> balanced (1 above allowance of 3)",
      focusTags: ["Melee", "Cold", "Area", "Strike", "Crit", "Slam"],
      expectedStatus: "balanced",
      expectedTotalExcess: 1,
      expectedReasonCodes: ["EXCESS_PLAYSTYLE_TRAITS"],
      expectedAffectedTags: ["Area", "Slam", "Strike", "Crit"],
    },
    {
      name: "Wolf + Cold + Fire + Lightning + Poison + Crit -> scattered",
      focusTags: ["Wolf", "Cold", "Fire", "Lightning", "Poison", "Crit"],
      expectedStatus: "scattered",
      expectedTotalExcess: 2,
      expectedReasonCodes: ["EXCESS_DAMAGE_TYPES"],
      expectedAffectedTags: ["Fire", "Cold", "Lightning"],
    },
    {
      name: "4 total excess goals -> scattered (upper bound before overloaded)",
      focusTags: [
        "Wolf",
        "Bear",
        "Melee",
        "Ranged",
        "Cold",
        "Fire",
        "Freeze",
        "Stun",
      ],
      expectedStatus: "scattered",
      expectedTotalExcess: 4,
      expectedReasonCodes: [
        "EXCESS_ARCHETYPES",
        "EXCESS_COMBAT_STYLES",
        "EXCESS_DAMAGE_TYPES",
        "EXCESS_MECHANICS",
      ],
    },
    {
      name: "5 total excess goals without all damage types -> overloaded",
      focusTags: [
        "Wolf",
        "Bear",
        "Wyvern",
        "Melee",
        "Ranged",
        "Cold",
        "Fire",
        "Freeze",
        "Stun",
      ],
      expectedStatus: "overloaded",
      expectedTotalExcess: 5,
      expectedReasonCodes: [
        "EXCESS_ARCHETYPES",
        "EXCESS_COMBAT_STYLES",
        "EXCESS_DAMAGE_TYPES",
        "EXCESS_MECHANICS",
      ],
    },
    {
      name: "all 5 damage types alone -> overloaded (even with totalExcess = 4)",
      focusTags: ["Physical", "Fire", "Cold", "Lightning", "Chaos"],
      expectedStatus: "overloaded",
      expectedTotalExcess: 4,
      expectedReasonCodes: [
        "EXCESS_DAMAGE_TYPES",
        "ALL_DAMAGE_TYPES_SELECTED",
        "MISSING_IDENTITY",
      ],
      expectedAffectedTags: ["Physical", "Fire", "Cold", "Lightning", "Chaos"],
    },
    {
      name: "all 38 catalog tags -> extreme",
      focusTags: FOCUS_TAG_CATALOG.map((tag) => tag.id),
      expectedStatus: "extreme",
      expectedTotalExcess: 21,
      expectedReasonCodes: [
        "EXCESS_ARCHETYPES",
        "EXCESS_COMBAT_STYLES",
        "EXCESS_DAMAGE_TYPES",
        "EXCESS_MECHANICS",
        "EXCESS_PLAYSTYLE_TRAITS",
        "ALL_DAMAGE_TYPES_SELECTED",
      ],
    },
  ];

  it.each(FOCUS_TABLE_CASES)(
    "$name",
    ({
      focusTags,
      expectedStatus,
      expectedTotalExcess,
      expectedReasonCodes,
      expectedAffectedTags,
    }) => {
      const result = evaluateBuildProfileFocus({ focusTags });

      expect(PROFILE_FOCUS_STATUSES).toContain(result.status);
      expect(result.status).toBe(expectedStatus);
      expect(result.totalExcess).toBe(expectedTotalExcess);
      expect(result.reasons.map((r) => r.code)).toEqual(expectedReasonCodes);
      for (const reason of result.reasons) {
        expect(PROFILE_FOCUS_REASON_CODES).toContain(reason.code);
      }
      if (expectedAffectedTags !== undefined) {
        expect(result.affectedTagIds).toEqual(expectedAffectedTags);
      }

      // Every offensive group is accounted for cleanly
      for (const group of OFFENSIVE_PROFILE_TAG_GROUPS) {
        expect(result.groups[group].allowance).toBe(
          group === "mechanic"
            ? Math.max(1, new Set(result.groups.mechanic.countedTagIds.map(mechanicRole)).size)
            : PROFILE_FOCUS_FREE_ALLOWANCES[group],
        );
      }

      // Adding ANY defense tags never changes the result
      const withSingleDefense = evaluateBuildProfileFocus({
        focusTags: [...focusTags, "Armour"],
      });
      const withAllDefense = evaluateBuildProfileFocus({
        focusTags: [...focusTags, ...ALL_DEFENSE_TAGS],
      });
      expect(withSingleDefense).toEqual(result);
      expect(withAllDefense).toEqual(result);

      // Adding unknown/custom tags never changes the result
      const withCustomTags = evaluateBuildProfileFocus({
        focusTags: [...focusTags, "CustomImportedTag", "LegacyTreeTag"],
      });
      expect(withCustomTags).toEqual(result);
    },
  );

  it("is strictly invariant to click order for identical tags and explicit priorities", () => {
    const explicitPriorities: BuildProfilePriorities = {
      primaryIdentity: "Ranged",
      primaryDamage: "Fire",
    };

    const orderA = evaluateBuildProfileFocus({
      focusTags: ["Wolf", "Shapeshift", "Ranged", "Fire", "Shock", "Armour"],
      profilePriorities: explicitPriorities,
    });
    const orderB = evaluateBuildProfileFocus({
      focusTags: ["Shock", "Armour", "Fire", "Ranged", "Wolf", "Shapeshift"],
      profilePriorities: explicitPriorities,
    });
    const orderC = evaluateBuildProfileFocus({
      focusTags: ["Ranged", "Fire", "Shock", "Shapeshift", "Wolf"],
      profilePriorities: explicitPriorities,
    });

    expect(orderA.status).toBe("focused");
    expect(orderA.priorities.primaryIdentity.value).toBe("Ranged");
    expect(orderA.priorities.primaryIdentity.source).toBe("explicit");
    expect(orderA.priorities.primaryIdentity.derived).toBe("Wolf");
    expect(orderA.groups.archetype.countedTagIds).toEqual(["Wolf"]);
    expect(orderA.groups.archetype.subsumedTagIds).toEqual(["Shapeshift"]);
    expect(orderB).toEqual(orderA);
    expect(orderC).toEqual(orderA);
  });

  it("counts Shapeshift as an archetype when selected without a concrete shapeshift form", () => {
    const soloShapeshift = evaluateBuildProfileFocus({
      focusTags: ["Shapeshift", "Melee", "Cold"],
    });
    expect(soloShapeshift.status).toBe("focused");
    expect(soloShapeshift.groups.archetype.countedTagIds).toEqual([
      "Shapeshift",
    ]);
    expect(soloShapeshift.groups.archetype.subsumedTagIds).toEqual([]);

    const shapeshiftAndMinion = evaluateBuildProfileFocus({
      focusTags: ["Shapeshift", "Minion", "Cold"],
    });
    expect(shapeshiftAndMinion.status).toBe("balanced");
    expect(shapeshiftAndMinion.groups.archetype.countedTagIds).toEqual([
      "Shapeshift",
      "Minion",
    ]);
    expect(shapeshiftAndMinion.groups.archetype.excess).toBe(1);
  });
});
