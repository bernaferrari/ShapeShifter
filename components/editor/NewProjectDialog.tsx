"use client";

import React from "react";
import { ArrowLeftRight, Check } from "lucide-react";
import { PresetIllustration } from "./PresetIllustration";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEditorStore } from "@/lib/store/editorStore";
import type { CanvasFrame } from "@/lib/store/defaultWorkspace";
import { exportStaticSVGWithDiagnostics } from "@/lib/pathshift/exporter";
import {
  BLANK_PRESETS,
  MAX_ARTBOARD_SIZE,
  PROJECT_TEMPLATES,
  createBlankFrames,
  type ProjectTemplate,
} from "@/lib/store/projectTemplates";

type Choice = { kind: "blank"; id: string } | { kind: "template"; id: string };

const CUSTOM_ID = "custom";
const DEFAULT_CHOICE: Choice = { kind: "blank", id: BLANK_PRESETS[0]!.id };

/**
 * Modeled on Adobe's New Document dialog: blank sizes and templates on the left,
 * the chosen preset's details and Create on the right. Double-click creates.
 */
export function NewProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [choice, setChoice] = React.useState<Choice>(DEFAULT_CHOICE);
  const [name, setName] = React.useState("Untitled");
  const [size, setSize] = React.useState({ width: "24", height: "24" });

  React.useEffect(() => {
    if (!open) return;
    setChoice(DEFAULT_CHOICE);
    setName("Untitled");
    setSize({ width: "24", height: "24" });
  }, [open]);

  // Template frames are built once per dialog session; thumbnails and Create share them.
  const templateFrames = React.useMemo(
    () => (open ? new Map(PROJECT_TEMPLATES.map((t) => [t.id, t.frames()])) : null),
    [open],
  );

  const template =
    choice.kind === "template" ? PROJECT_TEMPLATES.find((item) => item.id === choice.id) : null;
  const validSize = (value: string) =>
    /^\d+$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= MAX_ARTBOARD_SIZE;
  const validDimensions = validSize(size.width) && validSize(size.height);
  const canCreate = !!template || (validDimensions && !!name.trim());

  const activePreset =
    choice.kind === "blank" ? BLANK_PRESETS.find((item) => item.id === choice.id) : null;

  const pickBlank = (id: string) => {
    setChoice({ kind: "blank", id });
    const preset = BLANK_PRESETS.find((item) => item.id === id);
    if (preset) setSize({ width: String(preset.width), height: String(preset.height) });
  };
  const editSize = (next: { width: string; height: string }) => {
    setSize(next);
    // Like Photoshop: typing a size that no preset matches becomes Custom.
    const match = BLANK_PRESETS.find(
      (item) => String(item.width) === next.width && String(item.height) === next.height,
    );
    setChoice({ kind: "blank", id: match?.id ?? CUSTOM_ID });
  };

  const create = (override?: Choice) => {
    const target = override ?? choice;
    const store = useEditorStore.getState();
    let label: string;
    if (target.kind === "template") {
      const picked = PROJECT_TEMPLATES.find((item) => item.id === target.id)!;
      store.resetProject(templateFrames?.get(picked.id) ?? picked.frames());
      store.setTimelineCollapsed(false);
      label = picked.title;
    } else {
      const preset = BLANK_PRESETS.find((item) => item.id === target.id);
      const artboardName = name.trim();
      if (!artboardName || (!preset && !validDimensions)) return;
      const width = preset?.width ?? Number(size.width);
      const height = preset?.height ?? Number(size.height);
      store.resetProject(createBlankFrames(artboardName, width, height));
      label = artboardName;
    }
    onOpenChange(false);
    toast.success(`Created “${label}”`, {
      description: "Your previous project is one undo away.",
      action: { label: "Undo", onClick: () => useEditorStore.getState().undo() },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(640px,calc(100dvh-1.5rem))] max-h-[calc(100dvh-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(860px,calc(100%-2rem))]">
        <DialogHeader className="gap-0.5 border-b border-border px-4 pt-3 pb-2 pr-12 sm:px-5 sm:pr-12">
          <DialogTitle className="text-[15px]">New project</DialogTitle>
          <DialogDescription className="text-[12px] [@media(max-height:500px)]:hidden">
            Choose a size or an animation template.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col min-[560px]:flex-row">
          <div
            role="radiogroup"
            aria-label="Project preset"
            className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 md:p-5"
          >
            <section aria-labelledby="new-project-blank" className="space-y-2">
              <h3 id="new-project-blank" className="text-[13px] font-medium">
                Blank artboards
              </h3>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {BLANK_PRESETS.map((preset) => (
                  <PresetCard
                    compact
                    key={preset.id}
                    selected={choice.kind === "blank" && choice.id === preset.id}
                    onSelect={() => pickBlank(preset.id)}
                    onActivate={() => create({ kind: "blank", id: preset.id })}
                    title={preset.name}
                    meta={`${preset.width} × ${preset.height} dp`}
                    preview={<PresetIllustration id={preset.id} />}
                  />
                ))}
                <PresetCard
                  compact
                  selected={choice.kind === "blank" && choice.id === CUSTOM_ID}
                  onSelect={() => setChoice({ kind: "blank", id: CUSTOM_ID })}
                  title="Custom"
                  meta="Any size"
                  preview={<PresetIllustration id={CUSTOM_ID} />}
                />
              </div>
            </section>

            <section aria-labelledby="new-project-templates" className="space-y-2">
              <h3 id="new-project-templates" className="text-[13px] font-medium">
                Animation templates
              </h3>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {PROJECT_TEMPLATES.map((item) => {
                  const frames = templateFrames?.get(item.id) ?? [];
                  return (
                    <PresetCard
                      key={item.id}
                      selected={choice.kind === "template" && choice.id === item.id}
                      onSelect={() => setChoice({ kind: "template", id: item.id })}
                      onActivate={() => create({ kind: "template", id: item.id })}
                      title={item.title}
                      meta={templateMeta(frames)}
                      preview={<TemplateThumbnail frames={frames} />}
                    />
                  );
                })}
              </div>
            </section>
          </div>

          <form
            className="flex max-h-[60%] min-h-0 shrink-0 flex-col border-t border-border bg-sidebar min-[560px]:max-h-none min-[560px]:w-60 min-[560px]:border-t-0 min-[560px]:border-l md:w-64"
            onSubmit={(event) => {
              event.preventDefault();
              create();
            }}
          >
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3 md:p-5">
              <p className="mb-4 hidden text-[11px] font-medium tracking-wide text-muted-foreground uppercase md:block [@media(max-height:500px)]:hidden">
                Preset details
              </p>
              {template ? (
                <TemplateDetails
                  template={template}
                  frames={templateFrames?.get(template.id) ?? []}
                />
              ) : (
                <div className="space-y-3">
                  <div className="hidden md:block [@media(max-height:500px)]:hidden">
                    <p className="text-[14px] font-medium">{activePreset?.name ?? "Custom"}</p>
                    <p className="mt-1 text-[12px] text-muted-foreground">
                      {activePreset?.detail ?? "Set your own artboard dimensions"}
                    </p>
                  </div>
                  <label className="block min-w-0 space-y-1.5">
                    <span className="text-[12px] text-muted-foreground">Artboard name</span>
                    <input
                      value={name}
                      aria-invalid={!name.trim() || undefined}
                      aria-describedby={!name.trim() ? "project-name-error" : undefined}
                      maxLength={80}
                      onChange={(event) => setName(event.target.value)}
                      className="h-9 pointer-coarse:h-11 w-full rounded-md border border-transparent bg-secondary px-2.5 text-[13px] outline-none hover:border-border focus:border-primary aria-invalid:border-destructive"
                    />
                  </label>
                  {!name.trim() && (
                    <p
                      id="project-name-error"
                      role="status"
                      className="text-[12px] text-destructive"
                    >
                      Enter an artboard name.
                    </p>
                  )}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1">
                    <SizeInput
                      label="Width"
                      value={size.width}
                      invalid={!validSize(size.width)}
                      onChange={(value) => editSize({ ...size, width: value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 text-muted-foreground pointer-coarse:size-11"
                      aria-label="Swap width and height"
                      title="Swap width and height"
                      disabled={!validDimensions || Number(size.width) === Number(size.height)}
                      onClick={() => editSize({ width: size.height, height: size.width })}
                    >
                      <ArrowLeftRight aria-hidden="true" />
                    </Button>
                    <SizeInput
                      label="Height"
                      value={size.height}
                      invalid={!validSize(size.height)}
                      onChange={(value) => editSize({ ...size, height: value })}
                    />
                  </div>
                  {!validDimensions && (
                    <p
                      id="project-size-error"
                      role="status"
                      className="text-[12px] text-destructive"
                    >
                      Use whole sizes from 1 to {MAX_ARTBOARD_SIZE.toLocaleString()} dp.
                    </p>
                  )}
                  {validDimensions && (
                    <ArtboardPreview width={Number(size.width)} height={Number(size.height)} />
                  )}
                </div>
              )}
            </div>
            <div className="mt-auto flex shrink-0 justify-end gap-2 px-3 pb-3 pt-1 md:px-5 md:pb-5">
              <Button
                type="button"
                variant="ghost"
                className="pointer-coarse:h-11"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="min-w-24 pointer-coarse:h-11" disabled={!canCreate}>
                Create
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function templateMeta(frames: CanvasFrame[]) {
  if (!frames.length) return "";
  const first = frames[0]!.vector;
  const count =
    frames.length === 1 ? `${first.width} × ${first.height} dp` : `${frames.length} artboards`;
  const seconds = Math.max(...frames.map((frame) => frame.animation.duration)) / 1000;
  return `${count} · ${seconds.toLocaleString(undefined, { maximumFractionDigits: 1 })} s`;
}

function PresetCard({
  compact = false,
  selected,
  onSelect,
  onActivate,
  title,
  meta,
  preview,
}: {
  compact?: boolean;
  selected: boolean;
  onSelect: () => void;
  onActivate?: () => void;
  title: string;
  meta: string;
  preview: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl text-left transition-[background-color,box-shadow] outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-popover",
        selected
          ? "bg-primary/10 shadow-[inset_0_0_0_1.5px_var(--primary)]"
          : "shadow-[inset_0_0_0_1px_var(--border)] hover:bg-muted/60",
      )}
    >
      <input
        type="radio"
        name="project-preset"
        checked={selected}
        onChange={onSelect}
        onDoubleClick={onActivate}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
      {selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 right-1.5 md:top-2 md:right-2 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground"
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
      <span
        className={cn(
          "m-1 mb-0 h-16 place-items-center rounded-lg bg-muted/70 md:h-[88px]",
          compact
            ? "grid h-10 bg-[radial-gradient(var(--border)_0.8px,transparent_0.8px)] bg-size-[9px_9px] bg-center"
            : "grid",
        )}
      >
        {preview}
      </span>
      <span className={cn("px-2 py-2 lg:px-3 md:pb-2.5", compact && "text-center max-md:py-1")}>
        <span className="block truncate text-[13px] font-medium">{title}</span>
        <span className="block truncate text-[12px] text-muted-foreground tabular-nums">
          {meta}
        </span>
      </span>
    </label>
  );
}

/** Up to three of the template's artboards, rendered from their real artwork. */
function TemplateThumbnail({ frames }: { frames: CanvasFrame[] }) {
  const sources = React.useMemo(
    () =>
      frames.slice(0, 3).map((frame) => {
        const vector = frame.vector;
        const { svg } = exportStaticSVGWithDiagnostics(frame.layers, {
          width: 96,
          height: 96,
          viewBoxWidth: vector.viewportWidth ?? vector.width,
          viewBoxHeight: vector.viewportHeight ?? vector.height,
          rootVector: vector,
        });
        return { id: frame.id, src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` };
      }),
    [frames],
  );
  return (
    <span className="flex w-full min-w-0 items-center justify-center gap-1">
      {sources.map((source) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={source.id}
          src={source.src}
          alt=""
          className={cn(
            "object-contain p-1 dark:invert dark:hue-rotate-180",
            sources.length > 1 ? "aspect-square w-[29%] max-w-10" : "size-11 md:size-14",
          )}
        />
      ))}
    </span>
  );
}

function TemplateDetails({
  template,
  frames,
}: {
  template: ProjectTemplate;
  frames: CanvasFrame[];
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[13px] font-medium">{template.title}</p>
        <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
          {template.description}
        </p>
      </div>
      <dl className="space-y-1.5 text-[12px]">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Artboards</dt>
          <dd className="tabular-nums">{frames.length}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Size</dt>
          <dd className="tabular-nums">
            {frames[0] ? `${frames[0].vector.width} × ${frames[0].vector.height} dp` : "—"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Layers</dt>
          <dd className="tabular-nums">
            {frames.reduce((total, frame) => total + frame.layers.length, 0)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function ArtboardPreview({ width, height }: { width: number; height: number }) {
  const scale = 104 / Math.max(width, height);
  const x = Math.max(1, width * scale);
  const y = Math.max(1, height * scale);
  return (
    <div
      aria-hidden="true"
      className="hidden md:grid [@media(max-height:570px)]:hidden place-items-center rounded-lg bg-background/50 bg-[radial-gradient(var(--border)_0.8px,transparent_0.8px)] bg-size-[10px_10px] bg-center py-3"
    >
      <svg viewBox="-84 -84 168 168" className="size-40 text-primary" fill="none">
        <rect
          x={-x / 2}
          y={-y / 2}
          width={x}
          height={y}
          fill="currentColor"
          fillOpacity=".09"
          stroke="currentColor"
        />
        <g stroke="currentColor" strokeOpacity=".65">
          <path d={`M${-x / 2} ${-y / 2 - 8}v-6m0 3h${x}m0 -3v6`} />
          <path d={`M${x / 2 + 8} ${-y / 2}h6m-3 0v${y}m3 0h-6`} />
        </g>
        <g textAnchor="middle" className="fill-foreground text-[12px] tabular-nums">
          <text y={-y / 2 - 18}>{width}</text>
          <text transform="rotate(90)" y={-x / 2 - 18}>
            {height}
          </text>
        </g>
      </svg>
    </div>
  );
}

function SizeInput({
  label,
  value,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-[12px] text-muted-foreground">{label}</span>
      <span className="relative block">
        <input
          inputMode="numeric"
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "project-size-error" : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 pointer-coarse:h-11 w-full rounded-md border border-transparent bg-secondary pr-6 pl-2 text-[13px] tabular-nums outline-none hover:border-border focus:border-primary aria-invalid:border-destructive"
        />
        <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[11px] text-muted-foreground">
          dp
        </span>
      </span>
    </label>
  );
}
