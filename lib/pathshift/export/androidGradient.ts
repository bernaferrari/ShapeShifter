import {
  gradientUsesUserSpace,
  linearGradientCoordinates,
  transformLinearGradient,
} from "../gradients";
import { trimPathData } from "../path/pathTrim";
import { getPathDataBounds } from "../pathUtils";
import type { Gradient, Layer, VectorMetadata } from "../types";

type AndroidGradientGeometry =
  | { type: "linear"; x1: number; y1: number; x2: number; y2: number }
  | { type: "radial"; cx: number; cy: number; r: number };

/** Resolve in local path space. Android applies ancestor and wrapper transforms
 * to both the fill and the geometry, so applying them here would move it twice. */
export function androidGradientGeometry(
  layer: Layer,
  gradient: Gradient,
  vector: VectorMetadata,
  warn: (code: string, message: string) => void,
): AndroidGradientGeometry {
  if (gradientUsesUserSpace(gradient)) {
    if (gradient.type === "linear")
      return { type: "linear", ...linearGradientCoordinates(gradient) };
    const width = vector.viewportWidth ?? vector.width;
    const height = vector.viewportHeight ?? vector.height;
    return {
      type: "radial",
      cx: gradient.cx ?? width / 2,
      cy: gradient.cy ?? height / 2,
      r: gradient.r ?? Math.max(width, height) / 2,
    };
  }

  const path = layer.pathData ?? layer.from;
  // An initially empty trim can animate into view. Anchor the gradient to
  // the full path in that case so it still has a valid radius on Android.
  const bounds =
    getPathDataBounds(
      trimPathData(path, layer.trimPathStart, layer.trimPathEnd, layer.trimPathOffset),
    ) ?? getPathDataBounds(path);
  const { x, y, w, h } = bounds ?? { x: 0, y: 0, w: 1, h: 1 };
  if (gradient.type === "radial") {
    if (Math.abs(w - h) > 1e-6 * Math.max(w, h)) {
      warn(
        "ELLIPTICAL_GRADIENT_APPROXIMATED",
        "Android uses a circular gradient of the same area as this elliptical fill. Use a square path or a viewport-space gradient for an exact match.",
      );
    }
    return {
      type: "radial",
      cx: x + (gradient.cx ?? 0.5) * w,
      cy: y + (gradient.cy ?? 0.5) * h,
      r: (gradient.r ?? 0.5) * Math.sqrt(w * h),
    };
  }

  return { type: "linear", ...transformLinearGradient(gradient, [w, 0, 0, h, x, y]) };
}
