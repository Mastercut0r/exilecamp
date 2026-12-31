import {
  validateBuildPlan,
  type BuildPlan,
  type BuildPlanParseResult,
  type BuildPlanValidationIssue,
} from "@poe2-planner/domain";
import { migrateStoredBuilds } from "./stored-builds";

type Reason = Pick<BuildPlanValidationIssue, "path" | "message">;

export interface BuildVersion {
  readonly build: BuildPlan;
  readonly line: number;
}

export interface BackupProblem {
  /** Lines with the same problem, counted from 1. */
  readonly lines: readonly number[];
  /** The build that cannot be read. Null if this applies to the whole line. */
  readonly build: {
    readonly name: string | null;
    readonly position: number;
  } | null;
  readonly reasons: readonly Reason[];
  /** The line this build was taken from instead. */
  readonly importedFromLine: number | null;
}

export interface BuildsBackup {
  readonly lineCount: number;
  readonly builds: readonly BuildPlan[];
  readonly activeBuildId: string | null;
  /** Readable versions that differ from the more recent one in `builds`. */
  readonly olderVersions: readonly BuildVersion[];
  readonly problems: readonly BackupProblem[];
}

type StoredRecord = Record<string, unknown>;
type StateReading =
  | { readonly ok: true; readonly state: StoredRecord & { builds: unknown[] } }
  | { readonly ok: false; readonly reason: Reason };

const NOT_READABLE: Reason = {
  path: "$",
  message: {
    en: "The data is damaged and cannot be read.",
    de: "Die Daten sind beschädigt und nicht lesbar.",
  },
};
const UNKNOWN_VERSION: Reason = {
  path: "schemaVersion",
  message: {
    en: "This planner does not know this version of the data.",
    de: "Dieser Planer kennt diese Version der Daten nicht.",
  },
};
const NO_BUILD_LIST: Reason = {
  path: "builds",
  message: {
    en: "The list of builds is missing.",
    de: "Die Liste der Builds fehlt.",
  },
};

const isRecord = (value: unknown): value is StoredRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isStoredState = (value: unknown): value is StoredRecord =>
  isRecord(value) && "builds" in value;

function readState(parsed: unknown): StateReading {
  if (!isRecord(parsed)) return { ok: false, reason: NOT_READABLE };
  if (!isStoredState(parsed)) return { ok: false, reason: NO_BUILD_LIST };
  try {
    const state = migrateStoredBuilds(parsed);
    if (!state) return { ok: false, reason: UNKNOWN_VERSION };
    const { builds } = state;
    return Array.isArray(builds)
      ? { ok: true, state: { ...state, builds } }
      : { ok: false, reason: NO_BUILD_LIST };
  } catch {
    return { ok: false, reason: NOT_READABLE };
  }
}

function readBuild(
  entry: unknown,
): BuildPlanParseResult | { readonly ok: false; readonly issues: readonly Reason[] } {
  try {
    return validateBuildPlan(entry);
  } catch {
    return { ok: false, issues: [NOT_READABLE] };
  }
}

function describeEntry(entry: unknown) {
  const { id, meta } = isRecord(entry) ? entry : {};
  const name = isRecord(meta) ? meta.name : undefined;
  return {
    id: typeof id === "string" ? id.trim() : null,
    name: typeof name === "string" && name.trim() ? name.trim() : null,
  };
}

/** A state may be formatted over several lines. Otherwise each line is one state. */
function splitStates(text: string) {
  const whole = parseJson(text);
  if (whole !== undefined) return [{ line: 1, parsed: whole }];
  return text.split("\n").flatMap((lineText, index) =>
    lineText.trim() ? [{ line: index + 1, parsed: parseJson(lineText) }] : [],
  );
}

/**
 * Reads the raw data file of the planner: one stored state per line, oldest
 * first. Returns null if the text holds no stored state at all.
 *
 * A build that is in several states is taken once, from the most recent state
 * in which it can be read. Everything that is left out because of this or
 * because it is invalid is part of the result.
 */
export function readBuildsBackup(text: string): BuildsBackup | null {
  const states = splitStates(text);
  if (!states.some(({ parsed }) => isStoredState(parsed))) return null;

  const builds: BuildPlan[] = [];
  const olderVersions: BuildVersion[] = [];
  const problems = new Map<
    string,
    Omit<BackupProblem, "importedFromLine"> & { lines: number[]; id: string | null }
  >();
  const importedFrom = new Map<string, number>();
  const seenVersions = new Set<string>();
  let activeBuildId: string | null = null;

  function addProblem(
    line: number,
    id: string | null,
    build: BackupProblem["build"],
    reasons: readonly Reason[],
  ) {
    const key = JSON.stringify([id, build, reasons]);
    const known = problems.get(key);
    if (known) known.lines.unshift(line);
    else problems.set(key, { lines: [line], id, build, reasons });
  }

  for (const { line, parsed } of states.reverse()) {
    const reading = readState(parsed);
    if (!reading.ok) {
      addProblem(line, null, null, [reading.reason]);
      continue;
    }
    const { state } = reading;
    state.builds.forEach((entry, index) => {
      const result = readBuild(entry);
      if (!result.ok) {
        const { id, name } = describeEntry(entry);
        addProblem(line, id, { name, position: index + 1 }, result.issues);
        return;
      }
      const build = result.buildPlan;
      const version = JSON.stringify(build);
      if (seenVersions.has(version)) return;
      seenVersions.add(version);

      // Within one state no version is more recent, so all of them are taken.
      const importedLine = importedFrom.get(build.id) ?? line;
      if (importedLine !== line) {
        olderVersions.push({ build, line });
        return;
      }
      importedFrom.set(build.id, line);
      builds.push(build);
    });
    if (
      activeBuildId === null &&
      typeof state.activeBuildId === "string" &&
      importedFrom.has(state.activeBuildId)
    ) {
      activeBuildId = state.activeBuildId;
    }
  }

  return {
    lineCount: states.length,
    builds,
    activeBuildId: activeBuildId ?? builds[0]?.id ?? null,
    olderVersions,
    problems: [...problems.values()].map(({ id, ...problem }) => ({
      ...problem,
      importedFromLine: (id !== null && importedFrom.get(id)) || null,
    })),
  };
}

/** A backup without the builds that need no import. */
export interface NewBuildsBackup extends BuildsBackup {
  /** Left out, because the planner already has them with the same content. */
  readonly alreadyPresent: readonly BuildPlan[];
}

/**
 * Takes out every build of the backup that is among `existing` with the same
 * ID and the same content.
 */
export function leaveOutPresentBuilds(
  backup: BuildsBackup,
  existing: readonly BuildPlan[],
): NewBuildsBackup {
  // The validation gives both sides the same order of keys and omits the same
  // empty fields. The builds of the backup have already been through it.
  const existingVersions = new Set(
    existing.map((build) => {
      const result = validateBuildPlan(build);
      return JSON.stringify(result.ok ? result.buildPlan : build);
    }),
  );
  const isPresent = (build: BuildPlan) =>
    existingVersions.has(JSON.stringify(build));

  return {
    ...backup,
    builds: backup.builds.filter((build) => !isPresent(build)),
    olderVersions: backup.olderVersions.filter(({ build }) => !isPresent(build)),
    alreadyPresent: [
      ...backup.builds,
      ...backup.olderVersions.map(({ build }) => build),
    ].filter(isPresent),
  };
}
