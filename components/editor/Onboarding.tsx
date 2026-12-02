"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/lib/store/editorStore";
import { useAnimationExercise } from "./animationExercise";
import { useInspectorView } from "./inspector/inspectorView";

const STORAGE_KEY = "pathshift:onboarding:dismissed";

export function Onboarding({
  onImport,
  onShowDesign,
  compact,
}: {
  onImport: () => void;
  onShowDesign?: () => void;
  compact: boolean;
}) {
  const exercise = useAnimationExercise();
  const layers = useEditorStore((state) => state.layers);
  const ownerId = useEditorStore((state) => state.selectedFrameId);
  const blocks = useEditorStore((state) => state.animation.blocks);
  const progress = useEditorStore((state) => state.progress);
  const isPlaying = useEditorStore((state) => state.isPlaying);
  const tracks = blocks.filter(
    (block) => String(block.layerId) === exercise.layerId && block.propertyName === "translateX",
  );
  const changed = tracks.some(
    (block) => Number(block.fromValue) !== 0 || Number(block.toValue) !== 0,
  );
  const step = !tracks.length
    ? 0
    : !changed && progress === 0
      ? 1
      : !changed
        ? 2
        : !exercise.previewed
          ? 3
          : !exercise.exported
            ? 4
            : 5;
  React.useEffect(() => {
    if (exercise.layerId && ownerId === exercise.ownerId && isPlaying && changed)
      useAnimationExercise.setState({ previewed: true });
  }, [exercise.layerId, exercise.ownerId, ownerId, isPlaying, changed]);
  // SSR-safe: start hidden, reveal in an effect only when not previously dismissed.
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setVisible(true);
    } catch {
      // localStorage may be unavailable (private mode) — just skip onboarding.
    }
  }, []);

  const dismiss = React.useCallback(() => {
    setVisible(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore persistence failure
    }
  }, []);

  React.useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, dismiss]);

  if (exercise.layerId) {
    const available =
      ownerId === exercise.ownerId && layers.some((layer) => String(layer.id) === exercise.layerId);
    const prompts = [
      "Enable Position motion in Design, or use the button below.",
      "Move the playhead to 500 ms.",
      "In Design, change X to 8. This adds a keyframe.",
      "Play your animation to see the icon move.",
      "Export Animated Vector or Lottie, or save a Project file.",
      "You made an icon move. Keep editing your practice artboard.",
    ];
    return (
      <section
        aria-label="Make this icon move"
        className="shrink-0 border-b border-border bg-sidebar px-3 py-2"
      >
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[12px]">Make this icon move</strong>
          <button
            type="button"
            aria-label="Close animation exercise"
            onClick={exercise.close}
            className="min-h-8 px-2 text-[12px] text-muted-foreground"
          >
            Close
          </button>
        </div>
        <div className="flex items-center gap-3">
          <p
            role="status"
            className="min-w-0 flex-1 text-[12px] leading-relaxed text-muted-foreground"
          >
            {available
              ? `${Math.min(step + 1, 5)} / 5 · ${prompts[step]}`
              : "The practice icon is on its own artboard. Select it to continue, or close the exercise."}
          </p>
          <div className="shrink-0">
            {step === 0 && available && (
              <Button
                size="sm"
                onClick={() => {
                  useEditorStore.getState().addTimelineBlock(exercise.layerId!, "translateX");
                  onShowDesign?.();
                }}
              >
                Enable motion
              </Button>
            )}
            {step === 1 && available && (
              <Button
                size="sm"
                onClick={() => {
                  useEditorStore.getState().setProgress(0.5);
                  onShowDesign?.();
                }}
              >
                Go to 500 ms
              </Button>
            )}
            {step === 2 && available && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  useInspectorView.getState().close();
                  onShowDesign?.();
                }}
              >
                Show Design
              </Button>
            )}
            {step === 3 && available && (
              <Button size="sm" onClick={() => useEditorStore.getState().togglePlayback()}>
                Preview motion
              </Button>
            )}
          </div>
        </div>
      </section>
    );
  }
  if (!visible) return null;

  const primary = (
    <Button
      size="sm"
      className="h-8 px-3 text-[12px]"
      onClick={() => {
        dismiss();
        exercise.start();
        onShowDesign?.();
      }}
    >
      Make an icon move
    </Button>
  );
  const secondary = (
    <Button
      size="sm"
      variant="ghost"
      className="h-8 px-3 text-[12px]"
      onClick={dismiss}
      aria-label="Dismiss onboarding"
    >
      Got it
    </Button>
  );

  return (
    <section
      aria-label="Getting started"
      className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar px-3 py-1"
    >
      <p className="hidden text-xs text-muted-foreground sm:block">
        {compact ? "Tap + to draw." : "Press Play to preview the morph, or P to draw a path."}
      </p>
      <div className="ml-auto flex items-center gap-1">
        <Button size="sm" variant="secondary" onClick={onImport}>
          Import SVG
        </Button>
        {secondary}
        {primary}
      </div>
    </section>
  );
}
