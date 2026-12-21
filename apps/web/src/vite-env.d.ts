/// <reference types="vite/client" />

declare module "virtual:poe2-classes" {
  import type { PassiveClassDefinition } from "@poe2-planner/domain";

  export const POE2_CLASSES: readonly PassiveClassDefinition[];
}

declare module "virtual:poe2-skills" {
  import type { SkillDefinition } from "@poe2-planner/domain";

  export const POE2_SKILLS: readonly SkillDefinition[];
}

declare module "virtual:poe2-support-labels" {
  import type { LocalizedText } from "@poe2-planner/domain";

  export interface SupportLabelEntry {
    readonly id: string;
    readonly name: string;
    readonly localizedName: LocalizedText;
  }

  export const POE2_SUPPORT_LABELS: readonly SupportLabelEntry[];
}
