// @vitest-environment jsdom
import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "../App";
import { savePersistedBuilds } from "../storage/build-storage";

const host = document.createElement("div");
let root: Root;

function mount({ compact }: { compact: boolean }) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: compact && query.includes("max-width"),
    addEventListener() {},
    removeEventListener() {},
  }));
  const build = createEmptyBuildPlan({
    id: "build-1",
    name: "Frost Wolf",
    className: "Druid",
  });
  savePersistedBuilds({ builds: [build], activeBuildId: build.id });
  document.body.append(host);
  root = createRoot(host);
  flushSync(() => root.render(<App />));
}

afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

const header = () => host.querySelector<HTMLElement>("header.sticky")!;
const panel = () => header().querySelector('[role="dialog"]');
const isOpen = () => panel()?.hasAttribute("inert") === false;

function button(label: string) {
  const found = [...header().querySelectorAll("button")].find((element) =>
    [element.getAttribute("aria-label"), element.textContent].includes(label),
  );
  expect(found, label).toBeDefined();
  return found!;
}
const click = (element: HTMLElement) => flushSync(() => element.click());
const press = (key: string) =>
  flushSync(() =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    ),
  );

it("keeps the bar at the top on wide screens", () => {
  mount({ compact: false });
  expect(header().dataset.placement).toBe("top");
  expect(panel()).toBeNull();
  expect(header().querySelector('[aria-label="Collapse to the left"]')).toBeNull();
});

it("starts collapsed on phones and closes the panel after choosing a tab", () => {
  mount({ compact: true });
  expect(header().dataset.placement).toBe("side");
  expect(isOpen()).toBe(false);

  click(button("Open menu"));
  expect(isOpen()).toBe(true);
  expect(document.activeElement).toBe(button("Close menu"));

  click(header().querySelector<HTMLElement>("#workspace-tab-supports")!);
  expect(location.hash).toContain("supports");
  expect(isOpen()).toBe(false);
  expect(document.activeElement).toBe(button("Open menu"));
});

it("browses tabs with the arrow keys and closes with Escape", () => {
  mount({ compact: true });
  click(button("Open menu"));
  header().querySelector<HTMLElement>("#workspace-tab-macro")!.focus();
  press("ArrowDown");
  expect(document.activeElement!.id).toBe("workspace-tab-combos");
  expect(isOpen()).toBe(true);
  press("Escape");
  expect(isOpen()).toBe(false);
});

it("moves to the top and back, and remembers the choice", () => {
  mount({ compact: true });
  const element = header();
  click(button("Open menu"));
  click(button("Show at the top"));
  // Other views observe the height of this element.
  expect(header()).toBe(element);
  expect(header().dataset.placement).toBe("top");
  expect(document.activeElement).toBe(button("Collapse to the left"));

  flushSync(() => root.unmount());
  mount({ compact: true });
  expect(header().dataset.placement).toBe("top");
  click(button("Collapse to the left"));
  expect(header().dataset.placement).toBe("side");
  expect(isOpen()).toBe(false);
  expect(document.activeElement).toBe(button("Open menu"));
});
