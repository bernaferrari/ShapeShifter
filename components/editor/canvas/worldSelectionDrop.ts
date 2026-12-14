import { computeDetailViewport } from "@/lib/pathshift/camera";
import { createLayerTreeModel } from "@/lib/pathshift/scene/layerHierarchy";
import { unionOwnedLayerBounds } from "@/lib/pathshift/scene/selection";
import { vectorFromPageMetadata } from "@/lib/pathshift/vectorSpace";
import type { Point } from "@/lib/pathshift/types";
import { moveLayersBetweenOwners } from "@/lib/store/commands/moveLayersBetweenOwners";
import { PAGE_ROOT_ID, type EditorState } from "@/lib/store/editorStore";
import { saveActiveFrame, saveActiveRoot } from "@/lib/store/workspaceState";

// A mixed selection can span several artboards. Resolve each selected root's
// destination by its own center, then publish all transfers or none of them.
export function planMixedDrop(state: EditorState, hitArtboard: (point: Point) => string | null) {
  let frames = saveActiveFrame(state);
  let root = {
    ...saveActiveRoot(state),
    vector: vectorFromPageMetadata(state.document.page, PAGE_ROOT_ID),
  };
  const owners = [...frames, { ...root, id: PAGE_ROOT_ID, x: 0, y: 0 }].map((owner) => ({
    ownerId: owner.id,
    origin: { x: owner.x, y: owner.y },
    layers: owner.layers,
    animation: owner.animation,
    progress: state.progress,
    usePlayhead: true,
  }));
  const refs = state.selectedLayerRefs.map((ref) => ({ ...ref }));
  const byOwner = Map.groupBy(refs, (ref) => ref.ownerId);
  let changed = false;
  for (const owner of owners) {
    const selected = byOwner.get(owner.ownerId) ?? [];
    if (!selected.length) continue;
    const tree = createLayerTreeModel(owner.layers);
    const ids = new Set(selected.map((ref) => String(ref.layerId)));
    const destinations = new Map<string, Array<string | number>>();
    for (const ref of selected) {
      if (tree.ancestorsOf(ref.layerId).some((parent) => ids.has(String(parent.id)))) continue;
      const bounds = unionOwnedLayerBounds([owner], [ref]);
      if (!bounds) continue;
      const target =
        hitArtboard({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }) ?? PAGE_ROOT_ID;
      if (target === owner.ownerId) continue;
      destinations.set(target, [...(destinations.get(target) ?? []), ref.layerId]);
    }
    for (const [target, selectedIds] of destinations) {
      const moved = moveLayersBetweenOwners({
        frames,
        root,
        sourceOwnerId: owner.ownerId,
        targetOwnerId: target,
        selectedIds,
      });
      if (!moved) return null;
      changed = true;
      frames = moved.frames;
      root = moved.root;
      const transferred = new Set(moved.selectedIds.map(String));
      for (const ref of selected) {
        if (
          transferred.has(String(ref.layerId)) ||
          tree.ancestorsOf(ref.layerId).some((parent) => transferred.has(String(parent.id)))
        )
          ref.ownerId = target;
      }
    }
  }
  if (!changed) return {};
  const primary = refs.at(-1)!;
  const active =
    primary.ownerId === PAGE_ROOT_ID ? root : frames.find((frame) => frame.id === primary.ownerId)!;
  return {
    frames,
    rootLayers: root.layers,
    rootAnimation: root.animation,
    rootHiddenLayerIds: root.hiddenLayerIds,
    selectedLayerRefs: refs,
    selectedLayerIds: refs
      .filter((ref) => ref.ownerId === primary.ownerId)
      .map((ref) => ref.layerId),
    selectedFrameId: primary.ownerId,
    selectedLayerId: primary.layerId,
    selectedBlockIds: [],
    detailViewport: computeDetailViewport(active.vector),
    layers: active.layers,
    vector: active.vector,
    animation: active.animation,
    hiddenLayerIds: active.hiddenLayerIds,
  };
}
