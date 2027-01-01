import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type {
  GeneratedSupportsDataset,
  SupportDefinition,
} from "./data-types.js";
import {
  SUPPORT_DESIRED_EFFECTS,
  getSupportDesiredEffectLabel,
  getSupportDesiredEffects,
  getSupportSpeedEffectProfile,
  hasCloseRangeDamageEffect,
  hasFarRangeDamageEffect,
  hasPositiveSpeedEffect,
  hasRageGenerationEffect,
  hasUnconditionalMeleeHitRageGeneration,
  matchesAnyDesiredEffect,
  supportHasDesiredEffect,
} from "./support-effects.js";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SUPPORTS_DATA: GeneratedSupportsDataset = JSON.parse(
  readFileSync(
    resolve(CURRENT_DIR, "../../../data/generated/supports.json"),
    "utf8",
  ),
) as GeneratedSupportsDataset;

function requireSupportByName(name: string): SupportDefinition {
  const found = SUPPORTS_DATA.supports.find((support) => support.name === name);
  if (!found) {
    throw new Error(`Expected support "${name}" in generated dataset`);
  }
  return found;
}

describe("support-effects reusable desired-effect signals (#147)", () => {
  it("exposes EN and DE labels for all three initial desired effects", () => {
    expect(SUPPORT_DESIRED_EFFECTS).toEqual([
      "speed",
      "rageGeneration",
      "closeRangeDamage",
    ]);

    expect(getSupportDesiredEffectLabel("speed", "en")).toBe("Speed");
    expect(getSupportDesiredEffectLabel("speed", "de")).toBe("Tempo");
    expect(getSupportDesiredEffectLabel("rageGeneration", "en")).toBe(
      "Generate Rage",
    );
    expect(getSupportDesiredEffectLabel("rageGeneration", "de")).toBe(
      "Rausch erzeugen",
    );
    expect(getSupportDesiredEffectLabel("closeRangeDamage", "en")).toBe(
      "Close-Range Damage",
    );
    expect(getSupportDesiredEffectLabel("closeRangeDamage", "de")).toBe(
      "Schaden aus nächster Nähe",
    );
  });

  it("identifies positive attack, cast, and skill speed while excluding penalties and non-action speeds", () => {
    for (const name of [
      "Rapid Attacks I",
      "Rapid Attacks II",
      "Frantic Rapid Attacks",
      "Cadence",
      "Crescendo II",
      "Ferocity",
      "Hit and Run",
      "Rage III",
      "Rapid Casting I",
      "Rapid Casting II",
      "Streamlined Rounds",
    ]) {
      expect(hasPositiveSpeedEffect(requireSupportByName(name)), name).toBe(
        true,
      );
    }

    for (const name of [
      "Heavy Swing",
      "Considered Casting",
      "Multishot I",
      "Spell Echo",
      "Crescendo I",
      "Ancestral Crescendo",
      "Rage I",
      "Rage II",
      "Bloodthirst",
      "Mobility",
      "Nimble Reload",
      "Projectile Acceleration",
      "Bidding I",
      "Vilenta's Propulsion",
      "Close Combat I",
    ]) {
      expect(hasPositiveSpeedEffect(requireSupportByName(name)), name).toBe(
        false,
      );
    }
  });

  it("requires an actual Rage source and excludes pure Rage consumers or scalers", () => {
    for (const name of [
      "Rage I",
      "Rage II",
      "Rage III",
      "Bloodthirst",
      "Inner Rage",
      "Relentless Rage",
      "Raging Cry",
      "Helbrym's Hide",
      "Medved's Felling",
    ]) {
      expect(hasRageGenerationEffect(requireSupportByName(name)), name).toBe(
        true,
      );
    }

    for (const name of [
      "Rageforged I",
      "Rageforged II",
      "Enraged Warcry I",
      "Enraged Warcry II",
      "Prototype Seventeen",
      "Tacati's Ire",
      "Rapid Attacks I",
    ]) {
      expect(hasRageGenerationEffect(requireSupportByName(name)), name).toBe(
        false,
      );
    }
  });

  it("detects true close-range damage bonuses and excludes Longshot, Lockdown, and movement/knockback supports", () => {
    for (const name of ["Close Combat I", "Close Combat II"]) {
      expect(hasCloseRangeDamageEffect(requireSupportByName(name)), name).toBe(
        true,
      );
    }

    for (const name of [
      "Longshot I",
      "Longshot II",
      "Lockdown",
      "Momentum",
      "Arms Length",
      "Knockback",
      "Overreach",
      "Spar",
      "Heavy Swing",
    ]) {
      expect(hasCloseRangeDamageEffect(requireSupportByName(name)), name).toBe(
        false,
      );
    }
  });

  it("combines multiple signals per variant deterministically (e.g. Rage III has both speed and rageGeneration)", () => {
    const rageI = requireSupportByName("Rage I");
    const rageIII = requireSupportByName("Rage III");
    const closeCombatI = requireSupportByName("Close Combat I");

    expect(getSupportDesiredEffects(rageI)).toEqual(["rageGeneration"]);
    expect(getSupportDesiredEffects(rageIII)).toEqual([
      "speed",
      "rageGeneration",
    ]);
    expect(getSupportDesiredEffects(closeCombatI)).toEqual([
      "closeRangeDamage",
    ]);

    expect(supportHasDesiredEffect(rageIII, "speed")).toBe(true);
    expect(supportHasDesiredEffect(rageIII, "rageGeneration")).toBe(true);
    expect(supportHasDesiredEffect(rageIII, "closeRangeDamage")).toBe(false);
    expect(matchesAnyDesiredEffect(rageI, [])).toBe(true);
    expect(matchesAnyDesiredEffect(rageI, ["speed"])).toBe(false);
    expect(matchesAnyDesiredEffect(rageI, ["speed", "rageGeneration"])).toBe(
      true,
    );
  });

  it("distinguishes attack vs cast speed, conditional speed, far-range damage, and unconditional melee-hit Rage generation (#148)", () => {
    const rapidAttacksI = requireSupportByName("Rapid Attacks I");
    const rapidCastingI = requireSupportByName("Rapid Casting I");
    const rageI = requireSupportByName("Rage I");
    const rageIII = requireSupportByName("Rage III");
    const bloodthirst = requireSupportByName("Bloodthirst");
    const innerRage = requireSupportByName("Inner Rage");
    const relentlessRage = requireSupportByName("Relentless Rage");
    const rageforgedI = requireSupportByName("Rageforged I");
    const closeCombatI = requireSupportByName("Close Combat I");
    const longshotI = requireSupportByName("Longshot I");
    const longshotII = requireSupportByName("Longshot II");

    expect(getSupportSpeedEffectProfile(rapidAttacksI)).toEqual({
      hasPositiveSpeed: true,
      appliesToAttack: true,
      appliesToCast: false,
      isConditional: false,
      conditionKind: "none",
    });
    expect(getSupportSpeedEffectProfile(rapidCastingI)).toEqual({
      hasPositiveSpeed: true,
      appliesToAttack: false,
      appliesToCast: true,
      isConditional: false,
      conditionKind: "none",
    });
    expect(getSupportSpeedEffectProfile(rageI)).toEqual({
      hasPositiveSpeed: false,
      appliesToAttack: false,
      appliesToCast: false,
      isConditional: false,
      conditionKind: "none",
    });
    expect(getSupportSpeedEffectProfile(rageIII)).toEqual({
      hasPositiveSpeed: true,
      appliesToAttack: true,
      appliesToCast: false,
      isConditional: true,
      conditionKind: "whileNotAtMaxRage",
    });

    expect(hasUnconditionalMeleeHitRageGeneration(rageI)).toBe(true);
    expect(hasUnconditionalMeleeHitRageGeneration(rageIII)).toBe(true);
    expect(hasUnconditionalMeleeHitRageGeneration(bloodthirst)).toBe(false);
    expect(hasUnconditionalMeleeHitRageGeneration(innerRage)).toBe(false);
    expect(hasUnconditionalMeleeHitRageGeneration(relentlessRage)).toBe(false);
    expect(hasUnconditionalMeleeHitRageGeneration(rageforgedI)).toBe(false);

    expect(hasFarRangeDamageEffect(longshotI)).toBe(true);
    expect(hasFarRangeDamageEffect(longshotII)).toBe(true);
    expect(hasFarRangeDamageEffect(closeCombatI)).toBe(false);
  });
});
