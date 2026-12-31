// @vitest-environment jsdom
import type { analyzeMacroCombos } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REFERENCE_WOLF_BUILD } from "../../../packages/domain/src/__fixtures__/reference-builds";
import { App } from "./App";
import type { MacroBoard } from "./components/MacroBoard";
import { BUILDS_STORAGE_KEY } from "./storage/build-storage";
import { BUILDS_BACKUP_STORAGE_KEY } from "./storage/builds-backup";

/** What currently throws. */
const broken = vi.hoisted(() => ({ app: false, macroBoard: false }));

vi.mock("@poe2-planner/domain", async (importOriginal) => {
  const original = await importOriginal<typeof import("@poe2-planner/domain")>();
  return {
    ...original,
    analyzeMacroCombos: (...args: Parameters<typeof analyzeMacroCombos>) => {
      if (broken.app) throw new Error("app is broken");
      return original.analyzeMacroCombos(...args);
    },
  };
});

vi.mock("./components/MacroBoard", () => ({
  MacroBoard: ({ build }: Parameters<typeof MacroBoard>[0]) => {
    if (broken.macroBoard) throw new Error("tab is broken");
    return <p>Board of {build.meta.name}</p>;
  },
}));

const OTHER_BUILD = {
  ...REFERENCE_WOLF_BUILD,
  id: "other",
  meta: { ...REFERENCE_WOLF_BUILD.meta, name: "Other" },
};
const STORED = JSON.stringify({
  schemaVersion: 1,
  activeBuildId: REFERENCE_WOLF_BUILD.id,
  builds: [REFERENCE_WOLF_BUILD, OTHER_BUILD],
});

let host: HTMLElement;
let root: Root;
let downloads: { readonly name: string; readonly blob: Blob }[];

async function start() {
  await act(async () => root.render(<App />));
}

const button = (label: string) =>
  [...host.querySelectorAll("button")].find((el) => el.textContent === label);
const click = (element: HTMLElement | null | undefined) =>
  act(async () => element!.click());
const openTab = (tab: string) =>
  click(host.querySelector<HTMLElement>(`#workspace-tab-${tab}`));
const errorView = (scope: "app" | "tab") =>
  host.querySelector(`[data-testid="error-view-${scope}"]`);

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // React logs every caught error.
  vi.spyOn(console, "error").mockImplementation(() => {});
  downloads = [];
  let blob: Blob;
  URL.createObjectURL = (source) => {
    blob = source as Blob;
    return "blob:builds";
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ name: this.download, blob });
  });
  localStorage.setItem(BUILDS_STORAGE_KEY, STORED);
  window.history.replaceState(null, "", "#macro");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  broken.app = false;
  broken.macroBoard = false;
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(blob);
  });
}

describe("error while the app starts", () => {
  beforeEach(() => {
    broken.app = true;
  });

  it("explains the error and exports the stored text unchanged", async () => {
    await start();
    expect(errorView("app")?.textContent).toContain("The planner could not be displayed");
    expect(errorView("app")?.textContent).toContain("app is broken");
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(button("Reload")).toBeDefined();
    expect(localStorage.getItem(BUILDS_STORAGE_KEY)).toBe(STORED);

    // The view must not depend on the data being readable.
    localStorage.setItem(BUILDS_STORAGE_KEY, `${STORED.slice(0, -5)}…`);
    await click(button("Export builds"));
    expect(downloads.map(({ name }) => name)).toEqual(["poe2-builds-raw-data.json"]);
    expect(await readBlob(downloads[0]!.blob)).toBe(`${STORED.slice(0, -5)}…`);
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      "Download started: poe2-builds-raw-data.json",
    );
  });

  it("also exports builds that were backed up as unreadable", async () => {
    localStorage.setItem(BUILDS_BACKUP_STORAGE_KEY, JSON.stringify(["older state"]));
    await start();
    await click(button("Export builds"));
    expect(await readBlob(downloads[0]!.blob)).toBe(`older state\n${STORED}`);
  });

  it("uses the stored language", async () => {
    localStorage.setItem("poe2-planner:locale:v1", "de");
    await start();
    expect(host.querySelector("main")?.lang).toBe("de");
    expect(errorView("app")?.textContent).toContain("Der Planer konnte nicht angezeigt werden");
    expect(button("Neu laden")).toBeDefined();
    expect(button("Builds exportieren")).toBeDefined();
  });

  it("says when there is nothing to export or the storage is blocked", async () => {
    await start();
    localStorage.clear();
    await click(button("Export builds"));
    expect(errorView("app")?.textContent).toContain("No builds are stored in this browser.");

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await click(button("Export builds"));
    expect(errorView("app")?.textContent).toContain("The builds could not be exported.");
    expect(downloads).toEqual([]);
  });
});

describe("error in a tab", () => {
  it("keeps header and navigation, and other tabs keep working", async () => {
    broken.macroBoard = true;
    await start();
    expect(errorView("tab")?.textContent).toContain("This tab could not be displayed");
    expect(errorView("app")).toBeNull();
    expect(host.querySelector("#active-build-select")).not.toBeNull();

    await openTab("profile");
    expect(errorView("tab")).toBeNull();
    expect(host.querySelector("#workspace-tabpanel-profile")?.textContent).not.toBe("");

    // Still broken: the notice comes back without taking down the app.
    await openTab("macro");
    expect(errorView("tab")).not.toBeNull();

    await openTab("profile");
    broken.macroBoard = false;
    await openTab("macro");
    expect(host.textContent).toContain(`Board of ${REFERENCE_WOLF_BUILD.meta.name}`);
  });

  it("tries again with another build", async () => {
    broken.macroBoard = true;
    await start();
    broken.macroBoard = false;
    const select = host.querySelector<HTMLSelectElement>("#active-build-select")!;
    await act(async () => {
      select.value = "other";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(host.textContent).toContain("Board of Other");
  });
});

it("starts with a stored variant that is null and backs that build up", async () => {
  const [first] = REFERENCE_WOLF_BUILD.skillSlots;
  const damaged = JSON.stringify({
    schemaVersion: 1,
    activeBuildId: OTHER_BUILD.id,
    builds: [
      { ...REFERENCE_WOLF_BUILD, skillSlots: [{ ...first, variants: [null] }] },
      OTHER_BUILD,
    ],
  });
  localStorage.setItem(BUILDS_STORAGE_KEY, damaged);
  await start();
  expect(host.textContent).toContain("Board of Other");
  expect(JSON.parse(localStorage.getItem(BUILDS_BACKUP_STORAGE_KEY)!)).toEqual([damaged]);
});
