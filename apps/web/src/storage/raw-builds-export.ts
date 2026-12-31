import { BUILDS_STORAGE_KEY } from "./build-storage";
import { downloadJson } from "./download-json";

export const RAW_BUILDS_FILENAME = "poe2-builds-backup.json";

export type RawBuildsExportResult = "started" | "empty" | "failed";

/** Downloads the stored text without parsing it, so it also works with data the app cannot read. */
export function exportRawBuilds(): RawBuildsExportResult {
  try {
    const raw = window.localStorage.getItem(BUILDS_STORAGE_KEY);
    if (!raw) return "empty";
    downloadJson(raw, RAW_BUILDS_FILENAME);
    return "started";
  } catch (error) {
    console.error(error);
    return "failed";
  }
}
