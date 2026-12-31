import {
  MAX_POB_XML_BYTES,
  PobImportError,
  decodePobCode,
  importPobBuild,
  parsePobXml,
  type PassiveTreeIndex,
  type PobImport,
  type PobImportErrorCode,
  type SkillDefinition,
  type SupportDefinition,
} from "@poe2-planner/domain";
import { generateBuildId } from "../storage/build-storage";
import { InflateError, inflateText, type InflateErrorCode } from "../storage/inflate";
import { loadPassiveTree } from "./passive-tree-loader";

export interface PobReadError {
  readonly code:
    | PobImportErrorCode
    | InflateErrorCode
    /** The tree data could not be loaded, e.g. offline. */
    | "treeData"
    | "unexpected";
  readonly value?: string;
}

export type PobReadResult =
  | { readonly ok: true; readonly result: PobImport }
  | { readonly ok: false; readonly error: PobReadError };

export interface ReadPobCodeOptions {
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly variantName: string;
}

/** Reads a PoB2 export code completely in the browser. Never throws. */
export async function readPobCode(
  text: string,
  { skills, supports, variantName }: ReadPobCodeOptions,
  loadTree: () => Promise<PassiveTreeIndex> = loadPassiveTree,
): Promise<PobReadResult> {
  try {
    const pob = parsePobXml(await inflateText(decodePobCode(text), MAX_POB_XML_BYTES));
    const tree = await loadTree().catch(() => null);
    if (!tree) return { ok: false, error: { code: "treeData" } };
    const result = importPobBuild(
      pob,
      { tree, skills, supports },
      {
        buildId: generateBuildId(),
        name: `${pob.ascendancyName ?? pob.className} (PoB2)`,
        variantName,
      },
    );
    return { ok: true, result };
  } catch (error) {
    if (error instanceof PobImportError || error instanceof InflateError) {
      const { code } = error;
      const value = error instanceof PobImportError ? error.value : undefined;
      return { ok: false, error: { code, value } };
    }
    console.error(error);
    return { ok: false, error: { code: "unexpected" } };
  }
}
