"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { documentEditingIssues, validateEditorDocument } from "@/lib/pathshift/documentModel";
import { generateId } from "@/lib/pathshift/ids";
import { parsePath } from "@/lib/pathshift/pathUtils";
import { importLayersFromSvg } from "@/lib/pathshift/importers";
import {
  importAnimatedVectorBundle,
  isAnimatedVectorMarkup,
} from "@/lib/pathshift/import/androidAnimatedVector";
import { importVectorDrawable } from "@/lib/pathshift/import/androidVectorDrawable";
import { parseZip } from "@/lib/pathshift/zip";
import type { EditorDocument } from "@/lib/pathshift/types";
import { useEditorStore } from "@/lib/store/editorStore";
import { isEditableTarget } from "../hooks/useEditorKeyboardShortcuts";

import { createBlankFrames } from "@/lib/store/projectTemplates";

const SUPPORTED_FILE = /\.(svg|xml|json|pathshift|zip)$/i;

interface ImportSummary {
  title: string;
  importedArtwork?: boolean;
  description?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function importEditorZip(fileName: string, bytes: Uint8Array): ImportSummary {
  const entries = parseZip(bytes).map((entry) => ({
    path: entry.path,
    content:
      typeof entry.content === "string" ? entry.content : new TextDecoder().decode(entry.content),
  }));
  return applyAndroidImport(
    useEditorStore.getState(),
    fileName,
    importAnimatedVectorBundle(entries),
  );
}

export function importEditorText(fileName: string, text: string): ImportSummary {
  const lowerName = fileName.toLocaleLowerCase();
  const store = useEditorStore.getState();

  if (lowerName.endsWith(".json") || lowerName.endsWith(".pathshift")) {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed) || parsed.format !== "pathshift")
      throw new Error("Open a native Pathshift project, SVG, or Android vector file.");
    const issues = validateEditorDocument(parsed.document);
    if (issues.length) throw new Error(`Invalid project: ${issues[0]}`);
    const document = parsed.document as EditorDocument;
    const editingIssues = documentEditingIssues(document);
    if (editingIssues.length) throw new Error(`Unsupported project content: ${editingIssues[0]}`);
    const ownerId = parsed.activeOwnerId;
    if (
      ownerId !== undefined &&
      (typeof ownerId !== "string" ||
        (ownerId !== "__page_root__" && !document.frameIds.includes(ownerId)))
    )
      throw new Error("Invalid project: the active artboard no longer exists.");
    store.loadDocument(document);
    if (typeof ownerId === "string") useEditorStore.getState().selectFrame(ownerId);
    return {
      title: `Opened ${document.name}`,
      description: `${document.frameIds.length} artboard(s) · ${document.rootNodeIds.length} page vector(s)`,
    };
  }

  if (isAnimatedVectorMarkup(text)) {
    const imported = importAnimatedVectorBundle([{ path: fileName, content: text }]);
    return applyAndroidImport(store, fileName, imported);
  }
  const isVectorDrawable = lowerName.endsWith(".xml") || text.includes("<vector");
  const vectorDrawable = isVectorDrawable ? importVectorDrawable(text) : null;
  const layers =
    vectorDrawable?.layers ?? importLayersFromSvg(text, fileName.replace(/\.[^.]+$/, ""));
  if (!layers.length) throw new Error("No path data found in file");
  // Geometry and Android root metadata belong to one user action. Undoing only
  // the dimensions first would leave imported paths in the previous viewport.
  store.beginHistoryGesture();
  try {
    store.importLayers(layers);
    if (vectorDrawable) {
      store.updateVector({
        name: fileName.replace(/\.[^.]+$/, "") || store.vector.name,
        width: vectorDrawable.width,
        height: vectorDrawable.height,
        viewportWidth: vectorDrawable.viewportWidth,
        viewportHeight: vectorDrawable.viewportHeight,
        widthUnit: vectorDrawable.widthUnit,
        heightUnit: vectorDrawable.heightUnit,
        alpha: vectorDrawable.alpha,
        tint: vectorDrawable.tint,
        tintMode: vectorDrawable.tintMode,
        autoMirrored: vectorDrawable.autoMirrored,
        minSdk: vectorDrawable.minSdk,
      });
    }
  } finally {
    store.endHistoryGesture();
  }
  return {
    title: `Imported ${layers.length} layer(s)`,
    importedArtwork: true,
    description: isVectorDrawable ? "Vector Drawable" : "SVG",
  };
}

function applyAndroidImport(
  store: ReturnType<typeof useEditorStore.getState>,
  fileName: string,
  imported: ReturnType<typeof importAnimatedVectorBundle>,
): ImportSummary {
  store.loadProject({
    layers: imported.layers,
    vector: {
      id: store.vector.id,
      name: fileName.replace(/\.[^.]+$/, "") || store.vector.name,
      width: imported.width,
      height: imported.height,
      viewportWidth: imported.viewportWidth,
      viewportHeight: imported.viewportHeight,
      widthUnit: imported.widthUnit,
      heightUnit: imported.heightUnit,
      alpha: imported.alpha,
      tint: imported.tint,
      tintMode: imported.tintMode,
      autoMirrored: imported.autoMirrored,
      minSdk: imported.minSdk,
    },
    animation: imported.animation,
    hiddenLayerIds: [],
  });
  const warnings = imported.diagnostics.filter((diagnostic) => diagnostic.severity === "warning");
  const warningDescription = warnings.length
    ? ` · ${warnings.length} timing warning${warnings.length === 1 ? "" : "s"}: ${warnings[0]!.message}`
    : "";
  return {
    title: `Imported ${imported.layers.length} layer(s)`,
    description: `${imported.animation.blocks.length} Android track(s)${warningDescription}`,
  };
}

/** Opening artwork on its own artboard preserves both the existing project and the SVG viewport. */
export function importSvgArtboard(fileName: string, text: string): ImportSummary {
  const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (root.localName !== "svg") throw new Error("Choose an SVG document.");
  const box = root
    .getAttribute("viewBox")
    ?.trim()
    .split(/[ ,\s]+/)
    .map(Number);
  const hasBox = box?.length === 4 && box.every(Number.isFinite) && box[2]! > 0 && box[3]! > 0;
  const length = (attr: string) => {
    const value = Number(root.getAttribute(attr)?.replace(/px$/i, ""));
    return Number.isFinite(value) && value > 0 ? value : 24;
  };
  const width = hasBox ? box[2]! : length("width");
  const height = hasBox ? box[3]! : length("height");
  if (hasBox && (box[0] || box[1])) {
    root.setAttribute(
      "transform",
      `translate(${-box[0]!} ${-box[1]!}) ${root.getAttribute("transform") ?? ""}`,
    );
  }
  const name = fileName.replace(/\.svg$/i, "") || "Artwork";
  const layers = importLayersFromSvg(new XMLSerializer().serializeToString(root), name);
  if (!layers.some((layer) => layer.type === "path")) throw new Error("No path data found in file");
  const frame = createBlankFrames(name, width, height)[0]!;
  const roots = layers.filter((layer) => !layer.parentId);
  if (roots.length > 1) {
    const groupId = generateId("group");
    for (const layer of roots) layer.parentId = groupId;
    const empty = parsePath("");
    layers.unshift({
      id: groupId,
      type: "group",
      name,
      visible: true,
      locked: false,
      from: empty,
      to: empty,
      pathData: empty,
      alpha: 1,
    });
  }
  frame.layers = layers;
  const store = useEditorStore.getState();
  store.addFrame(frame);
  const next = useEditorStore.getState();
  const selected = layers.find(
    (layer) => !layer.parentId && layer.visible && layer.type !== "clipPath",
  );
  if (selected) next.selectLayers([selected.id]);
  next.fitWorldToFrames([next.selectedFrameId]);
  return { title: `Imported ${name}`, importedArtwork: true };
}

export function useProjectImport(onArtworkImported?: () => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const svgArtboard = useRef(false);
  const [importedArtboardId, setImportedArtboardId] = useState<string | null>(null);
  const openFilePicker = useCallback((newArtboard = false) => {
    if (!inputRef.current) return;
    svgArtboard.current = newArtboard;
    inputRef.current.accept = newArtboard ? ".svg" : ".svg,.xml,.json,.pathshift,.zip";
    inputRef.current.multiple = !newArtboard;
    inputRef.current.click();
  }, []);

  const importFiles = useCallback(
    async (files: File[], newArtboard = false) => {
      const supported = files.filter((file) => SUPPORTED_FILE.test(file.name));
      if (!supported.length) {
        toast.error("Choose an SVG, Vector Drawable, AVD ZIP, or Pathshift project");
        return;
      }
      const xmlFiles = supported.filter((file) => /\.xml$/i.test(file.name));
      const xmlTexts = await Promise.all(
        xmlFiles.map(async (file) => ({ path: file.name, content: await file.text() })),
      );
      if (xmlTexts.some((file) => isAnimatedVectorMarkup(file.content)) && xmlTexts.length > 1) {
        try {
          const summary = applyAndroidImport(
            useEditorStore.getState(),
            xmlFiles[0]!.name,
            importAnimatedVectorBundle(xmlTexts),
          );
          toast.success(summary.title, { description: summary.description });
        } catch (error) {
          toast.error("Couldn’t import Android bundle", { description: String(error) });
        }
        return;
      }
      if (supported.length > 1) toast.info(`Importing ${supported.length} files…`);
      for (const file of supported) {
        try {
          const summary = file.name.toLowerCase().endsWith(".zip")
            ? importEditorZip(file.name, new Uint8Array(await file.arrayBuffer()))
            : newArtboard
              ? importSvgArtboard(file.name, await file.text())
              : importEditorText(file.name, await file.text());
          toast.success(summary.title, { description: summary.description });
          if (newArtboard && summary.importedArtwork)
            setImportedArtboardId(useEditorStore.getState().selectedFrameId);
          if (summary.importedArtwork) onArtworkImported?.();
        } catch (error) {
          toast.error(`Couldn’t import ${file.name}`, { description: String(error) });
        }
      }
    },
    [onArtworkImported],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      if (
        document.querySelector(
          '[role="dialog"][aria-modal="true"]:not([hidden]):not([data-closed])',
        )
      )
        return;
      const text = event.clipboardData?.getData("text/plain")?.trim();

      const isSvg = text?.includes("<svg") || text?.includes("<path ");
      const isVectorDrawable = text?.includes("<vector");
      if (!isSvg && !isVectorDrawable) {
        event.preventDefault();
        useEditorStore.getState().pasteLayers();
        return;
      }
      event.preventDefault();
      try {
        const summary = importEditorText(isVectorDrawable ? "pasted.xml" : "pasted.svg", text!);
        toast.success(summary.title, { description: summary.description });
        if (summary.importedArtwork) onArtworkImported?.();
      } catch (error) {
        toast.error("Couldn’t import pasted content", { description: String(error) });
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onArtworkImported]);

  const dragHandlers = {
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      if (event.dataTransfer.types.includes("Files")) setIsDraggingFile(true);
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      if (event.dataTransfer.types.includes("Files")) setIsDraggingFile(true);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const bounds = event.currentTarget.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX >= bounds.right ||
        event.clientY < bounds.top ||
        event.clientY >= bounds.bottom
      ) {
        setIsDraggingFile(false);
      }
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setIsDraggingFile(false);
      void importFiles(Array.from(event.dataTransfer.files));
    },
  };

  const importPickedFiles = (files: File[]) => importFiles(files, svgArtboard.current);
  return {
    importedArtboardId,
    importPickedFiles,
    inputRef,
    isDraggingFile,
    openFilePicker,
    importFiles,
    dragHandlers,
  };
}
