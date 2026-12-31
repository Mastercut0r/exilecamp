import { createEmptyBuildPlan, type BuildPlan } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { mergeStoredBuilds, reuseBuilds } from "./merge-builds";

const make = (id: string, name = id): BuildPlan =>
  createEmptyBuildPlan({ id, name, className: "Druid" });
const a = make("a");
const b = make("b");
const c = make("c");

describe("mergeStoredBuilds", () => {
  it("takes over the stored builds if this tab has no unsaved changes", () => {
    const base = [a, b];
    const stored = [make("a", "A2"), c];
    const merged = mergeStoredBuilds(base, { builds: base, activeBuildId: "a" }, stored);
    expect(merged.builds).toBe(stored);
    expect(merged.activeBuildId).toBe("a");
  });

  it("chooses an existing build only if the active one is gone", () => {
    const base = [a, b];
    const merge = (activeBuildId: string | null, stored: readonly BuildPlan[]) =>
      mergeStoredBuilds(base, { builds: base, activeBuildId }, stored)
        .activeBuildId;
    expect(merge("b", [a, b, c])).toBe("b");
    expect(merge("b", [a, c])).toBe("a");
    expect(merge("b", [])).toBeNull();
    expect(merge(null, [a, b, c])).toBeNull();
  });

  it("returns the same state if nothing changed", () => {
    const base = [a, b];
    const own = { builds: base, activeBuildId: "b" };
    const stored = reuseBuilds(base, structuredClone(base));
    expect(stored).toBe(base);
    expect(mergeStoredBuilds(base, own, stored)).toBe(own);
  });

  it("combines unsaved changes with the stored builds", () => {
    const kept = make("kept");
    const base = [a, b, c, kept];
    const ownA = make("a", "own");
    const created = make("created");
    // Here: a changed, b deleted, one created. There: c deleted, one created.
    const own = { builds: [ownA, c, kept, created], activeBuildId: "created" };
    const other = make("other");
    expect(mergeStoredBuilds(base, own, [a, b, kept, other])).toEqual({
      builds: [ownA, kept, other, created],
      activeBuildId: "created",
    });
  });

  it("keeps a build with unsaved changes that was deleted in the other tab", () => {
    const ownA = make("a", "own");
    const own = { builds: [ownA, b], activeBuildId: "a" };
    expect(mergeStoredBuilds([a, b], own, [b]).builds).toEqual([b, ownA]);
  });

  it("needs no saving if the unsaved changes are already stored", () => {
    const stored = [structuredClone(a), b];
    const own = { builds: [a, b], activeBuildId: "a" };
    expect(mergeStoredBuilds([], own, stored).builds).toBe(stored);
  });
});
