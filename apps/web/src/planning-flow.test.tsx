// @vitest-environment jsdom
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { loadPersistedBuilds } from "./storage/build-storage";

const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;

function mount() {
  document.body.append(host);
  root = createRoot(host);
  flushSync(() => root.render(<App />));
}

afterEach(() => {
  root.unmount();
  host.remove();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

function click(label: string, scope: Element = host) {
  const button = [...scope.querySelectorAll("button")].find((b) =>
    [b.textContent, b.getAttribute("aria-label"), b.dataset.testid].includes(
      label,
    ),
  );
  expect(button, label).toBeDefined();
  flushSync(() => button!.click());
}

function fill(selector: string, value: string) {
  const field = host.querySelector<HTMLInputElement | HTMLSelectElement>(
    selector,
  )!;
  // Use the native setter so React observes the change as user input.
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    "value",
  )!.set!;
  setter.call(field, value);
  const event = field instanceof HTMLSelectElement ? "change" : "input";
  flushSync(() => field.dispatchEvent(new Event(event, { bubbles: true })));
}

function pick(name: string, action = "macro-add-skill-button") {
  click(action);
  fill("input", name);
  const card = [...host.querySelectorAll('[data-ui="surface-card"] span')]
    .find((el) => el.textContent === name)
    ?.closest('[data-ui="surface-card"]');
  expect(card, name).toBeTruthy();
  click("Select", card!);
}

function saved() {
  const state = loadPersistedBuilds();
  expect(state.builds).toHaveLength(1);
  expect(state.activeBuildId).toBe(state.builds[0]!.id);
  return state.builds[0]!;
}

function openAssessment() {
  const board = host.querySelector('[data-testid="board-assessment"]')!;
  for (const summary of board.querySelectorAll<HTMLElement>(
    "details:not([open]) > summary",
  )) {
    summary.click();
  }
  return board;
}

function assessment() {
  const board = openAssessment();
  return {
    goals: board.children[0]!.textContent!,
    mechanics: board.children[1]!.textContent!,
  };
}

function goal(tag: string) {
  const heading = [...openAssessment().querySelectorAll("li strong")].find(
    (el) => el.textContent === tag,
  );
  return heading!.closest("li")!.textContent!;
}

const journeys = [
  {
    character: "Druid",
    identity: "Wolf",
    style: "Melee",
    damage: "Cold",
    main: "Lunar Assault",
    setup: "Frost Bomb",
    effect: "Rage",
    support: "Rage I",
    supportId: "RageSupport",
  },
  {
    character: "Sorceress",
    identity: "Spell",
    style: "Ranged",
    damage: "Lightning",
    main: "Arc",
    setup: "Orb of Storms",
    effect: "Shock",
    support: "Shock Conduction II",
    supportId: "ShockConductionSupportTwo",
  },
];

it.each(journeys)(
  "plans $identity / $damage from scratch through a reload",
  ({
    character,
    identity,
    style,
    damage,
    main,
    setup,
    effect,
    support,
    supportId,
  }) => {
    let sequence = 0;
    vi.spyOn(crypto, "randomUUID").mockImplementation(
      () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`,
    );
    mount();
    fill("input", main);
    fill("#create-build-class", character);
    click("Create Build");
    expect(saved()).toMatchObject({
      meta: { className: character },
      focusTags: [],
      skillSlots: [],
    });
    click(identity);
    expect(saved().focusTags).toEqual([identity]);
    expect(host.textContent).toContain("Offensive focus · Still open");
    expect(host.textContent).not.toMatch(
      /Mechanical consistency|Conflict|Plausibility/i,
    );
    click(style);
    fill("#profile-priority", identity);
    click("Next · Damage");
    click(damage);
    click("SynergiesOpen");
    click(effect);
    click("Go to Macro Board");

    const tags = [identity, style, damage, effect];
    expect(saved().focusTags).toEqual(tags);
    expect(assessment().goals).toContain("Open 4");
    expect(assessment().mechanics).toContain("Add your first skill");
    expect(assessment().mechanics).not.toMatch(/Conflict|Conditional/);
    pick(main);
    for (const tag of [identity, damage]) {
      expect(goal(tag)).toContain("Evidenced");
      expect(goal(tag)).toContain(`${main} · Slot 1`);
    }
    expect(goal(effect)).toContain("Open");
    const wolf = identity === "Wolf";
    expect(assessment().mechanics).toContain(
      wolf
        ? "No interactions to assess yet"
        : "Optional effect without a known source: Infusion",
    );

    pick(setup);
    expect(saved().skillSlots.map((s) => s.role)).toEqual(["clear", "setup"]);
    const { mechanics } = assessment();
    expect(mechanics).toContain(`${setup} · Slot 2 → ↳ ${main} · Slot 1`);
    if (wolf) {
      expect(mechanics).toContain("Conditional 1");
      expect(mechanics).toContain("weapon set or form change");
      expect(mechanics).toContain("Exposure · Cold");
    } else {
      expect(goal(style)).toContain("Open");
      expect(mechanics).toContain("Potential links 1");
      expect(mechanics).toContain("Optionally consumes a Lightning Infusion");
      expect(mechanics).not.toContain("without a known source");
    }
    expect(goal(effect)).toContain("Open");

    click("support-socket-empty");
    fill("input", wolf ? "Rage I" : "Shock Conduction");
    if (!wolf) click("II");
    click("+ Socket");
    click("workspace-tab-macro");
    expect(goal(effect)).toContain("Evidenced");
    expect(goal(effect)).toContain(`${main} · Slot 1`);
    expect(goal(effect)).toContain(support);
    expect(goal(effect)).toContain(
      wolf ? "Check how the effect is applied" : "Requires Shock",
    );
    expect(assessment().mechanics).toBe(mechanics);

    click("support-socket-empty");
    click("+ New Variant");
    click("Smooth Clear");
    click("Create");
    click("Set as Active: Smooth Clear");
    click("workspace-tab-macro");
    expect(goal(effect)).toContain("Open");
    expect(assessment().goals).not.toContain(support);
    const before = saved();
    const slot = before.skillSlots[0]!;
    expect(slot.variants.map((v) => v.supportIds)).toEqual([[supportId], []]);
    expect(slot.activeVariantId).toBe(slot.variants[1]!.id);
    expect(before.focusTags).toEqual(tags);
    expect(before.profilePriorities).toEqual({ primaryIdentity: identity });

    click("workspace-tab-profile");
    click("DefenseOpen");
    click("Life");
    click("Go to Macro Board");
    const updated = { ...before, focusTags: [...tags, "Life"] };
    expect(saved()).toEqual(updated);
    expect(goal("Life")).toContain("Cannot assess");
    root.unmount();
    mount();
    click("workspace-tab-macro");
    expect(saved()).toEqual(updated);
    expect(goal(effect)).toContain("Open");
    expect(goal("Life")).toContain("This defense is not modeled yet");
    expect(assessment().mechanics).toBe(mechanics);

    click("support-socket-empty");
    click("Set as Active: Default");
    click("workspace-tab-macro");
    expect(goal(effect)).toContain(support);
    click("support-socket-empty");
    click(`Remove support ${support}`);
    click("workspace-tab-macro");
    expect(saved().skillSlots[0]!.variants[0]!.supportIds).toEqual([]);
    expect(goal(effect)).toContain("Open");
    expect(assessment().mechanics).toBe(mechanics);

    if (wolf) {
      pick("Lightning Arrow", "Change");
      expect(goal("Life")).toContain("Cannot assess");
      expect(goal("Cold")).toContain("Frost Bomb");
      expect(assessment().mechanics).toContain("Conflict 1");
      expect(assessment().mechanics).toContain(
        "excludes the selected form Wolf (Bow)",
      );
    }
  },
);

it("persists the micro workbench Socket Limit toggle across page reloads", () => {
  mount();
  fill("input", "Socket Persistence Build");
  fill("#create-build-class", "Druid");
  click("Create Build");
  click("Go to Macro Board");
  pick("Lunar Assault");

  // Open Micro Workbench via an empty socket
  click("support-socket-empty");

  const socketLimitGroup = host.querySelector(
    '[role="group"][aria-label="Socket Limit"]',
  );
  expect(socketLimitGroup).toBeTruthy();

  // Default is 5; switch to 3
  const btn3 = [...socketLimitGroup!.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === "3",
  );
  expect(btn3).toBeDefined();
  flushSync(() => btn3!.click());

  expect(btn3!.getAttribute("aria-pressed")).toBe("true");
  expect(saved().skillSlots[0]?.socketLimit).toBe(3);

  // Simulate full browser refresh
  root.unmount();
  mount();

  const reloadedGroup = host.querySelector(
    '[role="group"][aria-label="Socket Limit"]',
  );
  expect(reloadedGroup).toBeTruthy();
  const reloadedBtn3 = [...reloadedGroup!.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === "3",
  );
  expect(reloadedBtn3?.getAttribute("aria-pressed")).toBe("true");
  expect(host.textContent).toContain("0 / 3 sockets used");

  // Macro Board also reflects the persisted socket limit
  click("workspace-tab-macro");
  expect(host.textContent).toContain("0 / 3 Supports");
});

it("persists the selected skill in the Micro Workbench across page reloads", () => {
  mount();
  fill("input", "Frost Wolf Reload Test");
  fill("#create-build-class", "Druid");
  click("Create Build");
  click("Go to Macro Board");
  pick("Lunar Assault");
  pick("Frost Bomb");

  const slots = saved().skillSlots;
  expect(slots).toHaveLength(2);
  const frostBombSlotId = slots[1]!.id;

  // Open Micro Workbench (initially shows first skill: Lunar Assault)
  click("workspace-tab-supports");
  expect(host.querySelector("#support-explorer-heading")?.textContent).toBe(
    "Lunar Assault",
  );

  // Switch selected skill to Frost Bomb via the Micro Workbench switcher
  fill("#workbench-slot-switcher", frostBombSlotId);
  expect(host.querySelector("#support-explorer-heading")?.textContent).toBe(
    "Frost Bomb",
  );
  expect(
    host.querySelector<HTMLSelectElement>("#workbench-slot-switcher")?.value,
  ).toBe(frostBombSlotId);
  expect(
    host.querySelector('[data-testid="workspace-tab-supports"]')?.textContent,
  ).toContain("Frost Bomb");

  // Simulate full browser refresh on #supports
  root.unmount();
  mount();

  expect(host.querySelector("#support-explorer-heading")?.textContent).toBe(
    "Frost Bomb",
  );
  expect(
    host.querySelector<HTMLSelectElement>("#workbench-slot-switcher")?.value,
  ).toBe(frostBombSlotId);
  expect(
    host.querySelector('[data-testid="workspace-tab-supports"]')?.textContent,
  ).toContain("Frost Bomb");
});
