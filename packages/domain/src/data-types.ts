export const GENERATED_DATA_SCHEMA_VERSION = 1 as const;

export interface GeneratedDatasetMeta {
  readonly schemaVersion: typeof GENERATED_DATA_SCHEMA_VERSION;
  readonly sourceRepo: string;
  readonly sourceRef: string;
  readonly treeVersion: string;
}

export interface StatValue {
  readonly id: string;
  readonly value: number;
}

export interface SkillDefinition {
  readonly id: string;
  readonly name: string;
  readonly gemId: string;
  readonly grantedEffectId: string;
  readonly gemType: string;
  readonly tier: number;
  readonly reqStr: number;
  readonly reqDex: number;
  readonly reqInt: number;
  readonly weaponRequirements: readonly string[];
  readonly tags: readonly string[];
  readonly tagString: string;
  readonly skillTypes: readonly string[];
  readonly description: string;
  readonly castTime?: number;
  readonly baseManaCost?: number;
  readonly spiritReservation?: number;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
}

export interface SupportDefinition {
  readonly id: string;
  readonly name: string;
  readonly gemId: string;
  readonly grantedEffectId: string;
  readonly gemFamily: string;
  readonly tier: number;
  readonly isLineage: boolean;
  readonly reqStr: number;
  readonly reqDex: number;
  readonly reqInt: number;
  readonly tags: readonly string[];
  readonly tagString: string;
  readonly description: string;
  readonly manaMultiplier: number;
  /** Postfix/RPN expression of SkillType names + AND/OR/NOT (order is significant). */
  readonly requireSkillTypes: readonly string[];
  /** Postfix/RPN expression of SkillType names + AND/OR/NOT (order is significant). */
  readonly excludeSkillTypes: readonly string[];
  readonly addSkillTypes: readonly string[];
  readonly ignoreMinionTypes: boolean;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
}

export type PassiveNodeKind =
  | "small"
  | "notable"
  | "keystone"
  | "jewel"
  | "classStart"
  | "ascendancy"
  | "ascendancyStart";

export interface PassiveNode {
  readonly id: number;
  readonly name: string;
  readonly kind: PassiveNodeKind;
  readonly stats: readonly string[];
  /** Symmetrized, sorted adjacency list of connected passive node IDs. */
  readonly neighbors: readonly number[];
  readonly x: number;
  readonly y: number;
  readonly ascendancyName?: string;
  readonly classesStart?: readonly string[];
  readonly anointOnly?: true;
  readonly recipe?: readonly string[];
}

export interface PassiveClassDefinition {
  readonly name: string;
  readonly startNodeId: number;
  readonly ascendancies: readonly string[];
}

export interface PassiveTreeBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface GeneratedSkillsDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly skillTypes: readonly string[];
  readonly skills: readonly SkillDefinition[];
}

export interface GeneratedSupportsDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly supports: readonly SupportDefinition[];
}

export interface GeneratedTreeDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly classes: readonly PassiveClassDefinition[];
  readonly bounds: PassiveTreeBounds;
  readonly nodes: readonly PassiveNode[];
}
