/// <reference types="vite/client" />

declare module "virtual:poe2-classes" {
  import type { PassiveClassDefinition } from "@poe2-planner/domain";

  export const POE2_CLASSES: readonly PassiveClassDefinition[];
}
