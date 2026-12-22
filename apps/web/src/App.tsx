import {
  addSkillSlot,
  assignSkillToSlot,
  clearSkillSlot,
  createEmptyBuildPlan,
  createSlotVariant,
  deleteSlotVariant,
  duplicateSlotVariant,
  ensureDefaultRoleSlots,
  removeSkillSlot,
  renameSlotVariant,
  setSlotActiveVariant,
  setSlotVariantSupports,
  toggleFocusTag,
  updateBuildPlanMeta,
  updateSkillSlotRole,
  type BuildPlan,
} from "@poe2-planner/domain";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { BuildProfileCard } from "./components/BuildProfileCard";
import {
  CreateBuildForm,
  type CreateBuildPayload,
} from "./components/CreateBuildForm";
import { CreateBuildModal } from "./components/CreateBuildModal";
import { HeaderBar } from "./components/HeaderBar";
import { ImportExportModal } from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
import { SupportExplorerWorkbench } from "./components/SupportExplorerWorkbench";
import { Button, SectionPanel, StatusBadge } from "./components/ui";
import { getUiMessages } from "./i18n/messages";
import { useLocale } from "./i18n/useLocale";
import { quickAddSetupSkill } from "./state/quick-add-setup-skill";
import {
  appendImportedBuild,
  generateBuildId,
  generateSlotId,
  loadPersistedBuilds,
  savePersistedBuilds,
  type PersistedBuildsState,
} from "./storage/build-storage";

const DevUiKitShowcase = import.meta.env.DEV
  ? lazy(() =>
      import("./components/ui/UiKitShowcase").then((mod) => ({
        default: mod.UiKitShowcase,
      })),
    )
  : null;

function isDevUiKitRoute(): boolean {
  if (!import.meta.env.DEV || typeof window === "undefined") {
    return false;
  }
  return new URLSearchParams(window.location.search).has("ui-kit");
}

export function App() {
  if (DevUiKitShowcase !== null && isDevUiKitRoute()) {
    return (
      <Suspense fallback={null}>
        <DevUiKitShowcase />
      </Suspense>
    );
  }

  return <PlannerApp />;
}

function PlannerApp() {
  const [locale, setLocale] = useLocale();
  const messages = getUiMessages(locale);

  const [store, setStore] = useState<PersistedBuildsState>(() =>
    loadPersistedBuilds(),
  );
  const [storageSaveError, setStorageSaveError] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importExportTab, setImportExportTab] = useState<
    "import" | "export" | null
  >(null);
  const [activeWorkbenchSlotId, setActiveWorkbenchSlotId] = useState<
    string | null
  >(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const skillsById = useMemo(
    () => new Map(POE2_SKILLS.map((skill) => [skill.id, skill])),
    [],
  );

  useEffect(() => {
    const saved = savePersistedBuilds(store);
    setStorageSaveError(!saved);
  }, [store]);

  useEffect(() => {
    if (!toastMessage) return;
    const timeoutId = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(timeoutId);
  }, [toastMessage]);

  const activeBuild =
    store.builds.find((build) => build.id === store.activeBuildId) ??
    store.builds[0] ??
    null;

  const activeWorkbenchSlot =
    activeBuild && activeWorkbenchSlotId
      ? activeBuild.skillSlots.find(
          (slot) => slot.id === activeWorkbenchSlotId,
        ) ?? null
      : null;

  const activeWorkbenchSkill =
    activeWorkbenchSlot?.skillId
      ? skillsById.get(activeWorkbenchSlot.skillId) ?? null
      : null;

  useEffect(() => {
    setActiveWorkbenchSlotId(null);
  }, [activeBuild?.id]);

  useEffect(() => {
    if (
      activeWorkbenchSlotId !== null &&
      (!activeWorkbenchSlot || !activeWorkbenchSkill)
    ) {
      setActiveWorkbenchSlotId(null);
    }
  }, [activeWorkbenchSlotId, activeWorkbenchSlot, activeWorkbenchSkill]);

  function showToast(text: string) {
    setToastMessage(text);
  }

  function updateActiveBuild(updater: (current: BuildPlan) => BuildPlan) {
    if (!activeBuild) return;
    setStore((prev) => ({
      ...prev,
      builds: prev.builds.map((build) =>
        build.id === activeBuild.id ? updater(build) : build,
      ),
    }));
  }

  function handleCreateBuild(payload: CreateBuildPayload) {
    const created = createEmptyBuildPlan({
      id: generateBuildId(),
      name: payload.name,
      className: payload.className,
      ascendancyName: payload.ascendancyName,
    });

    setStore((prev) => ({
      builds: [...prev.builds, created],
      activeBuildId: created.id,
    }));
    setCreateModalOpen(false);
    showToast(messages.storage.buildCreatedToast);
  }

  function handleSelectBuild(buildId: string) {
    setStore((prev) => ({
      ...prev,
      activeBuildId: buildId,
    }));
  }

  function handleDuplicateActiveBuild() {
    if (!activeBuild) return;
    const copy: BuildPlan = {
      ...activeBuild,
      id: generateBuildId(),
      meta: {
        ...activeBuild.meta,
        name: `${activeBuild.meta.name} (Copy)`,
        importedNodeIds: [...activeBuild.meta.importedNodeIds],
      },
      focusTags: [...activeBuild.focusTags],
      skillSlots: activeBuild.skillSlots.map((slot) => ({
        ...slot,
        variants: slot.variants.map((variant) => ({
          ...variant,
          supportIds: [...variant.supportIds],
        })),
      })),
    };

    setStore((prev) => ({
      builds: [...prev.builds, copy],
      activeBuildId: copy.id,
    }));
    showToast(messages.storage.buildDuplicatedToast);
  }

  function handleDeleteActiveBuild() {
    if (!activeBuild) return;
    setStore((prev) => {
      const remaining = prev.builds.filter(
        (build) => build.id !== activeBuild.id,
      );
      return {
        builds: remaining,
        activeBuildId: remaining[0]?.id ?? null,
      };
    });
    showToast(messages.storage.buildDeletedToast);
  }

  function handleImportSuccess(importedPlan: BuildPlan) {
    setStore((prev) => {
      const { builds, insertedBuild } = appendImportedBuild(
        prev.builds,
        importedPlan,
      );
      return {
        builds,
        activeBuildId: insertedBuild.id,
      };
    });
    setImportExportTab(null);
    showToast(messages.importExport.importSuccessToast);
  }

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      <HeaderBar
        builds={store.builds}
        activeBuildId={activeBuild?.id ?? null}
        locale={locale}
        messages={messages}
        onSelectBuild={handleSelectBuild}
        onOpenCreateModal={() => setCreateModalOpen(true)}
        onOpenImportExport={(tab) => setImportExportTab(tab)}
        onChangeLocale={setLocale}
      />

      {storageSaveError && (
        <div
          role="alert"
          className="border-b border-accent-crimson-rim/60 bg-[#2e0f0f]/85 px-4 py-2 text-center text-xs font-medium text-[#f8d8d4]"
        >
          {messages.storage.saveErrorBanner}
        </div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
        {activeBuild === null ? (
          <div className="mx-auto max-w-5xl space-y-8 py-4 sm:py-8">
            <div className="space-y-3">
              <StatusBadge variant="highlight">
                {messages.startscreen.badge}
              </StatusBadge>
              <h1 className="text-3xl font-semibold tracking-tight text-ink-primary sm:text-4xl">
                {messages.startscreen.heading}
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-ink-secondary">
                {messages.startscreen.description}
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
              <SectionPanel
                title={messages.startscreen.createCardTitle}
                subtitle={messages.startscreen.createCardSubtitle}
                padding="md"
              >
                <CreateBuildForm
                  classes={POE2_CLASSES}
                  messages={messages}
                  onSubmit={handleCreateBuild}
                />
              </SectionPanel>

              <SectionPanel
                as="aside"
                title={messages.startscreen.orImportTitle}
                padding="md"
                className="flex flex-col"
                bodyClassName="flex flex-1 flex-col justify-between gap-6"
              >
                <p className="text-sm leading-relaxed text-ink-secondary">
                  {messages.startscreen.orImportDescription}
                </p>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => setImportExportTab("import")}
                >
                  {messages.startscreen.openImportButton}
                </Button>
              </SectionPanel>
            </div>
          </div>
        ) : activeWorkbenchSlot !== null && activeWorkbenchSkill !== null ? (
          <SupportExplorerWorkbench
            build={activeBuild}
            slot={activeWorkbenchSlot}
            skill={activeWorkbenchSkill}
            skills={POE2_SKILLS}
            supports={POE2_SUPPORTS}
            locale={locale}
            messages={messages}
            onBackToMacroBoard={() => setActiveWorkbenchSlotId(null)}
            onSelectSlot={(slotId) => setActiveWorkbenchSlotId(slotId)}
            onUpdateSlotSupports={(slotId, variantId, supportIds) =>
              updateActiveBuild((current) =>
                setSlotVariantSupports(current, slotId, variantId, supportIds, {
                  defaultVariantName:
                    messages.supportExplorer.defaultVariantName,
                }),
              )
            }
            onCreateVariant={(slotId, variantId, name) =>
              updateActiveBuild((current) =>
                createSlotVariant(current, slotId, {
                  id: variantId,
                  name,
                }),
              )
            }
            onDuplicateVariant={(slotId, sourceVariantId, newVariantId) =>
              updateActiveBuild((current) =>
                duplicateSlotVariant(current, slotId, sourceVariantId, {
                  id: newVariantId,
                }),
              )
            }
            onRenameVariant={(slotId, variantId, nextName) =>
              updateActiveBuild((current) =>
                renameSlotVariant(current, slotId, variantId, nextName),
              )
            }
            onDeleteVariant={(slotId, variantId) =>
              updateActiveBuild((current) =>
                deleteSlotVariant(current, slotId, variantId),
              )
            }
            onActivateVariant={(slotId, variantId, variantName) => {
              updateActiveBuild((current) =>
                setSlotActiveVariant(current, slotId, variantId),
              );
              showToast(
                `${messages.storage.variantActivatedToastPrefix} "${variantName}" ${messages.storage.variantActivatedToastSuffix}`,
              );
            }}
          />
        ) : (
          <div className="space-y-6">
            <BuildProfileCard
              build={activeBuild}
              classes={POE2_CLASSES}
              locale={locale}
              messages={messages}
              onUpdateMeta={(patch) =>
                updateActiveBuild((current) =>
                  updateBuildPlanMeta(current, patch),
                )
              }
              onToggleFocusTag={(tagId) =>
                updateActiveBuild((current) => toggleFocusTag(current, tagId))
              }
              onClearAllFocusTags={() =>
                updateActiveBuild((current) => ({
                  ...current,
                  focusTags: [],
                }))
              }
              onDuplicateBuild={handleDuplicateActiveBuild}
              onExportBuild={() => setImportExportTab("export")}
              onDeleteBuild={handleDeleteActiveBuild}
            />

            <MacroBoard
              build={activeBuild}
              skills={POE2_SKILLS}
              supports={POE2_SUPPORTS}
              locale={locale}
              messages={messages}
              onCreateDefaultSlots={() => {
                updateActiveBuild((current) =>
                  ensureDefaultRoleSlots(current, (role) =>
                    generateSlotId(role),
                  ),
                );
                showToast(messages.storage.defaultSlotsCreatedToast);
              }}
              onAddEmptySlot={(role) =>
                updateActiveBuild((current) =>
                  addSkillSlot(current, {
                    id: generateSlotId(role),
                    role,
                  }),
                )
              }
              onAddSlotWithSkill={(role, skillId) =>
                updateActiveBuild((current) =>
                  addSkillSlot(current, {
                    id: generateSlotId(role),
                    role,
                    skillId,
                  }),
                )
              }
              onQuickAddSetupSkill={(skillId, skillName) => {
                updateActiveBuild((current) =>
                  quickAddSetupSkill(current, skillId, generateSlotId),
                );
                showToast(
                  `${messages.storage.setupSkillAddedToastPrefix} "${skillName}" ${messages.storage.setupSkillAddedToastSuffix}`,
                );
              }}
              onAssignSkill={(slotId, skillId) =>
                updateActiveBuild((current) =>
                  assignSkillToSlot(current, slotId, skillId),
                )
              }
              onChangeSlotRole={(slotId, role) =>
                updateActiveBuild((current) =>
                  updateSkillSlotRole(current, slotId, role),
                )
              }
              onClearSkillSlot={(slotId) =>
                updateActiveBuild((current) => clearSkillSlot(current, slotId))
              }
              onRemoveSlot={(slotId) =>
                updateActiveBuild((current) => removeSkillSlot(current, slotId))
              }
              onOptimizeSupports={(slot) => {
                if (slot.skillId && skillsById.has(slot.skillId)) {
                  setActiveWorkbenchSlotId(slot.id);
                }
              }}
            />
          </div>
        )}
      </main>

      {createModalOpen && (
        <CreateBuildModal
          classes={POE2_CLASSES}
          messages={messages}
          onCreate={handleCreateBuild}
          onClose={() => setCreateModalOpen(false)}
        />
      )}

      {importExportTab !== null && (
        <ImportExportModal
          activeBuild={activeBuild}
          initialTab={importExportTab}
          locale={locale}
          messages={messages}
          onImportSuccess={handleImportSuccess}
          onClose={() => setImportExportTab(null)}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="ui-popover-frame fixed right-4 bottom-4 z-50 flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-accent-brass-bright"
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-brass-bright shadow-[0_0_6px_rgba(227,200,136,0.75)]"
          />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
