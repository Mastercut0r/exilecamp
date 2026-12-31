import { BUILDS_STORAGE_KEY } from "./build-storage";
import { readBackups } from "./builds-backup";
import { downloadJson } from "./download-json";

export const RAW_BUILDS_FILENAME = "poe2-builds-raw-data.json";

export type RawBuildsExportResult = "started" | "empty" | "failed";

/** One stored state per line. The planner writes its states without line breaks. */
export function downloadRawBuilds(rawTexts: readonly string[]): void {
  downloadJson(rawTexts.join("\n"), RAW_BUILDS_FILENAME);
}

/**
 * Downloads the backed up and the current state. Never validates the builds, so it also works when
 * they cause the error.
 */
export function exportRawBuilds(): RawBuildsExportResult {
  try {
    const storage = window.localStorage;
    const current = storage.getItem(BUILDS_STORAGE_KEY);
    const rawTexts = new Set(readBackups(storage));
    if (current) rawTexts.add(current);
    if (rawTexts.size === 0) return "empty";
    downloadRawBuilds([...rawTexts]);
    return "started";
  } catch (error) {
    console.error(error);
    return "failed";
  }
}
