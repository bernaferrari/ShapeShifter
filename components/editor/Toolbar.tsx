"use client";

import React from "react";
import { ChevronDown, Pause, Play, Redo2, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppleKeyboard } from "@/components/ui/kbd";
import { useTheme } from "@/components/theme-provider";
import { useEditorStore } from "@/lib/store/editorStore";
import { useTimelineViewSettings } from "./timeline/timelineViewSettings";
import { formatTimelineTime } from "./timeline/timelineScale";
import { DEMO_INFOS } from "@/lib/pathshift/demoProjects";
import { ExportDialog } from "./ExportDialog";
import { DocumentSaveStatus, type DocumentAutosave } from "./DocumentSaveStatus";
import { BooleanMenuItems } from "./BooleanOperations";

export interface EditorPanelVisibility {
  layers: boolean;
  inspector: boolean;
  timeline: boolean;
  rulers: boolean;
}

interface ToolbarProps {
  onExport: (type: string) => void;
  onLoadSample: (index: number) => void;
  onTogglePlay: () => void;
  showPlayback?: boolean;
  onOpenSVGImport: (newArtboard?: boolean) => void;
  onShowHelp: () => void;
  onOpenCommand: () => void;
  onOpenAgentTools?: () => void;
  onOpenRecovery?: () => void;
  onNewProject: () => void;
  onTogglePanel: (panel: keyof EditorPanelVisibility) => void;
  panels: EditorPanelVisibility;
  autosave: DocumentAutosave;
  resetAllViews: () => void;
  isPlaying: boolean;
  isActionMode: boolean;
  editingSide: "from" | "to";
  setEditingSide: (side: "from" | "to") => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * The top bar recedes: one main menu holds every document command, the title
 * says where you are, and the only persistent actions are Play and Export.
 */
export function Toolbar({
  onExport,
  onLoadSample,
  onTogglePlay,
  showPlayback = true,
  onOpenSVGImport,
  onShowHelp,
  onOpenCommand,
  onOpenAgentTools,
  onOpenRecovery,
  onNewProject,
  onTogglePanel,
  panels,
  autosave,
  resetAllViews,
  isPlaying,
  isActionMode,
  editingSide,
  setEditingSide,
  undo,
  redo,
  canUndo,
  canRedo,
}: ToolbarProps) {
  const vector = useEditorStore((state) => state.vector);
  const shapeKeyframeTimes = useShapeKeyframeTimes();
  const apple = useAppleKeyboard();

  return (
    <header
      aria-label="Editor toolbar"
      className="relative grid h-11 shrink-0 max-sm:gap-0 max-sm:px-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] border-b bg-background pl-2 pr-1.5 text-foreground"
    >
      <div className="flex min-w-0 items-center gap-1">
        <MainMenu
          onExport={onExport}
          onLoadSample={onLoadSample}
          onOpenSVGImport={onOpenSVGImport}
          onShowHelp={onShowHelp}
          onOpenCommand={onOpenCommand}
          onOpenAgentTools={onOpenAgentTools}
          onOpenRecovery={onOpenRecovery}
          onNewProject={onNewProject}
          onTogglePanel={onTogglePanel}
          panels={panels}
          resetAllViews={resetAllViews}
          isActionMode={isActionMode}
          undo={undo}
          redo={redo}
          canUndo={canUndo}
          canRedo={canRedo}
        />
        <div className="flex min-w-0 items-center gap-1">
          {autosave.status !== "restoring" && (
            <DocumentTitleField value={vector?.name || "Untitled"} />
          )}
          <span
            className={
              autosave.status === "error" || autosave.status === "conflict"
                ? "contents"
                : "hidden sm:contents"
            }
          >
            <DocumentSaveStatus autosave={autosave} />
          </span>
        </div>
      </div>

      <div className="hidden items-center justify-center gap-2 md:flex">
        {!isActionMode && (
          <button
            type="button"
            onClick={onOpenCommand}
            aria-label="Quick actions"
            aria-keyshortcuts="Meta+K Control+K"
            className="hidden h-8 w-52 items-center gap-2 rounded-lg border border-border bg-secondary/60 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:flex"
          >
            <Search aria-hidden className="size-3.5" />
            Quick actions
            <kbd
              aria-hidden
              className="ml-auto rounded border bg-background px-1.5 py-0.5 font-sans text-[10px]"
            >
              {apple ? "⌘ K" : "Ctrl K"}
            </kbd>
          </button>
        )}
        {isActionMode && (
          <>
            <span className="hidden text-[12px] text-muted-foreground lg:inline">
              {shapeKeyframeTimes ? "Editing shape keyframe" : "Editing morph shape"}
            </span>
            <div
              role="radiogroup"
              aria-label={shapeKeyframeTimes ? "Shape keyframe" : "Editing side"}
              className="flex items-center rounded-lg bg-muted p-0.5"
            >
              {(["from", "to"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  role="radio"
                  aria-checked={editingSide === side}
                  onClick={() => setEditingSide(side)}
                  className={cn(
                    "h-7 rounded-md px-3 text-[12px] font-medium tabular-nums transition-colors",
                    editingSide === side
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {shapeKeyframeTimes
                    ? shapeKeyframeTimes[side]
                    : side === "from"
                      ? "Start"
                      : "End"}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center justify-end gap-1.5 max-sm:gap-1">
        <div className="flex items-center">
          <HistoryButton
            label="Undo"
            shortcut={apple ? "⌘Z" : "Ctrl Z"}
            onClick={undo}
            disabled={!canUndo}
          >
            <Undo2 className="size-[18px] md:size-4" />
          </HistoryButton>
          <HistoryButton
            label="Redo"
            shortcut={apple ? "⇧⌘Z" : "Ctrl Shift Z"}
            onClick={redo}
            disabled={!canRedo}
          >
            <Redo2 className="size-[18px] md:size-4" />
          </HistoryButton>
        </div>
        {showPlayback && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="sm"
                  className="relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[7px] h-8 min-w-11 gap-1.5 px-2.5 text-xs sm:min-w-[76px]"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? "Pause" : "Play"}
                />
              }
            >
              {isPlaying ? (
                <Pause className="size-4 fill-current" strokeWidth={0} />
              ) : (
                <Play className="size-4 translate-x-px fill-current" strokeWidth={0} />
              )}
              <span className="hidden sm:inline">{isPlaying ? "Pause" : "Play"}</span>
            </TooltipTrigger>
            <TooltipContent>
              {isPlaying ? "Pause" : "Play"} <Kbd>Space</Kbd>
            </TooltipContent>
          </Tooltip>
        )}
        <ExportDialog>
          <Button
            variant="secondary"
            size="sm"
            className="relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[7px] h-8 px-2 sm:px-3.5 text-[12px] font-medium"
          >
            Export
          </Button>
        </ExportDialog>
      </div>
    </header>
  );
}

/**
 * While a path keyframe is being edited, the two sides are real moments on the
 * timeline, so they are labeled with their times instead of an abstract Start/End.
 */
function useShapeKeyframeTimes() {
  const block = useEditorStore((state) =>
    state.isActionMode
      ? state.animation.blocks.find(
          (item) => item.id === state.selectedBlockIds[0] && item.propertyName === "pathData",
        )
      : undefined,
  );
  const unit = useTimelineViewSettings((state) => state.unit);
  const fps = useTimelineViewSettings((state) => state.fps);
  if (!block) return null;
  return {
    from: formatTimelineTime(block.startTime, unit, fps),
    to: formatTimelineTime(block.endTime, unit, fps),
  };
}

/** Larger touch targets on phones, which have no keyboard shortcuts. */
function HistoryButton({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-9 text-muted-foreground hover:text-foreground md:size-8 pointer-coarse:size-11"
            onClick={onClick}
            disabled={disabled}
            aria-label={label}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>
        {label} <Kbd>{shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/** The active artboard's name, renamed in place: Enter commits, Escape cancels. */
function DocumentTitleField({ value }: { value: string }) {
  const [draft, setDraft] = React.useState(value);
  const cancelBlur = React.useRef(false);
  React.useEffect(() => setDraft(value), [value]);

  const commit = () => {
    const next = draft.trim();
    if (cancelBlur.current || !next || next === value) {
      cancelBlur.current = false;
      setDraft(value);
      return;
    }
    const store = useEditorStore.getState();
    if (store.frames.some((frame) => frame.id === store.selectedFrameId))
      store.renameFrame(store.selectedFrameId, next);
    else store.updateVector({ name: next });
  };

  return (
    <input
      value={draft}
      maxLength={80}
      spellCheck={false}
      aria-label="Artboard name"
      title="Rename"
      onChange={(event) => setDraft(event.currentTarget.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          cancelBlur.current = true;
          event.currentTarget.blur();
        }
      }}
      className="h-7 w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-1.5 text-[13px] font-medium tracking-tight text-foreground outline-none transition-[background-color,border-color,box-shadow] field-sizing-content max-w-48 hover:bg-muted/60 focus:border-input focus:bg-background focus:ring-2 focus:ring-ring/20"
    />
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <span className="ml-1.5 text-muted-foreground opacity-80">{children}</span>;
}

function MainMenu({
  onExport,
  onLoadSample,
  onOpenSVGImport,
  onShowHelp,
  onOpenCommand,
  onOpenAgentTools,
  onOpenRecovery,
  onNewProject,
  onTogglePanel,
  panels,
  resetAllViews,
  isActionMode,
  undo,
  redo,
  canUndo,
  canRedo,
}: Pick<
  ToolbarProps,
  | "onExport"
  | "onLoadSample"
  | "onOpenSVGImport"
  | "onShowHelp"
  | "onOpenCommand"
  | "onOpenAgentTools"
  | "onOpenRecovery"
  | "onNewProject"
  | "onTogglePanel"
  | "panels"
  | "resetAllViews"
  | "isActionMode"
  | "undo"
  | "redo"
  | "canUndo"
  | "canRedo"
>) {
  const apple = useAppleKeyboard();
  const { theme, setTheme } = useTheme();
  const activeFrameId = useEditorStore(
    (state) => state.frames.find((frame) => frame.id === state.selectedFrameId)?.id,
  );
  const addLayer = useEditorStore((state) => state.addLayer);
  const reverseSelectedLayer = useEditorStore((state) => state.reverseSelectedLayer);
  const shiftSelectedLayer = useEditorStore((state) => state.shiftSelectedLayer);
  const autoFixSelectedLayer = useEditorStore((state) => state.autoFixSelectedLayer);
  const previewPrepareForMorph = useEditorStore((state) => state.previewPrepareForMorph);
  const splitSelectedCommand = useEditorStore((state) => state.splitSelectedCommand);
  const setSelectedCommandAsFirst = useEditorStore((state) => state.setSelectedCommandAsFirst);
  const deleteSelectedPoint = useEditorStore((state) => state.deleteSelectedPoint);
  const deleteSelectedSubPath = useEditorStore((state) => state.deleteSelectedSubPath);
  const extractSelectedSubPathToNewLayer = useEditorStore(
    (state) => state.extractSelectedSubPathToNewLayer,
  );
  const isRepeating = useEditorStore((state) => state.isRepeating);
  const playbackMode = useEditorStore((state) => state.playbackMode);
  const isSlowMotion = useEditorStore((state) => state.isSlowMotion);
  const toggleRepeating = useEditorStore((state) => state.toggleRepeating);
  const toggleSlowMotion = useEditorStore((state) => state.toggleSlowMotion);

  const handleAutoFix = () => {
    if (previewPrepareForMorph()) {
      toast.message("Review the morph in the inspector, then Apply or Cancel");
      return;
    }
    if (autoFixSelectedLayer()) toast.success("Paths made compatible");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Main menu"
            className="flex h-8 items-center gap-1 rounded-md pl-1 pr-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-popup-open:bg-muted data-popup-open:text-foreground"
          />
        }
      >
        <span className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
          <img src="/icon.svg" width={24} height={24} alt="" />
        </span>
        <ChevronDown className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem onClick={onOpenCommand}>
          Quick actions…
          <DropdownMenuShortcut>{apple ? "⌘K" : "Ctrl K"}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>File</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-56">
            <DropdownMenuItem onClick={onNewProject}>New project…</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onOpenSVGImport(true)}>
              Import SVG as artboard…
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onOpenSVGImport()}>
              Import SVG, XML or project…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onExport("json")}>
              Save Pathshift project
            </DropdownMenuItem>
            {onOpenRecovery && (
              <DropdownMenuItem onClick={onOpenRecovery}>Version history…</DropdownMenuItem>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Edit</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-60">
            <DropdownMenuItem onClick={undo} disabled={!canUndo}>
              Undo
              <DropdownMenuShortcut>{apple ? "⌘Z" : "Ctrl Z"}</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={redo} disabled={!canRedo}>
              Redo
              <DropdownMenuShortcut>{apple ? "⇧⌘Z" : "Ctrl Shift Z"}</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => addLayer("path")}>New path layer</DropdownMenuItem>
            <DropdownMenuItem onClick={() => addLayer("group")}>New group</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Path</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-60">
                <DropdownMenuItem onClick={handleAutoFix}>
                  Make morph-compatible
                  <DropdownMenuShortcut>⇧F</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    reverseSelectedLayer();
                    toast.success("Reversed");
                  }}
                >
                  Reverse direction
                  <DropdownMenuShortcut>⇧R</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => shiftSelectedLayer(1)}>
                  Shift start point forward
                  <DropdownMenuShortcut>⇧S</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => shiftSelectedLayer(-1)}>
                  Shift start point back
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => extractSelectedSubPathToNewLayer?.()}
                  disabled={!extractSelectedSubPathToNewLayer}
                >
                  Extract subpath to layer
                </DropdownMenuItem>
                {isActionMode && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => splitSelectedCommand()}>
                      Split segment
                      <DropdownMenuShortcut>X</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setSelectedCommandAsFirst()}>
                      Set as first point
                      <DropdownMenuShortcut>F</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => deleteSelectedPoint()}>
                      Delete points
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => deleteSelectedSubPath()}>
                      Delete subpaths
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Combine</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-60">
                <BooleanMenuItems />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>View</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-56">
            <DropdownMenuCheckboxItem
              checked={panels.layers}
              onCheckedChange={() => onTogglePanel("layers")}
            >
              Layers
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={panels.inspector}
              onCheckedChange={() => onTogglePanel("inspector")}
            >
              Properties
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={panels.timeline}
              onCheckedChange={() => onTogglePanel("timeline")}
            >
              Timeline
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={panels.rulers}
              onCheckedChange={() => onTogglePanel("rulers")}
            >
              Rulers
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked={isRepeating} onCheckedChange={toggleRepeating}>
              Loop playback
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={playbackMode === "back-and-forth"}
              onCheckedChange={(checked) =>
                useEditorStore.getState().setPlaybackMode(checked ? "back-and-forth" : "forward")
              }
            >
              Back-and-forth playback
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isSlowMotion} onCheckedChange={toggleSlowMotion}>
              Slow motion
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!activeFrameId}
              onClick={() => useEditorStore.getState().fitWorldToFrames([activeFrameId!])}
            >
              Fit frame
            </DropdownMenuItem>
            <DropdownMenuItem onClick={resetAllViews}>
              Fit all frames
              <DropdownMenuShortcut>⇧1</DropdownMenuShortcut>
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Examples</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            {DEMO_INFOS.map((demo, index) => (
              <DropdownMenuItem key={demo.id} onClick={() => onLoadSample(index)}>
                {demo.title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Theme</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-40">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="sr-only">Theme</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => setTheme(value as typeof theme)}
              >
                <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem onClick={onShowHelp}>
          Keyboard shortcuts
          <DropdownMenuShortcut>?</DropdownMenuShortcut>
        </DropdownMenuItem>
        {onOpenAgentTools && (
          <DropdownMenuItem onClick={onOpenAgentTools}>Agent tools…</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
