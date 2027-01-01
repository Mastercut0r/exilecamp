// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_DESCRIBED_SKILLS, POE2_SKILLS } from "virtual:poe2-skills";
import { getUiMessages } from "../i18n/messages";
import {
  GameText,
  GermanStatTextsContext,
  PassiveStatText,
  SkillNamesProvider,
} from "./GameText";
import { SkillSocketBar } from "./SkillSocketBar";

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const render = (children: ReactNode) =>
  act(() =>
    root.render(
      <SkillNamesProvider skills={POE2_SKILLS} describedSkills={POE2_DESCRIBED_SKILLS}>
        {children}
      </SkillNamesProvider>,
    ),
  );
const find = (testId: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const click = (testId: string) => act(() => find(testId)!.click());

describe("GameText (#387)", () => {
  it("explains a skill and the terms in its description", () => {
    render(<GameText text="Grants Skill: Apocalypse" locale="de" />);
    click("skill-name-trigger-Apocalypse");
    click("inline-keyword-trigger-Glory");
    expect(find("skill-name-tooltip-Apocalypse")).not.toBeNull();
    expect(find("ingame-keyword-tooltip-Glory")!.textContent).toContain("Ruhm");
  });

  it("explains a skill named inside a stat line", () => {
    render(
      <GameText text="40% increased Cold Damage while affected by Herald of Ice" locale="de" />,
    );
    expect(host.textContent).toBe("40% increased Cold Damage while affected by Herald of Ice");
    click("skill-name-trigger-HeraldOfIce");
    expect(find("skill-name-tooltip-HeraldOfIce")!.textContent).toContain("Herold des Eises");
  });

  it("names the skill that a further skill belongs to", () => {
    render(<GameText text="Brinerot Arc Chains an additional time" locale="de" />);
    click("skill-name-trigger-BrinerotConduit");
    expect(find("skill-name-tooltip-BrinerotConduit")!.textContent).toContain(
      "Gehört zu Leitung der Stürmischen See",
    );
    click("inline-keyword-trigger-Chain");
    expect(find("ingame-keyword-tooltip-Chain")).not.toBeNull();
  });

  it("explains a granted skill that is only described by hand (#385)", () => {
    render(<GameText text="Grants Skill: Navira's Well" locale="de" />);
    click("skill-name-trigger-Navira's Well");
    const tooltip = find("skill-name-tooltip-Navira's Well")!.textContent;
    expect(tooltip).toContain("Naviras Brunnen");
    expect(tooltip).toContain("Befehligt Navira, Euren Energieschild zu stärken");
  });

  it("explains terms in the official German wording", () => {
    render(<GameText text="You have Onslaught while at maximum Satiated" locale="de" />);
    click("inline-keyword-trigger-Onslaught");
    expect(find("ingame-keyword-tooltip-Onslaught")!.textContent).toContain("Ansturm");
  });

  it("explains the terms in the tooltip of an active skill", () => {
    const skill = POE2_SKILLS.find(({ id }) => id === "Apocalypse")!;
    render(
      <SkillSocketBar
        skill={skill}
        skillDisplayName="Apokalypse"
        supportIds={[]}
        supportsById={new Map()}
        socketCount={2}
        locale="de"
        messages={getUiMessages("de")}
      />,
    );
    click("skill-socket-node");
    click("inline-keyword-trigger-Glory");
    expect(find("skill-socket-tooltip")).not.toBeNull();
    expect(find("ingame-keyword-tooltip-Glory")!.textContent).toContain("Ruhm");
  });
});

describe("PassiveStatText (#207)", () => {
  const ENGLISH = "40% increased Cold Damage while affected by Herald of Ice";
  const renderStat = (stat: string, locale: "de" | "en" = "de") =>
    render(
      <GermanStatTextsContext.Provider
        value={{
          [ENGLISH]: "40% erhöhter Kälteschaden unter dem Einfluss des [Herald|Herolds] des Eises",
          "Gain Rage": "Erhaltet [Rage|Rausch]",
        }}
      >
        <PassiveStatText stat={stat} locale={locale} />
      </GermanStatTextsContext.Provider>,
    );

  it("shows the German line with its terms and skills explained", () => {
    renderStat("Gain Rage");
    expect(host.textContent).toBe("Erhaltet Rausch");
    expect(host.querySelector("[lang=en]")).toBeNull();
    click("inline-keyword-trigger-Rage");
    expect(find("ingame-keyword-tooltip-Rage")!.textContent).toContain("Rausch");

    renderStat(ENGLISH);
    expect(find("skill-name-trigger-HeraldOfIce")!.textContent).toBe("Herolds des Eises");
  });

  it("marks lines without a German counterpart as English, and shows English otherwise", () => {
    renderStat("Gain Nothing");
    expect(host.querySelector("[lang=en]")!.textContent).toBe("Gain Nothing");
    renderStat("Gain Rage", "en");
    expect(host.textContent).toBe("Gain Rage");
  });

  it("translates the line of a granted skill", () => {
    renderStat("Grants Skill: Apocalypse");
    expect(host.textContent).toBe("Gewährt Fertigkeit: Apokalypse");
    renderStat("Grants Skill: Apocalypse", "en");
    expect(host.textContent).toBe("Grants Skill: Apocalypse");
  });
});
