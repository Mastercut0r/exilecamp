import type { BuildPlan } from "@poe2-planner/domain";
import type { PersistedBuildsState } from "./build-storage";

type Builds = readonly BuildPlan[];

const byId = (builds: Builds) =>
  new Map(builds.map((build) => [build.id, build]));

/**
 * Keeps the objects of unchanged builds, so only builds that really changed
 * are calculated and rendered again.
 */
export function reuseBuilds(known: Builds, stored: Builds): Builds {
  const knownById = byId(known);
  const builds = stored.map((build) => {
    const same = knownById.get(build.id);
    return same && JSON.stringify(same) === JSON.stringify(build)
      ? same
      : build;
  });
  return builds.length === known.length &&
    builds.every((build, index) => build === known[index])
    ? known
    : builds;
}

/**
 * Takes over the builds another tab has stored. `base` holds the builds this
 * tab last had in common with the storage. What this tab has changed since
 * then is not saved yet and wins over the stored build. Without such changes
 * the result holds exactly the array `stored`.
 */
export function mergeStoredBuilds(
  base: Builds,
  own: PersistedBuildsState,
  stored: Builds,
): PersistedBuildsState {
  const builds =
    own.builds === base
      ? stored
      : reuseBuilds(stored, keepOwnChanges(base, own.builds, stored));
  if (builds === own.builds) return own;

  // No choice yet means the start screen, maybe with a half-filled form.
  const { activeBuildId } = own;
  const keepsActive =
    activeBuildId === null || builds.some(({ id }) => id === activeBuildId);
  return {
    builds,
    activeBuildId: keepsActive ? activeBuildId : (builds[0]?.id ?? null),
  };
}

function keepOwnChanges(base: Builds, own: Builds, stored: Builds): Builds {
  const baseById = byId(base);
  const ownById = byId(own);
  const storedById = byId(stored);
  const isUnchanged = (id: string) => ownById.get(id) === baseById.get(id);

  return [
    ...stored.flatMap((build) =>
      isUnchanged(build.id) ? [build] : (ownById.get(build.id) ?? []),
    ),
    ...own.filter(({ id }) => !storedById.has(id) && !isUnchanged(id)),
  ];
}
