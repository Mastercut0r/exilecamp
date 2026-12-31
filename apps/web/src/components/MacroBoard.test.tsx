// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  updateBuildProfile,
  type BuildPlan,
  type BuildProfileUpdate,
  type BuildSkillSlot,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { MacroBoard } from "./MacroBoard";

function slot(
  skillId: string,
  role: BuildSkillSlot["role"] = "clear",
): BuildSkillSlot {
  return { id: skillId, skillId, role, variants: [] };
}
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
function render(
  skillSlots: BuildSkillSlot[],
  focusTags: string[] = [],
  id = "one",
  locale: SupportedLocale = "en",
) {
  const build = createEmptyBuildPlan({
    id,
    name: id,
    className: "Druid",
    skillSlots,
    focusTags,
  });
  flushSync(() => draw(build, locale));
  return host.querySelector<HTMLElement>('[data-testid="board-assessment"]')!;
}

const goToProfile = vi.fn();
const goToAscendancies = vi.fn();
function draw(
  build: BuildPlan,
  locale: SupportedLocale,
  onUpdateProfile: (patch: BuildProfileUpdate) => void = vi.fn(),
  grantedSkillIds?: ReadonlySet<string>,
) {
  if (!host.isConnected) {
    document.body.append(host);
    root = createRoot(host);
  }
  root.render(
    <MacroBoard
      build={build}
      grantedSkillIds={grantedSkillIds}
      onGoToProfile={goToProfile}
      onGoToAscendancies={goToAscendancies}
      onUpdateProfile={onUpdateProfile}
      skills={POE2_SKILLS}
      supports={POE2_SUPPORTS}
      locale={locale}
      messages={getUiMessages(locale)}
      onAddSkill={vi.fn()}
      onAssignSkill={vi.fn()}
      onRemoveSlot={vi.fn()}
      onChangeSlotFocus={vi.fn()}
      onOptimizeSupports={vi.fn()}
    />,
  );
}
afterEach(() => {
  root.unmount();
  host.remove();
  vi.restoreAllMocks();
});

it("invites skill selection without goals or ratings on an empty board", () => {
  const board = render([]);
  expect(board.textContent).toContain("No goals selected");
  expect(board.textContent).toContain("Add your first skill");
  expect(board.textContent).not.toMatch(/%|0\/0|Conflict/);
  expect(
    host.querySelector<HTMLButtonElement>(
      '[data-testid="macro-add-skill-button"]',
    )?.disabled,
  ).toBe(false);
  expect(render([], ["Cold", "custom"]).textContent).toContain(
    "Open 1 · Cannot assess 1",
  );
});

it("shows a single open dependency without goals and replaces it with a link", () => {
  const payoff = slot("WolfShred", "payoff");
  const board = render([payoff, { id: "empty", role: "setup", variants: [] }]);
  expect(host.textContent?.match(/Missing: Freeze/g)).toHaveLength(1);
  expect(board.textContent).toContain("Open 1");
  render([payoff, slot("LunarAssault", "setup")]);
  expect(board.textContent).not.toContain("Missing:");
  expect(board.textContent).toContain("Potential links 1");
  expect(board.textContent).toContain("Lunar Assault");
});

it("separates evidence from conditional setup, focuses the source and follows edits and build switches", () => {
  const attack = slot("LunarAssault");
  const setup = slot("FrostBomb", "setup");
  const tags = ["Wolf", "Cold", "Shock"];
  const board = render([attack, setup], tags, "one", "de");
  expect(board.textContent).toContain("Belegt 2 · Offen 1");
  expect(board.textContent).toContain("Waffen- oder Formwechsel");
  const details = board.querySelector("details")!;
  details.open = true;
  const target = document.getElementById("board-slot-FrostBomb")!;
  target.scrollIntoView = vi.fn();
  board
    .querySelector<HTMLButtonElement>('button[aria-label*="Frostbombe"]')!
    .click();
  expect(document.activeElement).toBe(target);
  expect(target.scrollIntoView).toHaveBeenCalled();
  render([attack, slot("FrostBomb", "utility")], tags);
  expect(board.textContent).not.toContain("Conditional");
  render([attack], ["Cold"]);
  expect(board.textContent).not.toContain("Frost Bomb");
  expect(board.textContent).toContain("Evidenced 1");
  const next = render([slot("LightningArrow")], ["Wolf", "Lightning"], "two");
  expect(next.textContent).not.toContain("Lunar Assault");
  expect(next.textContent).toContain("Conflict");
  expect(next.textContent).toContain("Evidenced 1");
  expect(next.querySelector("details[open]")).toBeNull();
});

it("only cites the active support variant", () => {
  const arc = {
    ...slot("Arc"),
    variants: [
      { id: "a", name: "A", supportIds: [] },
      { id: "b", name: "B", supportIds: ["ShockConductionSupportTwo"] },
    ],
  };
  const board = render([arc], ["Shock"]);
  expect(board.textContent).toContain("Open 1");
  render([{ ...arc, activeVariantId: "b" }], ["Shock"]);
  expect(board.textContent).toContain("Evidenced 1");
  expect(board.textContent).toContain("Requires Shock");
  render([arc], ["Shock"]);
  expect(board.textContent).not.toContain("Requires Shock");
});

function button(label: string) {
  return [...host.querySelectorAll("button")].find(
    (b) => b.textContent === label,
  );
}
function click(label: string) {
  flushSync(() => button(label)!.click());
}

const initial = createEmptyBuildPlan({
  id: "coach",
  name: "Winter",
  className: "Druid",
  focusTags: ["Ranged", "Wolf", "Fire", "Shock", "Armour", "Custom85"],
  profilePriorities: { primaryIdentity: "Wolf", primaryDamage: "Fire" },
  skillSlots: [
    {
      ...slot("WolfPounce", "setup"),
      activeVariantId: "a",
      variants: [
        { id: "a", name: "A", supportIds: [] },
        { id: "b", name: "B", supportIds: ["ShockConductionSupportTwo"] },
      ],
    },
  ],
});
function interactive(locale: SupportedLocale) {
  let build: BuildPlan = {
    ...initial,
    meta: { ...initial.meta, importedNodeIds: [42] },
  };
  const update = vi.fn((patch: BuildProfileUpdate) => {
    build = updateBuildProfile(build, patch);
    draw(build, locale, update);
  });
  function replace(next: BuildPlan) {
    build = next;
    flushSync(() => draw(next, locale, update));
    host.querySelector("details")!.open = true;
  }
  replace(build);
  return { current: () => build, update, replace };
}

it.each(["en", "de"] as const)(
  "previews and confirms only profile fields, supports Escape, keep and exact undo in %s",
  (locale) => {
    const { current, update } = interactive(locale);
    const original = current();
    const ui = getUiMessages(locale);
    const m = ui.profile;
    const c = m.coach;
    const copy = ui.boardAssessment;
    expect(button(c.apply)).toBeUndefined();
    click(c.show);
    expect(host.textContent).toContain(copy.before);
    expect(host.textContent).toContain(copy.after);
    expect(host.textContent).toContain(m.primaryDamage);
    expect(host.textContent).toContain(m.explicit);
    button(c.apply)!.focus();
    flushSync(() =>
      button(c.apply)!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(document.activeElement).toBe(button(c.show));
    click(c.show);
    click(m.cancel);
    expect(button(c.apply)).toBeUndefined();
    click(c.show);
    click(c.keep);
    expect(document.activeElement).toBe(button(c.open));
    expect(update).not.toHaveBeenCalled();
    click(c.open);
    click(c.show);
    click(c.apply);
    expect(current().focusTags).toEqual(
      expect.arrayContaining(["Cold", "Armour", "Custom85"]),
    );
    expect(current().profilePriorities?.primaryDamage).toBe("Cold");
    expect(current().skillSlots).toBe(original.skillSlots);
    expect(current().meta).toBe(original.meta);
    expect(document.activeElement).toBe(button(c.undo));
    click(c.undo);
    expect(current()).toEqual(original);
    expect(update).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(button(c.show));
  },
);

it.each(["build", "slot", "variant", "selection", "tree"])(
  "discards preview and undo after a %s change, even on return",
  (kind) => {
    const { current, replace } = interactive("en");
    const c = getUiMessages("en").profile.coach;
    function change() {
      const b = current();
      switch (kind) {
        case "build":
          return { ...b, id: "another" };
        case "slot":
          return { ...b, skillSlots: [] };
        case "variant":
          return {
            ...b,
            skillSlots: [{ ...b.skillSlots[0]!, activeVariantId: "b" }],
          };
        case "selection":
          return updateBuildProfile(b, { addTags: ["Life"] });
        default:
          return { ...b, meta: { ...b.meta, importedNodeIds: [] } };
      }
    }
    const original = current();
    click(c.show);
    replace(change());
    replace(original);
    expect(button(c.apply)).toBeUndefined();
    click(c.show);
    click(c.apply);
    const accepted = current();
    replace(change());
    replace(accepted);
    expect(button(c.undo)).toBeUndefined();
  },
);

it("keeps check-only advice read-only and opens the existing picker or profile", () => {
  const board = render([], ["Melee", "Physical", "Bleed"]);
  const ui = getUiMessages("en");
  expect(board.textContent).toContain(ui.profile.coach.source);
  expect(button(ui.profile.coach.apply)).toBeUndefined();
  expect(button(ui.profile.coach.show)).toBeUndefined();
  click(ui.navigation.editProfileButton);
  expect(goToProfile).toHaveBeenCalledOnce();
  click(ui.boardAssessment.pick);
  expect(host.querySelector('[role="dialog"]')).toBeTruthy();
});

it("links to the comparison of ascendancies once a skill deals damage (#321)", () => {
  const hint = () => host.querySelector<HTMLElement>('[data-testid="macro-ascendancy-hint"]');
  render([]);
  expect(hint()).toBeNull();
  render([slot("LunarAssault")], [], "one", "de");
  expect(hint()!.textContent).not.toMatch(/vorschl|empf/i);
  hint()!.querySelector("button")!.click();
  expect(goToAscendancies).toHaveBeenCalledOnce();
  flushSync(() =>
    draw(
      createEmptyBuildPlan({
        id: "one",
        name: "one",
        className: "Druid",
        ascendancyName: "Shaman",
        skillSlots: [slot("LunarAssault")],
      }),
      "de",
    ),
  );
  expect(hint()).toBeNull();
});

it("shows which skills the ascendancy grants, and which it no longer does (#324)", () => {
  goToAscendancies.mockClear();
  const show = (grantedByAscendancy: boolean, granted?: readonly string[]) => {
    const build = createEmptyBuildPlan({
      id: "one",
      name: "one",
      className: "Druid",
      ascendancyName: "Shaman",
      skillSlots: [
        { ...slot("Apocalypse"), ...(grantedByAscendancy ? { grantedByAscendancy } : {}) },
      ],
    });
    flushSync(() => draw(build, "de", vi.fn(), granted && new Set(granted)));
    return {
      granted: host.querySelector('[data-testid="skill-granted-Apocalypse"]') !== null,
      ungranted: host.querySelector('[data-testid="skill-ungranted-Apocalypse"]') !== null,
    };
  };
  expect(show(true, ["Apocalypse"])).toEqual({ granted: true, ungranted: false });
  // The tree is still loading.
  expect(show(true)).toEqual({ granted: true, ungranted: false });
  // Picked by hand.
  expect(show(false, ["Apocalypse"])).toEqual({ granted: true, ungranted: false });
  expect(show(false, [])).toEqual({ granted: false, ungranted: false });

  expect(show(true, [])).toEqual({ granted: false, ungranted: true });
  host.querySelector<HTMLElement>('[data-testid="skill-ungranted-Apocalypse"] button')!.click();
  expect(goToAscendancies).toHaveBeenCalledOnce();
});
