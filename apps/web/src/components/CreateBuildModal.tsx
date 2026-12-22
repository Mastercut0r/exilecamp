import type { PassiveClassDefinition } from "@poe2-planner/domain";
import { useEffect } from "react";
import type { UiMessages } from "../i18n/messages";
import { CreateBuildForm, type CreateBuildPayload } from "./CreateBuildForm";
import { Button } from "./ui";

interface CreateBuildModalProps {
  readonly classes: readonly PassiveClassDefinition[];
  readonly messages: UiMessages;
  readonly onCreate: (payload: CreateBuildPayload) => void;
  readonly onClose: () => void;
}

export function CreateBuildModal({
  classes,
  messages,
  onCreate,
  onClose,
}: CreateBuildModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-build-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-border-brass/80 bg-surface-elevated shadow-[inset_0_0_0_1px_#0d0b08,0_20px_50px_rgba(0,0,0,0.8)]">
        <div className="ui-panel-header flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
          <h2
            id="create-build-modal-title"
            className="font-display text-sm font-semibold tracking-[0.08em] text-accent-brass-bright uppercase"
          >
            {messages.createForm.modalTitle}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={messages.createForm.cancel}
            className="!px-2"
          >
            ✕
          </Button>
        </div>

        <div className="p-5 sm:p-6">
          <CreateBuildForm
            classes={classes}
            messages={messages}
            onSubmit={onCreate}
            onCancel={onClose}
            autoFocusName
          />
        </div>
      </div>
    </div>
  );
}
