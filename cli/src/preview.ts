import sharp from "sharp";
import { owner, type Project } from "./project";
import { evaluateAndroidScene } from "../../lib/pathshift/scene/evaluate";
import { getEvaluatedNodeBounds } from "../../lib/pathshift/scene/selection";
import { exportStaticSVGWithDiagnostics } from "../../lib/pathshift/exporter";

function pose(frame: ReturnType<typeof owner>, time: number) {
  const { layers, animation, vector } = frame;
  if (!Number.isFinite(time) || time < 0 || time > animation.duration)
    throw Error("Time outside animation");
  const scene = evaluateAndroidScene(layers, animation, time / animation.duration);
  const width = vector.viewportWidth ?? vector.width,
    height = vector.viewportHeight ?? vector.height;
  const nodes = scene.nodes.map(({ layer, path: _path, childIds: _childIds, ...node }) => {
    const bounds = getEvaluatedNodeBounds(scene, node.id);
    return {
      ...node,
      name: layer.name,
      bounds,
      overflowsViewport:
        !!bounds &&
        (bounds.x < 0 ||
          bounds.y < 0 ||
          bounds.x + bounds.w > width ||
          bounds.y + bounds.h > height),
    };
  });
  return { scene, width, height, nodes };
}
export function evaluate(project: Project, time = 0, id?: string) {
  const frame = owner(project, id);
  return { ownerId: frame.id, timeMs: time, nodes: pose(frame, time).nodes };
}
export async function preview(
  project: Project,
  options: { owner?: string; time?: number; frames?: number; size?: number; gif?: boolean } = {},
) {
  const frame = owner(project, options.owner);
  const {
    time,
    gif = false,
    size = 192,
    frames = time === undefined ? (gif ? 20 : 5) : 1,
  } = options;
  if (
    !Number.isInteger(size) ||
    size < 16 ||
    size > 1024 ||
    !Number.isInteger(frames) ||
    frames < 1 ||
    frames > 100 ||
    size * size * frames > 25000000
  )
    throw Error("Use 1–100 frames, 16–1024 px, up to 25 megapixels total");
  if (time !== undefined && frames !== 1) throw Error("Choose a time or multiple frames");
  const duration = frame.animation.duration;
  const times = Array.from(
    { length: frames },
    (_, i) => time ?? (duration * i) / Math.max(1, frames - 1),
  );
  const images: Buffer[] = [];
  const warnings = new Set<string>();
  for (const ms of times) {
    const { scene, width, height, nodes } = pose(frame, ms);
    for (const n of nodes)
      if (n.overflowsViewport && n.type === "path")
        warnings.add(n.name + " may extend beyond the viewport");
    // Geometry is already trimmed. The scene evaluator also folds ancestor opacity into each leaf.
    const layers = scene.nodes.map((n) => ({
      ...n.layer,
      ...n.transform,
      children: undefined,
      parentId: n.parentId,
      visible: n.visible,
      pathData: n.path ?? n.layer.from,
      trimPathStart: 0,
      trimPathEnd: 1,
      trimPathOffset: 0,
      alpha: 1,
      fillColor: n.fill ?? "",
      strokeColor: n.stroke ?? "",
      fillAlpha: n.fillOpacity,
      strokeAlpha: n.strokeOpacity,
      strokeWidth: n.strokeWidth,
      strokeMiterLimit: n.strokeMiterLimit,
    }));
    const { svg, diagnostics } = exportStaticSVGWithDiagnostics(layers, {
      width: size,
      height: size,
      viewBoxWidth: width,
      viewBoxHeight: height,
      rootVector: frame.vector,
    });
    diagnostics.forEach((d) => warnings.add(d.message));
    images.push(await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer());
  }
  const raw = { width: size, height: size, channels: 4 as const };
  const columns = Math.min(5, frames);
  const data = gif
    ? await sharp(Buffer.concat(images), {
        raw: { ...raw, height: size * frames, pageHeight: size },
      })
        .gif({ delay: Math.max(20, Math.round(duration / frames)), loop: 0 })
        .toBuffer()
    : await sharp({
        create: {
          ...raw,
          width: size * columns,
          height: size * Math.ceil(frames / columns),
          background: "#00000000",
        },
      })
        .composite(
          images.map((input, i) => ({
            input,
            raw,
            left: (i % columns) * size,
            top: Math.floor(i / columns) * size,
          })),
        )
        .png()
        .toBuffer();
  return { data, times, warnings: [...warnings], mimeType: gif ? "image/gif" : "image/png" };
}
