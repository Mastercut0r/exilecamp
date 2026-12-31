import type { PassiveClassDefinition } from "@poe2-planner/domain";
import { useState, type FormEvent } from "react";
import type { UiMessages } from "../i18n/messages";
import { Button, Select, TextInput } from "./ui";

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
          className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
        >
          {messages.createForm.nameLabel}
        </label>
        <TextInput
          id="create-build-name"
          value={name}
          autoFocus={autoFocusName}
          placeholder={messages.createForm.namePlaceholder}
          onChange={(event) => {
            setName(event.target.value);
            if (nameError) setNameError(null);
          }}
        />
        {nameError && (
          <p role="alert" className="mt-1.5 text-xs text-accent-crimson">
            {nameError}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="create-build-class"
            className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
          >
            {messages.createForm.classLabel}
          </label>
          <Select
            id="create-build-class"
            fullWidth
            value={className}
            onChange={(event) => handleClassChange(event.target.value)}
          >
            {classes.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label
            htmlFor="create-build-ascendancy"
            className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
          >
            {messages.createForm.ascendancyLabel}
          </label>
          <Select
            id="create-build-ascendancy"
            aria-describedby={ascendancyName ? undefined : "create-build-ascendancy-hint"}
            fullWidth
            value={ascendancyName}
            onChange={(event) => setAscendancyName(event.target.value)}
          >
            <option value="">{messages.createForm.ascendancyNone}</option>
            {ascendancies.map((asc) => (
              <option key={asc} value={asc}>
                {asc}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {!ascendancyName && (
        <p id="create-build-ascendancy-hint" className="text-xs text-ink-secondary">
          {messages.createForm.ascendancyHint}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {messages.createForm.cancel}
          </Button>
        )}
        <Button type="submit" variant="primary">
          {messages.createForm.submitCreate}
        </Button>
      </div>
    </form>
  );
}
