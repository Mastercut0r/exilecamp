// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  updateBuildPlanMeta,
  type BuildPlan,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getUiMessages } from "../i18n/messages";
import { BuildProfileCard } from "./BuildProfileCard";

const catalog = createProfilePlausibilityCatalogIndex({ skills: [], supports: [] });
const noop = () => {};

let host: HTMLElement;
let root: Root;
let build: BuildPlan;
const onUpdateMeta = vi.fn((patch: Parameters<typeof updateBuildPlanMeta>[1]) => {
  build = updateBuildPlanMeta(build, patch);
  draw();
});

function draw() {
  root.render(
    <BuildProfileCard
      build={build}
      isSaved
      catalog={catalog}
      classes={[]}
      locale="en"
      messages={getUiMessages("en")}
      onGoToBoard={noop}
      onGoToAscendancies={noop}
      onUpdateMeta={onUpdateMeta}
      onUpdateProfile={noop}
      onDuplicateBuild={noop}
      onExportBuild={noop}
      onDeleteBuild={noop}
    />,
  );
}

const nameField = () => host.querySelector<HTMLInputElement>("#profile-build-name")!;

function type(text: string) {
  act(() => nameField().focus());
  act(() => {
    // The native setter lets React notice the change.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      nameField(),
      text,
    );
    nameField().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function press(key: string) {
  act(() => {
    nameField().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onUpdateMeta.mockClear();
  build = createEmptyBuildPlan({ id: "test", className: "Druid", name: "Old" });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(draw);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("renaming a build in the profile (#359)", () => {
  it("restores the name on Escape without saving", () => {
    type("New");
    press("Escape");
    expect(onUpdateMeta).not.toHaveBeenCalled();
    expect(nameField().value).toBe("Old");
    expect(document.activeElement).not.toBe(nameField());
  });

  it("saves on Enter", () => {
    type("New");
    press("Enter");
    expect(onUpdateMeta.mock.calls).toEqual([[{ name: "New" }]]);
    expect(nameField().value).toBe("New");
  });

  it("saves when the field loses the focus, also after an earlier Escape", () => {
    type("Dropped");
    press("Escape");
    type("New");
    act(() => nameField().blur());
    expect(onUpdateMeta.mock.calls).toEqual([[{ name: "New" }]]);
    expect(nameField().value).toBe("New");
  });
});
