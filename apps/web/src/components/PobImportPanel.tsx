import {
  getDisplayName,
  getFocusTagLabel,
  updateBuildPlanMeta,
  updateBuildProfile,
  type BuildPlan,
  type PobImport,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import type { UiMessages } from "../i18n/messages";
import { formatPobImportNote, getPobImportCopy } from "../i18n/pob-import";
import { readPobCode, type PobReadError } from "../state/read-pob-code";
import { Button, Callout, SurfaceCard, TextInput, ToggleChip } from "./ui";

const LABEL_CLASSES =
  "mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase";

export interface PobImportPanelProps {
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onImport: (plan: BuildPlan) => void;
  readonly onClose: () => void;
}

/** Reads a PoB2 code, shows what was found and creates the build only after a confirmation. */
export function PobImportPanel({
  skills,
  supports,
  locale,
  messages,
  onImport,
  onClose,
}: PobImportPanelProps) {
  const copy = getPobImportCopy(locale);
  const [code, setCode] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState<PobReadError | null>(null);
  const [result, setResult] = useState<PobImport | null>(null);
  const codeRef = useRef<HTMLTextAreaElement | null>(null);
  /** Changes with every new code, so that a late result of an old one is dropped. */
  const requestRef = useRef(0);
  const codeId = useId();

  useEffect(
    () => () => {
      requestRef.current += 1;
    },
    [],
  );

  function changeCode(next: string) {
    requestRef.current += 1;
    setCode(next);
    setIsReading(false);
    setError(null);
  }

  async function handleRead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestRef.current += 1;
    const request = requestRef.current;
    setError(null);
    setIsReading(true);
    const reading = await readPobCode(code, {
      skills,
      supports,
      variantName: messages.supportExplorer.defaultVariantName,
    });
    if (request !== requestRef.current) return;
    setIsReading(false);
    if (reading.ok) setResult(reading.result);
    else setError(reading.error);
  }

  if (result) {
    return (
      <PobImportPreview
        result={result}
        skills={skills}
        locale={locale}
        messages={messages}
        onImport={onImport}
        onBack={() => {
          setResult(null);
          requestAnimationFrame(() => codeRef.current?.focus());
        }}
      />
    );
  }

  return (
    <form onSubmit={handleRead} className="space-y-4" noValidate>
      <p className="text-sm text-ink-secondary">{copy.hint}</p>
      <div>
        <label htmlFor={codeId} className={LABEL_CLASSES}>
          {copy.codeLabel}
        </label>
        <textarea
          ref={codeRef}
          id={codeId}
          rows={8}
          value={code}
          placeholder={copy.codePlaceholder}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => changeCode(event.target.value)}
          className="ui-inset-field w-full p-3.5 font-mono text-xs leading-relaxed break-all focus:outline-none"
        />
      </div>
      {error && (
        <Callout tone="crimson" role="alert" title={copy.errorTitle}>
          <p className="break-words">{copy.errors[error.code](error.value)}</p>
        </Callout>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onClose}>
          {messages.importExport.close}
        </Button>
        <Button type="submit" variant="primary" disabled={isReading}>
          {isReading ? copy.reading : copy.read}
        </Button>
      </div>
    </form>
  );
}

function PobImportPreview({
  result: { plan, ascendancyPointCount, focusTags, notes },
  skills,
  locale,
  messages,
  onImport,
  onBack,
}: Pick<PobImportPanelProps, "skills" | "locale" | "messages" | "onImport"> & {
  readonly result: PobImport;
  readonly onBack: () => void;
}) {
  const copy = getPobImportCopy(locale);
  const [name, setName] = useState(plan.meta.name);
  const [tagIds, setTagIds] = useState<ReadonlySet<string>>(
    () => new Set(focusTags.filter(({ isMain }) => isMain).map(({ tagId }) => tagId)),
  );
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const id = useId();
  const skillNames = useMemo(() => {
    const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
    const names = plan.skillSlots.map(({ skillId }) =>
      getDisplayName(skillsById.get(skillId!)!, locale),
    );
    return [...new Set(names)];
  }, [skills, plan, locale]);

  // The button that had the focus is gone.
  useEffect(() => headingRef.current?.focus(), []);

  function toggleTag(tagId: string) {
    const next = new Set(tagIds);
    if (!next.delete(tagId)) next.add(tagId);
    setTagIds(next);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() === "") return;
    const selected = focusTags.map(({ tagId }) => tagId).filter((tagId) => tagIds.has(tagId));
    onImport(
      updateBuildProfile(updateBuildPlanMeta(plan, { name }), { focusTags: selected }),
    );
  }

  const { className, ascendancyName, level, importedNodeIds } = plan.meta;
  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <SurfaceCard padding="md">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-xs font-semibold tracking-[0.04em] text-accent-brass-bright focus:outline-none"
        >
          {copy.previewTitle}
        </h3>
        <p className="mt-1.5 text-base font-semibold text-ink-primary">
          {[
            className,
            ...(ascendancyName ? [ascendancyName] : []),
            level === undefined ? copy.noLevel : copy.level(level),
          ].join(" · ")}
        </p>
        <p className="mt-1 text-sm text-ink-secondary">
          {[
            copy.mainNodes(importedNodeIds.length),
            copy.ascendancyPoints(ascendancyPointCount),
            copy.skills(plan.skillSlots.length),
          ].join(" · ")}
        </p>
        {skillNames.length > 0 && (
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            {skillNames.join(", ")}
          </p>
        )}
      </SurfaceCard>

      <div>
        <label htmlFor={`${id}-name`} className={LABEL_CLASSES}>
          {messages.createForm.nameLabel}
        </label>
        <TextInput
          id={`${id}-name`}
          value={name}
          aria-invalid={name.trim() === ""}
          onChange={(event) => setName(event.target.value)}
        />
        {name.trim() === "" && (
          <p role="alert" className="mt-1.5 text-xs text-accent-crimson">
            {messages.createForm.nameRequiredError}
          </p>
        )}
      </div>

      <div role="group" aria-labelledby={`${id}-tags`}>
        <h3 id={`${id}-tags`} className={LABEL_CLASSES}>
          {copy.tagsTitle}
        </h3>
        <p className="mb-2 text-xs leading-relaxed text-ink-secondary">
          {focusTags.length > 0 ? copy.tagsHint : copy.noTags}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {focusTags.map(({ tagId, nodeCount }) => {
            const label = getFocusTagLabel(tagId, locale);
            return (
              <ToggleChip
                key={tagId}
                selected={tagIds.has(tagId)}
                count={nodeCount}
                ariaLabel={copy.tagNodes(label, nodeCount)}
                onToggle={() => toggleTag(tagId)}
              >
                {label}
              </ToggleChip>
            );
          })}
        </div>
      </div>

      <Callout tone="brass" role="note" title={copy.notesTitle}>
        <ul className="list-disc space-y-1 pl-4">
          {notes.map((note) => (
            <li key={note.kind} className="break-words">
              {formatPobImportNote(note, locale)}
            </li>
          ))}
          <li>{copy.neverImported}</li>
        </ul>
      </Callout>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onBack}>
          {copy.back}
        </Button>
        <Button type="submit" variant="primary" disabled={name.trim() === ""}>
          {copy.create}
        </Button>
      </div>
    </form>
  );
}
