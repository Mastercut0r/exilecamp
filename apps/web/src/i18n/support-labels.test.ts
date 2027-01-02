import { describe, expect, it } from "vitest";
import rawSupports from "../../../../data/generated/supports.json";
import { getStageLabel, getSupportLabel, translateSupportLabel } from "./support-labels";

const labels = [
  ...new Set(
    rawSupports.supports.flatMap(({ effects, drawbacks }) =>
      [...effects, ...drawbacks].map(({ label }) => label),
    ),
  ),
];
const words = (text: string) => text.toLowerCase().match(/[a-zäöüß]+/g) ?? [];
const numbers = (text: string) =>
  (text.replaceAll(",", ".").match(/\d+(?:\.\d+)?/g) ?? []).sort();

describe("German texts for effects and drawbacks of supports (#408)", () => {
  it.each([
    ["+30% more Damage", "+30 % mehr Schaden"],
    ["-50% less Cold & Fire Damage", "50 % weniger Kälte- und Feuerschaden"],
    ["-30% less Hit Damage after Chaining", "30 % weniger Trefferschaden nach dem Verketten"],
    ["+25% increased Speed", "+25 % erhöhte Geschwindigkeit"],
    ["+25% Gain as Lightning Damage", "+25 % als extra Blitzschaden"],
    ["Generates Charges / Rage", "Erzeugt Ladungen / Rausch"],
    ["Consumes Power Charge", "Verbraucht Energie-Ladung"],
    ["Never Freeze", "Kann nicht einfrieren"],
    ["Adds a cooldown", "Fügt eine Abklingzeit hinzu"],
    ["Applies Exposure for 8s", "Verursacht Anfälligkeit für 8 s"],
    ["+1 Chains", "+1 Verkettung"],
    ["+2 Chains", "+2 Verkettungen"],
    ["1.5s cooldown/interval", "1,5 s Abklingzeit/Intervall"],
  ])("shows %s as %s", (label, german) => {
    expect(getSupportLabel(label, "de")).toBe(german);
  });

  it("keeps every label in English", () => {
    expect(labels.map((label) => getSupportLabel(label, "en"))).toEqual(labels);
  });

  it("stays English as a whole if a part is unknown", () => {
    for (const label of ["+30% more Frobnication", "-5% less Damage after Lunch", "+3 Frogs"]) {
      expect(getSupportLabel(label, "de")).toBe(label);
    }
  });

  it("never mixes both languages and keeps all numbers", () => {
    /** Written the same in both languages. */
    const shared = new Set(
      ["skill", "gem", "totems", "chance", "maximum", "bonus", "minute", "in", "i", "s"],
    );
    const mixed = labels.flatMap((label) => {
      const german = translateSupportLabel(label);
      if (!german) return [];
      const english = new Set(words(label));
      const left = words(german).filter((word) => english.has(word) && !shared.has(word));
      const sameNumbers = numbers(label).join() === numbers(german).join();
      return left.length > 0 || !sameNumbers ? [`${label} => ${german}`] : [];
    });
    expect(mixed).toEqual([]);
  });

  it("translates all drawbacks, because a card shows each of them", () => {
    const drawbacks = rawSupports.supports.flatMap((support) =>
      support.drawbacks.map(({ label }) => label),
    );
    expect(drawbacks.filter((label) => !translateSupportLabel(label))).toEqual([]);
  });

  // Mostly internal names of the game data. Cards show the description instead of them.
  it("lists the labels that stay English", () => {
    const english = labels
      .filter((label) => !translateSupportLabel(label))
      .map((label) => label.replace(/\d+(?:\.\d+)?/g, "#"));
    expect([...new Set(english)].sort()).toMatchInlineSnapshot(`
      [
        "#% chance to fire # additional Projectiles per Wildshard stack",
        "% Chance Trigger Flesh Chunks On Applying Bleed",
        "% Chance Trigger Flesh Chunks On Slice",
        "% Chance Trigger Flesh Chunks On Windblade Stack Hit",
        "Ancestral Call Strike Is Ancestral Boosted",
        "Apply Attack Projectile Weakness % On Knockback",
        "Approaching Storms Movement Speed +% Final",
        "Armour Explosion",
        "Arms Length Knockback Distance +% Final",
        "Bone Spire Trigger On Hit",
        "Catalysing Elements Triggers Elemental Discharge",
        "Chance % To Double Effect Of Removing Charges",
        "Chance To Load A Bolt On Killing An Enemy %",
        "Chance To Not Consume Corpse %",
        "Chilly Blades Chilled Ground Radius: #",
        "Companion Evasion Rating + Per # Summoner Evasion Rating",
        "Conditional Skill Additional Usages After Meeting Requirement",
        "Conditional Skill Additional Usages Duration Ms",
        "Consume Armour Break To Trigger Battershout Explosion",
        "Consume Armour Break To Trigger Rune Forged Blades",
        "Consume Enemy Freeze To Trigger Morrigan Ward",
        "Consume Enemy Fully Broken Armour To Trigger Armour Implosion",
        "Consume Ignite Freeze Shock On Hit To Trigger Elemental Discharge",
        "Consume X Frenzy Charge To Create Chilled Ground Around Buried Blades",
        "Crater Trigger Fissure On Landing",
        "Crossbow Attack % Chance To Not Consume Ammo",
        "Curse Triggers Decaying Hex",
        "Curse Triggers Wasting Hex",
        "Deal Thorns Damage On Hit For X Hits After Thorns Trigger",
        "Deal Thorns Damage Twice On Hit For X Hits After Thorns Trigger",
        "Deatheater Consume Up To X Corpses On Entering Stealth",
        "Decay Decay Inflicted +% Final",
        "Electrocute Lineage Triggers Explosion",
        "Energy Generated +%",
        "Entering Readied Stance Guard Duration X Ms",
        "Evasion +% While Performing Action Per # Ms Attack Time",
        "Executioner Gain One Rare Monster Mod On Kill Ms",
        "Executioner Gain Two Rare Monster Mod On Kill Ms",
        "Explosive Growth Trigger Explosion On Plant Growth",
        "Extract Up To X Additional Impale Stacks On Hit",
        "Fan The Flames Trigger Explosion On Hit Vs Ignited Enemies",
        "Gain % Of Maximum Life As Guard On Entering Readied Stance",
        "Generic Knockback Distance Limit",
        "Glacier Ice Crystal Maximum Life +% Final",
        "Guard On Stun Guard Duration Ms",
        "Hatching Elementals Triggered On Shatter",
        "Hazard Rearm Surpassing % Chance",
        "Hide Of Helbrym Gain Guard From % Of Damage Taken",
        "Hide Of Helbrym Guard Duration Ms",
        "Holy Descent Consecrated Ground Base Duration Ms",
        "Holy Descent Consecrated Ground On Landing Radius",
        "Ice Crystal Explosion Impales X Times On Hit",
        "Ignite Proliferation Radius: #",
        "Impact Shockwave Base Non Slam Aftershock On Heavy Stun Radius",
        "Inflict Impale X Times On Hit",
        "Instability On Critical % Chance",
        "Knights Legacy Heavy Stun Threshold +% Final While Performing Action",
        "Minion Cathas Brilliance Blind Aura Radius: #",
        "Minion Elemental Resistance %",
        "Minion Fire Damage Resistance %",
        "Mothers Declaration Intimidate Enemies When They Enter Your Presence Base Duration Ms",
        "Nova Skills Cast At Target Location",
        "Number Of Additional Uses Before Expiry",
        "Number Of Dual Cascade Aftershocks",
        "Number Of Runic Aftershocks Allowed",
        "Poison Clouds Trigger Cloud Of Vipers",
        "Projectiles Nova",
        "Repeat Last Step Of Combo Attack",
        "Shade All Elemental Resistance %",
        "Shade Maximum Life +% Final",
        "Shock Nearby Enemy Base Area Of Effect Radius: #",
        "Shocking Leap Shocked Ground Radius: #",
        "Skill Consume Corpse Within X Units On Use",
        "Skill Consume Up To X Corpses On Use",
        "Skill Triggers Reprieve On Skill Use",
        "Steadfast Ailment Threshold +% Final While Channelling",
        "Steadfast Stun Threshold +% Final While Channelling",
        "Storm Base Movement Speed",
        "Supported Skill Triggers Living Lightning On Dealing Lightning Damage",
        "Tempered Valour % Armour To Apply To Elemental Damage",
        "Tempered Valour Deflection Rating % Of Evasion Rating",
        "Totem Elemental Resistance %",
        "Totem Maximum All Elemental Resistances %",
        "Transfer Hexes To X Nearby Enemies On Kill",
        "Tricksters Shard Trigger Fractured Self On Cast",
        "Trigger Ballistic Ice Chunks On Killing Frozen Enemy",
        "Trigger Blood Nova On Attack Hit",
        "Trigger Bone Shrapnel Explosion On Killing Pinned Enemy",
        "Trigger Brambleslam On Slam",
        "Trigger Caltrops At End Of Projectile Flight",
        "Trigger Destructive Escape On Entering Stealth",
        "Trigger Doom Blast When Curse Is Removed",
        "Trigger Doom Blast When Target Is Killed",
        "Trigger Empowered Fire Explosion On Kill",
        "Trigger Haemocrystals On Hit Vs Bleeding Enemy",
        "Trigger Mana Flare On Cast If On Full Mana And Mana Cost",
        "Trigger Mana Flare On Crit",
        "Trigger Poison Spore Pustule",
        "Trigger Pummel On Heavy Stun",
        "Trigger Shocked Ground On Mark Activate",
        "Trigger Skills Refund Half Energy Spent Chance %",
        "Trigger Solerais Spite Orb On Hit Vs Ignited Enemies",
        "Trigger Volatile Shades Explosion On Shade Death",
        "Triggers Burning Runes On Placing Ground Rune",
        "Vaal Lineage Trigger Detonate On Landing",
        "Warcry Triggers Corrupting Cry",
        "Warcry Triggers Paquates Pact",
      ]
    `);
  });
});

describe("stages of a support (#459)", () => {
  it("names Lineage in German and keeps everything else", () => {
    expect(getStageLabel("Esh's Radiance · Lineage", "de")).toBe("Esh's Radiance · Abstammung");
    expect(getStageLabel("Lineage", "de")).toBe("Abstammung");
    expect(getStageLabel("II", "de")).toBe("II");
    expect(getStageLabel("Esh's Radiance · Lineage", "en")).toBe("Esh's Radiance · Lineage");
  });
});
