// @vitest-environment jsdom
import {
  FOCUS_TAG_CATALOG,
  PROFILE_SECTIONS,
  createEmptyBuildPlan,
  getFocusTagLabel,
  updateBuildProfile,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { getUiMessages } from "../i18n/messages";
import { ProfileEditor } from "./ProfileEditor";

it("exposes each tag once and updates a hybrid profile without click-order priority", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let build = createEmptyBuildPlan({
    id: "test",
    className: "Druid",
    name: "Wolf",
    focusTags: ["Custom83"],
  });
  function render() {
    root.render(
      <ProfileEditor
        build={build}
        locale="en"
        messages={getUiMessages("en").profile}
        onUpdate={(patch) => {
          build = updateBuildProfile(build, patch);
          render();
        }}
      />,
    );
  }
  const buttons = () => [...host.querySelectorAll("button")];
  const click = (name: string) =>
    flushSync(() =>
      buttons()
        .find((b) => b.textContent === name || b.dataset.optionValue === name)!
        .click(),
    );
  function choose(id: string) {
    const select = host.querySelector("select")!;
    select.value = id;
    flushSync(() =>
      select.dispatchEvent(new Event("change", { bubbles: true })),
    );
  }

  try {
    flushSync(render);
    click("Custom83");
    const labels = PROFILE_SECTIONS.flatMap((section) => {
      click(section);
      expect(
        host
          .querySelector(`[data-option-value="${section}"]`)
          ?.getAttribute("aria-pressed"),
      ).toBe("true");
      return buttons()
        .filter((b) => b.dataset.ui === "toggle-chip")
        .map((b) => b.textContent);
    });
    expect(labels.sort()).toEqual(
      FOCUS_TAG_CATALOG.map((t) => getFocusTagLabel(t.id, "en")).sort(),
    );
    click("Back to identity");
    expect(document.activeElement).toBe(host.querySelector("h3"));
    click("Melee");
    click("Shapeshift");
    click("Wolf");
    expect(
      host.querySelector('[data-option-value="identity"]')?.textContent,
    ).toContain("Wolf +2");
    choose("Melee");
    click("Next · Damage");
    click("Cold");
    click("Physical");
    expect(host.querySelector("option")?.textContent).toContain("Physical");
    choose("Cold");
    expect(build.profilePriorities).toEqual({
      primaryIdentity: "Melee",
      primaryDamage: "Cold",
    });
    choose("");
    expect(build.profilePriorities).toEqual({ primaryIdentity: "Melee" });
    choose("Cold");
    click("Reset section");
    expect(build.profilePriorities).toEqual({ primaryIdentity: "Melee" });
    expect(build.focusTags).toEqual(["Melee", "Shapeshift", "Wolf"]);
    click("Remove all tags");
    expect(build.focusTags).toEqual([]);
    expect(build.profilePriorities).toBeUndefined();
  } finally {
    root.unmount();
    host.remove();
  }
});
