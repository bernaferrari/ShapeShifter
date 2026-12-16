import { validatePathData } from "../../lib/pathshift/path/pathValidation";
import { DOMParser } from "linkedom";
import { importSvgDocument, viewportFor } from "../../lib/pathshift/importers";
import { exportProjectJSON } from "../../lib/pathshift/export/projectJson";
import {
  workspaceFromDocument,
  validateEditorDocument,
  documentEditingIssues,
} from "../../lib/pathshift/documentModel";
import { PAGE_ROOT_ID } from "../../lib/pathshift/scene/owners";
import {
  pathToString,
  prepareForMorph,
  areAndroidPathsMorphCompatible,
} from "../../lib/pathshift/pathUtils";
import type { EditorDocument, TimelineBlock } from "../../lib/pathshift/types";
import { agentLayerSummary, stageAgentCommands, type AgentCommand } from "../../lib/agent/commands";
import { createHash } from "node:crypto";

export interface Project {
  format: "pathshift";
  document: EditorDocument;
  activeOwnerId?: string;
}
export function validate(project: Project) {
  if (project?.format !== "pathshift") throw Error("Expected a Pathshift project");
  const errors = validateEditorDocument(project.document);
  if (!errors.length) errors.push(...documentEditingIssues(project.document));
  if (errors.length) throw Error(errors.slice(0, 5).join(" "));
  const id = project.activeOwnerId;
  if (id !== undefined && id !== PAGE_ROOT_ID && !project.document.frameIds.includes(id))
    throw Error("The active artboard no longer exists.");
  return project;
}
function svg(text: string) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml") as unknown as Document;
  const root = doc.documentElement;
  if (root?.localName !== "svg" || doc.querySelector("parsererror"))
    throw Error("Expected an SVG document");
  for (const path of Array.from(root.querySelectorAll("path[d]"))) {
    const error = validatePathData(path.getAttribute("d"));
    if (error) throw Error(error);
  }
  const { width, height } = viewportFor(root);
  if (!(width > 0 && height > 0)) throw Error("Invalid SVG dimensions");
  const box = root
    .getAttribute("viewBox")
    ?.trim()
    .split(/[,\s]+/)
    .map(Number);
  if (box && (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0))
    throw Error("Invalid SVG viewBox");
  const [x, y] = box ?? [0, 0];
  if (x || y) {
    const group = doc.createElementNS("http://www.w3.org/2000/svg", "g");
    group.setAttribute("transform", `translate(${-x} ${-y})`);
    for (const child of Array.from(root.children)) group.append(child);
    root.append(group);
  }
  const layers = importSvgDocument(doc);
  if (!layers.some((l) => l.type === "path"))
    throw Error("No supported SVG shapes found. Convert text and images to paths.");
  return { width, height, layers };
}
export function createProject(source: string, target?: string, duration = 1000, name = "Icon") {
  if (!Number.isSafeInteger(duration) || duration < 1)
    throw Error("Use a positive integer duration in milliseconds");
  const { width, height, layers } = svg(source);
  const blocks: TimelineBlock[] = [];
  if (target !== undefined) {
    const end = svg(target);
    const paths = layers.filter((l) => l.type === "path"),
      targets = end.layers.filter((l) => l.type === "path");
    if (width !== end.width || height !== end.height || paths.length !== targets.length)
      throw Error("Morph requires equal viewports and matching path counts in drawing order");
    paths.forEach((layer, i) => {
      const { from, to } = prepareForMorph(layer.from, targets[i].from);
      if (!areAndroidPathsMorphCompatible(from, to))
        throw Error("Incompatible contours on " + layer.name);
      Object.assign(layer, { from, to, pathData: from });
      blocks.push({
        id: "morph-" + i,
        layerId: layer.id,
        propertyName: "pathData",
        fromValue: pathToString(from),
        toValue: pathToString(to),
        startTime: 0,
        endTime: duration,
        interpolator: "ACCELERATE_DECELERATE",
        type: "path",
      });
    });
  }
  const vector = { id: "icon", width, height, name, alpha: 1 };
  const animation = { id: "motion", name: "Motion", duration, blocks };
  return validate({
    ...exportProjectJSON(
      [],
      { ...vector, id: "page", name },
      undefined,
      [],
      [{ id: "icon", name, x: 0, y: 0, layers, vector, animation }],
    ),
    activeOwnerId: "icon",
  });
}
export function owners(project: Project) {
  const w = workspaceFromDocument(validate(project).document);
  return [
    {
      id: PAGE_ROOT_ID,
      name: w.rootVector.name,
      vector: w.rootVector,
      animation: w.rootAnimation,
      layers: w.rootLayers,
      hiddenLayerIds: w.rootHiddenLayerIds,
    },
    ...w.frames,
  ];
}
export function owner(
  project: Project,
  id = project.activeOwnerId ?? project.document.frameIds[0] ?? PAGE_ROOT_ID,
) {
  const found = owners(project).find((o) => o.id === id);
  if (!found) throw Error("Unknown owner. Inspect the project for IDs.");
  return found;
}
function revision(project: Project) {
  return createHash("sha256").update(JSON.stringify(project)).digest("hex");
}
export function inspect(project: Project) {
  return {
    revision: revision(project),
    activeOwnerId: owner(project).id,
    owners: owners(project).map(({ id, name, vector, animation, layers }) => ({
      id,
      name,
      vector,
      animation,
      layers: layers.map(agentLayerSummary),
    })),
  };
}
export function apply(
  project: Project,
  batch: { expectedRevision: string; commands: AgentCommand[] },
) {
  validate(project);
  if (batch.expectedRevision !== revision(project))
    throw Error("Revision conflict. Inspect the file again.");
  const { document, created } = stageAgentCommands(
    workspaceFromDocument(project.document),
    batch.commands,
  );
  return { project: validate({ ...project, document }), created };
}
