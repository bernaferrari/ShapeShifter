/**
 * Pathshift 2026 - Gradient helpers
 * Shared utilities for normalizing, seeding, rendering and exporting gradient
 * fills. Keeping the SVG/CSS generation in one place keeps the canvas renderers,
 * the Inspector preview, and the exporters perfectly in sync.
 */

import type { Gradient, GradientStop } from "./types";

/** Clamp a value to [0, 1]. */
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

/** Stable, sorted, clamped copy of the stops (never mutates the input). */
export function normalizeStops(stops: GradientStop[]): GradientStop[] {
  return [...stops]
    .map((s) => ({
      offset: clamp01(s.offset),
      color: s.color || "#000000",
      opacity: s.opacity == null ? 1 : clamp01(s.opacity),
    }))
    .sort((a, b) => a.offset - b.offset);
}

/** Encode arbitrary stable data as a collision-resistant, XML-safe id fragment. */
export function svgIdFragment(value: string | number): string {
  const encoded = Array.from(String(value))
    .map((character) =>
      /^[A-Za-z0-9_-]$/.test(character) ? character : `_${character.codePointAt(0)!.toString(16)}_`,
    )
    .join("");
  return encoded || "item";
}

/** A deterministic, XML-safe id for a layer's gradient `<defs>` entry. */
export const gradientDomId = (layerId: string | number) => `ss-grad-${svgIdFragment(layerId)}`;

/**
 * Seed a fresh gradient from a solid color when the user switches Solid→Gradient,
 * so the editor is never empty: full color → transparent.
 */
export function gradientFromSolid(type: Gradient["type"], color: string): Gradient {
  const base = color && color.startsWith("#") ? color : "#000000";
  return {
    type,
    angle: type === "linear" ? 90 : undefined,
    stops: [
      { offset: 0, color: base, opacity: 1 },
      { offset: 1, color: base, opacity: 0 },
    ],
  };
}

/**
 * Convert a linear gradient angle (degrees, 0 = →, 90 = ↓) into the
 * objectBoundingBox x1/y1/x2/y2 vector SVG expects.
 */
export function linearVector(angleDeg: number): { x1: number; y1: number; x2: number; y2: number } {
  const rad = ((angleDeg ?? 0) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  // Center the gradient line on (0.5, 0.5) and project to the unit box edges.
  return {
    x1: 0.5 - dx / 2,
    y1: 0.5 - dy / 2,
    x2: 0.5 + dx / 2,
    y2: 0.5 + dy / 2,
  };
}

const finite = (value: number | undefined): value is number => Number.isFinite(value);

/** Whether a gradient is anchored in the document / Android viewport coordinate space. */
export function gradientUsesUserSpace(gradient: Gradient): boolean {
  return gradient.coordinateSpace === "userSpace";
}

/**
 * Resolve a linear gradient to concrete endpoints. Exact imported endpoints take
 * precedence over the angle control, keeping Android's viewport-space data
 * intact while leaving UI-created angle gradients unchanged.
 */
export function linearGradientCoordinates(
  gradient: Pick<Gradient, "x1" | "y1" | "x2" | "y2" | "angle">,
): { x1: number; y1: number; x2: number; y2: number } {
  if (finite(gradient.x1) && finite(gradient.y1) && finite(gradient.x2) && finite(gradient.y2)) {
    return { x1: gradient.x1, y1: gradient.y1, x2: gradient.x2, y2: gradient.y2 };
  }
  return linearVector(gradient.angle ?? 0);
}

/** Transform the normal to the equal-color lines by the inverse transpose.
 * Scaling the two endpoints directly tilts those lines under anisotropic
 * transforms. Using the adjugate avoids division by a zero determinant. */
export function transformLinearGradient(
  gradient: Gradient,
  [a, b, c, d, e, f]: readonly [number, number, number, number, number, number],
) {
  const vector = linearGradientCoordinates(gradient);
  const x1 = a * vector.x1 + c * vector.y1 + e;
  const y1 = b * vector.x1 + d * vector.y1 + f;
  const dx = vector.x2 - vector.x1;
  const dy = vector.y2 - vector.y1;
  const nx = d * dx - b * dy;
  const ny = a * dy - c * dx;
  const norm = nx * nx + ny * ny;
  const factor = norm ? ((a * d - b * c) * (dx * dx + dy * dy)) / norm : 0;
  return { x1, y1, x2: x1 + nx * factor, y2: y1 + ny * factor };
}

export function linearGradientAngle(gradient: Gradient): number {
  if (finite(gradient.angle)) return gradient.angle;
  const { x1, y1, x2, y2 } = linearGradientCoordinates(gradient);
  return (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
}

/** Imported endpoints override angle. Rotate those endpoints around their own center. */
export function withLinearGradientAngle(gradient: Gradient, angle: number): Gradient {
  if (!finite(gradient.x1) || !finite(gradient.y1) || !finite(gradient.x2) || !finite(gradient.y2))
    return { ...gradient, angle };
  const { x1, y1, x2, y2 } = gradient;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const radius = Math.hypot(x2 - x1, y2 - y1) / 2;
  const radians = (angle * Math.PI) / 180;
  const dx = Math.cos(radians) * radius;
  const dy = Math.sin(radians) * radius;
  return { ...gradient, angle, x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy };
}

const fmt = (n: number) => Number(n.toFixed(4)).toString();

const SAFE_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SAFE_NAMED_COLOR = /^[a-z]+$/i;
const SAFE_COLOR_FUNCTION =
  /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([-+\d.,%/\sA-Za-z]+\)$/;
const SAFE_ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;

/** Allowlist a stop-color so imported markup cannot break out of SVG attributes. */
export function sanitizeCssColor(color: string | undefined, fallback = "#000000"): string {
  const value = (color ?? "").trim();
  return SAFE_COLOR.test(value) || SAFE_NAMED_COLOR.test(value) || SAFE_COLOR_FUNCTION.test(value)
    ? value
    : fallback;
}

/** Allowlist a DOM id used inside generated gradient markup. */
export function sanitizeSvgId(id: string, fallback = "ss-grad"): string {
  return SAFE_ID.test(id) ? id : fallback;
}

/**
 * Render a gradient as an SVG `<linearGradient>`/`<radialGradient>` element string.
 * Existing gradients use `gradientUnits="objectBoundingBox"`. Imported Android
 * gradients use `userSpaceOnUse`, preserving their VectorDrawable viewport
 * endpoints for previews and SVG export.
 * `fillAlpha` (0..1) is multiplied into every stop's opacity.
 */
export function gradientToSvg(gradient: Gradient, id: string, fillAlpha = 1): string {
  const safeId = sanitizeSvgId(id);
  const units = gradientUsesUserSpace(gradient) ? "userSpaceOnUse" : "objectBoundingBox";
  const stops = normalizeStops(gradient.stops)
    .map(
      (s) =>
        `<stop offset="${fmt(s.offset)}" stop-color="${sanitizeCssColor(s.color)}" stop-opacity="${fmt(
          (s.opacity ?? 1) * fillAlpha,
        )}" />`,
    )
    .join("");

  if (gradient.type === "radial") {
    const cx = gradient.cx ?? 0.5;
    const cy = gradient.cy ?? 0.5;
    const r = gradient.r ?? 0.5;
    return `<radialGradient id="${safeId}" gradientUnits="${units}" cx="${fmt(cx)}" cy="${fmt(
      cy,
    )}" r="${fmt(r)}">${stops}</radialGradient>`;
  }

  const v = linearGradientCoordinates(gradient);
  return `<linearGradient id="${safeId}" gradientUnits="${units}" x1="${fmt(v.x1)}" y1="${fmt(
    v.y1,
  )}" x2="${fmt(v.x2)}" y2="${fmt(v.y2)}">${stops}</linearGradient>`;
}

/**
 * A CSS `linear-gradient(...)`/`radial-gradient(...)` string for HTML previews
 * (the Inspector swatch + stop bar). Ignores spatial placement for the bar
 * preview — it always shows left→right so stop positions read clearly.
 */
export function gradientToCssBar(gradient: Gradient): string {
  const stops = normalizeStops(gradient.stops)
    .map((s) => `${withAlpha(s.color, s.opacity ?? 1)} ${Math.round(s.offset * 100)}%`)
    .join(", ");
  return `linear-gradient(90deg, ${stops})`;
}

/** A representative single color for formats that can't express a gradient. */
export function dominantColor(gradient: Gradient): string {
  const stops = normalizeStops(gradient.stops);
  // Prefer the most opaque stop; fall back to the first.
  const best = stops.reduce(
    (acc, s) => ((s.opacity ?? 1) > (acc.opacity ?? 1) ? s : acc),
    stops[0] ?? { offset: 0, color: "#000000", opacity: 1 },
  );
  return best.color || "#000000";
}

/** Expand a hex color + alpha into an `rgba()`/hex string usable in CSS. */
function withAlpha(color: string, alpha: number): string {
  if (alpha >= 1) return color;
  const m = /^#?([0-9a-f]{3,8})$/i.exec(color);
  if (!m) return color;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
}

const HEX6 = /^#?([0-9a-f]{6})$/i;

function mixHexColors(from: string, to: string, t: number): string | null {
  const a = HEX6.exec(from)?.[1];
  const b = HEX6.exec(to)?.[1];
  if (!a || !b) return null;
  const channel = (index: number) => {
    const start = parseInt(a.slice(index, index + 2), 16);
    const end = parseInt(b.slice(index, index + 2), 16);
    return Math.round(start + (end - start) * t)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(2)}${channel(4)}`.toUpperCase();
}

/**
 * The stop a gradient already shows at `offset`: color and opacity are sampled
 * from the neighbours, so adding a stop never changes how the gradient looks.
 */
export function sampleGradientStop(stops: GradientStop[], offset: number): GradientStop {
  const sorted = normalizeStops(stops);
  const at = clamp01(offset);
  const before = sorted.findLast((stop) => stop.offset <= at) ?? sorted[0];
  const after = sorted.find((stop) => stop.offset >= at) ?? sorted[sorted.length - 1];
  if (!before || !after) return { offset: at, color: "#000000", opacity: 1 };
  const span = after.offset - before.offset;
  const t = span > 0 ? (at - before.offset) / span : 0;
  const color =
    mixHexColors(before.color, after.color, t) ?? (t < 0.5 ? before.color : after.color);
  const opacity = (before.opacity ?? 1) + ((after.opacity ?? 1) - (before.opacity ?? 1)) * t;
  return { offset: at, color, opacity: Number(opacity.toFixed(3)) };
}

/** Mirror the stops so the gradient runs the other way. */
export function reverseGradientStops(stops: GradientStop[]): GradientStop[] {
  return stops.map((stop) => ({ ...stop, offset: Number((1 - stop.offset).toFixed(4)) }));
}
