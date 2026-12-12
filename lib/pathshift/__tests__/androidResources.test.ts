import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { compileAndroidArtboard } from "../androidCompiler";
import { parsePath } from "../pathUtils";

const sdk = process.env.PATHSHIFT_ANDROID_SDK;

it.skipIf(!sdk)("compiles and links exported Android resources with AAPT2", () => {
  const aapt = join(sdk!, "build-tools/36.0.0/aapt2");
  const platform = join(sdk!, "platforms/android-36/android.jar");
  const from = parsePath("M4 4H18V18H4Z");
  const bundle = compileAndroidArtboard({
    name: "Motion sample",
    vector: { id: "vector", name: "Sample", width: 24, height: 24, alpha: 1 },
    layers: [
      {
        id: "square",
        name: "Square",
        type: "path",
        visible: true,
        locked: false,
        from,
        pathData: from,
        fillType: "evenOdd",
        fillGradient: {
          type: "linear",
          angle: 45,
          stops: [
            { offset: 0, color: "#6633ff" },
            { offset: 1, color: "#ff3366" },
          ],
        },
      },
    ],
    animation: {
      id: "anim",
      name: "Motion",
      duration: 1000,
      blocks: ["HOLD", "cubic-bezier(0.4, 0, 0.2, 1)", "LINEAR"].map((interpolator, index) => ({
        id: String(index),
        layerId: "square",
        propertyName: "translateX",
        fromValue: index,
        toValue: index + 1,
        startTime: index * 300,
        endTime: index * 300 + 300,
        interpolator,
      })),
    },
  });
  expect(bundle.diagnostics.filter((item) => item.severity === "error")).toEqual([]);
  expect(bundle.files.some((file) => file.path.endsWith("_animated.xml"))).toBe(true);
  const cwd = mkdtempSync(join(tmpdir(), "pathshift-android-"));
  try {
    for (const file of bundle.files) {
      const path = join(cwd, file.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, file.content);
    }
    writeFileSync(
      join(cwd, "AndroidManifest.xml"),
      '<manifest package="app.pathshift.test"><application /></manifest>',
    );
    execFileSync(aapt, ["compile", "--dir", "res", "-o", "compiled.zip"], { cwd });
    execFileSync(
      aapt,
      [
        "link",
        "--manifest",
        "AndroidManifest.xml",
        "-I",
        platform,
        "--min-sdk-version",
        "24",
        "-o",
        "sample.apk",
        "compiled.zip",
      ],
      { cwd },
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
