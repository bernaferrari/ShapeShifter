import { computeDetailViewport } from "../../pathshift/camera";
import { PAGE_ROOT_ID, type LayerSelectionRef } from "../../pathshift/scene/owners";
import type { AnimationState, Layer, VectorMetadata } from "../../pathshift/types";
import type { CanvasFrame } from "../defaultWorkspace";
import { moveLayersBetweenOwners } from "../commands/moveLayersBetweenOwners";
import { resizeFramePreservingArtwork } from "../commands/resizeFrame";
import {
  cloneFrame,
  cloneLayers,
  getFirstEditableLayerId,
  saveActiveFrame,
  saveActiveRoot,
} from "../workspaceState";
import type { EditorState, MoveLayerOptions } from "../editorStore";
import { vectorCoordinateSize, vectorFromPageMetadata } from "../../pathshift/vectorSpace";

type SetEditorState = (
  next: Partial<EditorState> | ((state: EditorState) => Partial<EditorState> | EditorState),
) => void;
type GetEditorState = () => EditorState;

type FrameActionKeys =
  | "addFrame"
  | "duplicateFrame"
  | "renameFrame"
  | "deleteFrame"
  | "selectFrame"
  | "selectFrames"
  | "setSelectedFrameIds"
  | "selectRootLayer"
  | "moveFrame"
  | "moveFrames"
  | "resizeFrame"
  | "moveSelectedLayersToFrame"
  | "moveSelectedLayersToRoot";

interface FrameActionDefaults {
  layers: Layer[];
  vector: VectorMetadata;
  animation: AnimationState;
}

const vectorViewport = (vector: VectorMetadata) => computeDetailViewport(vector);

function buildOwnerMoveState(
  state: EditorState,
  targetOwnerId: string,
  options?: MoveLayerOptions,
) {
  const selectedIds =
    state.selectedLayerIds.length > 0
      ? state.selectedLayerIds
      : state.selectedLayerId != null
        ? [state.selectedLayerId]
        : [];
  if (selectedIds.length === 0) return null;
  const result = moveLayersBetweenOwners({
    frames: saveActiveFrame(state),
    root: {
      ...saveActiveRoot(state),
      vector: vectorFromPageMetadata(state.document.page, PAGE_ROOT_ID),
    },
    sourceOwnerId: state.selectedFrameId,
    targetOwnerId,
    selectedIds,
    placement: options?.placement,
  });
  if (!result) return null;
  return {
    frames: result.frames,
    rootLayers: result.root.layers,
    rootAnimation: result.root.animation,
    rootHiddenLayerIds: result.root.hiddenLayerIds,
    selectedFrameId: result.target.id,
    layers: result.target.layers,
    vector: result.target.vector,
    animation: result.target.animation,
    // Preserve the displayed pose when the destination has a longer timeline.
    progress: Math.min(
      1,
      (state.progress * state.animation.duration) / result.target.animation.duration,
    ),
    hiddenLayerIds: result.target.hiddenLayerIds,
    selectedLayerId: result.primaryId,
    selectedLayerIds: result.selectedIds,
    selectedLayerRefs: result.selectedIds.map((layerId) => ({
      ownerId: result.target.id,
      layerId,
    })),
    selection: null,
    selectedPoints: [],
    selectedSubPaths: [],
    selectedBlockIds: [],
    hasCanvasSelection: true,
    selectionKind: "layer" as const,
    selectedFrameIds: [],
    toolMode: "select" as const,
    ...(result.target.id === PAGE_ROOT_ID
      ? {}
      : { detailViewport: vectorViewport(result.target.vector) }),
  };
}

export function createFrameActions(
  set: SetEditorState,
  get: GetEditorState,
  defaults: FrameActionDefaults,
): Pick<EditorState, FrameActionKeys> {
  return {
    addFrame: (template) => {
      const state = get();
      const savedFrames = saveActiveFrame(state);
      const name = template?.name ?? `Frame ${savedFrames.length + 1}`;
      const gap = 24;
      const rightEdge = savedFrames.reduce(
        (max, frame) =>
          Math.max(max, (frame.x ?? 0) + vectorCoordinateSize(frame.vector, 48).width),
        0,
      );
      const topEdge = savedFrames.length
        ? Math.min(...savedFrames.map((frame) => frame.y ?? 0))
        : 40;
      const frame: CanvasFrame = {
        id: `frame-${Date.now()}`,
        name,
        x: savedFrames.length ? rightEdge + gap : 40,
        y: topEdge,
        layers: cloneLayers(template?.layers ?? defaults.layers),
        vector: { ...(template?.vector ?? defaults.vector), id: `vector-${Date.now()}`, name },
        animation: { ...(template?.animation ?? defaults.animation), id: `anim-${Date.now()}` },
        hiddenLayerIds: [...(template?.hiddenLayerIds ?? [])],
      };
      state.pushHistory();
      set({
        frames: [...savedFrames, frame],
        selectedFrameId: frame.id,
        selectedFrameIds: [frame.id],
        detailViewport: vectorViewport(frame.vector),
        zoom: 1,
        layers: cloneLayers(frame.layers),
        vector: structuredClone(frame.vector),
        animation: structuredClone(frame.animation),
        hiddenLayerIds: [...frame.hiddenLayerIds],
        selectedLayerId: getFirstEditableLayerId(frame.layers),
        selectedLayerIds: [],
        selectedLayerRefs: [],
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        selectionKind: "frame",
        progress: 0,
        isPlaying: false,
      });
    },

    duplicateFrame: () => {
      const state = get();
      const savedFrames = saveActiveFrame(state);
      const activeFrame = savedFrames.find((frame) => frame.id === state.selectedFrameId);
      if (!activeFrame) return;
      const frame = cloneFrame({
        ...activeFrame,
        id: `frame-${Date.now()}`,
        name: `${activeFrame.name} copy`,
        x: activeFrame.x + vectorCoordinateSize(activeFrame.vector, 48).width + 24,
        y: activeFrame.y,
        vector: {
          ...activeFrame.vector,
          id: `vector-${Date.now()}`,
          name: `${activeFrame.name} copy`,
        },
        animation: { ...activeFrame.animation, id: `anim-${Date.now()}` },
      });
      state.pushHistory();
      set({
        frames: [...savedFrames, frame],
        selectedFrameId: frame.id,
        selectedFrameIds: [frame.id],
        detailViewport: vectorViewport(frame.vector),
        zoom: 1,
        layers: cloneLayers(frame.layers),
        vector: structuredClone(frame.vector),
        animation: structuredClone(frame.animation),
        hiddenLayerIds: [...frame.hiddenLayerIds],
        selectedLayerId: getFirstEditableLayerId(frame.layers),
        selectedLayerIds: [],
        selectedLayerRefs: [],
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        selectionKind: "frame",
        progress: 0,
        isPlaying: false,
      });
    },

    renameFrame: (id, name) => {
      const trimmedName = name.trim() || "Frame";
      const state = get();
      const current = saveActiveFrame(state).find((frame) => frame.id === id);
      if (!current || current.name === trimmedName) return;
      state.pushHistory();
      const frames = saveActiveFrame(get()).map((frame) =>
        frame.id === id
          ? { ...frame, name: trimmedName, vector: { ...frame.vector, name: trimmedName } }
          : frame,
      );
      set(
        id === state.selectedFrameId
          ? { frames, vector: { ...state.vector, name: trimmedName } }
          : { frames },
      );
    },

    deleteFrame: (id) => {
      const state = get();
      const savedFrames = saveActiveFrame(state);
      if (savedFrames.length <= 1) return;
      const frameIndex = savedFrames.findIndex((frame) => frame.id === id);
      if (frameIndex === -1) return;
      const nextFrames = savedFrames.filter((frame) => frame.id !== id);
      const fallbackFrame = nextFrames[Math.max(0, frameIndex - 1)] ?? nextFrames[0];
      if (!fallbackFrame) return;
      state.pushHistory();
      if (id !== state.selectedFrameId) {
        set({
          frames: nextFrames,
          selectedFrameIds: state.selectedFrameIds.filter((frameId) => frameId !== id),
        });
        return;
      }
      set({
        frames: nextFrames,
        selectedFrameId: fallbackFrame.id,
        selectedFrameIds: [fallbackFrame.id],
        detailViewport: vectorViewport(fallbackFrame.vector),
        zoom: 1,
        layers: cloneLayers(fallbackFrame.layers),
        vector: structuredClone(fallbackFrame.vector),
        animation: structuredClone(fallbackFrame.animation),
        hiddenLayerIds: [...fallbackFrame.hiddenLayerIds],
        selectedLayerId: getFirstEditableLayerId(fallbackFrame.layers),
        selectedLayerIds: [],
        selectedLayerRefs: [],
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        selectionKind: "frame",
        toolMode: "select",
        progress: 0,
        isPlaying: false,
      });
    },

    selectFrame: (id) => {
      const state = get();
      const clearChildSelection = {
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        selectedLayerIds: [],
        selectedLayerRefs: [] as LayerSelectionRef[],
        hasCanvasSelection: true,
        selectionKind: "frame" as const,
        selectedFrameIds: id === PAGE_ROOT_ID ? [] : [id],
        toolMode: "select" as const,
      };
      if (id === state.selectedFrameId) {
        set(clearChildSelection);
        return;
      }
      const savedFrames = saveActiveFrame(state);
      const savedRoot = saveActiveRoot(state);
      if (id === PAGE_ROOT_ID) {
        const vector = vectorFromPageMetadata(state.document.page, PAGE_ROOT_ID);
        set({
          document: state.document,
          frames: savedFrames,
          rootLayers: savedRoot.layers,
          rootAnimation: savedRoot.animation,
          rootHiddenLayerIds: savedRoot.hiddenLayerIds,
          layers: cloneLayers(savedRoot.layers),
          vector,
          animation: structuredClone(savedRoot.animation),
          hiddenLayerIds: [...savedRoot.hiddenLayerIds],
          selectedFrameId: id,
          detailViewport: vectorViewport(vector),
          selectedLayerId: getFirstEditableLayerId(savedRoot.layers),
          ...clearChildSelection,
          selectedFrameIds: [],
          hasCanvasSelection: false,
          selectionKind: "none",
        });
        return;
      }
      const frame = savedFrames.find((candidate) => candidate.id === id);
      if (!frame) return;
      set({
        document: state.document,
        frames: savedFrames,
        rootLayers: savedRoot.layers,
        rootAnimation: savedRoot.animation,
        rootHiddenLayerIds: savedRoot.hiddenLayerIds,
        selectedFrameId: frame.id,
        detailViewport: vectorViewport(frame.vector),
        zoom: 1,
        layers: cloneLayers(frame.layers),
        vector: structuredClone(frame.vector),
        animation: structuredClone(frame.animation),
        hiddenLayerIds: [...frame.hiddenLayerIds],
        selectedLayerId: getFirstEditableLayerId(frame.layers),
        ...clearChildSelection,
      });
    },

    setSelectedFrameIds: (ids) => {
      const validIds = new Set(saveActiveFrame(get()).map((frame) => frame.id));
      set({ selectedFrameIds: Array.from(new Set(ids.filter((id) => validIds.has(id)))) });
    },

    selectFrames: (ids, primaryId) => {
      const validIds = new Set(saveActiveFrame(get()).map((frame) => frame.id));
      const normalized = Array.from(new Set(ids.filter((id) => validIds.has(id))));
      if (normalized.length === 0) {
        get().deselectAll();
        return;
      }
      const primary = primaryId && normalized.includes(primaryId) ? primaryId : normalized.at(-1)!;
      get().selectFrame(primary);
      set({ selectedFrameIds: normalized });
    },

    selectRootLayer: (id) => {
      const state = get();
      const savedFrames = saveActiveFrame(state);
      const savedRoot = saveActiveRoot(state);
      if (!savedRoot.layers.some((layer) => String(layer.id) === String(id))) return;
      const rootVector = vectorFromPageMetadata(state.document.page, PAGE_ROOT_ID);
      set({
        document: state.document,
        frames: savedFrames,
        rootLayers: cloneLayers(savedRoot.layers),
        rootAnimation: structuredClone(savedRoot.animation),
        rootHiddenLayerIds: [...savedRoot.hiddenLayerIds],
        selectedFrameId: PAGE_ROOT_ID,
        selectedFrameIds: [],
        layers: cloneLayers(savedRoot.layers),
        vector: rootVector,
        detailViewport: vectorViewport(rootVector),
        animation: structuredClone(savedRoot.animation),
        hiddenLayerIds: [...savedRoot.hiddenLayerIds],
        selectedLayerId: id,
        selectedLayerIds: [id],
        selectedLayerRefs: [{ ownerId: PAGE_ROOT_ID, layerId: id }],
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        selectionKind: "layer",
      });
    },

    moveFrame: (id, dx, dy, options) => {
      if (dx === 0 && dy === 0) return;
      const state = get();
      // Frame x/y is document content (it round-trips through EditorDocument and every
      // export), so panel moves are undoable exactly like renameFrame/deleteFrame.
      // Canvas drags push their own transaction at drag start and pass
      // recordHistory:false per tick, mirroring translateSelectedLayer.
      if (options?.recordHistory !== false) state.pushHistory();
      set((current) => ({
        frames: current.frames.map((frame) =>
          frame.id === id ? { ...frame, x: frame.x + dx, y: frame.y + dy } : frame,
        ),
      }));
    },

    moveFrames: (ids, dx, dy, options) => {
      if (!ids.length || (dx === 0 && dy === 0)) return;
      if (options?.recordHistory !== false) get().pushHistory();
      const idSet = new Set(ids);
      set((state) => ({
        frames: state.frames.map((frame) =>
          idSet.has(frame.id) ? { ...frame, x: frame.x + dx, y: frame.y + dy } : frame,
        ),
      }));
    },

    resizeFrame: (id, bounds, options) => {
      if (
        ![bounds.x, bounds.y, bounds.w, bounds.h].every(Number.isFinite) ||
        bounds.w < 1 ||
        bounds.h < 1
      )
        return;
      const state = get();
      const frames = saveActiveFrame(state);
      const frame = frames.find((candidate) => candidate.id === id);
      if (!frame) return;
      const resized = resizeFramePreservingArtwork(frame, bounds, options?.policy);
      if (options?.recordHistory !== false) state.pushHistory();
      set({
        frames: frames.map((candidate) => (candidate.id === id ? resized : candidate)),
        ...(state.selectedFrameId === id
          ? {
              vector: resized.vector,
              layers: resized.layers,
              animation: resized.animation,
              detailViewport: computeDetailViewport(resized.vector, state.detailViewport.scale),
            }
          : {}),
      });
    },

    moveSelectedLayersToFrame: (targetFrameId, options) => {
      const next = buildOwnerMoveState(get(), targetFrameId, options);
      if (!next) return false;
      if (options?.recordHistory !== false) get().pushHistory();
      set(next);
      return true;
    },

    moveSelectedLayersToRoot: (options) => {
      const next = buildOwnerMoveState(get(), PAGE_ROOT_ID, options);
      if (!next) return false;
      if (options?.recordHistory !== false) get().pushHistory();
      set(next);
      return true;
    },
  };
}
