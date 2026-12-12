import { workspaceFromDocument } from "../../pathshift/documentModel";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { parsePath, pathToString } from "../../pathshift/pathUtils";
import { PAGE_ROOT_ID, useEditorStore } from "../editorStore";
import {
  compileLiveAndroidArtboard,
  createAndroidExportZip,
  exportLiveDocument,
  flushLiveExportDocument,
  resolveExportOptions,
  exportLiveLottieDocument,
  LIVE_EXPORT_SCOPE,
  selectedLayerExportIssue,
  serializeLiveProject,
  summarizeAndroidWarnings,
} from "../exportDocument";
import { parseZip } from "../../pathshift/zip";

describe("live project export", () => {
  beforeEach(() => {
    useEditorStore.getState().resetProject();
  });

  it("keeps static Android export independent of missing or incompatible motion", async () => {
    const { animation, layers } = useEditorStore.getState();
    useEditorStore.setState({ animation: { ...animation, blocks: [] } });
    expect((await exportLiveDocument("avd")).androidDiagnostics).toContainEqual(
      expect.objectContaining({ severity: "error", code: "NO_ANDROID_ANIMATIONS" }),
    );
    useEditorStore.setState({
      animation: {
        ...animation,
        blocks: [
          {
            id: "broken",
            layerId: layers[0]!.id,
            propertyName: "pathData",
            startTime: 0,
            endTime: 500,
            fromValue: "M0 0L1 1",
            toValue: "M0 0C1 1 2 2 3 3",
          },
        ],
      },
    });
    expect((await exportLiveDocument("avd")).androidDiagnostics).toContainEqual(
      expect.objectContaining({ severity: "error", code: "INCOMPATIBLE_PATH_MORPH" }),
    );
    const vector = await exportLiveDocument("vector");
    expect(vector.content).toContain("<vector");
    expect(vector.androidDiagnostics.filter((item) => item.severity === "error")).toEqual([]);
  });

  it("resolves document defaults once and generating previews does not write the store", async () => {
    const store = useEditorStore.getState();
    store.setAnimationDuration(2375);
    store.updateVector({ width: 64, height: 32, viewportWidth: 128, viewportHeight: 64 });
    store.updateSelectedLayer({ strokeWidth: 4 });
    const state = useEditorStore.getState();
    let writes = 0;
    const unsubscribe = useEditorStore.subscribe(() => writes++);
    try {
      const defaults = resolveExportOptions(flushLiveExportDocument());
      expect(defaults).toMatchObject({
        duration: 2.375,
        width: 64,
        height: 32,
        viewBoxWidth: 128,
        viewBoxHeight: 64,
        strokeWidth: 4,
      });
      expect((await exportLiveDocument("svg", defaults)).content).toBe(
        (await exportLiveDocument("svg")).content,
      );
      await exportLiveDocument("json");
      await exportLiveDocument("static");
      expect(useEditorStore.getState()).toBe(state);
      expect(writes).toBe(0);
      expect(serializeLiveProject().activeOwnerId).toBe(state.selectedFrameId);
    } finally {
      unsubscribe();
    }
  });
  it("rejects selected-group and empty-path morph exports while whole-owner export remains available", async () => {
    const store = useEditorStore.getState();
    const group = {
      ...store.layers[0]!,
      id: "group-export",
      type: "group" as const,
      from: { subPaths: [] },
    };
    useEditorStore.setState({
      layers: [group, { ...store.layers[0]!, parentId: group.id }],
      selectedLayerId: group.id,
    });
    expect(selectedLayerExportIssue(group)).toContain("Select a path layer");
    for (const kind of ["svg", "css", "spritesheet"] as const)
      await expect(exportLiveDocument(kind)).rejects.toThrow("Select a path layer");
    expect((await exportLiveDocument("static")).content).toContain("<path");
    useEditorStore.setState({
      layers: [{ ...group, type: "path", to: undefined }],
    });
    await expect(exportLiveDocument("svg")).rejects.toThrow("drawable geometry");
  });

  it("preserves page metadata while a differently sized artboard is active", () => {
    const initial = useEditorStore.getState();
    const page = {
      ...initial.document.page,
      name: "Document page",
      width: 360,
      height: 180,
      alpha: 0.65,
      viewportWidth: 720,
      viewportHeight: 360,
      widthUnit: "dp",
      heightUnit: "dp",
    };
    useEditorStore.setState({ document: { ...initial.document, page } });
    useEditorStore.getState().updateVector({
      name: "Active artboard",
      width: 24,
      height: 24,
      viewportWidth: 48,
      viewportHeight: 48,
    });

    const project = serializeLiveProject();

    expect(project.document.page).toEqual(page);
    expect(workspaceFromDocument(project.document).rootVector).toMatchObject({
      id: "page",
      name: "Document page",
      width: 360,
      height: 180,
      viewportWidth: 720,
      viewportHeight: 360,
    });
  });

  it("projects page-root editing into the real page coordinate space", () => {
    const store = useEditorStore.getState();
    const selected = store.layers[0]!;
    store.moveSelectedLayersToRoot();
    const rootLayer = useEditorStore
      .getState()
      .rootLayers.find((layer) => layer.id === selected.id)!;
    const afterMove = useEditorStore.getState();
    useEditorStore.setState({
      document: {
        ...afterMove.document,
        page: {
          ...afterMove.document.page,
          name: "Page geometry",
          width: 24,
          height: 24,
          viewportWidth: 48,
          viewportHeight: 48,
        },
      },
    });

    useEditorStore.getState().selectRootLayer(rootLayer.id);

    expect(useEditorStore.getState().selectedFrameId).toBe(PAGE_ROOT_ID);
    expect(useEditorStore.getState().vector).toMatchObject({
      id: PAGE_ROOT_ID,
      name: "Page geometry",
      width: 24,
      height: 24,
      viewportWidth: 48,
      viewportHeight: 48,
    });
    expect(
      useEditorStore.getState().detailViewport.x + useEditorStore.getState().detailViewport.w,
    ).toBeGreaterThanOrEqual(48);
  });

  it("persists page-root vector metadata through a live document flush", () => {
    const store = useEditorStore.getState();
    const selected = store.layers[0]!;
    store.moveSelectedLayersToRoot();
    store.updateVector({
      name: "Imported page vector",
      width: 32,
      height: 20,
      viewportWidth: 96,
      viewportHeight: 60,
      alpha: 0.7,
      tint: "#336699",
      tintMode: "src_in",
      autoMirrored: true,
      minSdk: 24,
    });

    expect(useEditorStore.getState().selectedFrameId).toBe(PAGE_ROOT_ID);
    expect(useEditorStore.getState().document.page).toMatchObject({
      name: "Imported page vector",
      width: 32,
      height: 20,
      viewportWidth: 96,
      viewportHeight: 60,
      alpha: 0.7,
      tint: "#336699",
      tintMode: "src_in",
      autoMirrored: true,
      minSdk: 24,
    });

    const project = serializeLiveProject();
    expect(project.document.page).toMatchObject({
      name: "Imported page vector",
      width: 32,
      height: 20,
      viewportWidth: 96,
      viewportHeight: 60,
      alpha: 0.7,
      tint: "#336699",
      tintMode: "src_in",
      autoMirrored: true,
      minSdk: 24,
    });
    expect(workspaceFromDocument(project.document).rootVector).toMatchObject({
      id: "page",
      name: "Imported page vector",
    });
    expect(useEditorStore.getState().rootLayers).toContainEqual(
      expect.objectContaining({ id: selected.id }),
    );
  });

  it("adds the same diagnostics report to every Android archive", () => {
    const files = parseZip(
      createAndroidExportZip({
        resourceName: "asset",
        files: [{ path: "res/drawable/asset_vector.xml", content: "<vector />" }],
        diagnostics: [
          {
            severity: "warning",
            code: "STROKE_DASHARRAY_UNSUPPORTED",
            message: "Dash pattern was omitted.",
          },
        ],
      }),
    );

    expect(files.find((file) => file.path === "PATHSHIFT_EXPORT.txt")?.content).toContain(
      "[WARNING] STROKE_DASHARRAY_UNSUPPORTED",
    );
  });

  it("keeps every non-blocking Android diagnostic available for download feedback", () => {
    expect(
      summarizeAndroidWarnings([
        { severity: "info", code: "INFO", message: "Informational only." },
        {
          severity: "warning",
          code: "STROKE_DASHARRAY_UNSUPPORTED",
          message: "Dash pattern was omitted.",
        },
        {
          severity: "warning",
          code: "CLIP_PATH_UNSUPPORTED",
          message: "Clip path was omitted.",
        },
        { severity: "error", code: "MORPH", message: "Morph cannot be exported." },
      ]),
    ).toEqual({
      count: 2,
      description: "Dash pattern was omitted. Clip path was omitted.",
    });
  });

  it("serializes the flushed live document through every save/export entry point", async () => {
    const store = useEditorStore.getState();
    expect(store.layers.length).toBeGreaterThanOrEqual(2);
    const artboardId = store.selectedFrameId;
    const edited = store.layers[0]!;
    const moved = store.layers[1]!;
    store.selectLayers([edited.id]);
    const nextPath = parsePath("M1 1 L9 1 L9 9 L1 9 Z");
    store.updateSelectedLayer({
      fillColor: "#112233",
      from: nextPath,
      pathData: nextPath,
    });
    store.addTimelineBlock(edited.id, "translateX");
    store.selectLayers([moved.id]);
    store.moveSelectedLayersToRoot();
    store.selectFrame(artboardId);
    store.selectLayers([edited.id]);

    const editedAfter = useEditorStore
      .getState()
      .layers.find((layer) => String(layer.id) === String(edited.id));
    expect(editedAfter).toBeDefined();
    const editedPath = pathToString(editedAfter!.from);
    expect(editedAfter!.fillColor).toBe("#112233");

    const project = serializeLiveProject();
    const dialogProject = JSON.parse((await exportLiveDocument("json")).content as string);
    const commandProject = JSON.parse((await exportLiveDocument("json")).content as string);
    const hasMovedLayer = (payload: { document: typeof project.document }) =>
      workspaceFromDocument(payload.document).rootLayers.some(
        (layer) => String(layer.id) === String(moved.id),
      );
    expect(hasMovedLayer(project)).toBe(true);
    expect(hasMovedLayer(dialogProject)).toBe(true);
    expect(hasMovedLayer(commandProject)).toBe(true);
    for (const payload of [project, dialogProject, commandProject]) {
      expect(JSON.stringify(payload)).toContain("#112233");
      expect(JSON.stringify(payload)).toContain(editedPath);
    }

    const lottie = exportLiveLottieDocument();
    const dialogLottie = JSON.parse((await exportLiveDocument("lottie")).content as string);
    const commandLottie = JSON.parse((await exportLiveDocument("lottie")).content as string);
    expect(dialogLottie).toEqual(lottie);
    expect(commandLottie).toEqual(lottie);
    expect(
      useEditorStore
        .getState()
        .animation.blocks.some((block) => String(block.layerId) === String(edited.id)),
    ).toBe(true);

    const android = compileLiveAndroidArtboard();
    const dialogAndroid = await exportLiveDocument("avd");
    const commandAndroid = await exportLiveDocument("vector");
    const androidXml =
      android.files.find((file) => file.path.endsWith("_vector.xml"))?.content ?? "";
    expect(androidXml).toContain("#112233");
    expect(androidXml).toContain(editedPath);
    expect(dialogAndroid.scope).toBe("artboard");
    expect(commandAndroid.scope).toBe("artboard");
    expect((await exportLiveDocument("svg")).scope).toBe("selected-layer");
    expect((await exportLiveDocument("css")).scope).toBe("selected-layer");
    expect(LIVE_EXPORT_SCOPE.svg).toBe("selected-layer");
    expect(LIVE_EXPORT_SCOPE.css).toBe("selected-layer");
    expect(LIVE_EXPORT_SCOPE.json).toBe("document");
    const dialogSource = readFileSync(
      new URL("../../../components/editor/ExportDialog.tsx", import.meta.url),
      "utf8",
    );
    const commandSource = readFileSync(
      new URL("../../../components/editor/project/useProjectExport.ts", import.meta.url),
      "utf8",
    );
    expect(dialogSource).toContain("exportLiveDocument");
    expect(commandSource).toContain("exportLiveDocument");
    expect(dialogSource).not.toContain("exportLottieDocument(");
    expect(commandSource).not.toContain("exportLottieDocument(");
  });
});
