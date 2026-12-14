"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Braces,
  Check,
  FileText,
  Film,
  Layers,
  PenTool,
  Smartphone,
  Spline,
  SunMoon,
  Waypoints,
  Code,
  ChevronRight,
  Download,
  Info,
  Loader2,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { downloadExport } from "./project/useProjectExport";
import { toast } from "sonner";
import { useEditorStore } from "@/lib/store/editorStore";
import { type ExportOptions } from "@/lib/pathshift/exporter";
import {
  exportLiveDocument,
  resolveExportOptions,
  type LiveExportResult,
  type LiveExportKind,
} from "@/lib/store/exportDocument";
import { CAPABILITY_MATRIX, type ExportFormatId } from "@/lib/pathshift/formatCapabilities";

interface ExportDialogProps {
  children: React.ReactNode;
}

export function ExportDialog({ children }: ExportDialogProps) {
  const layers = useEditorStore((state) => state.layers);
  const selectedLayerId = useEditorStore((state) => state.selectedLayerId);
  const vector = useEditorStore((state) => state.vector);
  const isRepeating = useEditorStore((state) => state.isRepeating);
  const animation = useEditorStore((state) => state.animation);
  const frames = useEditorStore((state) => state.frames);
  const selectedFrameId = useEditorStore((state) => state.selectedFrameId);
  const currentLayer = layers.find((l) => String(l.id) === String(selectedLayerId)) || layers[0];
  const selectedFrame = frames.find((frame) => frame.id === selectedFrameId);

  const [open, setOpen] = useState(false);
  const storedFormat = useEditorStore((state) => state.preferredExportFormat);
  const setPreferredExportFormat = useEditorStore((state) => state.setPreferredExportFormat);
  const [format, setFormat] = useState(storedFormat);
  const changeOpen = (next: boolean) => {
    if (next) {
      // Offer a usable download without changing the saved preference.
      setFormat(storedFormat === "avd" && !animation.blocks.length ? "vector" : storedFormat);
      setPreview({ ready: false, pending: true, messages: [] });
    }
    setOpen(next);
  };
  const [overrides, setOptions] = useState<ExportOptions>({});
  const options = React.useMemo(
    () =>
      resolveExportOptions(
        { layers, vector, animation, state: useEditorStore.getState() },
        overrides,
      ),
    [layers, vector, animation, selectedLayerId, isRepeating, overrides],
  );
  const [dimensionDrafts, setDimensions] = useState<{ width: string; height: string } | null>(null);
  const dimensions = dimensionDrafts ?? {
    width: String(options.width),
    height: String(options.height),
  };
  const [dimensionsTouched, setDimensionsTouched] = useState(false);
  const hasDimensions = ["svg", "static", "pdf", "spritesheet"].includes(format);
  const validDimension = (value: string) =>
    /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 16384;
  const dimensionsValid = validDimension(dimensions.width) && validDimension(dimensions.height);

  // Per-format capability summary: N of M animated-track kinds fully supported.
  const capabilityProfile = CAPABILITY_MATRIX[format as ExportFormatId] ?? null;
  const capabilitySummary = (() => {
    if (!capabilityProfile) return null;
    const capabilities = Object.values(capabilityProfile.capabilities);
    const supportedCount = capabilities.filter((c) => c.supported).length;
    const notes = [
      ...new Set([
        ...capabilities.filter((c) => !c.supported && c.note).map((c) => c.note),
        ...capabilityProfile.notes,
      ]),
    ];
    return {
      text: `${supportedCount} of ${capabilities.length} animated-track kinds fully supported in this format.`,
      notes,
    };
  })();
  const [isExporting, setIsExporting] = useState(false);
  const [preview, setPreview] = useState<{
    ready: boolean;
    messages: string[];
    warning?: boolean;
    pending?: boolean;
  }>({
    ready: false,
    pending: true,
    messages: [],
  });
  const [generated, setGenerated] = useState<LiveExportResult | null>(null);
  const [artworkPreview, setArtworkPreview] = useState<string | null>();
  const [darkPreview, setDarkPreview] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setGenerated(null);
    setPreview({ ready: false, pending: true, messages: ["Generating output preview…"] });
    exportLiveDocument(format as LiveExportKind, options)
      .then((result) => {
        if (cancelled) return;
        setGenerated(result);
        const diagnostics = [
          ...result.androidDiagnostics,
          ...result.staticDiagnostics,
          ...result.formatDiagnostics,
        ];
        const errors = diagnostics.filter((d) => d.severity === "error");
        const warnings = diagnostics.filter((d) => d.severity === "warning");
        const messages = errors.length ? errors : diagnostics;
        setPreview({
          ready: errors.length === 0,
          warning: warnings.length > 0,
          messages: [...new Set(messages.map((d) => d.message))],
        });
      })
      .catch((error) => {
        if (!cancelled)
          setPreview({
            ready: false,
            messages: [
              error instanceof Error ? error.message : "This document could not be exported.",
            ],
          });
      });
    return () => {
      cancelled = true;
    };
  }, [open, format, selectedFrameId, selectedLayerId, layers, animation, vector, frames, options]);

  // Every artwork format gets a visual: the artboard's first pose as a static SVG.
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setArtworkPreview(undefined);
    exportLiveDocument("static", options)
      .then((result) => {
        if (!cancelled && typeof result.content === "string")
          setArtworkPreview(
            `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.content)}`,
          );
      })
      .catch(() => {
        if (!cancelled) setArtworkPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedFrameId, layers, animation, vector, frames, options]);

  const formatOptions: Array<{
    key: typeof format;
    label: string;
    hint: string;
    beta?: boolean;
    experimental?: boolean;
  }> = [
    { key: "compose", label: "Jetpack Compose", hint: "Kotlin · KT" },
    { key: "flutter", label: "Flutter", hint: "Dart" },
    { key: "avd", label: "Animated Vector", hint: "Android · ZIP" },
    { key: "lottie", label: "Lottie", hint: "JSON", beta: true },
    { key: "vector", label: "Vector Drawable", hint: "Android · XML" },
    { key: "svg", label: "Morph SVG", hint: "Restyled endpoints", experimental: true },
    { key: "static", label: "SVG", hint: "Web · Static" },
    { key: "css", label: "Morph CSS", hint: "Endpoint geometry", experimental: true },
    { key: "pdf", label: "PDF", hint: "Print", beta: true },
    {
      key: "spritesheet",
      label: "Sprite sheet",
      hint: "Endpoint frames",
      experimental: true,
    },
    { key: "json", label: "Pathshift project", hint: "Editable JSON" },
  ];

  const svgOutput =
    generated?.mimeType === "image/svg+xml" && typeof generated.content === "string"
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(generated.content)}`
      : null;
  const demo = ["svg", "css", "spritesheet"].includes(format);
  const demosOpen = showDemos || demo;
  const outputSize = generated ? new Blob([generated.content as BlobPart]).size : null;
  const scopeLabel = demo
    ? `Selected path · ${currentLayer?.name ?? "No path selected"}`
    : format === "json"
      ? "Whole document"
      : `${selectedFrameId === "__page_root__" ? "Page" : "Artboard"} · ${selectedFrame?.name || vector.name}`;
  const handleExport = async () => {
    setIsExporting(true);
    try {
      const exported = await exportLiveDocument(format, options);
      if (downloadExport(exported)) setOpen(false);
    } catch (error) {
      toast.error("Export failed", {
        description:
          error instanceof Error ? error.message : "Try exporting again or save a project backup.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const sliderRow = (
    label: string,
    value: number,
    unit: string,
    props: { min: number; max: number; ariaLabel: string; onChange: (value: number) => void },
  ) => (
    <div className="grid grid-cols-[88px_minmax(0,1fr)_44px] items-center gap-3">
      <Label className="text-[12px] font-normal text-muted-foreground">{label}</Label>
      <Slider
        value={[value]}
        min={props.min}
        max={props.max}
        step={0.1}
        aria-label={props.ariaLabel}
        onValueChange={(v) => props.onChange(Array.isArray(v) ? v[0] : v)}
      />
      <span className="text-right text-[12px] tabular-nums">
        {value}
        {unit}
      </span>
    </div>
  );

  const hasOptions = ["svg", "css", "spritesheet", "static", "pdf"].includes(format);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={children as React.ReactElement} />
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(720px,calc(100%-2rem))]">
        <DialogHeader className="flex-row items-baseline gap-3 border-b border-border px-4 py-4 pr-12 sm:pl-5">
          <DialogTitle className="text-[15px]">Export</DialogTitle>
          <DialogDescription className="min-w-0 truncate text-[12px]" title={scopeLabel}>
            {scopeLabel}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-1 items-start gap-3 overflow-y-auto overscroll-contain p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-5 sm:p-5">
          <div className="min-w-0 space-y-3">
            <figure className="min-w-0">
              <div
                className={cn(
                  "relative flex h-[clamp(6rem,18dvh,10rem)] items-center justify-center rounded-xl bg-[length:14px_14px] p-3 ring-1 ring-inset ring-border sm:h-[274px] sm:p-8",
                  darkPreview
                    ? "bg-[#15171b] bg-[radial-gradient(#ffffff22_0.8px,transparent_1px)]"
                    : "bg-[#fafbfc] bg-[radial-gradient(#10182822_0.8px,transparent_1px)]",
                )}
              >
                {!demo && (
                  <button
                    type="button"
                    aria-label="Dark preview background"
                    aria-pressed={darkPreview}
                    title="Toggle preview background"
                    onClick={() => setDarkPreview((value) => !value)}
                    className={cn(
                      "absolute right-2 bottom-2 z-10 grid size-8 place-items-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11",
                      darkPreview
                        ? "bg-white/10 text-white hover:bg-white/20"
                        : "bg-black/5 text-neutral-700 hover:bg-black/10",
                    )}
                  >
                    <SunMoon className="size-4" />
                  </button>
                )}
                {demo && svgOutput && format === "svg" ? (
                  <iframe
                    title="Generated morph demo preview"
                    sandbox="allow-scripts"
                    src={svgOutput}
                    className="size-full rounded-md"
                  />
                ) : demo && svgOutput ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={svgOutput}
                    alt="Generated SVG output"
                    className="size-full object-contain"
                  />
                ) : demo && generated && typeof generated.content === "string" ? (
                  <pre
                    aria-label="Generated export output"
                    className="size-full overflow-auto rounded-md bg-background/80 p-2 text-[11px]"
                  >
                    {generated.content.slice(0, 6000)}
                  </pre>
                ) : artworkPreview && !demo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={artworkPreview}
                    alt={`Preview of ${selectedFrame?.name || vector.name}`}
                    className="size-full object-contain drop-shadow-sm"
                  />
                ) : (demo && !preview.pending) || (!demo && artworkPreview === null) ? (
                  <span className="rounded-md bg-background px-3 py-1 text-xs">
                    Preview unavailable
                  </span>
                ) : (
                  <Loader2
                    aria-label="Loading preview"
                    className="size-4 animate-spin text-neutral-700"
                  />
                )}
              </div>
              <figcaption className="flex items-center gap-2 pt-3 text-[12px]">
                <span title={generated?.filename} className="min-w-0 flex-1 truncate font-medium">
                  {generated?.filename ?? "Preparing file…"}
                </span>
                {outputSize != null && (
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatBytes(outputSize)}
                  </span>
                )}
              </figcaption>
            </figure>
            {demo && (
              <p className="rounded-lg bg-secondary p-3 text-[12px] leading-relaxed text-muted-foreground">
                Experimental morph demo. Uses this path’s From → To geometry, with separate styling
                and timing. It does not export authored fills, transforms, masks, or timeline
                motion.
                {format === "svg" &&
                  " Includes a dark background, ghost endpoints, a colored outline, and demo easing."}
              </p>
            )}
          </div>
          <div className="min-w-0 space-y-3">
            <div role="radiogroup" aria-label="Export format" className="space-y-2">
              <div className="grid gap-0.5">
                {formatOptions
                  .filter((item) => !item.experimental)
                  .map((item) => (
                    <FormatOption
                      key={item.key}
                      item={item}
                      selected={format === item.key}
                      onSelect={() => {
                        setFormat(item.key);
                        setPreferredExportFormat(item.key);
                      }}
                    />
                  ))}
              </div>
              <button
                type="button"
                aria-expanded={demosOpen}
                onClick={() => setShowDemos(!demosOpen)}
                disabled={demo}
                className="flex w-full min-h-8 items-center gap-1 border-t border-border pt-2 pointer-coarse:min-h-11 text-[12px] text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none"
              >
                <ChevronRight
                  className={cn("size-3.5 transition-transform", demosOpen && "rotate-90")}
                />
                Experimental morph demos
              </button>
              {demosOpen && (
                <div className="grid gap-0.5">
                  {formatOptions
                    .filter((item) => item.experimental)
                    .map((item) => (
                      <FormatOption
                        key={item.key}
                        item={item}
                        selected={format === item.key}
                        onSelect={() => {
                          setFormat(item.key);
                          setPreferredExportFormat(item.key);
                        }}
                      />
                    ))}
                </div>
              )}
            </div>

            {hasOptions && (
              <div className="space-y-3">
                {["svg", "css", "spritesheet"].includes(format) &&
                  sliderRow("Duration", options.duration, "s", {
                    min: 0.4,
                    max: 4,
                    ariaLabel: "Export duration in seconds",
                    onChange: (duration) => setOptions({ ...overrides, duration }),
                  })}
                {["svg", "spritesheet"].includes(format) &&
                  sliderRow("Stroke width", options.strokeWidth, "px", {
                    min: 0.5,
                    max: 8,
                    ariaLabel: "Export stroke width",
                    onChange: (strokeWidth) => setOptions({ ...overrides, strokeWidth }),
                  })}
                {hasDimensions && (
                  <div className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3">
                    <Label
                      htmlFor="export-width"
                      className="text-[12px] font-normal text-muted-foreground"
                    >
                      Size
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <SizeField
                        id="export-width"
                        label="Width"
                        prefix="W"
                        value={dimensions.width}
                        invalid={dimensionsTouched && !validDimension(dimensions.width)}
                        onBlur={() => setDimensionsTouched(true)}
                        onChange={(value) => {
                          setDimensions({ ...dimensions, width: value });
                          if (validDimension(value))
                            setOptions({ ...overrides, width: Number(value) });
                        }}
                      />
                      <SizeField
                        id="export-height"
                        label="Height"
                        prefix="H"
                        value={dimensions.height}
                        invalid={dimensionsTouched && !validDimension(dimensions.height)}
                        onBlur={() => setDimensionsTouched(true)}
                        onChange={(value) => {
                          setDimensions({ ...dimensions, height: value });
                          if (validDimension(value))
                            setOptions({ ...overrides, height: Number(value) });
                        }}
                      />
                    </div>
                  </div>
                )}
                {hasDimensions && dimensionsTouched && !dimensionsValid && (
                  <p role="status" className="text-[12px] text-destructive">
                    Use whole sizes between 1 and 16,384 px.
                  </p>
                )}
              </div>
            )}
          </div>
          {preview.messages.length > 0 && (
            <ul
              role="status"
              className={cn(
                "sm:col-span-2 space-y-1 rounded-lg px-3 py-2 text-[12px] leading-snug",
                !preview.ready && !preview.pending
                  ? "bg-destructive/10 text-destructive"
                  : preview.warning
                    ? "bg-amber-500/10 text-amber-900 dark:text-amber-200"
                    : "bg-secondary/70 text-muted-foreground",
              )}
            >
              {preview.messages.map((message, index) => (
                <li key={message} className="flex gap-2">
                  {index === 0 && (preview.warning || (!preview.ready && !preview.pending)) && (
                    <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  )}
                  {message}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-border pl-3.5 sm:pl-5 pr-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {capabilitySummary && capabilitySummary.notes.length > 0 ? (
            <Popover>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
                  />
                }
              >
                <Info className="size-3.5" />
                What’s supported
              </PopoverTrigger>
              <PopoverContent
                side="top"
                align="start"
                className="max-h-[60dvh] w-72 max-w-[90vw] space-y-1.5 overflow-y-auto text-[12px]"
              >
                <p className="font-medium">{capabilitySummary.text}</p>
                {capabilitySummary.notes.map((note) => (
                  <p key={note} className="text-muted-foreground">
                    {note}
                  </p>
                ))}
              </PopoverContent>
            </Popover>
          ) : null}
          <Button
            onClick={handleExport}
            className="ml-auto h-9 min-w-24 gap-1.5 px-4 text-[13px] pointer-coarse:h-11"
            disabled={isExporting || !preview.ready || (hasDimensions && !dimensionsValid)}
          >
            {isExporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download aria-hidden />}
            {isExporting ? "Exporting…" : "Export"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SizeField({
  id,
  label,
  prefix,
  value,
  invalid,
  onBlur,
  onChange,
}: {
  id: string;
  label: string;
  prefix: string;
  value: string;
  invalid: boolean;
  onBlur: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[11px] text-muted-foreground">
        {prefix}
      </span>
      <input
        id={id}
        inputMode="numeric"
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ""))}
        className="h-7 pointer-coarse:h-11 w-full rounded-md border border-transparent bg-secondary pr-2 pl-6 text-[12px] tabular-nums outline-none hover:border-border focus:border-primary aria-invalid:border-destructive"
      />
    </label>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const formatIcons = {
  compose: Code,
  flutter: Braces,
  avd: Film,
  vector: Smartphone,
  lottie: Waypoints,
  static: PenTool,
  json: Layers,
  pdf: FileText,
  svg: Spline,
  css: Code,
  spritesheet: Braces,
};

function FormatOption({
  item,
  selected,
  onSelect,
}: {
  item: { key: keyof typeof formatIcons; label: string; hint: string; beta?: boolean };
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = formatIcons[item.key];
  return (
    <label
      className={cn(
        "relative flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
        selected ? "bg-primary/12 text-primary" : "hover:bg-accent",
      )}
    >
      <input
        type="radio"
        name="export-format"
        checked={selected}
        onChange={onSelect}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
      <Icon aria-hidden className={cn("size-4 shrink-0", !selected && "text-muted-foreground")} />
      <span className="flex flex-1 flex-wrap items-center gap-x-1.5 text-[13px] font-medium">
        {item.label}
        {item.beta && (
          <span className="rounded bg-foreground/5 px-1 text-[10px] text-muted-foreground">
            Beta
          </span>
        )}
      </span>
      <span className="text-right text-[11px] text-muted-foreground">{item.hint}</span>
      <Check aria-hidden className={cn("size-4 shrink-0", !selected && "invisible")} />
    </label>
  );
}
