// @vitest-environment jsdom
import { createEmptyBuildPlan, type BuildPlan } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { BUILDS_STORAGE_KEY } from "./storage/build-storage";
import { BUILDS_BACKUP_STORAGE_KEY } from "./storage/builds-backup";

const host = document.createElement("div");
let root: Root;
/** Every text this tab has written to the builds entry. */
let written: string[];

const setItem = Storage.prototype.setItem;
const make = (id: string, name: string): BuildPlan =>
  createEmptyBuildPlan({ id, name, className: "Druid" });
const wolf = make("wolf", "Wolf");
const bear = make("bear", "Bear");
const envelope = (builds: readonly unknown[], activeBuildId = "wolf") =>
  JSON.stringify({ schemaVersion: 1, activeBuildId, builds });

function mount() {
  root = createRoot(host);
  act(() => root.render(<App />));
}

/** Changes the storage like another tab, by default with its event. */
function otherTab(raw: string | null, key: string | null = BUILDS_STORAGE_KEY) {
  if (raw === null) localStorage.removeItem(BUILDS_STORAGE_KEY);
  else setItem.call(localStorage, BUILDS_STORAGE_KEY, raw);
  act(() => void window.dispatchEvent(new StorageEvent("storage", { key })));
}

function storedNames(): string[] {
  const { builds } = JSON.parse(localStorage.getItem(BUILDS_STORAGE_KEY)!) as {
    builds: BuildPlan[];
  };
  return builds.map((build) => build.meta.name);
}

const selector = () =>
  host.querySelector<HTMLSelectElement>("#active-build-select");
const shownNames = () =>
  [...(selector()?.options ?? [])].map((el) => el.text.split(" (")[0]);
const saveBadge = () =>
  host.querySelector('[data-variant="saved"], [data-variant="unsaved"]')
    ?.textContent;
const nameField = () =>
  host.querySelector<HTMLInputElement>("#profile-build-name")!;

function click(label: string) {
  const button = [...host.querySelectorAll("button")].find(
    (el) => el.textContent === label,
  );
  expect(button, label).toBeDefined();
  act(() => button!.click());
}

function type(field: HTMLInputElement, value: string) {
  // The native setter lets React see the change as user input.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
    field,
    value,
  );
  act(() => void field.dispatchEvent(new Event("input", { bubbles: true })));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(host);
  location.hash = "#profile";
  written = [];
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (key === BUILDS_STORAGE_KEY) written.push(value);
    setItem.call(this, key, value);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("builds in several open tabs (#348)", () => {
  it("shows changes from another tab without writing them again", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf, bear]));
    written = [];
    mount();
    otherTab(envelope([make("wolf", "Wolf 2"), make("new", "New")], "new"));
    expect(shownNames()).toEqual(["Wolf 2", "New"]);
    // The other tab has another active build, this one keeps its own.
    expect(selector()!.value).toBe("wolf");
    expect(nameField().value).toBe("Wolf 2");
    expect(written).toEqual([]);
  });

  it("keeps created, changed and deleted builds when it saves later", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf, bear]));
    mount();
    otherTab(envelope([make("wolf", "Wolf 2"), make("new", "New")]));
    click("Duplicate");
    expect(storedNames()).toEqual(["Wolf 2", "New", "Wolf 2 (Copy)"]);
  });

  it("keeps changes whose event has not arrived yet", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf]));
    mount();
    setItem.call(localStorage, BUILDS_STORAGE_KEY, envelope([wolf, bear]));
    click("Duplicate");
    expect(storedNames()).toEqual(["Wolf", "Bear", "Wolf (Copy)"]);
    expect(shownNames()).toHaveLength(3);
  });

  it("keeps changes that could not be saved when another tab saves", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf]));
    mount();
    expect(saveBadge()).toBe("Saved locally");
    const spy = vi.mocked(Storage.prototype.setItem);
    const writes = spy.getMockImplementation()!;
    spy.mockImplementation(() => {
      throw new Error("full");
    });
    click("Duplicate");
    expect(host.textContent).toContain("Could not save changes");
    expect(saveBadge()).toBe("!Not saved");
    spy.mockImplementation(writes);
    otherTab(envelope([wolf, bear]));
    expect(storedNames()).toEqual(["Wolf", "Bear", "Wolf (Copy)"]);
    expect(host.textContent).not.toContain("Could not save changes");
    expect(saveBadge()).toBe("Saved locally");
  });

  it("shows another build or the start screen if the active one is deleted", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf, bear]));
    mount();
    written = [];
    otherTab(envelope([bear], "bear"));
    expect(nameField().value).toBe("Bear");
    otherTab(JSON.stringify({ schemaVersion: 1, activeBuildId: null, builds: [] }));
    expect(host.textContent).toContain("Create your first build");
    expect(written).toEqual([]);
  });

  it.each([
    ["damaged JSON", "{"],
    ["a newer version", '{"schemaVersion":99,"builds":[]}'],
    ["one build that cannot be read", envelope([bear, { id: "x" }])],
  ])("never takes over %s and secures it before saving", (_label, raw) => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf]));
    mount();
    written = [];
    otherTab(raw);
    expect(shownNames()).toEqual(["Wolf"]);
    expect(written).toEqual([]);
    expect(saveBadge()).toBe("!Not saved");
    click("Duplicate");
    expect(saveBadge()).toBe("Saved locally");
    expect(storedNames()).toEqual(["Wolf", "Wolf (Copy)"]);
    expect(localStorage.getItem(BUILDS_BACKUP_STORAGE_KEY)).toBe(
      JSON.stringify([raw]),
    );
    expect(host.textContent).toContain("could not be loaded");
  });

  it.each([
    ["removed", BUILDS_STORAGE_KEY],
    ["cleared", null],
  ])("keeps its builds if the storage was %s", (_label, key) => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf]));
    mount();
    written = [];
    otherTab(null, key);
    expect(shownNames()).toEqual(["Wolf"]);
    expect(written).toEqual([]);
    expect(saveBadge()).toBe("!Not saved");
    // A build created elsewhere in the meantime does not replace them either.
    otherTab(envelope([bear], "bear"));
    expect(storedNames()).toEqual(["Bear", "Wolf"]);
    expect(written).toHaveLength(1);
    expect(saveBadge()).toBe("Saved locally");
  });

  it("writes nothing if the entry comes back unchanged", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf]));
    mount();
    written = [];
    otherTab(null);
    otherTab(envelope([wolf]));
    expect(written).toEqual([]);
  });

  it("keeps a name that is being typed", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, envelope([wolf, bear]));
    mount();
    type(nameField(), "My draft");
    otherTab(envelope([{ ...wolf, focusTags: ["Cold"] }, bear]));
    otherTab(envelope([{ ...make("wolf", "Wolf 2"), focusTags: ["Cold"] }, bear]));
    expect(nameField().value).toBe("My draft");
    act(() => {
      nameField().focus();
      nameField().blur();
    });
    expect(storedNames()).toEqual(["My draft", "Bear"]);
    // Only the name was changed here, the rest comes from the other tab.
    expect(localStorage.getItem(BUILDS_STORAGE_KEY)).toContain('"Cold"');
  });

  it("keeps the start screen with its form until a build is chosen", () => {
    location.hash = "";
    mount();
    expect(written).toEqual([]);
    type(host.querySelector<HTMLInputElement>("#create-build-name")!, "Draft");
    otherTab(envelope([wolf]));
    expect(
      host.querySelector<HTMLInputElement>("#create-build-name")!.value,
    ).toBe("Draft");
    expect(shownNames()).toEqual(["Choose a build", "Wolf"]);
    click("Create Build");
    expect(storedNames()).toEqual(["Wolf", "Draft"]);
  });
});
