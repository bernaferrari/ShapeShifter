"use client";

import React from "react";
import {
  ChartSpline,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Pause,
  Play,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEditorStore } from "@/lib/store/editorStore";
import { CAPABILITY_MATRIX, type ExportFormatId } from "@/lib/pathshift/formatCapabilities";
import { cn } from "@/lib/utils";
import {
  TimelineCurrentTimeInput,
  TimelineDurationInput,
  TimelinePlayhead,
} from "./timeline/TimelineLiveState";
import { TimelineLayersPane } from "./timeline/TimelineLayersPane";
import { TimelineGraphEditor } from "./timeline/TimelineGraphEditor";
import { layerGroupKey, useLayerTreeExpansion } from "./layers/layerTreeExpansion";
import { TimelineTracksPane } from "./timeline/TimelineTracksPane";
import { buildTimelineProjection } from "./timeline/timelineProjection";
import { useTimelineNavigation } from "./timeline/useTimelineNavigation";
import { useTimelineTouchNavigation } from "./timeline/useTimelineTouchNavigation";
import { TimelineNavigationCancellation } from "./timeline/timelineNavigationCancellation";
import {
  formatTimelineMark,
  formatTimelineTime,
  formatTimeNumber,
  timelineTimeFactor,
  timelineUnitSuffix,
  timelineMajorStep,
  type TimelineTimeUnit,
} from "./timeline/timelineScale";
import { useCoarsePointer } from "./hooks/useCompactLayout";
import { PanelHeader } from "./PanelHeader";
import { TimelineInsertKeyframeButton } from "./timeline/TimelineInsertKeyframeButton";
import { timelineTrackGutter } from "./timeline/timelineLayout";
import { stepToKeyframe, useKeyframeStops } from "./timeline/timelineTransport";
import { handleTimelineClipboardShortcut } from "./timeline/TimelineClipboardControls";
import { TIMELINE_FRAME_RATES, useTimelineViewSettings } from "./timeline/timelineViewSettings";
import { resolveTimelinePreviewRange } from "@/lib/pathshift/motion/previewRange";
import {
  snapTimelineOffset,
  timelineSnapTargets,
  type TimelineSnapTarget,
} from "./timeline/timelineTiming";

const PLAYHEAD = "var(--primary)";

const DEFAULT_HEADER_H = 36;
const DEFAULT_LAYERS_W = 240;

export function LayerTimeline({
  onCollapse,
  layersWidth,
  compact = false,
}: {
  onCollapse?: () => void;
  /** Width of the layer-name column; phones use a narrower one. */
  layersWidth?: number;
  compact?: boolean;
}) {
  // A tablet keeps the desktop ruler but needs room for touch targets and
  // the larger numeric fields used to avoid iOS input zoom.
  const coarse = useCoarsePointer();
  const touchRows = compact || coarse;
  const LAYERS_W = layersWidth ?? (coarse ? 384 : DEFAULT_LAYERS_W);
  const HEADER_H = touchRows ? 44 : DEFAULT_HEADER_H;
  const GUTTER = timelineTrackGutter(touchRows);
  // Where time zero sits: past the name column and the lane's leading gutter.
  const TRACK_X = LAYERS_W + GUTTER;
  const frames = useEditorStore((state) => state.frames);
  const selectedFrameId = useEditorStore((state) => state.selectedFrameId);
  const layers = useEditorStore((state) => state.layers);
  const addLayer = useEditorStore((state) => state.addLayer);
  const animation = useEditorStore((state) => state.animation);
  const setAnimationDuration = useEditorStore((state) => state.setAnimationDuration);
  const togglePlayback = useEditorStore((state) => state.togglePlayback);
  const keyframeEditorOpen = useEditorStore((state) => state.keyframeEditorOpen);
  const isPlaying = useEditorStore((state) => state.isPlaying);
  const isRepeating = useEditorStore((state) => state.isRepeating);
  const playbackMode = useEditorStore((state) => state.playbackMode);
  const selectedBlockIds = useEditorStore((state) => state.selectedBlockIds);
  const isSlowMotion = useEditorStore((state) => state.isSlowMotion);
  const storedPreviewRange = useEditorStore((state) => state.timelinePreviewRange);
  const preferredExportFormat = useEditorStore((state) => state.preferredExportFormat);
  const formatProfile = CAPABILITY_MATRIX[preferredExportFormat as ExportFormatId] ?? null;
  const keyframeStops = useKeyframeStops();

  const timeUnit = useTimelineViewSettings((state) => state.unit);
  const setTimeUnit = useTimelineViewSettings((state) => state.setUnit);
  const animatedOnly = useTimelineViewSettings((state) => state.animatedOnly);
  const setAnimatedOnly = useTimelineViewSettings((state) => state.setAnimatedOnly);
  const graph = useTimelineViewSettings((state) => state.graph);
  const setGraph = useTimelineViewSettings((state) => state.setGraph);
  const fps = useTimelineViewSettings((state) => state.fps);
  const setFps = useTimelineViewSettings((state) => state.setFps);
  const snapping = useTimelineViewSettings((state) => state.snapping);
  const setSnapping = useTimelineViewSettings((state) => state.setSnapping);
  const showNextPose = useTimelineViewSettings((state) => state.showNextPose);
  const setShowNextPose = useTimelineViewSettings((state) => state.setShowNextPose);
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [snapGuide, setSnapGuide] = React.useState<TimelineSnapTarget | null>(null);
  const reportSnap = React.useCallback((target: TimelineSnapTarget | null) => {
    setSnapGuide((previous) =>
      previous?.time === target?.time && previous?.kind === target?.kind ? previous : target,
    );
  }, []);
  const isTimelineEmpty =
    frames.every((f) => (f.animation?.blocks?.length ?? 0) === 0) && animation.blocks.length === 0;
  const [emptyHintDismissed, setEmptyHintDismissed] = React.useState(false);
  React.useEffect(() => {
    // Re-show the empty card when the timeline becomes empty again
    if (isTimelineEmpty) setEmptyHintDismissed(false);
  }, [isTimelineEmpty]);

  const timelineScrollRef = React.useRef<HTMLDivElement>(null);
  const rulerRef = React.useRef<HTMLDivElement>(null);
  const sectionRef = React.useRef<HTMLElement>(null);
  const scrubCleanupRef = React.useRef<(() => void) | null>(null);
  const scrubCancelRef = React.useRef<(() => void) | null>(null);
  const durationCancelRef = React.useRef<(() => void) | null>(null);
  React.useEffect(
    () => () => {
      scrubCleanupRef.current?.();
      durationCancelRef.current?.();
    },
    [selectedFrameId],
  );
  const navigation = useTimelineNavigation(sectionRef, timelineScrollRef, TRACK_X, GUTTER);
  const editCancellations = React.useRef(new Set<() => void>());
  const registerCancellation = React.useCallback((cancel: () => void) => {
    editCancellations.current.add(cancel);
    return () => {
      editCancellations.current.delete(cancel);
    };
  }, []);
  const timelineTouch = useTimelineTouchNavigation({
    sectionRef,
    viewportRef: timelineScrollRef,
    layersWidth: TRACK_X,
    headerHeight: compact ? HEADER_H : 0,
    navigation,
    cancelEditing: () => {
      scrubCancelRef.current?.();
      durationCancelRef.current?.();
      for (const cancel of editCancellations.current) cancel();
      useEditorStore.setState({ isPlaying: false });
    },
  });

  React.useEffect(() => {
    // Keep the accessible slider value current without rerendering the ruler's
    // complete tick/track tree on every playback frame.
    const updateValue = () => {
      const state = useEditorStore.getState();
      rulerRef.current?.setAttribute(
        "aria-valuenow",
        formatTimeNumber(state.progress * state.animation.duration),
      );
      rulerRef.current?.setAttribute(
        "aria-valuetext",
        formatTimelineTime(state.progress * state.animation.duration, timeUnit, fps),
      );
    };
    updateValue();
    return useEditorStore.subscribe((state, previous) => {
      if (
        state.progress !== previous.progress ||
        state.animation.duration !== previous.animation.duration
      )
        updateValue();
    });
  }, [timeUnit, fps]);

  // Shared with the Layers panel: collapsing a group in either list collapses both.
  const collapsedFrameIds = useLayerTreeExpansion((state) => state.collapsedOwners);
  const collapsedGroups = useLayerTreeExpansion((state) => state.collapsedGroups);
  const collapsedGroupKeys = React.useMemo(
    () =>
      new Set(
        [...collapsedGroups].map((key) => {
          const split = key.indexOf(":");
          return `object-${key.slice(0, split)}-${key.slice(split + 1)}`;
        }),
      ),
    [collapsedGroups],
  );
  const toggleFrameExpanded = (frameId: string) =>
    useLayerTreeExpansion.getState().setCollapsedOwners((previous) => {
      const next = new Set(previous);
      if (next.has(frameId)) next.delete(frameId);
      else next.add(frameId);
      return next;
    });
  const toggleGroupExpanded = (frameId: string, layerId: string | number) =>
    useLayerTreeExpansion.getState().setCollapsedGroups((previous) => {
      const key = layerGroupKey(frameId, layerId);
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const timelineProjection = React.useMemo(
    () =>
      buildTimelineProjection({
        frames,
        selectedFrameId,
        activeLayers: layers,
        activeAnimation: animation,
        collapsedFrameIds,
        collapsedGroupKeys,
        formatProfile,
        animatedOnly,
      }),
    [
      animatedOnly,
      animation,
      collapsedFrameIds,
      collapsedGroupKeys,
      formatProfile,
      frames,
      layers,
      selectedFrameId,
    ],
  );
  const timelineRows = timelineProjection.rows;
  const blocksForLayerInFrame = timelineProjection.blocksForLayer;
  const blocksForPropertyInFrame = timelineProjection.blocksForProperty;
  const setProgressFromClientX = (clientX: number, el: HTMLElement, bypass = false) => {
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const state = useEditorStore.getState();
    const result = snapTimelineOffset({
      offset: (x / Math.max(1, rect.width)) * state.animation.duration,
      anchors: [0],
      targets: timelineSnapTargets(state.animation.blocks, state.animation.duration),
      range: [0, state.animation.duration],
      duration: state.animation.duration,
      contentWidth: rect.width,
      gridStep: timeUnit === "frames" ? 1000 / fps : 1,
      enabled: snapping,
      bypass,
    });
    state.setProgress(result.offset / Math.max(1, state.animation.duration));
    reportSnap(result.target);
  };

  const beginScrub = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    scrubCleanupRef.current?.();
    const scrubState = useEditorStore.getState();
    const originalProgress = scrubState.progress;
    const ownerId = scrubState.selectedFrameId;
    // Figma pauses playback while you scrub the ruler, so the playhead RAF
    // loop can't fight the drag. Just pause — don't auto-resume on release.
    if (useEditorStore.getState().isPlaying) {
      useEditorStore.getState().togglePlayback();
    }
    const element = e.currentTarget;
    const track = rulerRef.current ?? element;
    setProgressFromClientX(e.clientX, track, e.altKey);
    try {
      element.setPointerCapture(e.pointerId);
    } catch {
      /* ignore — scrubbing still works via the window listeners below */
    }
    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId === e.pointerId)
        setProgressFromClientX(moveEvent.clientX, track, moveEvent.altKey);
    };
    const finish = () => {
      scrubCleanupRef.current = null;
      scrubCancelRef.current = null;
      reportSnap(null);
      try {
        element.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId === e.pointerId) finish();
    };
    scrubCleanupRef.current = finish;
    scrubCancelRef.current = () => {
      finish();
      const state = useEditorStore.getState();
      if (state.selectedFrameId === ownerId) state.setProgress(originalProgress);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const rulerMajorStepMs = timelineMajorStep(
    animation.duration,
    navigation.contentWidth,
    timeUnit,
    fps,
  );
  const rulerMajorCount = Math.max(1, Math.ceil(animation.duration / rulerMajorStepMs));
  const rulerMinorPerMajor =
    timeUnit === "frames"
      ? Math.max(1, Math.min(5, Math.round((rulerMajorStepMs * fps) / 1000)))
      : 5;
  const rulerMinorStepMs = rulerMajorStepMs / rulerMinorPerMajor;
  const selectedBlocks = animation.blocks.filter((block) => selectedBlockIds.includes(block.id));
  const selectedRange = selectedBlocks.length
    ? {
        start: Math.min(...selectedBlocks.map((block) => block.startTime)),
        end: Math.max(...selectedBlocks.map((block) => block.endTime)),
      }
    : null;
  const previewRange = resolveTimelinePreviewRange(
    storedPreviewRange,
    selectedFrameId,
    animation.duration,
  );
  const previewLeft = previewRange
    ? Math.max(
        0,
        (previewRange.start / animation.duration) * navigation.contentWidth - navigation.scrollLeft,
      )
    : 0;
  const previewRight = previewRange
    ? Math.min(
        navigation.width,
        (previewRange.end / animation.duration) * navigation.contentWidth - navigation.scrollLeft,
      )
    : 0;

  return (
    <section
      ref={sectionRef}
      {...timelineTouch}
      onKeyDown={handleTimelineClipboardShortcut}
      className={cn(
        "relative z-20 flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-t border-border",
        compact ? "border-t-0 bg-sidebar" : "bg-card",
      )}
    >
      {/* ── Unified playhead (head in ruler, needle through tracks) ── */}
      <div
        className="pointer-events-none absolute inset-x-0"
        style={{ top: compact ? HEADER_H : 0, height: HEADER_H }}
      >
        <TimelinePlayhead
          visible={!isTimelineEmpty}
          layersWidth={TRACK_X}
          bleed={GUTTER}
          color={PLAYHEAD}
          contentWidth={navigation.contentWidth}
          viewportWidth={navigation.width}
          scrollLeft={navigation.scrollLeft}
        />
      </div>
      {snapGuide &&
        (() => {
          const x =
            (snapGuide.time / Math.max(1, animation.duration)) * navigation.contentWidth -
            navigation.scrollLeft;
          if (x < -GUTTER || x > navigation.width + GUTTER) return null;
          return (
            <div
              data-timeline-snap-guide
              className="pointer-events-none absolute top-0 bottom-0 z-[15] border-l border-dashed border-primary/65"
              style={{ left: TRACK_X + x, top: compact ? HEADER_H : 0 }}
            >
              <span
                role="status"
                style={{
                  left: x > navigation.width - 160 ? undefined : 4,
                  right: x > navigation.width - 160 ? 4 : undefined,
                }}
                className="absolute top-1 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-primary-foreground shadow-sm"
              >
                {snapGuide.kind === "playhead"
                  ? "Playhead"
                  : snapGuide.kind === "keyframe"
                    ? "Keyframe"
                    : "Boundary"}{" "}
                · {formatTimelineTime(snapGuide.time, timeUnit, fps)}
              </span>
            </div>
          );
        })()}
      {previewRange && previewRight > previewLeft && (
        <div
          data-timeline-preview-range
          aria-hidden
          className="pointer-events-none absolute top-0 bottom-0 z-[2] border-x border-primary/35 bg-primary/5"
          style={{
            left: TRACK_X + previewLeft,
            width: previewRight - previewLeft,
            top: compact ? HEADER_H : 0,
          }}
        >
          <div className="absolute inset-x-0 top-0 h-0.5 bg-primary/50" />
        </div>
      )}
      {previewRange && previewRight > previewLeft && (
        <div
          className="absolute bottom-2 z-[16] flex h-6 items-center gap-1 rounded-full bg-primary pl-2.5 pr-0.5 text-[11px] tabular-nums text-primary-foreground shadow-sm"
          style={{
            left: TRACK_X + Math.min(previewLeft + 6, Math.max(0, navigation.width - 150)),
          }}
        >
          <span data-timeline-preview-range-label>
            Looping {formatTimeNumber(previewRange.start * timelineTimeFactor(timeUnit, fps))}–
            {formatTimelineTime(previewRange.end, timeUnit, fps)}
          </span>
          <button
            type="button"
            aria-label="Preview full animation"
            title="Preview the full animation"
            onClick={() => useEditorStore.getState().setTimelinePreviewRange(null)}
            className="grid size-5 place-items-center rounded-full hover:bg-white/20"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      {/* ══ Top bar: transport | ruler (one continuous Figma row) ══ */}
      <div
        className={cn("relative z-10 flex shrink-0 border-b border-border", compact && "flex-wrap")}
        style={{ height: HEADER_H * (compact ? 2 : 1) }}
      >
        <PanelHeader
          className="flex shrink-0 items-center gap-0.5 border-r border-border pl-1.5 pr-1 pointer-coarse:[&_button]:size-11"
          actions={
            <>
              {!compact && (
                <button
                  type="button"
                  aria-label="Graph editor"
                  aria-pressed={graph}
                  title="Graph editor · value curves and easing handles"
                  onClick={() => setGraph(!graph)}
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
                    graph && "bg-primary/12 text-primary hover:bg-primary/15 hover:text-primary",
                  )}
                >
                  <ChartSpline className="size-3.5" />
                </button>
              )}
              <DropdownMenu modal={false} open={optionsOpen} onOpenChange={setOptionsOpen}>
                <DropdownMenuTrigger
                  render={
                    <button
                      type="button"
                      aria-label="Timeline options"
                      className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground data-popup-open:bg-muted data-popup-open:text-foreground"
                    />
                  }
                >
                  <Ellipsis className="size-3.5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  side="top"
                  finalFocus={!keyframeEditorOpen}
                  className="w-64 duration-0 data-open:animate-none data-closed:animate-none"
                >
                  <TimelineInsertKeyframeButton
                    label="Add keyframe at playhead"
                    presentation="menu"
                  />
                  <DropdownMenuCheckboxItem
                    checked={showNextPose}
                    onCheckedChange={(checked) => setShowNextPose(Boolean(checked))}
                  >
                    Show next keyframe
                  </DropdownMenuCheckboxItem>
                  <p className="px-2 py-1 text-[11px] leading-relaxed text-muted-foreground">
                    Ghost the selected object at its next keyframe.
                  </p>
                  <DropdownMenuSeparator />
                  <DropdownMenuCheckboxItem
                    checked={isRepeating}
                    onCheckedChange={() => useEditorStore.getState().toggleRepeating()}
                  >
                    Loop playback
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={playbackMode === "back-and-forth"}
                    onCheckedChange={(checked) =>
                      useEditorStore
                        .getState()
                        .setPlaybackMode(checked ? "back-and-forth" : "forward")
                    }
                  >
                    Back-and-forth playback
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={isSlowMotion}
                    onCheckedChange={() => useEditorStore.getState().toggleSlowMotion()}
                  >
                    Slow motion
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={Boolean(previewRange)}
                    disabled={!previewRange && !selectedRange}
                    onCheckedChange={() =>
                      useEditorStore
                        .getState()
                        .setTimelinePreviewRange(previewRange ? null : selectedRange)
                    }
                  >
                    Loop selection
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuCheckboxItem
                    checked={animatedOnly}
                    onCheckedChange={(checked) => setAnimatedOnly(Boolean(checked))}
                  >
                    Animated layers only
                    <DropdownMenuShortcut>U</DropdownMenuShortcut>
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={snapping}
                    onCheckedChange={(checked) => setSnapping(Boolean(checked))}
                  >
                    Snap to keyframes
                  </DropdownMenuCheckboxItem>
                  <p className="px-2 py-1 text-[11px] leading-relaxed whitespace-nowrap text-muted-foreground">
                    Hold Alt / Option to ignore snapping.
                  </p>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      Time display
                      <span className="ml-auto pl-3 text-[12px] text-muted-foreground">
                        {timeUnit === "seconds" ? "s" : timeUnit === "frames" ? `${fps} fps` : "ms"}
                      </span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-40">
                      <DropdownMenuRadioGroup
                        value={timeUnit}
                        onValueChange={(value) => {
                          setTimeUnit(value as TimelineTimeUnit);
                          setOptionsOpen(false);
                        }}
                      >
                        <DropdownMenuRadioItem value="seconds">Seconds</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="milliseconds">
                          Milliseconds
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="frames">Frames</DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuRadioGroup
                        value={String(fps)}
                        onValueChange={(value) => setFps(Number(value))}
                      >
                        {TIMELINE_FRAME_RATES.map((rate) => (
                          <DropdownMenuRadioItem key={rate} value={String(rate)}>
                            {rate} fps
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigation.zoomBy(Math.sqrt(2))}>
                    Zoom in
                    <DropdownMenuShortcut>⌘ scroll</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={navigation.zoom <= 1}
                    onClick={() => navigation.zoomBy(1 / Math.sqrt(2))}
                  >
                    Zoom out
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={navigation.fit}>Fit animation</DropdownMenuItem>
                  <DropdownMenuItem onClick={navigation.focusPlayhead}>
                    Go to playhead
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>New layer</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-40">
                      <DropdownMenuItem onClick={() => addLayer("path")}>Path</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => addLayer("group")}>Group</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => addLayer("clipPath")}>Mask</DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  {onCollapse && !compact && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={onCollapse}>Hide timeline</DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              {onCollapse && compact && (
                <button
                  type="button"
                  onClick={onCollapse}
                  className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                  aria-label="Hide timeline"
                  title="Hide timeline"
                >
                  <ChevronDown className="size-3.5" />
                </button>
              )}
            </>
          }
          style={{ width: compact ? "100%" : LAYERS_W, height: HEADER_H }}
        >
          {!compact && (
            <KeyframeStepButton
              direction={-1}
              compact={false}
              disabled={!keyframeStops.hasPrevious}
            />
          )}
          <button
            type="button"
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
              compact && "size-11 mr-1 shrink-0 touch-manipulation",
            )}
            aria-label={isPlaying ? "Pause" : "Play"}
            title={isPlaying ? "Pause · Space" : "Play · Space"}
            onClick={() => togglePlayback()}
          >
            {isPlaying ? (
              <Pause className="size-3.5 fill-current" strokeWidth={0} />
            ) : (
              <Play className="size-3.5 fill-current" strokeWidth={0} />
            )}
          </button>
          {!compact && (
            <KeyframeStepButton direction={1} compact={false} disabled={!keyframeStops.hasNext} />
          )}
          <div
            className={cn(
              "flex items-center gap-[3px] rounded-md bg-secondary text-[11px] tabular-nums leading-none",
              compact
                ? "h-9 min-w-0 px-1 [&>input]:h-11"
                : "h-6 min-w-0 px-1.5 pointer-coarse:h-9 pointer-coarse:[&>input]:h-11",
            )}
          >
            <TimelineCurrentTimeInput color={PLAYHEAD} unit={timeUnit} fps={fps} />
            {!compact && LAYERS_W >= 200 && (
              <>
                <span className="text-muted-foreground">/</span>
                <TimelineDurationInput unit={timeUnit} fps={fps} />
              </>
            )}
            {/* The ruler labels already carry the unit on desktop. */}
            {compact && (
              <span className="text-muted-foreground">{timelineUnitSuffix(timeUnit)}</span>
            )}
          </div>
          <div className="flex-1" />
        </PanelHeader>

        {compact && (
          // The phone header row keeps its centered grab handle, so keyframe
          // stepping sits in the cell above the names, as in Glyphrise.
          <div
            className="absolute bottom-0 left-0 flex items-center justify-center border-r border-border"
            style={{ width: LAYERS_W, height: HEADER_H }}
          >
            <KeyframeStepButton direction={-1} compact disabled={!keyframeStops.hasPrevious} />
            <KeyframeStepButton direction={1} compact disabled={!keyframeStops.hasNext} />
          </div>
        )}
        {/* Ruler — Figma motion: continuous baseline, major labels, minor ticks */}
        <div
          className={cn(
            "relative min-w-0 flex-1 touch-none overflow-hidden",
            !isTimelineEmpty && "cursor-ew-resize",
          )}
          style={{ marginLeft: compact ? LAYERS_W : 0, height: HEADER_H }}
          onPointerDown={isTimelineEmpty ? undefined : beginScrub}
          onLostPointerCapture={(event) => {
            if (event.target === event.currentTarget) scrubCleanupRef.current?.();
          }}
        >
          <div
            ref={rulerRef}
            style={{
              width: navigation.contentWidth,
              left: GUTTER - navigation.scrollLeft,
              height: HEADER_H,
            }}
            className={cn(
              "absolute top-0 select-none touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2",
              isTimelineEmpty ? "cursor-default" : "cursor-ew-resize",
            )}
            role="slider"
            aria-label="Timeline playhead"
            aria-valuemin={0}
            aria-valuemax={animation.duration}
            aria-valuenow={Math.round(useEditorStore.getState().progress * animation.duration)}
            tabIndex={isTimelineEmpty ? -1 : 0}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(
                  event.key,
                )
              )
                return;
              event.preventDefault();
              const store = useEditorStore.getState();
              if (store.isPlaying) store.togglePlayback();
              const currentTime = store.progress * store.animation.duration;
              const nextTime =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? store.animation.duration
                    : currentTime +
                      (["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 1) *
                        (timeUnit === "frames" ? 1000 / fps : 1) *
                        (event.shiftKey ? 10 : 1);
              store.setProgress(nextTime / Math.max(1, store.animation.duration));
            }}
          >
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {/* Continuous top baseline (the “ruler edge”) */}
              <div className="absolute inset-x-0 top-0 h-px bg-border/50" />
              {/* Continuous bottom rail where ticks rest */}
              <div className="absolute inset-x-0 bottom-0 h-px bg-border" />

              {/* Minor ticks (skip majors) */}
              {Array.from(
                {
                  length: Math.floor(animation.duration / rulerMinorStepMs) + 1,
                },
                (_, index) => {
                  const ms = index * rulerMinorStepMs;
                  if (ms <= 0 || ms >= animation.duration) return null;
                  // Skip major positions (integer-safe via nearest major)
                  const nearMajor = Math.round(ms / rulerMajorStepMs) * rulerMajorStepMs;
                  if (Math.abs(ms - nearMajor) < 0.01) return null;
                  const t = ms / animation.duration;
                  return (
                    <span
                      key={`min-${index}`}
                      className="absolute bottom-0 w-px bg-muted-foreground/30"
                      style={{ left: `${t * 100}%`, height: 4 }}
                    />
                  );
                },
              )}

              {/* Major ticks + labels */}
              {Array.from({ length: rulerMajorCount + 1 }, (_, index) => {
                const atEnd = index === rulerMajorCount;
                const ms = atEnd
                  ? animation.duration
                  : Math.min(animation.duration, index * rulerMajorStepMs);
                const t = ms / Math.max(1, animation.duration);
                // The last label extends left toward the preceding right-facing label.
                const label = formatTimelineMark(ms, timeUnit, fps, rulerMajorStepMs);
                const prevMs = (index - 1) * rulerMajorStepMs;
                const showLabel =
                  !atEnd ||
                  ((ms - prevMs) / Math.max(1, animation.duration)) * navigation.contentWidth >=
                    (label.length +
                      formatTimelineMark(prevMs, timeUnit, fps, rulerMajorStepMs).length) *
                      7 +
                      10;
                return (
                  <div
                    key={`maj-${index}`}
                    className="absolute bottom-0"
                    style={{
                      left: `${t * 100}%`,
                      transform: atEnd ? "translateX(-1px)" : undefined,
                    }}
                  >
                    <span className="absolute bottom-0 left-0 h-[7px] w-px bg-muted-foreground/50" />
                    {showLabel && (
                      <span
                        className={cn(
                          "absolute bottom-[10px] whitespace-nowrap text-[11px] tabular-nums leading-none text-foreground/80",
                          atEnd ? "-translate-x-full pr-0.5" : "left-0 pl-[3px]",
                        )}
                      >
                        {label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {/* Draggable duration grip (Figma): drag the ruler's right edge to change duration.
            Left = shorter, right = longer, scaled to the drag distance. */}
            {!isTimelineEmpty &&
              navigation.contentWidth - navigation.scrollLeft <= navigation.width + 1 && (
                <div
                  role="slider"
                  aria-label="Animation duration"
                  aria-valuemin={100}
                  aria-valuenow={animation.duration}
                  tabIndex={0}
                  title="Drag to change duration"
                  className="absolute right-0 top-0 bottom-0 z-10 w-2 cursor-ew-resize bg-transparent hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                  onKeyDown={(event) => {
                    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key))
                      return;
                    event.preventDefault();
                    event.stopPropagation();
                    setAnimationDuration(
                      Math.max(
                        100,
                        animation.duration +
                          (["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 1) *
                            (timeUnit === "frames" ? 1000 / fps : 1) *
                            (event.shiftKey ? 10 : 1),
                      ),
                    );
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation(); // don't start a scrub
                    const ruler = e.currentTarget.parentElement;
                    if (!ruler) return;
                    durationCancelRef.current?.();
                    const startWidth = Math.max(1, ruler.getBoundingClientRect().width);
                    const startDur = useEditorStore.getState().animation.duration;
                    const startX = e.clientX;
                    const pointerId = e.pointerId;
                    const ownerId = useEditorStore.getState().selectedFrameId;
                    const grip = e.currentTarget;
                    let historyEntry:
                      | ReturnType<typeof useEditorStore.getState>["history"][number]
                      | undefined;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      /* ignore — the window listeners below still drive the resize */
                    }
                    const move = (ev: PointerEvent) => {
                      if (ev.pointerId !== pointerId) return;
                      const dx = ev.clientX - startX;
                      const factor = Math.max(0.1, (startWidth + dx) / startWidth);
                      const nextDuration = Math.max(100, Math.round(startDur * factor));
                      if (nextDuration === startDur) return;
                      if (!historyEntry) {
                        useEditorStore.getState().pushHistory();
                        historyEntry = useEditorStore.getState().history.at(-1);
                      }
                      setAnimationDuration(nextDuration, { recordHistory: false });
                    };
                    const finish = (cancelled: boolean) => {
                      durationCancelRef.current = null;
                      const state = useEditorStore.getState();
                      if (
                        cancelled &&
                        historyEntry &&
                        state.selectedFrameId === ownerId &&
                        state.history.at(-1) === historyEntry
                      ) {
                        state.cancelLastHistoryTransaction();
                      }
                      try {
                        grip.releasePointerCapture(e.pointerId);
                      } catch {
                        // Capture may already be released by the browser.
                      }
                      window.removeEventListener("pointermove", move);
                      window.removeEventListener("pointerup", up);
                      window.removeEventListener("pointercancel", cancel);
                    };
                    const up = (event: PointerEvent) => {
                      if (event.pointerId === pointerId) finish(false);
                    };
                    const cancel = (event: PointerEvent) => {
                      if (event.pointerId === pointerId) finish(true);
                    };
                    durationCancelRef.current = () => finish(true);
                    window.addEventListener("pointermove", move);
                    window.addEventListener("pointerup", up);
                    window.addEventListener("pointercancel", cancel);
                  }}
                />
              )}
          </div>
        </div>
      </div>

      {/* ══ Body: names | tracks ══ */}
      <div
        ref={timelineScrollRef}
        className="relative min-h-0 flex-1 touch-none overflow-auto"
        aria-label="Animation tracks"
        tabIndex={-1}
        onScroll={(event) => {
          const element = event.currentTarget;
          useEditorStore.getState().setTimelineScroll(element.scrollLeft, element.scrollTop);
        }}
      >
        <div
          className="flex min-h-full"
          style={{ width: TRACK_X + navigation.contentWidth + GUTTER }}
        >
          <TimelineLayersPane
            rows={timelineRows}
            width={LAYERS_W}
            compact={touchRows}
            onToggleFrame={toggleFrameExpanded}
            onToggleGroup={toggleGroupExpanded}
            blocksForLayer={blocksForLayerInFrame}
            blocksForProperty={blocksForPropertyInFrame}
          />

          {graph && !compact ? (
            <TimelineGraphEditor
              contentWidth={navigation.contentWidth}
              gutter={GUTTER}
              stickyLeft={LAYERS_W}
            />
          ) : (
            <TimelineNavigationCancellation.Provider value={registerCancellation}>
              <TimelineTracksPane
                rows={timelineRows}
                compact={touchRows}
                blocksForLayer={blocksForLayerInFrame}
                blocksForProperty={blocksForPropertyInFrame}
                contentWidth={navigation.contentWidth}
                majorStep={rulerMajorStepMs}
                gridStep={snapping ? (timeUnit === "frames" ? 1000 / fps : rulerMinorStepMs) : 1}
                snapping={snapping}
                onSnapChange={reportSnap}
                keyboardStep={timeUnit === "frames" ? 1000 / fps : 1}
                empty={isTimelineEmpty}
                emptyHintDismissed={emptyHintDismissed}
                onDismissEmptyHint={() => setEmptyHintDismissed(true)}
                formatProfile={formatProfile}
                gutter={GUTTER}
              />
            </TimelineNavigationCancellation.Provider>
          )}
        </div>
      </div>
    </section>
  );
}

/** ‹ and › around Play, shared with Glyphrise's transport (`,` and `.`). */
function KeyframeStepButton({
  direction,
  compact,
  disabled,
  className,
}: {
  direction: -1 | 1;
  compact: boolean;
  disabled: boolean;
  className?: string;
}) {
  const Icon = direction < 0 ? ChevronLeft : ChevronRight;
  const label = direction < 0 ? "Previous keyframe" : "Next keyframe";
  return (
    <button
      type="button"
      aria-label={label}
      title={`${label} · ${direction < 0 ? "," : "."}`}
      disabled={disabled}
      onClick={() => stepToKeyframe(direction)}
      className={cn(
        "grid h-7 w-4 pointer-coarse:size-11 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
        compact && "size-11 touch-manipulation",
        className,
      )}
    >
      <Icon className={compact ? "size-4" : "size-3.5"} />
    </button>
  );
}
