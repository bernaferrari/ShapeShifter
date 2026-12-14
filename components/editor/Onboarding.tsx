"use client";

import React from "react";
import { Check, GraduationCap, Upload, X } from "lucide-react";
import { propertyLabel } from "@/lib/pathshift/propertyLabels";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/lib/store/editorStore";
import { useAnimationExercise } from "./animationExercise";
import { useInspectorView } from "./inspector/inspectorView";

const STORAGE_KEY = "pathshift:onboarding:dismissed";

export function Onboarding({
  importedArtboardId,
  onImport,
  onShowDesign,
}: {
  importedArtboardId: string | null;
  onImport: () => void;
  onShowDesign?: () => void;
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
      "Enable position animation for the arrow.",
      "Move the playhead to 500 ms.",
      "In Design, change X to 8. This adds a keyframe.",
      "Play your animation to see the icon move.",
      "Export Compose, Flutter, Animated Vector, or Lottie, or save a project.",
      "You made an icon move. Keep editing your practice artboard.",
    ];
    return (
      <section
        aria-label="Make this icon move"
        className="flex shrink-0 items-center gap-2 border-b border-border bg-primary/5 px-2 py-1.5 sm:gap-4 sm:px-4"
      >
        <strong className="hidden text-xs lg:block">Make this icon move</strong>
        {available && (
          <span
            aria-hidden
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary tabular-nums"
          >
            {step === 5 ? <Check className="size-4" /> : `${step + 1} / 5`}
          </span>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <p role="status" className="min-w-0 flex-1 text-xs leading-snug">
            {available ? (
              <>
                {step < 5 && <span className="sr-only">Step {step + 1} of 5. </span>}
                {prompts[step]}
              </>
            ) : (
              "The practice icon is on its own artboard. Select it to continue, or close the exercise."
            )}
          </p>
          <div className="shrink-0 pointer-coarse:[&_button]:min-h-11">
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
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close animation exercise"
          onClick={exercise.close}
          className="text-muted-foreground pointer-coarse:size-11"
        >
          <X />
        </Button>
      </section>
    );
  }
  if (!visible) return null;

  if (importedArtboardId) {
    if (ownerId !== importedArtboardId) return null;
    return <ImportedArtworkGuide key={ownerId} dismiss={dismiss} />;
  }

  const primary = (
    <Button
      size="sm"
      variant="secondary"
      className="relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[7px] h-8 px-2 sm:px-3"
      onClick={() => {
        dismiss();
        exercise.start();
        onShowDesign?.();
      }}
    >
      <GraduationCap aria-hidden className="hidden sm:block" />
      Make an icon move
    </Button>
  );
  const secondary = (
    <Button
      size="sm"
      variant="ghost"
      className="relative size-8 text-muted-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-[7px]"
      onClick={dismiss}
      aria-label="Dismiss onboarding"
    >
      <X />
    </Button>
  );

  return (
    <section
      aria-label="Getting started"
      className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar px-1.5 py-1 sm:px-3 sm:py-1.5"
    >
      <p className="hidden text-xs text-muted-foreground md:block">
        <strong className="mr-2 font-semibold text-foreground">Getting started</strong>
        Import an SVG or try a guided animation.
      </p>
      <div className="mx-auto flex items-center gap-1 sm:mr-0 sm:gap-2">
        <Button
          size="sm"
          className="relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[7px] h-8 px-2 sm:px-3"
          onClick={onImport}
        >
          <Upload aria-hidden className="hidden sm:block" />
          Import SVG
        </Button>
        {primary}
        {secondary}
      </div>
    </section>
  );
}

function ImportedArtworkGuide({ dismiss }: { dismiss: () => void }) {
  const selectedId = useEditorStore((state) =>
    state.selectionKind === "layer" && state.selectedLayerRefs.length <= 1
      ? state.selectedLayerId
      : null,
  );
  const animation = useEditorStore((state) => state.animation);
  const time = useEditorStore((state) => state.progress * state.animation.duration);
  const playing = useEditorStore((state) => state.isPlaying);
  const tracks = animation.blocks.filter((block) => String(block.layerId) === String(selectedId));
  const moves = animation.blocks.some((block) => block.fromValue !== block.toValue);
  const [previewed, setPreviewed] = React.useState(false);
  React.useEffect(() => {
    if (playing && moves) setPreviewed(true);
  }, [playing, moves]);
  const first = tracks[0];
  const onFirstKey = first && Math.abs(time - first.startTime) < 0.001;
  const nextTime = first && first.startTime < animation.duration / 2 ? animation.duration : 0;
  const property =
    first?.propertyName === "translateX" || first?.propertyName === "translateY"
      ? "X or Y"
      : first
        ? propertyLabel(first.propertyName)
        : "";
  const prompt = moves
    ? previewed
      ? "Use Export to download your animation."
      : "Your animation is ready to preview."
    : selectedId == null
      ? "Select one layer or group to animate."
      : !first
        ? "In Design, choose Animate, then Animate Position to move your artwork."
        : onFirstKey
          ? "Your first keyframe is set. Move the playhead to choose when the motion ends."
          : `Change ${property} in Design to set the next keyframe.`;

  return (
    <section
      aria-label="Animate your SVG"
      className="flex shrink-0 items-center gap-2 border-b border-border bg-primary/5 px-2 py-1.5 sm:px-3 pointer-coarse:[&_button]:min-h-11"
    >
      <p role="status" className="min-w-0 flex-1 text-xs leading-snug">
        {prompt}
      </p>
      {!moves && onFirstKey && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            useEditorStore.getState().setProgress(nextTime === 0 ? 0 : 1);
          }}
        >
          Go to {nextTime} ms
        </Button>
      )}
      {moves && !previewed && (
        <Button size="sm" onClick={() => useEditorStore.getState().togglePlayback()}>
          Preview motion
        </Button>
      )}
      <Button
        size="icon"
        className="text-muted-foreground pointer-coarse:size-11"
        variant="ghost"
        onClick={dismiss}
        aria-label="Dismiss SVG guide"
      >
        <X />
      </Button>
    </section>
  );
}
