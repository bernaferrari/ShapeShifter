// @vitest-environment happy-dom

/**
 * Pathshift 2026 — Gradient fill tests
 * Covers the shared gradient helpers, SVG / Vector Drawable export output,
 * and the SVG import roundtrip.
 */

import { describe, it, expect } from "vitest";
import { parsePath } from "../pathUtils";
import type { Gradient, Layer, PathData } from "../types";
import {
  dominantColor,
  gradientFromSolid,
  gradientToSvg,
  linearGradientAngle,
  withLinearGradientAngle,
  linearVector,
  normalizeStops,
  reverseGradientStops,
  sampleGradientStop,
} from "../gradients";
import { exportStaticSVG, exportVectorDrawable } from "../exporter";
import { importLayersFromSvg } from "../importers";

function makeLayer(overrides: Partial<Layer> = {}): Layer {
  const from: PathData = parsePath("M 0 0 L 10 0 L 10 10 L 0 10 Z");
  return {
    id: 7,
    name: "grad-layer",
    type: "path",
    from,
    to: from,
    pathData: from,
    visible: true,
    locked: false,
    ...overrides,
  };
}

const linear: Gradient = {
  type: "linear",
  angle: 90,
  stops: [
    { offset: 0, color: "#ff0000", opacity: 1 },
    { offset: 1, color: "#0000ff", opacity: 0.5 },
  ],
};

const radial: Gradient = {
  type: "radial",
  stops: [
    { offset: 0, color: "#ffffff" },
    { offset: 1, color: "#000000" },
  ],
};

describe("gradient helpers", () => {
  it("normalizeStops sorts by offset and clamps", () => {
    const stops = normalizeStops([
      { offset: 1.5, color: "#fff", opacity: 2 },
      { offset: -0.2, color: "#000", opacity: -1 },
    ]);
    expect(stops[0].offset).toBe(0);
    expect(stops[0].opacity).toBe(0);
    expect(stops[1].offset).toBe(1);
    expect(stops[1].opacity).toBe(1);
  });

  it("gradientFromSolid seeds a 2-stop color→transparent gradient", () => {
    const g = gradientFromSolid("linear", "#abcdef");
    expect(g.stops).toHaveLength(2);
    expect(g.stops[0].color).toBe("#abcdef");
    expect(g.stops[0].opacity).toBe(1);
    expect(g.stops[1].opacity).toBe(0);
    expect(g.angle).toBe(90);
  });

  it("linearVector maps 0deg to a left→right vector", () => {
    const v = linearVector(0);
    expect(v.x1).toBeCloseTo(0);
    expect(v.x2).toBeCloseTo(1);
    expect(v.y1).toBeCloseTo(0.5);
    expect(v.y2).toBeCloseTo(0.5);
  });

  it("linearVector maps 90deg to a top→bottom vector", () => {
    const v = linearVector(90);
    expect(v.y1).toBeCloseTo(0);
    expect(v.y2).toBeCloseTo(1);
  });

  it("gradientToSvg emits objectBoundingBox stops with baked alpha", () => {
    const svg = gradientToSvg(linear, "g1", 0.5);
    expect(svg).toContain("<linearGradient");
    expect(svg).toContain('id="g1"');
    expect(svg).toContain('gradientUnits="objectBoundingBox"');
    expect(svg).toContain('stop-color="#ff0000"');
    // 0.5 stop-opacity * 0.5 fillAlpha = 0.25
    expect(svg).toContain('stop-opacity="0.25"');
  });

  it("gradientToSvg emits a radialGradient for radial", () => {
    const svg = gradientToSvg(radial, "g2");
    expect(svg).toContain("<radialGradient");
    expect(svg).toContain('cx="0.5"');
  });

  it("preserves safe CSS named and functional stop colors", () => {
    const svg = gradientToSvg(
      {
        type: "linear",
        stops: [
          { offset: 0, color: "rebeccapurple" },
          { offset: 1, color: "rgb(0 64 255 / 50%)" },
        ],
      },
      "g3",
    );
    expect(svg).toContain('stop-color="rebeccapurple"');
    expect(svg).toContain('stop-color="rgb(0 64 255 / 50%)"');
  });

  it("dominantColor prefers the most opaque stop", () => {
    expect(dominantColor(linear)).toBe("#ff0000");
  });
});

describe("gradient export", () => {
  it("exportStaticSVG defines the gradient and references it by url()", () => {
    const svg = exportStaticSVG([makeLayer({ fillGradient: linear })]);
    expect(svg).toContain("<defs>");
    expect(svg).toContain("<linearGradient");
    expect(svg).toContain("ss-grad-7");
    expect(svg).toContain('fill="url(#ss-grad-7)"');
  });

  it("solid fills are unaffected by the gradient path", () => {
    const svg = exportStaticSVG([makeLayer({ fillColor: "#123456" })]);
    expect(svg).toContain('fill="#123456"');
    expect(svg).not.toContain("linearGradient");
  });

  it("exportVectorDrawable emits an aapt gradient block", () => {
    const vd = exportVectorDrawable(makeLayer({ fillGradient: linear }));
    expect(vd).toContain('xmlns:aapt="http://schemas.android.com/aapt"');
    expect(vd).toContain('<aapt:attr name="android:fillColor">');
    // Linear is Android's default gradient type, so the canonical compiler
    // leaves the redundant attribute out.
    expect(vd).not.toContain('android:type="radial"');
    // alpha baked into #AARRGGBB; 0.5 opacity ≈ #80
    expect(vd).toMatch(/android:color="#[0-9a-f]{8}"/i);
    expect(vd).not.toContain('android:fillColor="');
  });

  it("exportVectorDrawable still emits a solid fillColor when no gradient", () => {
    const vd = exportVectorDrawable(makeLayer({ fillColor: "#00ff00" }));
    expect(vd).toContain('android:fillColor="#00ff00"');
    expect(vd).not.toContain("aapt");
  });
});

describe("gradient import", () => {
  it("keeps relative color stops attached to a mirrored shape", () => {
    const [layer] = importLayersFromSvg(`<svg viewBox="0 0 20 40">
      <defs><linearGradient id="g">
        <stop offset="0" stop-color="black"/><stop offset="1" stop-color="white"/>
      </linearGradient></defs>
      <rect transform="translate(20 0) scale(-1 1)" x="2" width="10" height="20" fill="url(#g)"/>
    </svg>`);
    expect(layer.fillGradient!.x1).toBeCloseTo(1);
    expect(layer.fillGradient!.x2).toBeCloseTo(0);
  });

  it("keeps fractional gradient bounds and rotates around their midpoint in the inspector", () => {
    const [layer] = importLayersFromSvg(`<svg viewBox="0 0 24 24">
      <defs><linearGradient id="g" x1="25%" y1="10%" x2="75%" y2="10%">
        <stop offset="0" stop-color="black" stop-opacity="30%"/>
        <stop offset="1" stop-color="white"/>
      </linearGradient></defs>
      <rect width="12" height="12" fill="url(#g)"/>
    </svg>`);
    const source = layer.fillGradient!;
    expect(source).toMatchObject({ x1: 0.25, y1: 0.1, x2: 0.75, y2: 0.1 });
    expect(source.stops[0].opacity).toBeCloseTo(0.3);
    const rotated = withLinearGradientAngle(source, 90);
    expect(linearGradientAngle(rotated)).toBe(90);
    const roundTrip = importLayersFromSvg(exportStaticSVG([{ ...layer, fillGradient: rotated }]));
    expect(roundTrip[0].fillGradient).toMatchObject({ x1: 0.5, y1: -0.15, x2: 0.5, y2: 0.35 });
  });

  it("resolves viewport percentages and preserves color lines across anisotropic scaling", () => {
    const [layer] = importLayersFromSvg(`<svg viewBox="0 0 20 40">
      <defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x2="50%" y2="25%">
        <stop offset="0" stop-color="black"/><stop offset="1" stop-color="white"/>
      </linearGradient></defs>
      <rect transform="scale(2 1)" width="10" height="10" fill="url(#g)"/>
    </svg>`);
    // The previous 10,10 end stop passes through 20,10 in artboard coordinates.
    // The shortest vector to that color line is 8,16.
    expect(layer.fillGradient).toMatchObject({
      coordinateSpace: "userSpace",
      x1: 0,
      y1: 0,
      x2: 8,
      y2: 16,
    });
  });

  it("reads endpoint-only Android gradients and preserves their user-space span when editing", () => {
    const source: Gradient = {
      type: "linear",
      stops: linear.stops,
      coordinateSpace: "userSpace",
      x1: 5,
      y1: 8,
      x2: 5,
      y2: 12,
    };
    expect(linearGradientAngle(source)).toBe(90);
    expect(withLinearGradientAngle(source, 0)).toMatchObject({
      coordinateSpace: "userSpace",
      x1: 3,
      y1: 10,
      x2: 7,
      y2: 10,
    });
    expect(withLinearGradientAngle(linear, 30)).toEqual({ ...linear, angle: 30 });
  });

  it("parses a linearGradient url(#id) fill into the model", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff0000"/>
          <stop offset="1" stop-color="#0000ff" stop-opacity="0.5"/>
        </linearGradient>
      </defs>
      <path d="M0 0 L24 0 L24 24 L0 24 Z" fill="url(#g)"/>
    </svg>`;
    const layers: Layer[] = importLayersFromSvg(svg);
    expect(layers).toHaveLength(1);
    const g = layers[0].fillGradient;
    expect(g).toBeDefined();
    expect(g?.type).toBe("linear");
    expect(g?.stops).toHaveLength(2);
    expect(g?.stops[1].opacity).toBeCloseTo(0.5);
    // y-axis gradient ≈ 90deg
    expect(g?.angle).toBeCloseTo(90);
    // Solid fillColor is cleared in favor of the gradient.
    expect(layers[0].fillColor).toBe("");
  });

  it("parses a radialGradient fill", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <defs>
        <radialGradient id="r" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#fff"/>
          <stop offset="1" stop-color="#000"/>
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill="url(#r)"/>
    </svg>`;
    const layers: Layer[] = importLayersFromSvg(svg);
    expect(layers[0].fillGradient?.type).toBe("radial");
  });

  it("leaves solid fills as plain colors", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d="M0 0 L24 0 L24 24 Z" fill="#abcdef"/>
    </svg>`;
    const layers: Layer[] = importLayersFromSvg(svg);
    expect(layers[0].fillGradient).toBeUndefined();
    expect(layers[0].fillColor).toBe("#abcdef");
  });
});

describe("gradient stop editing", () => {
  const stops = [
    { offset: 0, color: "#000000", opacity: 1 },
    { offset: 1, color: "#FFFFFF", opacity: 0 },
  ];

  it("samples the color and opacity a new stop already shows", () => {
    expect(sampleGradientStop(stops, 0.5)).toEqual({ offset: 0.5, color: "#808080", opacity: 0.5 });
    expect(sampleGradientStop(stops, 0)).toMatchObject({ color: "#000000", opacity: 1 });
  });

  it("falls back to the nearest stop for colors it cannot blend", () => {
    const named = [
      { offset: 0, color: "red" },
      { offset: 1, color: "blue" },
    ];
    expect(sampleGradientStop(named, 0.2).color).toBe("red");
    expect(sampleGradientStop(named, 0.8).color).toBe("blue");
  });

  it("reverses stop order by mirroring offsets", () => {
    expect(reverseGradientStops([{ offset: 0.25, color: "#111111" }])).toEqual([
      { offset: 0.75, color: "#111111" },
    ]);
  });
});
