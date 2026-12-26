import {
  MAX_SUPPORT_VARIANTS,
  getActiveSupportVariant,
  normalizeSupportIds,
  type BuildPlan,
  type CreateSlotVariantParams,
  type DuplicateSlotVariantParams,
  type SetSlotActiveSupportsOptions,
  type SupportVariant,
} from "./build-plan-types.js";

function createUniqueVariantId(
  existingVariants: readonly SupportVariant[],
  preferredId?: string,
): string {
  const baseId = preferredId?.trim() || "variant-1";
  let uniqueId = baseId;
  let suffix = 2;
  while (existingVariants.some((variant) => variant.id === uniqueId)) {
    uniqueId = `${baseId}-${suffix}`;
    suffix += 1;
  }
  return uniqueId;
}

/**
 * Adds a new named support variant to a skill slot (up to `MAX_SUPPORT_VARIANTS`).
 * If the slot had no variants yet or `params.activate` is true, marks the new variant active.
 */
export function createSlotVariant(
  plan: BuildPlan,
  slotId: string,
  params: CreateSlotVariantParams,
): BuildPlan {
  const trimmedName = params.name.trim();
  if (trimmedName.length === 0) return plan;

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (slot.variants.length >= MAX_SUPPORT_VARIANTS) return slot;

    const normalizedSocketedSkillIds = params.socketedSkillIds
      ? normalizeSupportIds(params.socketedSkillIds)
      : [];

    const createdVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        params.id ?? `variant-${slot.variants.length + 1}`,
      ),
      name: trimmedName,
      supportIds: params.supportIds ? normalizeSupportIds(params.supportIds) : [],
      ...(normalizedSocketedSkillIds.length > 0
        ? { socketedSkillIds: normalizedSocketedSkillIds }
        : {}),
    };

    const existingActive = getActiveSupportVariant(slot);
    const nextActiveId =
      params.activate || !existingActive
        ? createdVariant.id
        : existingActive.id;

    changed = true;
    return {
      ...slot,
      activeVariantId: nextActiveId,
      variants: [...slot.variants, createdVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Duplicates an existing support variant within a skill slot (up to `MAX_SUPPORT_VARIANTS`).
 * By default, keeps the slot's current `activeVariantId` unchanged so the user can tweak
 * the duplicate safely before adopting it into the Macro Board.
 */
export function duplicateSlotVariant(
  plan: BuildPlan,
  slotId: string,
  sourceVariantId: string,
  params: DuplicateSlotVariantParams = {},
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (slot.variants.length >= MAX_SUPPORT_VARIANTS) return slot;

    const source = slot.variants.find((variant) => variant.id === sourceVariantId);
    if (!source) return slot;

    const customName = params.name?.trim();
    const copyName =
      customName && customName.length > 0
        ? customName
        : `${source.name} (${slot.variants.length + 1})`;

    const duplicatedVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        params.id ?? `variant-${slot.variants.length + 1}`,
      ),
      name: copyName,
      supportIds: [...source.supportIds],
      ...(source.socketedSkillIds && source.socketedSkillIds.length > 0
        ? { socketedSkillIds: [...source.socketedSkillIds] }
        : {}),
    };

    const existingActive = getActiveSupportVariant(slot);
    const nextActiveId =
      params.activate || !existingActive
        ? duplicatedVariant.id
        : existingActive.id;

    changed = true;
    return {
      ...slot,
      activeVariantId: nextActiveId,
      variants: [...slot.variants, duplicatedVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Renames an existing support variant on a skill slot. Blank names are ignored.
 */
export function renameSlotVariant(
  plan: BuildPlan,
  slotId: string,
  variantId: string,
  nextName: string,
): BuildPlan {
  const trimmedName = nextName.trim();
  if (trimmedName.length === 0) return plan;

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    const target = slot.variants.find((variant) => variant.id === variantId);
    if (!target || target.name === trimmedName) return slot;

    changed = true;
    return {
      ...slot,
      variants: slot.variants.map((variant) =>
        variant.id === variantId ? { ...variant, name: trimmedName } : variant,
      ),
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Removes a support variant from a skill slot.
 * If the removed variant was active, falls back to the first remaining variant (or `undefined`).
 */
export function deleteSlotVariant(
  plan: BuildPlan,
  slotId: string,
  variantId: string,
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (!slot.variants.some((variant) => variant.id === variantId)) return slot;

    const remaining = slot.variants.filter((variant) => variant.id !== variantId);
    const nextActiveId =
      slot.activeVariantId === variantId
        ? remaining[0]?.id
        : (slot.activeVariantId ?? remaining[0]?.id);

    changed = true;
    return {
      id: slot.id,
      role: slot.role,
      ...(slot.skillId ? { skillId: slot.skillId } : {}),
      ...(nextActiveId ? { activeVariantId: nextActiveId } : {}),
      variants: remaining,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Marks one of a skill slot's existing support variants as the active variant
 * used by the Macro Board, combo analysis, and build-wide support overview.
 */
export function setSlotActiveVariant(
  plan: BuildPlan,
  slotId: string,
  variantId: string,
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (!slot.variants.some((variant) => variant.id === variantId)) return slot;
    if (slot.activeVariantId === variantId) return slot;

    changed = true;
    return {
      ...slot,
      activeVariantId: variantId,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Updates the support list of a specific variant in a skill slot without
 * changing which variant is active on the Macro Board.
 * If `variantId` is omitted (or the slot has no matching variant yet), creates
 * an initial default variant when `supportIds` is non-empty and marks it active.
 */
export function setSlotVariantSupports(
  plan: BuildPlan,
  slotId: string,
  variantId: string | undefined,
  supportIds: readonly string[],
  options: SetSlotActiveSupportsOptions = {},
): BuildPlan {
  const normalizedIds = normalizeSupportIds(supportIds);

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;

    const targetVariant =
      variantId !== undefined
        ? slot.variants.find((variant) => variant.id === variantId)
        : getActiveSupportVariant(slot);

    if (targetVariant) {
      const sameSupports =
        targetVariant.supportIds.length === normalizedIds.length &&
        targetVariant.supportIds.every((id, index) => id === normalizedIds[index]);
      if (sameSupports) {
        return slot;
      }
      changed = true;
      return {
        ...slot,
        variants: slot.variants.map((variant) =>
          variant.id === targetVariant.id
            ? { ...variant, supportIds: normalizedIds }
            : variant,
        ),
      };
    }

    if (normalizedIds.length === 0) {
      return slot;
    }

    const baseVariantName = options.defaultVariantName?.trim() || "Default";
    const createdVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        options.defaultVariantId ?? "variant-1",
      ),
      name: baseVariantName,
      supportIds: normalizedIds,
    };

    const existingActive = getActiveSupportVariant(slot);
    changed = true;
    return {
      ...slot,
      activeVariantId: existingActive ? existingActive.id : createdVariant.id,
      variants: [...slot.variants, createdVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Updates the active skill IDs socketed inside a Meta skill variant without
 * modifying its regular `supportIds` or changing which variant is active.
 * If no matching variant exists yet and `socketedSkillIds` is non-empty,
 * creates an initial default variant and marks it active.
 */
export function setSlotVariantSocketedSkills(
  plan: BuildPlan,
  slotId: string,
  variantId: string | undefined,
  socketedSkillIds: readonly string[],
  options: SetSlotActiveSupportsOptions = {},
): BuildPlan {
  const normalizedIds = normalizeSupportIds(socketedSkillIds);

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;

    const targetVariant =
      variantId !== undefined
        ? slot.variants.find((variant) => variant.id === variantId)
        : getActiveSupportVariant(slot);

    if (targetVariant) {
      const existingIds = targetVariant.socketedSkillIds ?? [];
      const sameSocketedSkills =
        existingIds.length === normalizedIds.length &&
        existingIds.every((id, index) => id === normalizedIds[index]);
      if (sameSocketedSkills) {
        return slot;
      }
      changed = true;
      return {
        ...slot,
        variants: slot.variants.map((variant) => {
          if (variant.id !== targetVariant.id) return variant;
          const nextVariant: SupportVariant = {
            id: variant.id,
            name: variant.name,
            supportIds: variant.supportIds,
            ...(normalizedIds.length > 0
              ? { socketedSkillIds: normalizedIds }
              : {}),
          };
          return nextVariant;
        }),
      };
    }

    if (normalizedIds.length === 0) {
      return slot;
    }

    const baseVariantName = options.defaultVariantName?.trim() || "Default";
    const createdVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        options.defaultVariantId ?? "variant-1",
      ),
      name: baseVariantName,
      supportIds: [],
      socketedSkillIds: normalizedIds,
    };

    const existingActive = getActiveSupportVariant(slot);
    changed = true;
    return {
      ...slot,
      activeVariantId: existingActive ? existingActive.id : createdVariant.id,
      variants: [...slot.variants, createdVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}
