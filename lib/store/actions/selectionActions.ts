import { withBasePathGeometry } from "../playheadPathEditing";
import { PAGE_ROOT_ID, type LayerSelectionRef } from "../../pathshift/scene/owners";
import { computeDetailViewport } from "../../pathshift/camera";
import { vectorFromPageMetadata } from "../../pathshift/vectorSpace";
import { timelinePathSelection } from "../timelinePathEditing";
import type { EditorState } from "../editorStore";
import { cloneLayers, saveActiveFrame, saveActiveRoot } from "../workspaceState";

type SelectionActionKey =
  | "setSpacePanActive"
  | "selectPoint"
  | "selectSubPath"
  | "selectMultiplePoints"
  | "selectMultipleSubPaths"
  | "clearSelection"
  | "deselectAll"
  | "getCurrentSelectedPoint"
  | "selectLayer"
  | "selectLayers"
  | "selectLayerRefs"
  | "setEditingSide"
  | "startActionMode"
  | "closeActionMode";

type SetEditorState = (
  update: Partial<EditorState> | ((state: EditorState) => Partial<EditorState> | EditorState),
) => void;

function toggleItem<T>(items: T[], item: T, matches: (candidate: T) => boolean): T[] {
  return items.some(matches) ? items.filter((candidate) => !matches(candidate)) : [...items, item];
}

function dedupeLayerSelectionRefs(refs: LayerSelectionRef[]): LayerSelectionRef[] {
  const unique: LayerSelectionRef[] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    const key = `${ref.ownerId}:${String(ref.layerId)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ ...ref });
  }
  return unique;
}

export function createSelectionActions(
  set: SetEditorState,
  get: () => EditorState,
): Pick<EditorState, SelectionActionKey> {
  return {
    selectPoint: (point, additive = false) => {
      if (!point) return get().clearSelection();
      set((state) => {
        const selectedPoints = additive
          ? toggleItem(
              state.selectedPoints,
              point,
              (p) =>
                p.layerId === point.layerId &&
                p.side === point.side &&
                p.subPathIndex === point.subPathIndex &&
                p.commandIndex === point.commandIndex &&
                p.pointIndex === point.pointIndex,
            )
          : [point];
        return {
          selection: selectedPoints.at(-1) ?? null,
          selectedPoints,
          selectedSubPaths: [],
          selectedBlockIds: timelinePathSelection(state, point.layerId),
        };
      });
    },
    selectSubPath: (subPath, additive = false) => {
      if (!subPath) return set({ selectedSubPaths: [] });
      const { selectedSubPaths } = get();
      get().selectMultipleSubPaths(
        additive
          ? toggleItem(
              selectedSubPaths,
              subPath,
              (p) =>
                p.layerId === subPath.layerId &&
                p.side === subPath.side &&
                p.subPathIndex === subPath.subPathIndex,
            )
          : [subPath],
      );
    },
    selectMultiplePoints: (points) =>
      set({
        selectedPoints: points,
        selection: points[0] || null,
        selectedSubPaths: [],
        selectedBlockIds: timelinePathSelection(get(), points[0]?.layerId),
      }),
    selectMultipleSubPaths: (subPaths) =>
      set({
        selectedSubPaths: subPaths,
        selectedLayerId: subPaths.at(-1)?.layerId ?? get().selectedLayerId,
        editingSide: subPaths.at(-1)?.side ?? get().editingSide,
        selection: null,
        selectedPoints: [],
        selectedBlockIds: timelinePathSelection(get(), subPaths.at(-1)?.layerId),
      }),
    clearSelection: () => set({ selection: null, selectedPoints: [], selectedSubPaths: [] }),

    deselectAll: () =>
      set({
        hasCanvasSelection: false,
        selectionKind: "none",
        selectedFrameIds: [],
        selectedLayerIds: [],
        selectedLayerRefs: [],
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
      }),

    getCurrentSelectedPoint: () => {
      const state = get();
      if (!state.selection) return null;
      const layer = state.layers.find((l) => l.id === state.selection?.layerId);
      if (!layer) return null;
      const path = state.editingSide === "from" ? layer.from : (layer.to ?? layer.from);
      const cmd =
        path.subPaths[state.selection.subPathIndex]?.commands[state.selection.commandIndex];
      return cmd?.points[state.selection.pointIndex] || null;
    },

    setSpacePanActive: (active) => set({ spacePanActive: active }),

    selectLayer: (id) =>
      set((state) => ({
        selectedLayerId: id,
        selectedLayerIds: [id],
        selectedLayerRefs: [{ ownerId: state.selectedFrameId, layerId: id }],
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        // Figma: selecting a child replaces frame selection — the layer is the selection.
        selectionKind: "layer",
        selectedFrameIds: [],
      })),

    selectLayers: (ids) => {
      const unique: (string | number)[] = [];
      const seen = new Set<string>();
      for (const id of ids) {
        const key = String(id);
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push(id);
      }
      if (unique.length === 0) {
        get().deselectAll();
        return;
      }
      set({
        selectedLayerId: unique[unique.length - 1]!,
        selectedLayerIds: unique,
        selectedLayerRefs: unique.map((layerId) => ({
          ownerId: get().selectedFrameId,
          layerId,
        })),
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        selectionKind: "layer",
        selectedFrameIds: [],
        // Multi-object selection uses Move tool (Figma leaves vector edit)
        toolMode: unique.length > 1 ? "select" : get().toolMode,
      });
    },

    selectLayerRefs: (refs) => {
      const unique = dedupeLayerSelectionRefs(refs);
      if (unique.length === 0) {
        get().deselectAll();
        return;
      }
      const state = get();
      const primary = unique[unique.length - 1]!;
      const ownerIds = unique
        .filter((ref) => ref.ownerId === primary.ownerId)
        .map((ref) => ref.layerId);
      if (primary.ownerId === state.selectedFrameId) {
        if (!state.layers.some((layer) => String(layer.id) === String(primary.layerId))) return;
        set({
          selectedLayerId: primary.layerId,
          selectedLayerIds: ownerIds,
          selectedLayerRefs: unique,
          selection: null,
          selectedPoints: [],
          selectedSubPaths: [],
          selectedBlockIds: [],
          hasCanvasSelection: true,
          selectionKind: "layer",
          selectedFrameIds: [],
          toolMode: "select",
        });
        return;
      }
      const savedFrames = saveActiveFrame(state);
      const savedRoot = saveActiveRoot(state);
      const ownerLayers =
        primary.ownerId === PAGE_ROOT_ID
          ? savedRoot.layers
          : savedFrames.find((frame) => frame.id === primary.ownerId)?.layers;
      if (!ownerLayers?.some((layer) => String(layer.id) === String(primary.layerId))) return;
      const primaryFrame = savedFrames.find((frame) => frame.id === primary.ownerId);
      const rootVector = vectorFromPageMetadata(state.document.page, PAGE_ROOT_ID);
      set({
        frames: savedFrames,
        rootLayers: cloneLayers(savedRoot.layers),
        rootAnimation: structuredClone(savedRoot.animation),
        rootHiddenLayerIds: [...savedRoot.hiddenLayerIds],
        selectedFrameId: primary.ownerId,
        layers: cloneLayers(ownerLayers),
        ...(primary.ownerId === PAGE_ROOT_ID
          ? {
              vector: rootVector,
              detailViewport: computeDetailViewport(rootVector),
              animation: structuredClone(savedRoot.animation),
              hiddenLayerIds: [...savedRoot.hiddenLayerIds],
            }
          : primaryFrame
            ? {
                vector: structuredClone(primaryFrame.vector),
                detailViewport: computeDetailViewport(primaryFrame.vector),
                animation: structuredClone(primaryFrame.animation),
                hiddenLayerIds: [...primaryFrame.hiddenLayerIds],
              }
            : {}),
        selectedLayerId: primary.layerId,
        selectedLayerIds: ownerIds,
        selectedLayerRefs: unique,
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        selectedBlockIds: [],
        hasCanvasSelection: true,
        selectionKind: "layer",
        selectedFrameIds: [],
        toolMode: "select",
      });
    },
    setEditingSide: (side) =>
      set((state) => ({
        editingSide: side,
        // While editing a path keyframe, the start/end shape is the one at the playhead.
        ...(state.isActionMode
          ? (() => {
              const block = state.animation.blocks.find(
                (item) => item.id === state.selectedBlockIds[0] && item.propertyName === "pathData",
              );
              if (!block) return {};
              const time = side === "from" ? block.startTime : block.endTime;
              return { progress: time / Math.max(1, state.animation.duration) };
            })()
          : {}),
        selection: state.editingSide === side ? state.selection : null,
        selectedPoints: state.editingSide === side ? state.selectedPoints : [],
        selectedSubPaths: state.editingSide === side ? state.selectedSubPaths : [],
      })),
    startActionMode: () =>
      set({
        isActionMode: true,
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        // Enter morph edit ready to manipulate points directly (best default for "edit")
        toolMode: "direct",
      }),
    closeActionMode: () =>
      set((state) => ({
        isActionMode: false,
        editingSide: "from",
        selection: null,
        selectedPoints: [],
        selectedSubPaths: [],
        // Leaving keyframe editing hands the layer back to its base artwork.
        layers: withBasePathGeometry(state, state.selectedLayerId),
        animation: state.animation,
      })),
  };
}
