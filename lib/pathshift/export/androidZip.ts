import type { AndroidExportBundle } from "../androidCompiler";
import { createZip } from "../zip";
export function createAndroidExportZip(bundle: AndroidExportBundle): Uint8Array {
  const report = bundle.diagnostics
    .map(
      (diagnostic) =>
        `[${diagnostic.severity.toUpperCase()}] ${diagnostic.code}: ${diagnostic.message}`,
    )
    .join("\n");
  return createZip([
    ...bundle.files,
    {
      path: "PATHSHIFT_EXPORT.txt",
      content: report || "Android export completed without diagnostics.",
    },
  ]);
}
