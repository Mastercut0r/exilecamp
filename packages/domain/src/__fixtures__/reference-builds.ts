import {
  BUILD_PLAN_SCHEMA_VERSION,
  type BuildPlan,
} from "../build-plan-types.js";

/**
 * Shared reference build defined in #209 for all Passive Tree Planner
 * test suites (#204, #211, #205, ...):
 *
 * Druid / Shaman, start node 61525, no imported passive tree.
 */
export const REFERENCE_WOLF_BUILD: BuildPlan = {
  schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
  id: "fixture-reference-wolf-druid",
  meta: {
    name: "Reference Wolf Druid",
    className: "Druid",
    ascendancyName: "Shaman",
    importedNodeIds: [],
  },
  focusTags: [
    "Wolf",
    "Shapeshift",
    "Melee",
    "Physical",
    "Cold",
    "Freeze",
    "Life",
    "Armour",
  ],
  profilePriorities: {
    primaryIdentity: "Wolf",
    primaryDamage: "Physical",
  },
  skillSlots: [
    {
      id: "slot-lunar-assault",
      role: "setup",
      skillId: "LunarAssault",
      variants: [],
    },
    {
      id: "slot-arctic-howl",
      role: "setup",
      skillId: "WolfArcticHowl",
      variants: [],
    },
    {
      id: "slot-shred",
      role: "payoff",
      skillId: "WolfShred",
      variants: [],
    },
    {
      id: "slot-cross-slash",
      role: "payoff",
      skillId: "WolfCrossSlash",
      variants: [],
    },
    {
      id: "slot-pounce",
      role: "utility",
      skillId: "WolfPounce",
      variants: [],
    },
    {
      id: "slot-herald-of-ice",
      role: "clear",
      skillId: "HeraldOfIce",
      variants: [],
    },
  ],
};

/**
 * Secondary non-shapeshift reference build (Ranger / Bow / Lightning)
 * used to verify that passive-fit and survival rules generalize beyond Wolf/Shapeshift.
 */
export const REFERENCE_BOW_BUILD: BuildPlan = {
  schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
  id: "fixture-reference-bow-ranger",
  meta: {
    name: "Reference Lightning Bow Ranger",
    className: "Ranger",
    ascendancyName: "Deadeye",
    importedNodeIds: [],
  },
  focusTags: [
    "Bow",
    "Ranged",
    "Lightning",
    "Shock",
    "Evasion",
  ],
  profilePriorities: {
    primaryIdentity: "Bow",
    primaryDamage: "Lightning",
  },
  skillSlots: [
    {
      id: "slot-lightning-arrow",
      role: "clear",
      skillId: "LightningArrow",
      variants: [],
    },
    {
      id: "slot-lightning-rod",
      role: "payoff",
      skillId: "LightningRod",
      variants: [],
    },
    {
      id: "slot-voltaic-mark",
      role: "setup",
      skillId: "VoltaicMark",
      variants: [],
    },
    {
      id: "slot-barrage",
      role: "utility",
      skillId: "Barrage",
      variants: [],
    },
    {
      id: "slot-herald-of-thunder",
      role: "clear",
      skillId: "HeraldOfThunder",
      variants: [],
    },
  ],
};
