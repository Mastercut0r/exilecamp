import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_WORKSPACE_TAB,
  formatWorkspaceTabHash,
  isShortcutTargetEditable,
  mapNumberKeyToWorkspaceTab,
  parseWorkspaceTabFromHash,
  resolveInitialWorkspaceTab,
  resolveSupportLabSlotId,
} from "./workspace-navigation";

describe("workspace-navigation helpers", () => {
  it("parses valid URL hashes case-insensitively and ignores unknown values", () => {
    expect(parseWorkspaceTabFromHash("#profile")).toBe("profile");
    expect(parseWorkspaceTabFromHash("#macro")).toBe("macro");
    expect(parseWorkspaceTabFromHash("#combos")).toBe("combos");
    expect(parseWorkspaceTabFromHash("#supports")).toBe("supports");
    expect(parseWorkspaceTabFromHash("#tree")).toBe("tree");
    expect(parseWorkspaceTabFromHash("#/TREE")).toBe("tree");
    expect(parseWorkspaceTabFromHash("#/COMBOS")).toBe("combos");
    expect(parseWorkspaceTabFromHash("")).toBeNull();
    expect(parseWorkspaceTabFromHash("#")).toBeNull();
    expect(parseWorkspaceTabFromHash("#unknown-tab")).toBeNull();
  });

  it("formats workspace tab hashes consistently", () => {
    expect(formatWorkspaceTabHash("profile")).toBe("#profile");
    expect(formatWorkspaceTabHash("macro")).toBe("#macro");
    expect(formatWorkspaceTabHash("combos")).toBe("#combos");
    expect(formatWorkspaceTabHash("supports")).toBe("#supports");
    expect(formatWorkspaceTabHash("tree")).toBe("#tree");
  });

  it("defaults existing builds to macro board unless a valid hash is present", () => {
    expect(resolveInitialWorkspaceTab("", true)).toBe(DEFAULT_WORKSPACE_TAB);
    expect(resolveInitialWorkspaceTab("#invalid", true)).toBe("macro");
    expect(resolveInitialWorkspaceTab("#profile", true)).toBe("profile");
    expect(resolveInitialWorkspaceTab("#combos", true)).toBe("combos");
    expect(resolveInitialWorkspaceTab("#supports", true)).toBe("supports");
    expect(resolveInitialWorkspaceTab("#tree", true)).toBe("tree");
    expect(resolveInitialWorkspaceTab("#tree", false)).toBe("macro");
  });

  it("maps number keys 1-5 to workspace tabs", () => {
    expect(mapNumberKeyToWorkspaceTab("1")).toBe("profile");
    expect(mapNumberKeyToWorkspaceTab("2")).toBe("macro");
    expect(mapNumberKeyToWorkspaceTab("3")).toBe("combos");
    expect(mapNumberKeyToWorkspaceTab("4")).toBe("supports");
    expect(mapNumberKeyToWorkspaceTab("5")).toBe("tree");
    expect(mapNumberKeyToWorkspaceTab("6")).toBeNull();
    expect(mapNumberKeyToWorkspaceTab("a")).toBeNull();
  });

  it("detects editable targets so typing never fires tab shortcuts", () => {
    const mockTarget = (props: {
      readonly tagName: string;
      readonly isContentEditable?: boolean;
    }): EventTarget => props as unknown as EventTarget;

    expect(isShortcutTargetEditable(mockTarget({ tagName: "INPUT" }))).toBe(
      true,
    );
    expect(isShortcutTargetEditable(mockTarget({ tagName: "textarea" }))).toBe(
      true,
    );
    expect(isShortcutTargetEditable(mockTarget({ tagName: "SELECT" }))).toBe(
      true,
    );
    expect(
      isShortcutTargetEditable(
        mockTarget({ tagName: "DIV", isContentEditable: true }),
      ),
    ).toBe(true);
    expect(isShortcutTargetEditable(mockTarget({ tagName: "BUTTON" }))).toBe(
      false,
    );
    expect(isShortcutTargetEditable(null)).toBe(false);
  });

  it("preserves remembered Support Lab slot and falls back to first valid skill slot", () => {
    const validSkills = new Set(["skill-a", "skill-b"]);
    const build = createEmptyBuildPlan({
      id: "build-nav-1",
      name: "Frost Wolf",
      className: "Druid",
      skillSlots: [
        { id: "slot-empty", role: "clear", variants: [] },
        { id: "slot-a", role: "setup", skillId: "skill-a", variants: [] },
        { id: "slot-b", role: "payoff", skillId: "skill-b", variants: [] },
      ],
    });

    // Remembers explicit valid slot
    expect(resolveSupportLabSlotId(build, "slot-b", validSkills)).toBe(
      "slot-b",
    );

    // Falls back to first valid slot when remembered slot is null or removed
    expect(resolveSupportLabSlotId(build, null, validSkills)).toBe("slot-a");
    expect(resolveSupportLabSlotId(build, "slot-deleted", validSkills)).toBe(
      "slot-a",
    );
    expect(resolveSupportLabSlotId(build, "slot-empty", validSkills)).toBe(
      "slot-a",
    );

    // Returns null when no valid skills are assigned
    const emptyBuild = createEmptyBuildPlan({
      id: "build-nav-empty",
      name: "Fresh",
      className: "Druid",
      skillSlots: [{ id: "slot-1", role: "clear", variants: [] }],
    });
    expect(resolveSupportLabSlotId(emptyBuild, null, validSkills)).toBeNull();
  });
});
