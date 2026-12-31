import type { StorageLike } from "./build-storage";

export const BUILDS_BACKUP_STORAGE_KEY = "poe2-planner:builds-backup:v1";

/**
 * Returns the backed up texts, oldest first. The backup is a JSON array of
 * strings, so each text stays exactly as it was stored.
 */
export function readBackups(storage: StorageLike): readonly string[] {
  const raw = storage.getItem(BUILDS_BACKUP_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((text): text is string => typeof text === "string")
    ) {
      return parsed;
    }
  } catch {
    // Handled below.
  }
  // Even a damaged backup may hold builds. Keep its text as it is.
  return [raw];
}

/** Deletes these texts from the backup and keeps all others. */
export function removeBackups(
  storage: StorageLike,
  rawTexts: readonly string[],
): void {
  const kept = readBackups(storage).filter((text) => !rawTexts.includes(text));
  if (kept.length > 0) {
    storage.setItem(BUILDS_BACKUP_STORAGE_KEY, JSON.stringify(kept));
  } else {
    storage.removeItem(BUILDS_BACKUP_STORAGE_KEY);
  }
}

/** Adds a text to the backup, never replacing an earlier one. */
export function addBackup(storage: StorageLike, raw: string): boolean {
  try {
    const backups = readBackups(storage);
    if (backups.includes(raw)) return true;
    storage.setItem(
      BUILDS_BACKUP_STORAGE_KEY,
      JSON.stringify([...backups, raw]),
    );
    return true;
  } catch {
    return false;
  }
}
