"use client";

import { useCallback } from "react";
import { recordExerciseExport } from "../animationExercise";
import { toast } from "sonner";
import {
  exportLiveDocument,
  LIVE_EXPORT_SCOPE,
  summarizeAndroidWarnings,
  type LiveExportKind,
  type LiveExportResult,
} from "@/lib/store/exportDocument";

export type EditorExportType = LiveExportKind;

function isEditorExportType(value: string): value is EditorExportType {
  return Object.hasOwn(LIVE_EXPORT_SCOPE, value);
}

function downloadContent(content: BlobPart, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Dialog and quick actions share validation, download and feedback. */
export function downloadExport(exported: LiveExportResult): boolean {
  const { kind, filename, content, mimeType, androidDiagnostics } = exported;
  const blocking = androidDiagnostics.find((item) => item.severity === "error");
  if (blocking) {
    toast.error("Android export needs attention", { description: blocking.message });
    return false;
  }
  downloadContent(
    typeof content === "string" ? content : new Uint8Array(content),
    mimeType,
    filename,
  );
  recordExerciseExport(exported.live.state.selectedFrameId, kind);
  const android = summarizeAndroidWarnings(androidDiagnostics);
  const other = [...exported.staticDiagnostics, ...exported.formatDiagnostics];
  if (android || other.length) {
    const count = android?.count ?? other.length;
    const summary = android?.description ?? other.map((item) => item.message).join(" ");
    toast.warning(`Exported with ${count} ${count === 1 ? "warning" : "warnings"}`, {
      description:
        kind === "avd" ? `${summary} Full details are in PATHSHIFT_EXPORT.txt.` : summary,
    });
  } else {
    toast.success("Exported", { description: filename, duration: 2000 });
  }
  return true;
}

export function useProjectExport() {
  return useCallback(async (type: string) => {
    if (!isEditorExportType(type)) {
      toast.error(`Unsupported export format: ${type}`);
      return;
    }
    try {
      downloadExport(await exportLiveDocument(type));
    } catch (error) {
      toast.error("Export failed", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);
}
