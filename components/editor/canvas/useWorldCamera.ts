"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject, WheelEvent as ReactWheelEvent } from "react";
import {
  clientToWorld,
  computeFitViewport,
  fitViewportToAspect,
  zoomAtWorldPoint,
  type Rect,
  type Viewport,
} from "@/lib/pathshift/camera";
import { PAGE_ROOT_ID, useEditorStore, type CanvasFrame } from "@/lib/store/editorStore";
import { vectorCoordinateRect } from "@/lib/pathshift/vectorSpace";

export const getCanvasFrameBounds = (frame: CanvasFrame): Rect => ({
  x: frame.x || 0,
  y: frame.y || 0,
  ...vectorCoordinateRect(frame.vector, 48),
});

export function useWorldCamera({
  svgRef,
  isActionMode,
  frames,
  selectedFrameId,
  selectedFrameIds,
  selectionKind,
  selectionBounds,
  viewport,
  onViewportChange,
  onFitFrames,
  onBringFrameIntoView,
}: {
  svgRef: RefObject<SVGSVGElement | null>;
  isActionMode: boolean;
  frames: CanvasFrame[];
  selectedFrameId: string;
  selectedFrameIds: string[];
  selectionKind: "none" | "frame" | "layer";
  selectionBounds: Rect | null;
  viewport: Viewport;
  onViewportChange: (viewport: Partial<Viewport>, options?: { animate?: boolean }) => void;
  onFitFrames: (frameIds?: string[]) => void;
  onBringFrameIntoView: (frameId: string, options?: { animate?: boolean }) => void;
}) {
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const view = useMemo(
    () =>
      fitViewportToAspect(
        viewport,
        viewportSize.w > 0 && viewportSize.h > 0 ? viewportSize.w / viewportSize.h : 1,
      ),
    [viewport, viewportSize],
  );
  // Until the SVG has a viewport there is no valid screen-to-world scale.
  const worldPerPixel = viewportSize.w > 0 ? view.w / viewportSize.w : 0;

  const setView = useCallback(
    (next: Viewport | ((previous: Viewport) => Viewport), options?: { animate?: boolean }) => {
      const resolved =
        typeof next === "function" ? next(useEditorStore.getState().worldViewport) : next;
      onViewportChange(resolved, options);
    },
    [onViewportChange],
  );

  const worldPointFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const bounds = svgRef.current?.getBoundingClientRect();
      return bounds ? clientToWorld(clientX, clientY, bounds, view) : null;
    },
    [svgRef, view],
  );

  const frameIdsSignature = useMemo(() => frames.map((frame) => frame.id).join("|"), [frames]);
  const previousDocumentRef = useRef<{
    frameIdsSignature: string;
    selectedFrameId: string | null;
  } | null>(null);

  useEffect(() => {
    const previous = previousDocumentRef.current;
    previousDocumentRef.current = { frameIdsSignature, selectedFrameId };
    if (!frames.length || !previous) return;
    if (previous.frameIdsSignature !== frameIdsSignature) {
      // A newly created/loaded active artboard should remain large enough to edit.
      const newlyFocused = !previous.frameIdsSignature.split("|").includes(selectedFrameId);
      onFitFrames(newlyFocused ? [selectedFrameId] : undefined);
    } else if (
      selectedFrameId !== previous.selectedFrameId &&
      selectionKind !== "layer" &&
      !useEditorStore.getState().dragState
    ) {
      onBringFrameIntoView(selectedFrameId, { animate: true });
    }
  }, [
    frameIdsSignature,
    frames.length,
    onBringFrameIntoView,
    onFitFrames,
    selectedFrameId,
    selectionKind,
  ]);

  useLayoutEffect(() => {
    const element = svgRef.current;
    if (!element) return;
    const measure = ({ width, height }: DOMRectReadOnly) => {
      if (width <= 0 || height <= 0) return;
      setViewportSize((size) =>
        size.w === width && size.h === height ? size : { w: width, h: height },
      );
    };
    // The first observer notification may arrive after paint.
    measure(element.getBoundingClientRect());
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect));
    observer.observe(element);
    return () => observer.disconnect();
  }, [isActionMode, svgRef]);

  const visibleFrames = useMemo(
    () =>
      frames.filter((frame) => {
        const bounds = getCanvasFrameBounds(frame);
        return !(
          bounds.x + bounds.w < view.x ||
          bounds.x > view.x + view.w ||
          bounds.y + bounds.h < view.y ||
          bounds.y > view.y + view.h
        );
      }),
    [frames, view],
  );

  const onWheel = useCallback(
    (event: ReactWheelEvent<SVGSVGElement>) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const point = worldPointFromClient(event.clientX, event.clientY);
        if (!point) return;
        const delta = Math.max(-100, Math.min(100, event.deltaY));
        const factor = Math.exp(-delta * 0.0015);
        setView(zoomAtWorldPoint(view, point, view.scale * factor, 0.05, 20));
        return;
      }
      const deltaX = event.shiftKey ? event.deltaY : event.deltaX;
      const deltaY = event.shiftKey ? 0 : event.deltaY;
      setView((current) => ({
        ...current,
        x: current.x + deltaX * worldPerPixel,
        y: current.y + deltaY * worldPerPixel,
      }));
    },
    [setView, view, worldPerPixel, worldPointFromClient],
  );

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const center = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
      setView(zoomAtWorldPoint(view, center, view.scale * factor, 0.05, 20));
    },
    [setView, view],
  );

  /** True 1:1 — one document unit per CSS pixel, independent of the last fit. */
  const zoomToActualSize = useCallback(() => {
    if (worldPerPixel > 0) zoomAtCenter(worldPerPixel);
  }, [worldPerPixel, zoomAtCenter]);

  const fitToSelection = useCallback(() => {
    if (selectionKind === "layer" && selectionBounds) {
      const fitted = fitViewportToAspect(
        computeFitViewport([selectionBounds], {
          minPadding: Math.max(1, Math.min(selectionBounds.w, selectionBounds.h) * 0.2),
          maxScale: 20,
        }),
        view.w / view.h,
      );
      const multiplier = Math.min(view.w / fitted.w, view.h / fitted.h);
      setView(
        {
          ...fitted,
          scale: Math.max(0.05, Math.min(20, view.scale * multiplier)),
        },
        { animate: true },
      );
      return;
    }
    const frameIds = selectedFrameIds.length
      ? selectedFrameIds
      : selectedFrameId !== PAGE_ROOT_ID
        ? [selectedFrameId]
        : [];
    onFitFrames(frameIds.length ? frameIds : undefined);
  }, [
    onFitFrames,
    selectedFrameId,
    selectedFrameIds,
    selectionBounds,
    selectionKind,
    setView,
    view,
  ]);

  return {
    viewportSize,
    view,
    setView,
    worldPerPixel,
    worldPointFromClient,
    visibleFrames,
    onWheel,
    zoomAtCenter,
    zoomToActualSize,
    fitToSelection,
  };
}
