// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";
import { compileAndroidArtboard } from "../androidCompiler";
import { exportVectorDrawable } from "../exporter";
import { gradientToSvg } from "../gradients";
import { importVectorDrawable } from "../import/androidVectorDrawable";
import { parsePath } from "../pathUtils";
import type { Gradient, Layer, TimelineBlock } from "../types";

const animation = { id: "none", name: "none", duration: 1, blocks: [] };

const stops = [
  { offset: 0, color: "#ff0000" },
  { offset: 1, color: "#0000ff" },
];

function compileFill(
  fillGradient: Gradient,
  changes: Partial<Layer> = {},
  blocks: TimelineBlock[] = [],
) {
  const layer: Layer = {
    id: "shape",
    name: "Shape",
    type: "path",
    visible: true,
    locked: false,
    from: parsePath("M10 10H20V20H10Z"),
    fillGradient,
    ...changes,
  };
  const bundle = compileAndroidArtboard({
    name: "Gradient",
    vector: { id: "vector", name: "Gradient", width: 100, height: 100, alpha: 1 },
    layers: [layer],
    animation: { ...animation, blocks },
  });
  const xml = bundle.files.find((file) => file.path.endsWith("_vector.xml"))!.content;
  const fill = importVectorDrawable(xml).layers.find((item) => item.type === "path")!.fillGradient!;
  return { fill, xml, diagnostics: bundle.diagnostics };
}

describe("Android gradient coordinate fidelity", () => {
  it("maps the gradient into local bounds before applying the wrapper transform", () => {
    const { fill } = compileFill(
      { type: "linear", angle: 0, stops },
      { translateX: 30, scaleY: 2 },
    );
    expect(fill).toMatchObject({ x1: 10, y1: 15, x2: 20, y2: 15 });
  });

  it("keeps equal-color lines aligned when a diagonal gradient stretches over a rectangle", () => {
    const { fill } = compileFill(
      { type: "linear", x1: 0, y1: 0, x2: 1, y2: 1, stops },
      { pathData: parsePath("M10 10H30V20H10Z") },
    );
    // Both (30,10) and (10,20) still project to the 50% stop.
    expect(fill).toMatchObject({ x1: 10, y1: 10, x2: 18, y2: 26 });
  });

  it("resolves a relative radial gradient against the path and warns on an ellipse", () => {
    const gradient: Gradient = { type: "radial", cx: 0.25, cy: 0.75, r: 0.4, stops };
    const square = compileFill(gradient);
    expect(square.fill).toMatchObject({ cx: 12.5, cy: 17.5, r: 4 });
    expect(square.diagnostics.filter((item) => item.severity === "warning")).toEqual([]);
    const rect = compileFill(gradient, { pathData: parsePath("M10 10H50V20H10Z") });
    expect(rect.fill).toMatchObject({ cx: 20, cy: 17.5, r: 8 });
    expect(rect.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "ELLIPTICAL_GRADIENT_APPROXIMATED",
        layerId: "shape",
      }),
    );
  });

  it("keeps a valid radius for empty trims and single-point bounds", () => {
    const radial: Gradient = { type: "radial", stops };
    const empty = compileFill(radial, { trimPathStart: 0.5, trimPathEnd: 0.5 });
    expect(empty.fill).toMatchObject({ cx: 15, cy: 15, r: 5 });
    const point = compileFill(radial, { pathData: parsePath("M10 10L10 10") });
    expect(point.xml).not.toMatch(/NaN|Infinity|gradientRadius="0"/);
  });

  it("retains viewport defaults for incomplete user-space radial gradients", () => {
    const { fill } = compileFill({ type: "radial", coordinateSpace: "userSpace", stops });
    expect(fill).toMatchObject({ cx: 50, cy: 50, r: 50 });
  });

  it("renders a collapsed radial gradient as the final stop without an invalid zero radius", () => {
    const { xml } = compileFill({
      type: "radial",
      r: 0,
      stops: [stops[0]!, { ...stops[1]!, opacity: 0.5 }],
    });
    expect(xml).not.toContain("android:gradientRadius");
    expect(xml).toContain('android:fillColor="#800000ff"');
  });

  it("uses the trimmed base geometry and reports animated changes to its bounds", () => {
    const { fill, diagnostics } = compileFill(
      { type: "linear", angle: 90, stops },
      { trimPathEnd: 0.375 },
      [
        {
          id: "trim",
          layerId: "shape",
          propertyName: "trimPathEnd",
          fromValue: 0.375,
          toValue: 1,
          startTime: 0,
          endTime: 1,
        },
      ],
    );
    expect(fill).toMatchObject({ x1: 15, y1: 10, x2: 15, y2: 15 });
    expect(diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "GRADIENT_BOUNDS_ANIMATED",
        layerId: "shape",
      }),
    );
  });

  it("keeps a partial path's viewport-space linear endpoints through preview and Android round trips", () => {
    const source = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
      xmlns:aapt="http://schemas.android.com/aapt"
      android:width="24dp"
      android:height="24dp"
      android:viewportWidth="100"
      android:viewportHeight="80">
      <path android:name="partial" android:pathData="M20,20 L60,20 L60,60 L20,60 Z">
        <aapt:attr name="android:fillColor">
          <gradient android:type="linear" android:startX="12.5" android:startY="7.25" android:endX="83.75" android:endY="70.5">
            <item android:offset="0" android:color="#ffff0000" />
            <item android:offset="1" android:color="#ff0000ff" />
          </gradient>
        </aapt:attr>
      </path>
    </vector>`;

    const imported = importVectorDrawable(source);
    const layer = imported.layers[0]!;
    const gradient = layer.fillGradient!;

    expect(gradient).toMatchObject({
      type: "linear",
      coordinateSpace: "userSpace",
      x1: 12.5,
      y1: 7.25,
      x2: 83.75,
      y2: 70.5,
    });

    // All SVG-driven previews call this same renderer. userSpaceOnUse makes the
    // imported endpoints resolve in the artboard's Android viewport coordinates,
    // rather than against this path's smaller 20..60 bounding box.
    const preview = gradientToSvg(gradient, "preview-gradient");
    expect(preview).toContain('gradientUnits="userSpaceOnUse"');
    expect(preview).toContain('x1="12.5"');
    expect(preview).toContain('y1="7.25"');
    expect(preview).toContain('x2="83.75"');
    expect(preview).toContain('y2="70.5"');

    const bundle = compileAndroidArtboard({
      name: "Partial gradient",
      layers: imported.layers,
      vector: {
        id: "vector",
        name: "Partial gradient",
        width: imported.width,
        height: imported.height,
        viewportWidth: imported.viewportWidth,
        viewportHeight: imported.viewportHeight,
        alpha: imported.alpha,
      },
      animation,
    });
    const xml = bundle.files.find((file) => file.path.endsWith("_vector.xml"))!.content;
    expect(xml).toContain('android:startX="12.5"');
    expect(xml).toContain('android:startY="7.25"');
    expect(xml).toContain('android:endX="83.75"');
    expect(xml).toContain('android:endY="70.5"');

    const reimported = importVectorDrawable(xml).layers[0]!.fillGradient!;
    expect(reimported).toMatchObject({
      coordinateSpace: "userSpace",
      x1: 12.5,
      y1: 7.25,
      x2: 83.75,
      y2: 70.5,
    });

    // The legacy one-layer Android path uses the same model semantics too.
    const legacy = exportVectorDrawable(layer, {
      width: 24,
      height: 24,
      viewBoxWidth: 100,
      viewBoxHeight: 80,
    });
    expect(legacy).toContain('android:startX="12.5"');
    expect(legacy).toContain('android:endX="83.75"');
  });

  it("retains Android radial center and radius as viewport-space values", () => {
    const source = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
      xmlns:aapt="http://schemas.android.com/aapt"
      android:width="24dp"
      android:height="24dp"
      android:viewportWidth="100"
      android:viewportHeight="80">
      <path android:name="partial" android:pathData="M20,20 L60,20 L60,60 L20,60 Z">
        <aapt:attr name="android:fillColor">
          <gradient android:type="radial" android:centerX="71" android:centerY="13" android:gradientRadius="31.5">
            <item android:offset="0" android:color="#ffff0000" />
            <item android:offset="1" android:color="#ff0000ff" />
          </gradient>
        </aapt:attr>
      </path>
    </vector>`;

    const imported = importVectorDrawable(source);
    const gradient = imported.layers[0]!.fillGradient!;
    expect(gradient).toMatchObject({
      type: "radial",
      coordinateSpace: "userSpace",
      cx: 71,
      cy: 13,
      r: 31.5,
    });
    const preview = gradientToSvg(gradient, "preview-radial");
    expect(preview).toContain('gradientUnits="userSpaceOnUse"');
    expect(preview).toContain('cx="71"');
    expect(preview).toContain('cy="13"');
    expect(preview).toContain('r="31.5"');

    const bundle = compileAndroidArtboard({
      name: "Radial gradient",
      layers: imported.layers,
      vector: {
        id: "vector",
        name: "Radial gradient",
        width: imported.width,
        height: imported.height,
        viewportWidth: imported.viewportWidth,
        viewportHeight: imported.viewportHeight,
        alpha: imported.alpha,
      },
      animation,
    });
    const xml = bundle.files.find((file) => file.path.endsWith("_vector.xml"))!.content;
    expect(xml).toContain('android:centerX="71"');
    expect(xml).toContain('android:centerY="13"');
    expect(xml).toContain('android:gradientRadius="31.5"');
  });
});
