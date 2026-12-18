import { G } from "../ui/tokens";
import React from "react";
import { HelpCircle } from "lucide-react";
import InfoBubble from "../ui/InfoBubble";
import { Button, Pill, SaveState } from "../ui/kit";
import type { ProjectSaveStatus } from "../runtime/storage/projectSyncState";
import { IconCalc } from "../ui/ToolIcons";
import { TOOL_ICONS } from "../ui/toolIconRegistry";
import { trackLocalProductEvent } from "../runtime/projectServices";

type WorkspaceTool = {
  id: string;
  label: string;
  checked: boolean;
  component: React.ComponentType<{ toolId: string; onPrint: (mode?: "client" | "internal") => void }>;
};

type WorkspaceMainProps = {
  openOnboarding: () => void;
  tools: WorkspaceTool[];
  active: string;
  hasSavedData: boolean;
  saveState: { status: ProjectSaveStatus; label: string; detail: string };
  onRetrySave: () => void;
  onUseCloudCopy: () => void;
  onKeepBothCopies: () => void;
  onUseLocalCopy?: () => void;
  conflictBusy: boolean;
  activeTrackTools: WorkspaceTool[];
  renderedTools?: WorkspaceTool[];
  activeProjectId: string;
  projectResetToken: number;
  printTool: (id: string, mode?: "client" | "internal") => void;
  current?: WorkspaceTool;
};

export default function WorkspaceMain({
  openOnboarding,
  tools,
  active,
  hasSavedData,
  saveState,
  onRetrySave,
  onUseCloudCopy,
  onKeepBothCopies,
  onUseLocalCopy,
  conflictBusy,
  activeTrackTools,
  renderedTools,
  activeProjectId,
  projectResetToken,
  printTool,
  current,
}: WorkspaceMainProps) {
  const mountedTools = renderedTools || activeTrackTools;
  const completedToolRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    if (!hasSavedData || !active) return;
    const eventKey = `${activeProjectId}:${active}`;
    if (completedToolRef.current.has(eventKey)) return;
    completedToolRef.current.add(eventKey);
    trackLocalProductEvent({
      name: "tool.completed_first_step",
      projectId: activeProjectId,
      toolId: active,
      payload: {hasSavedData: true},
    });
  }, [active, activeProjectId, hasSavedData]);

  const included = tools.find((tool) => tool.id === active)?.checked;


  return (
    <div data-workspace-main data-active-tool={active}>
      <div data-tour-id="workspace" style={{maxWidth: 1350, marginInline: "auto"}}>
        <div className="studio-tool-title mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {(() => { const Icon = TOOL_ICONS[current?.id ?? "calc"] || IconCalc; return <Icon c={G} s={18} />; })()}
            <h1 className="m-0 text-title font-semibold">{current?.label}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={included ? "brand" : "neutral"} dot>
              {included ? "Incluida en propuesta" : "No incluida"}
            </Pill>
            <SaveState saveState={saveState} onRetrySave={onRetrySave}
              onUseCloudCopy={onUseCloudCopy} onKeepBothCopies={onKeepBothCopies} onUseLocalCopy={onUseLocalCopy} conflictBusy={conflictBusy} />
            <InfoBubble toolId={active} />
            <Button
              variant="ghost"
              size="icon"
              onClick={openOnboarding}
              title="Recorrido por el estudio"
              aria-label="Recorrido por el estudio"
            >
              <HelpCircle size={16} />
            </Button>
          </div>
        </div>

        {mountedTools.map((tool) => {
          const Component = tool.component;
          return (
            <div className="studio-tool-surface" key={`${activeProjectId}-${projectResetToken}-${tool.id}`} style={{display: active === tool.id ? "block" : "none"}}>
              <Component toolId={tool.id} onPrint={(mode) => printTool(tool.id, mode)} />
            </div>
          );
        })}


      </div>
    </div>
  );
}
