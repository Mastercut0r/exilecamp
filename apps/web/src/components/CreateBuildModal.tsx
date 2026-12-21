import type { PassiveClassDefinition } from "@poe2-planner/domain";
import { useEffect } from "react";
import type { UiMessages } from "../i18n/messages";
import { CreateBuildForm, type CreateBuildPayload } from "./CreateBuildForm";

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl shadow-black/50">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2
            id="create-build-modal-title"
            className="text-lg font-semibold text-slate-100"
          >
            {messages.createForm.modalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={messages.createForm.cancel}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            ✕
          </button>
        </div>

        <CreateBuildForm
          classes={classes}
          messages={messages}
          onSubmit={onCreate}
          onCancel={onClose}
          autoFocusName
        />
      </div>
    </div>
  );
}
