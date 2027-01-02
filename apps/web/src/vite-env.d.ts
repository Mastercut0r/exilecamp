/// <reference types="vite/client" />

declare module "virtual:poe2-profile-rules" {
  import type { ProfileRule } from "@poe2-planner/domain";

  export const POE2_PROFILE_RULES: readonly ProfileRule[];
}

declare module "virtual:poe2-classes" {
  import type { PassiveClassDefinition } from "@poe2-planner/domain";

  export const POE2_PASSIVES: readonly import("@poe2-planner/domain").ProfilePassive[];
  export const POE2_CLASSES: readonly PassiveClassDefinition[];
  /** Notables that can matter to supports, see `isSupportRelevantNotable`. */
  export const POE2_SUPPORT_NOTABLE_IDS: readonly number[];
}

/** Full passive tree. Import dynamically so it stays in its own chunk. */
declare module "virtual:poe2-tree" {
  import type { GeneratedTreeDataset } from "@poe2-planner/domain";

  export const POE2_TREE: GeneratedTreeDataset;
}

declare module "virtual:poe2-skills" {
  import type { DescribedSkill, SkillDefinition } from "@poe2-planner/domain";

  export const POE2_SKILLS: readonly SkillDefinition[];
  /** Granted skills that are missing in `POE2_SKILLS`. */
  export const POE2_DESCRIBED_SKILLS: readonly DescribedSkill[];
}

/** `GeneratedSkillsDataset.germanDescriptions`. Import dynamically, only the German app needs it. */
declare module "virtual:poe2-german-skill-texts" {
  export const POE2_GERMAN_SKILL_TEXTS: Readonly<Record<string, string>>;
}

declare module "virtual:poe2-skill-levels" {
  import type { GeneratedSkillLevelsDataset } from "@poe2-planner/domain";

  export const POE2_SKILL_LEVELS: GeneratedSkillLevelsDataset;
}

declare module "virtual:poe2-supports" {
  import type { SupportDefinition } from "@poe2-planner/domain";

  export const POE2_SUPPORTS: readonly SupportDefinition[];
}

declare module "virtual:poe2-scaling-glossary" {
  import type { ScalingGlossaryEntry } from "@poe2-planner/domain";

  export const POE2_SCALING_GLOSSARY: readonly ScalingGlossaryEntry[];
}

declare module "virtual:poe2-keywords" {
  import type { IngameKeywordEntry } from "@poe2-planner/domain";

  export const POE2_KEYWORDS: readonly IngameKeywordEntry[];
}
