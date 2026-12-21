export * from "./i18n.js";
export * from "./data-types.js";
export * from "./support-compatibility.js";

export const BUILD_PLAN_SCHEMA_VERSION = 1 as const;

export type SkillRole =
  | "clear"
  | "setup"
  | "payoff"
  | "utility"
  | "spirit";

export interface BuildPlanMeta {
  readonly name: string;
  readonly className: string;
  readonly ascendancyName?: string;
  readonly level?: number;
  readonly importedNodeIds: readonly number[];
}

export interface BuildPlan {
  readonly schemaVersion: typeof BUILD_PLAN_SCHEMA_VERSION;
  readonly id: string;
  readonly meta: BuildPlanMeta;
  readonly focusTags: readonly string[];
}

export function createEmptyBuildPlan(params: {
  id: string;
  name: string;
  className: string;
  ascendancyName?: string;
}): BuildPlan {
  return {
    schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
    id: params.id,
    meta: {
      name: params.name,
      className: params.className,
      ...(params.ascendancyName ? { ascendancyName: params.ascendancyName } : {}),
      importedNodeIds: [],
    },
    focusTags: [],
  };
}
