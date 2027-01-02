import {
  addSkillSlot,
  adoptGrantedSkill,
  createProfilePlausibilityCatalogIndex,
  analyzeMacroCombos,
  assignSkillToSlot,
  createEmptyBuildPlan,
  createSlotVariant,
  deleteSlotVariant,
  duplicateSlotVariant,
  getActiveSupportVariant,
  getDisplayName,
  getVariantTotalSocketCount,
  inferDefaultSkillFocus,
  removeSkillSlot,
  renameSlotVariant,
  resolveLocalizedText,
  setPassiveMark,
  setPassivePointLimit,
  setSlotActiveVariant,
  setSlotVariantSocketedSkills,
  setSlotVariantSupports,
  updateBuildProfile,
  updateBuildPlanMeta,
  updateSkillSlotRole,
  updateSkillSlotSocketLimit,
  type BuildPlan,
  type BuildProfileUpdate,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { POE2_CLASSES, POE2_PASSIVES } from "virtual:poe2-classes";
import { POE2_DESCRIBED_SKILLS, POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { ComboLoopView } from "./components/ComboLoopView";
import {
  CreateBuildForm,
  type CreateBuildPayload,
} from "./components/CreateBuildForm";
import { CreateBuildModal } from "./components/CreateBuildModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppErrorView } from "./components/ErrorView";
import { GermanSkillTextsContext, SkillNamesProvider } from "./components/GameText";
import { HeaderBar } from "./components/HeaderBar";
import {
  ImportExportModal,
  type ImportExportTab,
} from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
import { PassivePlanner } from "./components/PassivePlanner";
import { SupportExplorerWorkbench } from "./components/SupportExplorerWorkbench";
import { UnreadableBuildsNotice } from "./components/UnreadableBuildsNotice";
import { WorkspaceNavBar } from "./components/WorkspaceNavBar";
import { WorkspaceTabPanel } from "./components/WorkspaceTabPanel";
import { Button, SectionPanel, StatusBadge } from "./components/ui";
import { getUiMessages } from "./i18n/messages";
import { getPobImportCopy } from "./i18n/pob-import";
import { useLocale } from "./i18n/useLocale";
import { quickAddSetupSkill } from "./state/quick-add-setup-skill";
import { useBuildPersistence } from "./state/use-build-persistence";
import { useGermanSkillTexts } from "./state/use-german-skill-texts";
import { useGrantedSkills } from "./state/use-granted-skills";
import { usePlannedPassives } from "./state/use-planned-passives";
import {
  formatWorkspaceTabHash,
  isShortcutTargetEditable,
  mapNumberKeyToWorkspaceTab,
  parseWorkspaceTabFromHash,
  resolveInitialWorkspaceTab,
  resolveSupportLabSlotId,
  type WorkspaceTab,
} from "./state/workspace-navigation";
import {
  generateBuildId,
  generateSlotId,
  importBuilds,
  loadPersistedBuilds,
  loadRememberedSupportSlots,
  saveRememberedSupportSlots,
  type PersistedBuildsState,
  type RememberedSupportSlotsByBuildId,
} from "./storage/build-storage";

const SUPPORT_CATALOG = {
  skills: POE2_SKILLS,
  supports: POE2_SUPPORTS,
  passives: POE2_PASSIVES,
};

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
  return (
    <ErrorBoundary fallback={(error) => <AppErrorView error={error} />}>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  if (DevUiKitShowcase !== null && isDevUiKitRoute()) {
    return (
      <Suspense fallback={null}>
        <DevUiKitShowcase />
      </Suspense>
    );
  }

  return <LocalizedPlannerApp />;
}

function LocalizedPlannerApp() {
  const [locale, setLocale] = useLocale();
  return (
    <SkillNamesProvider skills={POE2_SKILLS} describedSkills={POE2_DESCRIBED_SKILLS}>
      <GermanSkillTextsContext.Provider value={useGermanSkillTexts(locale)}>
        <PlannerApp locale={locale} setLocale={setLocale} />
      </GermanSkillTextsContext.Provider>
    </SkillNamesProvider>
  );
}

function PlannerApp({
  locale,
  setLocale,
}: {
  readonly locale: SupportedLocale;
  readonly setLocale: (locale: SupportedLocale) => void;
}) {
  const messages = getUiMessages(locale);

  const [store, setStore] = useState<PersistedBuildsState>(() =>
    loadPersistedBuilds(),
  );
  const persistence = useBuildPersistence(store, setStore);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importExportTab, setImportExportTab] = useState<ImportExportTab | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() =>
    resolveInitialWorkspaceTab(
      typeof window !== "undefined" ? window.location.hash : "",
      store.builds.length > 0,
    ),
  );
  const [rememberedSupportSlots, setRememberedSupportSlots] =
    useState<RememberedSupportSlotsByBuildId>(() =>
      loadRememberedSupportSlots(),
    );
  /** Set by links to the ascendancies until the tree tab has shown them. */
  const [startsAtAscendancy, setStartsAtAscendancy] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const catalog = useMemo(
    () => createProfilePlausibilityCatalogIndex({
      passives: POE2_PASSIVES,
      skills: POE2_SKILLS,
      supports: POE2_SUPPORTS,
    }),
    [],
  );
  const { skillsById, supportsById } = catalog;

  const validSkillIds = useMemo(
    () => new Set(POE2_SKILLS.map((skill) => skill.id)),
    [],
  );

  useEffect(() => {
    saveRememberedSupportSlots(rememberedSupportSlots);
  }, [rememberedSupportSlots]);

  useEffect(() => {
    if (!toastMessage) return;
    const timeoutId = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(timeoutId);
  }, [toastMessage]);

  const activeBuild =
    store.builds.find((build) => build.id === store.activeBuildId) ?? null;

  const rememberedSupportSlotId =
    activeBuild !== null
      ? (rememberedSupportSlots[activeBuild.id] ?? null)
      : null;

  const resolvedSupportSlotId = useMemo(
    () =>
      activeBuild
        ? resolveSupportLabSlotId(
            activeBuild,
            rememberedSupportSlotId,
            validSkillIds,
          )
        : null,
    [activeBuild, rememberedSupportSlotId, validSkillIds],
  );

  const activeWorkbenchSlot =
    activeBuild && resolvedSupportSlotId
      ? activeBuild.skillSlots.find(
          (slot) => slot.id === resolvedSupportSlotId,
        ) ?? null
      : null;

  const activeWorkbenchSkill =
    activeWorkbenchSlot?.skillId
      ? skillsById.get(activeWorkbenchSlot.skillId) ?? null
      : null;

  const assignedSkillsCount = useMemo(() => {
    if (!activeBuild) return 0;
    return activeBuild.skillSlots.filter(
      (slot) => slot.skillId !== undefined && skillsById.has(slot.skillId),
    ).length;
  }, [activeBuild, skillsById]);

  const plannedPassives = usePlannedPassives(
    activeBuild,
    SUPPORT_CATALOG,
    activeTab === "supports" || activeTab === "macro",
  );

  const grantedSkillIds = useGrantedSkills(activeBuild, activeTab === "macro");

  const comboAnalysis = useMemo(
    () =>
      activeBuild
        ? analyzeMacroCombos(
            activeBuild,
            {
              skills: POE2_SKILLS,
              supports: POE2_SUPPORTS,
              // Part of the start bundle, so the header never waits for the tree.
              passives: catalog.passives,
            },
            {
              maxSkillSuggestions: 6,
              maxSupportSuggestions: 5,
            },
          )
        : null,
    [activeBuild, catalog],
  );

  const activeSupportLabSkillName = activeWorkbenchSkill
    ? (resolveLocalizedText(activeWorkbenchSkill.localizedName, locale) ??
      activeWorkbenchSkill.name)
    : null;

  const activeSupportLabSocketCount = activeWorkbenchSlot
    ? getVariantTotalSocketCount(getActiveSupportVariant(activeWorkbenchSlot))
    : null;

  const selectWorkspaceTab = useCallback((nextTab: WorkspaceTab) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const targetHash = formatWorkspaceTabHash(nextTab);
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, "", targetHash);
      }
    }
  }, []);

  function goToAscendancies() {
    setStartsAtAscendancy(true);
    selectWorkspaceTab("tree");
  }

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleHashChange() {
      const parsed = parseWorkspaceTabFromHash(window.location.hash);
      if (parsed !== null) {
        setActiveTab(parsed);
      }
    }

    window.addEventListener("hashchange", handleHashChange);
    window.addEventListener("popstate", handleHashChange);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("popstate", handleHashChange);
    };
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      activeBuild === null ||
      createModalOpen ||
      importExportTab !== null
    ) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isShortcutTargetEditable(event.target)) return;
      const mappedTab = mapNumberKeyToWorkspaceTab(event.key);
      if (mappedTab === null) return;
      event.preventDefault();
      selectWorkspaceTab(mappedTab);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeBuild, createModalOpen, importExportTab, selectWorkspaceTab]);

  const rememberSupportSlot = useCallback(
    (slotId: string) => {
      if (!activeBuild) return;
      const buildId = activeBuild.id;
      setRememberedSupportSlots((prev) =>
        prev[buildId] === slotId ? prev : { ...prev, [buildId]: slotId },
      );
    },
    [activeBuild],
  );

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

  function handleUpdateProfile(patch: BuildProfileUpdate) {
    updateActiveBuild((current) =>
      current === activeBuild ? updateBuildProfile(current, patch) : current,
    );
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
    selectWorkspaceTab("profile");
    showToast(messages.storage.buildCreatedToast);
  }

  function handleSelectBuild(buildId: string) {
    setStore((prev) => ({
      ...prev,
      activeBuildId: buildId,
    }));
    selectWorkspaceTab("macro");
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
          ...(variant.socketedSkillIds && variant.socketedSkillIds.length > 0
            ? { socketedSkillIds: [...variant.socketedSkillIds] }
            : {}),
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
    const deletedBuildId = activeBuild.id;
    setStore((prev) => {
      const remaining = prev.builds.filter(
        (build) => build.id !== deletedBuildId,
      );
      return {
        builds: remaining,
        activeBuildId: remaining[0]?.id ?? null,
      };
    });
    setRememberedSupportSlots((prev) => {
      if (!(deletedBuildId in prev)) return prev;
      const next = { ...prev };
      delete next[deletedBuildId];
      return next;
    });
    showToast(messages.storage.buildDeletedToast);
  }

  function handleImportSuccess(
    importedPlans: readonly BuildPlan[],
    activeBuildId: string | null,
  ) {
    setStore((prev) => importBuilds(prev, importedPlans, activeBuildId));
    selectWorkspaceTab("macro");
    showToast(messages.importExport.importSuccessToast(importedPlans.length));
  }

  function handleJumpToComboGaps() {
    selectWorkspaceTab("combos");
  }

  function handleOpenSupportLabForSlot(slotId: string) {
    rememberSupportSlot(slotId);
    selectWorkspaceTab("supports");
  }

  function handleQuickAddSetupSkill(skillId: string, skillName: string) {
    updateActiveBuild((current) =>
      quickAddSetupSkill(current, skillId, generateSlotId),
    );
    showToast(
      `${messages.storage.setupSkillAddedToastPrefix} "${skillName}" ${messages.storage.setupSkillAddedToastSuffix}`,
    );
  }

  function handleAdoptGrantedSkill(skill: SkillDefinition) {
    updateActiveBuild((current) =>
      adoptGrantedSkill(current, generateSlotId(inferDefaultSkillFocus(skill)), skill),
    );
    showToast(
      `${getDisplayName(skill, locale)} ${messages.storage.grantedSkillAddedToastSuffix}`,
    );
  }

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary has-[header[data-placement=side]]:pb-12">
      <HeaderBar
        builds={store.builds}
        activeBuildId={activeBuild?.id ?? null}
        locale={locale}
        messages={messages}
        onSelectBuild={handleSelectBuild}
        onOpenCreateModal={() => setCreateModalOpen(true)}
        onOpenImportExport={(tab) => setImportExportTab(tab)}
        onChangeLocale={setLocale}
        renderWorkspaceNav={(orientation) =>
          activeBuild !== null ? (
            <WorkspaceNavBar
              orientation={orientation}
              build={activeBuild}
              activeTab={activeTab}
              assignedSkillsCount={assignedSkillsCount}
              activeSupportLabSkillName={activeSupportLabSkillName}
              activeSupportLabSocketCount={activeSupportLabSocketCount}
              activeCombosCount={comboAnalysis?.activeSynergyCount ?? 0}
              missingCombosCount={comboAnalysis?.coreGaps.length ?? 0}
              optionalSynergiesCount={
                comboAnalysis?.optionalSynergies.length ?? 0
              }
              messages={messages}
              onSelectTab={selectWorkspaceTab}
              onJumpToComboGaps={handleJumpToComboGaps}
            />
          ) : null
        }
      />

      {persistence.unreadableBuilds !== null && (
        <UnreadableBuildsNotice
          unreadableBuilds={persistence.unreadableBuilds}
          messages={messages}
          onDiscard={() => {
            if (persistence.discardUnreadable()) {
              showToast(messages.storage.unreadableDeletedToast);
            }
          }}
          onClose={persistence.dismissUnreadable}
        />
      )}

      {persistence.saveFailed && (
        <div
          role="alert"
          className="border-b border-accent-crimson-rim/60 bg-[#2e0f0f]/85 px-4 py-2 text-center text-xs font-medium text-[#f8d8d4]"
        >
          {messages.storage.saveErrorBanner}
        </div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 sm:py-7 lg:px-8 xl:px-10">
        {activeBuild === null ? (
          <div className="mx-auto max-w-5xl space-y-6 py-2 sm:py-4">
            <div className="relative isolate space-y-3 py-4 lg:py-6">
              <img
                alt=""
                src={`${import.meta.env.BASE_URL}camp.webp`}
                className="absolute top-1/2 right-0 -z-10 hidden w-[45%] -translate-y-1/2 [mask-image:radial-gradient(ellipse_50%_50%,black_72%,transparent)] lg:block"
              />
              <StatusBadge variant="highlight">
                {messages.startscreen.badge}
              </StatusBadge>
              <h1 className="font-display text-3xl font-semibold text-ink-primary sm:text-4xl lg:text-[2.5rem]">
                {messages.startscreen.heading}
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-ink-secondary lg:max-w-[55%]">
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
                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => setImportExportTab("pob")}
                  >
                    {getPobImportCopy(locale).openButton}
                  </Button>
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => setImportExportTab("import")}
                  >
                    {messages.startscreen.openImportButton}
                  </Button>
                </div>
              </SectionPanel>
            </div>
          </div>
        ) : (
          <WorkspaceTabPanel
            activeTab={activeTab}
            buildId={activeBuild.id}
            messages={messages}
          >
            {activeTab === "profile" && (
              <BuildProfileCard
                catalog={catalog}
                onGoToBoard={() => selectWorkspaceTab("macro")}
                onGoToAscendancies={goToAscendancies}
                build={activeBuild}
                isSaved={persistence.isSaved}
                classes={POE2_CLASSES}
                locale={locale}
                messages={messages}
                onUpdateMeta={(patch) =>
                  updateActiveBuild((current) =>
                    updateBuildPlanMeta(current, patch),
                  )
                }
                onUpdateProfile={handleUpdateProfile}
                onDuplicateBuild={handleDuplicateActiveBuild}
                onExportBuild={() => setImportExportTab("export")}
                onDeleteBuild={handleDeleteActiveBuild}
              />
            )}

            {activeTab === "macro" && (
              <MacroBoard
                onUpdateProfile={handleUpdateProfile}
                onGoToProfile={() => selectWorkspaceTab("profile")}
                onGoToAscendancies={goToAscendancies}
                catalog={catalog}
                build={activeBuild}
                plannedPassives={plannedPassives}
                grantedSkillIds={grantedSkillIds}
                skills={POE2_SKILLS}
                supports={POE2_SUPPORTS}
                comboAnalysis={comboAnalysis ?? undefined}
                locale={locale}
                messages={messages}
                onAddSkill={(skillId) => {
                  const skill = skillsById.get(skillId);
                  const inferredFocus = skill
                    ? inferDefaultSkillFocus(skill)
                    : "clear";
                  updateActiveBuild((current) =>
                    addSkillSlot(current, {
                      id: generateSlotId(inferredFocus),
                      skillId,
                      ...(skill ? { skill } : {}),
                    }),
                  );
                }}
                onAssignSkill={(slotId, skillId) => {
                  const skill = skillsById.get(skillId);
                  updateActiveBuild((current) =>
                    assignSkillToSlot(
                      current,
                      slotId,
                      skillId,
                      skill ? { skill } : {},
                    ),
                  );
                }}
                onChangeSlotFocus={(slotId, focus) =>
                  updateActiveBuild((current) =>
                    updateSkillSlotRole(current, slotId, focus),
                  )
                }
                onRemoveSlot={(slotId) => {
                  updateActiveBuild((current) =>
                    removeSkillSlot(current, slotId),
                  );
                  const buildId = activeBuild.id;
                  setRememberedSupportSlots((prev) => {
                    if (prev[buildId] !== slotId) return prev;
                    const next = { ...prev };
                    delete next[buildId];
                    return next;
                  });
                }}
                onOptimizeSupports={(slot) => {
                  if (slot.skillId && skillsById.has(slot.skillId)) {
                    handleOpenSupportLabForSlot(slot.id);
                  }
                }}
              />
            )}

            {activeTab === "combos" && comboAnalysis !== null && (
              <ComboLoopView
                analysis={comboAnalysis}
                skillsById={skillsById}
                supportsById={supportsById}
                locale={locale}
                messages={messages}
                onQuickAddSetupSkill={handleQuickAddSetupSkill}
                onOpenSupportLabForSlot={handleOpenSupportLabForSlot}
                onGoToMacroBoard={() => selectWorkspaceTab("macro")}
              />
            )}

            {activeTab === "supports" &&
              (activeWorkbenchSlot !== null && activeWorkbenchSkill !== null ? (
                <SupportExplorerWorkbench
                  build={activeBuild}
                  plannedPassives={plannedPassives}
                  slot={activeWorkbenchSlot}
                  skill={activeWorkbenchSkill}
                  skills={POE2_SKILLS}
                  supports={POE2_SUPPORTS}
                  resourcePassives={catalog.passives}
                  locale={locale}
                  messages={messages}
                  onBackToMacroBoard={() => selectWorkspaceTab("macro")}
                  onSelectSlot={rememberSupportSlot}
                  onChangeSlotFocus={(slotId, focus) =>
                    updateActiveBuild((current) =>
                      updateSkillSlotRole(current, slotId, focus),
                    )
                  }
                  onChangeSlotSocketLimit={(slotId, socketLimit) =>
                    updateActiveBuild((current) =>
                      updateSkillSlotSocketLimit(current, slotId, socketLimit),
                    )
                  }
                  onUpdateSlotSupports={(slotId, variantId, supportIds) =>
                    updateActiveBuild((current) =>
                      setSlotVariantSupports(
                        current,
                        slotId,
                        variantId,
                        supportIds,
                        {
                          defaultVariantName:
                            messages.supportExplorer.defaultVariantName,
                        },
                      ),
                    )
                  }
                  onUpdateSlotSocketedSkills={(
                    slotId,
                    variantId,
                    socketedSkillIds,
                  ) =>
                    updateActiveBuild((current) =>
                      setSlotVariantSocketedSkills(
                        current,
                        slotId,
                        variantId,
                        socketedSkillIds,
                        {
                          defaultVariantName:
                            messages.supportExplorer.defaultVariantName,
                        },
                      ),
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
                      duplicateSlotVariant(
                        current,
                        slotId,
                        sourceVariantId,
                        {
                          id: newVariantId,
                        },
                      ),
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
                <SectionPanel
                  aria-labelledby="support-lab-empty-heading"
                  title={
                    <span id="support-lab-empty-heading">
                      {messages.navigation.tabSupports}
                    </span>
                  }
                  padding="md"
                >
                  <div className="max-w-xl space-y-4">
                    <h3 className="text-lg font-semibold text-ink-primary">
                      {messages.navigation.supportLabEmptyTitle}
                    </h3>
                    <p className="text-sm leading-relaxed text-ink-secondary">
                      {messages.navigation.supportLabEmptyDescription}
                    </p>
                    <div>
                      <Button
                        variant="primary"
                        onClick={() => selectWorkspaceTab("macro")}
                      >
                        {messages.navigation.supportLabEmptyCta}
                      </Button>
                    </div>
                  </div>
                </SectionPanel>
              ))}

            {activeTab === "tree" && (
              <PassivePlanner
                key={activeBuild.id}
                build={activeBuild}
                skills={POE2_SKILLS}
                supports={POE2_SUPPORTS}
                passives={POE2_PASSIVES}
                locale={locale}
                onMark={(nodeId, priority) =>
                  updateActiveBuild((current) =>
                    setPassiveMark(current, nodeId, priority),
                  )
                }
                onPointLimit={(limit) =>
                  updateActiveBuild((current) =>
                    setPassivePointLimit(current, limit),
                  )
                }
                onUpdateBuild={updateActiveBuild}
                onAdoptSkill={handleAdoptGrantedSkill}
                startAtAscendancy={startsAtAscendancy}
                onStarted={() => setStartsAtAscendancy(false)}
                onGoToProfile={() => selectWorkspaceTab("profile")}
                onGoToMacroBoard={() => selectWorkspaceTab("macro")}
              />
            )}
          </WorkspaceTabPanel>
        )}
      </main>

      <footer className="mt-12 border-t border-border-hairline px-4 py-4 text-xs text-ink-muted sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="leading-relaxed">
            <span className="font-display font-bold text-ink-secondary">Exile Camp</span>
            {" · "}{messages.footer.disclaimer}
          </p>
          <div className="flex shrink-0 items-center gap-3 font-mono">
            <a
              href="https://github.com/Mastercut0r/exilecamp/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-accent-brass-bright"
            >
              {messages.footer.licenseLabel}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://github.com/Mastercut0r/exilecamp"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-accent-brass-bright"
            >
              {messages.footer.githubLabel}
            </a>
          </div>
        </div>
      </footer>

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
          builds={store.builds}
          initialTab={importExportTab}
          skills={POE2_SKILLS}
          supports={POE2_SUPPORTS}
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
          className="ui-popover-frame fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-6rem)] items-center gap-2 px-4 py-2.5 text-sm font-medium text-accent-brass-bright"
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
