import type { ReactNode } from "react";
import type { UiMessages } from "../i18n/messages";
import type { WorkspaceTab } from "../state/workspace-navigation";
import { ErrorBoundary } from "./ErrorBoundary";
import { ErrorNotice } from "./ErrorView";

interface WorkspaceTabPanelProps {
  readonly activeTab: WorkspaceTab;
  readonly buildId: string;
  readonly messages: UiMessages;
  readonly children: ReactNode;
}

/** Contains errors of the active tab. Another tab or build gets a fresh try. */
export function WorkspaceTabPanel({
  activeTab,
  buildId,
  messages,
  children,
}: WorkspaceTabPanelProps) {
  return (
    <div
      role="tabpanel"
      id={`workspace-tabpanel-${activeTab}`}
      aria-labelledby={`workspace-tab-${activeTab}`}
    >
      <ErrorBoundary
        resetKey={`${activeTab}:${buildId}`}
        fallback={(error) => (
          <ErrorNotice scope="tab" error={error} messages={messages} />
        )}
      >
        {children}
      </ErrorBoundary>
    </div>
  );
}
