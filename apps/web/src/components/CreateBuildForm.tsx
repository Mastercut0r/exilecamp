import type { PassiveClassDefinition } from "@poe2-planner/domain";
import { useState, type FormEvent } from "react";
import type { UiMessages } from "../i18n/messages";

export interface CreateBuildPayload {
  readonly name: string;
  readonly className: string;
  readonly ascendancyName?: string;
}

interface CreateBuildFormProps {
  readonly classes: readonly PassiveClassDefinition[];
  readonly messages: UiMessages;
  readonly onSubmit: (payload: CreateBuildPayload) => void;
  readonly onCancel?: () => void;
  readonly autoFocusName?: boolean;
}

export function CreateBuildForm({
  classes,
  messages,
  onSubmit,
  onCancel,
  autoFocusName = false,
}: CreateBuildFormProps) {
  const defaultClass = classes[0]?.name ?? "Druid";
  const [name, setName] = useState("");
  const [className, setClassName] = useState(defaultClass);
  const [ascendancyName, setAscendancyName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  const selectedClass = classes.find((item) => item.name === className);
  const ascendancies = selectedClass?.ascendancies ?? [];

  function handleClassChange(nextClass: string) {
    setClassName(nextClass);
    const nextClassDef = classes.find((item) => item.name === nextClass);
    if (
      ascendancyName &&
      !(nextClassDef?.ascendancies.includes(ascendancyName) ?? false)
    ) {
      setAscendancyName("");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setNameError(messages.createForm.nameRequiredError);
      return;
    }

    onSubmit({
      name: trimmed,
      className,
      ...(ascendancyName ? { ascendancyName } : {}),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label
          htmlFor="create-build-name"
          className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
        >
          {messages.createForm.nameLabel}
        </label>
        <input
          id="create-build-name"
          type="text"
          value={name}
          autoFocus={autoFocusName}
          placeholder={messages.createForm.namePlaceholder}
          onChange={(event) => {
            setName(event.target.value);
            if (nameError) setNameError(null);
          }}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 transition focus:border-amber-400 focus:outline-none"
        />
        {nameError && (
          <p role="alert" className="mt-1.5 text-xs text-rose-400">
            {nameError}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="create-build-class"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            {messages.createForm.classLabel}
          </label>
          <select
            id="create-build-class"
            value={className}
            onChange={(event) => handleClassChange(event.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 transition focus:border-amber-400 focus:outline-none"
          >
            {classes.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="create-build-ascendancy"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            {messages.createForm.ascendancyLabel}
          </label>
          <select
            id="create-build-ascendancy"
            value={ascendancyName}
            onChange={(event) => setAscendancyName(event.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 transition focus:border-amber-400 focus:outline-none"
          >
            <option value="">{messages.createForm.ascendancyNone}</option>
            {ascendancies.map((asc) => (
              <option key={asc} value={asc}>
                {asc}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
          >
            {messages.createForm.cancel}
          </button>
        )}
        <button
          type="submit"
          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
        >
          {messages.createForm.submitCreate}
        </button>
      </div>
    </form>
  );
}
