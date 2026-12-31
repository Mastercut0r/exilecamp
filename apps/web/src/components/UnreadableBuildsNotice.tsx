import { useState } from "react";
import type { UiMessages } from "../i18n/messages";
import type { UnreadableBuilds } from "../storage/build-storage";
import { Button, Callout } from "./ui";

interface UnreadableBuildsNoticeProps {
  readonly unreadableBuilds: UnreadableBuilds;
  readonly messages: UiMessages;
  readonly onDiscard: () => void;
  readonly onClose: () => void;
}

/** One stored state per line. The planner writes its states without line breaks. */
function downloadRawTexts(rawTexts: readonly string[]) {
  const blob = new Blob([rawTexts.join("\n")], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "poe2-builds-raw-data.json";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function UnreadableBuildsNotice({
  unreadableBuilds,
  messages,
  onDiscard,
  onClose,
}: UnreadableBuildsNoticeProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { rawTexts, secured } = unreadableBuilds;
  const text = messages.storage;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
      <Callout
        tone="crimson"
        role="alert"
        title={text.unreadableTitle}
        dataTestId="unreadable-builds-notice"
      >
        <p className="max-w-4xl">
          {secured ? text.unreadableSecured : text.unreadableNotSecured}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {confirmingDelete ? (
            <>
              <span className="font-medium text-[#f8d8d4]">
                {text.unreadableDeletePrompt}
              </span>
              <Button variant="danger" size="sm" onClick={onDiscard}>
                {messages.profile.deleteConfirmAction}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmingDelete(false)}
              >
                {messages.profile.cancel}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => downloadRawTexts(rawTexts)}>
                {text.unreadableDownload}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmingDelete(true)}
              >
                {secured
                  ? text.unreadableDeleteBackup
                  : text.unreadableDeleteRaw}
              </Button>
              <Button variant="ghost" size="sm" onClick={onClose}>
                {text.unreadableClose}
              </Button>
            </>
          )}
        </div>
      </Callout>
    </div>
  );
}
