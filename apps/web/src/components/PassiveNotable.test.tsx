// @vitest-environment jsdom
import type { PassiveNode, SupportedLocale } from "@poe2-planner/domain";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PassiveIcon,
  PassiveNotableBadge,
  PassiveNotableCard,
  type PassiveNotableInfo,
} from "./PassiveNotable";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const BASE = { neighbors: [], x: 0, y: 0 } as const;
const FROST: PassiveNode = {
  ...BASE,
  id: 2863,
  name: "Perpetual Freeze",
  localizedName: { en: "Perpetual Freeze", de: "Ewiger Frost" },
  kind: "notable",
  stats: ["20% increased Freeze Buildup", "10% increased Armour"],
  iconFile: "avoidchilling.png",
};
const VAAL_PACT: PassiveNode = {
  ...BASE,
  id: 33369,
  name: "Vaal Pact",
  kind: "keystone",
  stats: ["50% more amount of Life Leeched", "Leech Life 67% less quickly"],
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const render = (node: ReactNode) => act(() => root.render(node));
const find = (testId: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const get = (testId: string) => {
  const element = find(testId);
  if (!element) throw new Error(`Missing ${testId}`);
  return element;
};
const fire = (element: Element, event: Event) =>
  act(() => {
    element.dispatchEvent(event);
  });
const escape = (element: Element) =>
  fire(
    element,
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
const hover = (from: Element | null, to: Element) =>
  act(() => {
    (from ?? document.body).dispatchEvent(
      new MouseEvent("mouseout", { bubbles: true, relatedTarget: to }),
    );
    to.dispatchEvent(
      new MouseEvent("mouseover", { bubbles: true, relatedTarget: from }),
    );
  });

const TRIGGER = `passive-notable-trigger-${FROST.id}`;
const TOOLTIP = `passive-notable-tooltip-${FROST.id}`;
const KEYWORD_TRIGGER = "inline-keyword-trigger-Freeze";
const KEYWORD_TOOLTIP = "ingame-keyword-tooltip-Freeze";

const renderBadge = (
  info: PassiveNotableInfo = { node: FROST },
  locale: SupportedLocale = "de",
) => render(<PassiveNotableBadge info={info} locale={locale} />);

describe("PassiveIcon", () => {
  it("loads lazily at a fixed size and hides the initials once loaded", () => {
    render(<PassiveIcon node={FROST} size="md" />);
    const img = host.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("/passive-icons/avoidchilling.png");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("width")).toBe("40");
    expect(get("passive-icon").className).toContain("h-10 w-10");

    fire(img, new Event("load"));
    expect(get("passive-icon").dataset.iconState).toBe("loaded");
    expect(find("passive-icon-monogram")).toBeNull();
  });

  it("shows initials without an icon and after a load error", () => {
    render(<PassiveIcon node={VAAL_PACT} size="sm" />);
    expect(host.querySelector("img")).toBeNull();
    expect(get("passive-icon-monogram").textContent).toBe("VP");

    render(<PassiveIcon node={FROST} size="sm" />);
    fire(host.querySelector("img")!, new Event("error"));
    expect(host.querySelector("img")).toBeNull();
    expect(get("passive-icon-monogram").textContent).toBe("PF");
  });

  it("gives keystones a different frame", () => {
    render(<PassiveIcon node={VAAL_PACT} size="lg" />);
    expect(get("passive-icon").className).toContain("border-double");
    render(<PassiveIcon node={FROST} size="lg" />);
    expect(get("passive-icon").className).not.toContain("border-double");
  });
});

describe("PassiveNotableCard", () => {
  const cardText = (info: PassiveNotableInfo, locale: SupportedLocale) => {
    render(<PassiveNotableCard info={info} locale={locale} />);
    return host.textContent ?? "";
  };

  it("shows the English name below the German one, but never twice", () => {
    const de = cardText({ node: FROST }, "de");
    expect(de).toContain("Ewiger Frost");
    expect(de).toContain("Perpetual Freeze");

    const en = cardText({ node: FROST }, "en");
    expect(en).not.toContain("Ewiger Frost");
    expect(en.split("Perpetual Freeze")).toHaveLength(2);

    const untranslated = cardText({ node: VAAL_PACT }, "de");
    expect(untranslated.split("Vaal Pact")).toHaveLength(2);
    expect(untranslated).toContain("Keystone");
  });

  it("labels only the drawback lines, in words", () => {
    cardText({ node: VAAL_PACT, drawbackStatIndexes: [1] }, "de");
    const lines = [...host.querySelectorAll("li")].map((li) => li.textContent);
    expect(lines).toEqual([
      "50% more amount of Life Leeched",
      "Nachteil: Leech Life 67% less quickly",
    ]);
  });

  it("shows reason and condition state as text", () => {
    const met = cardText(
      {
        node: FROST,
        reason: "Stützt deine Kombo.",
        condition: { tone: "met", text: "Werwolf-Gestalt" },
      },
      "de",
    );
    expect(met).toContain("Warum passt das?");
    expect(met).toContain("Stützt deine Kombo.");
    expect(met).toContain("✓ Bedingung erfüllt: Werwolf-Gestalt");

    expect(
      cardText(
        { node: FROST, condition: { tone: "situational", text: "frozen" } },
        "en",
      ),
    ).toContain("Situational: frozen");
    expect(
      cardText(
        { node: FROST, condition: { tone: "missing", text: "Need a Totem" } },
        "en",
      ),
    ).toContain("Condition not met: Need a Totem");
  });
});

describe("PassiveNotableBadge", () => {
  it("is named by the notable alone and linked to its tooltip on focus", () => {
    renderBadge();
    const trigger = get(TRIGGER);
    expect(get("passive-icon").getAttribute("aria-hidden")).toBe("true");
    expect(find(TOOLTIP)).toBeNull();

    act(() => trigger.focus());
    expect(trigger.getAttribute("aria-describedby")).toBe(get(TOOLTIP).id);

    escape(trigger);
    expect(find(TOOLTIP)).toBeNull();
  });

  it("toggles on tap and closes on an outside tap", () => {
    renderBadge();
    act(() => get(TRIGGER).click());
    expect(find(TOOLTIP)).not.toBeNull();
    fire(document.body, new MouseEvent("pointerdown", { bubbles: true }));
    expect(find(TOOLTIP)).toBeNull();
  });

  it("stays open while the pointer moves into the tooltip and a nested term", () => {
    vi.useFakeTimers();
    renderBadge();
    hover(null, get(TRIGGER));
    hover(get(TRIGGER), get(TOOLTIP));
    act(() => vi.advanceTimersByTime(500));
    expect(find(TOOLTIP)).not.toBeNull();

    // English stat lines are explained in the German UI, too.
    hover(get(TOOLTIP), get(KEYWORD_TRIGGER));
    expect(get(KEYWORD_TOOLTIP).textContent).toContain("Einfrieren");
    hover(get(KEYWORD_TRIGGER), get(KEYWORD_TOOLTIP));
    act(() => vi.advanceTimersByTime(500));
    expect(find(TOOLTIP)).not.toBeNull();
    expect(find(KEYWORD_TOOLTIP)).not.toBeNull();

    hover(get(KEYWORD_TOOLTIP), document.body);
    act(() => vi.advanceTimersByTime(500));
    expect(find(TOOLTIP)).toBeNull();
    expect(find(KEYWORD_TOOLTIP)).toBeNull();
  });

  it("survives a tap inside a nested explanation", () => {
    renderBadge();
    act(() => get(TRIGGER).click());
    act(() => get(KEYWORD_TRIGGER).click());
    const reference = get("ingame-keyword-ref-Ailments");
    fire(reference, new MouseEvent("pointerdown", { bubbles: true }));
    act(() => reference.click());
    expect(find(TOOLTIP)).not.toBeNull();
    expect(find("ingame-keyword-card-Ailments")).not.toBeNull();
  });

  it("keeps hover-opened tooltips open once a nested term is clicked", () => {
    vi.useFakeTimers();
    renderBadge();
    hover(null, get(TRIGGER));
    hover(get(TRIGGER), get(TOOLTIP));
    hover(get(TOOLTIP), get(KEYWORD_TRIGGER));
    hover(get(KEYWORD_TRIGGER), get(KEYWORD_TOOLTIP));
    act(() => get("ingame-keyword-ref-Ailments").click());
    hover(get(KEYWORD_TOOLTIP), document.body);
    act(() => vi.advanceTimersByTime(500));
    expect(find(TOOLTIP)).not.toBeNull();
    expect(find("ingame-keyword-card-Ailments")).not.toBeNull();

    escape(document.body);
    expect(find(TOOLTIP)).toBeNull();
  });

  it("closes from the inside out with Escape and does not reopen on focus return", () => {
    renderBadge();
    act(() => get(TRIGGER).focus());
    act(() => get(KEYWORD_TRIGGER).focus());
    expect(find(KEYWORD_TOOLTIP)).not.toBeNull();

    escape(get(KEYWORD_TRIGGER));
    expect(find(KEYWORD_TOOLTIP)).toBeNull();
    expect(find(TOOLTIP)).not.toBeNull();

    escape(get(KEYWORD_TRIGGER));
    expect(find(TOOLTIP)).toBeNull();
    expect(document.activeElement).toBe(get(TRIGGER));
  });
});
