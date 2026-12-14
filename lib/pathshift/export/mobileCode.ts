import { INTERPOLATOR_CURVES } from "../interpolators";
import { normalizePathData } from "../path/commandNormalization";
import { getAllCommands, parsePath } from "../pathUtils";
import { blocksFor, parseEditorColor } from "../playheadResolve";
import { createLayerTreeModel } from "../scene/layerHierarchy";
import type {
  AnimationState,
  InterpolatorName,
  Layer,
  PathData,
  TimelineBlock,
  VectorMetadata,
} from "../types";

type Target = "compose" | "flutter";

interface MobileInput {
  name: string;
  vector: VectorMetadata;
  layers: Layer[];
  animation: AnimationState;
  hiddenLayerIds: string[];
}

export function exportMobileCode(
  target: Target,
  { name, vector, layers, animation, hiddenLayerIds }: MobileInput,
) {
  const dart = target === "flutter";
  const platform = dart ? "Flutter" : "Compose";
  function float(value: number) {
    if (!Number.isFinite(value) || Math.abs(value) > 3.4e38)
      throw new Error(`Invalid ${platform} coordinate.`);
    const n = Number(value.toFixed(6));
    return dart ? (Number.isInteger(n) ? n.toFixed(1) : String(n)) : n + "f";
  }

  function fraction(block: TimelineBlock) {
    const { startTime, endTime, interpolator } = block;
    if (interpolator === "HOLD" || endTime <= startTime)
      return dart ? `ms < ${float(endTime)} ? 0.0 : 1.0` : `if (ms < ${float(endTime)}) 0f else 1f`;
    const t = clamp(`((ms - ${float(startTime)}) / ${float(endTime - startTime)})`);
    if (!interpolator || interpolator === "ACCELERATE_DECELERATE")
      return dart
        ? `(0.5 - 0.5 * math.cos(${t} * math.pi))`
        : `(0.5f - 0.5f * kotlin.math.cos(${t} * 3.1415927f))`;
    if (interpolator === "LINEAR") return t;
    const curve =
      INTERPOLATOR_CURVES[interpolator as InterpolatorName] ??
      interpolator.match(/[-+]?(?:\d*\.)?\d+/g)?.map(Number);
    if (!Array.isArray(curve) || curve.length !== 4)
      throw new Error(`Choose a supported easing curve for ${platform}.`);
    return `${dart ? "const Cubic" : "CubicBezierEasing"}(${curve.map(float).join(", ")}).transform(${t})`;
  }

  function clamp(expr: string) {
    return expr + (dart ? ".clamp(0.0, 1.0).toDouble()" : ".coerceIn(0f, 1f)");
  }

  function mix(a: number, b: number, t: string) {
    if (a === b) return float(a);
    if (a === 0 && b === 1) return t;
    return `(${float(a)} ${b < a ? "-" : "+"} ${float(Math.abs(b - a))} * ${t})`;
  }

  function pathNodes(from: PathData, to = from, t = "0f") {
    const a = getAllCommands(normalizePathData(from));
    const b = from === to ? a : getAllCommands(normalizePathData(to));
    if (
      !a.length ||
      a.length !== b.length ||
      a.some((cmd, i) => cmd.type !== b[i].type || cmd.points.length !== b[i].points.length)
    )
      throw new Error(
        `Use Make morph-compatible on the path endpoints before exporting to ${platform}.`,
      );
    const names = dart
      ? { M: "moveTo", L: "lineTo", C: "cubicTo", Q: "quadraticBezierTo", H: "lineTo", V: "lineTo" }
      : { M: "MoveTo", L: "LineTo", C: "CurveTo", Q: "QuadTo", H: "LineTo", V: "LineTo" };
    const nodes = a.map((cmd, i) => {
      if (cmd.type === "Z") return dart ? "..close()" : "PathNode.Close";
      if (!(cmd.type in names))
        throw new Error("Convert unsupported path commands to curves before exporting.");
      const args = cmd.points.flatMap(({ x, y }, j) => {
        const end = b[i].points[j];
        return [mix(x, end.x, t), mix(y, end.y, t)];
      });
      return `${dart ? ".." : "PathNode."}${names[cmd.type as keyof typeof names]}(${args.join(", ")})`;
    });
    if (dart) return `(Path()\n        ${nodes.join("\n        ")})`;
    return `listOf(\n                ${nodes.join(",\n                ")}\n            )`;
  }

  function color(value: string | number) {
    const c = parseEditorColor(String(value));
    if (!c) throw new Error(`Choose a solid RGB color before exporting to ${platform}.`);
    return c;
  }

  function paint(from: string | number, to = from, t = "0f") {
    const a = color(from),
      b = color(to);
    const channels = (["r", "g", "b", "a"] as const).map((k) => mix(a[k] / 255, b[k] / 255, t));
    if (dart)
      return `Color.from(alpha: ${channels[3]}, red: ${channels[0]}, green: ${channels[1]}, blue: ${channels[2]})`;
    return `SolidColor(Color(${channels.join(", ")}))`;
  }

  const stem =
    name
      .match(/[a-zA-Z0-9]+/g)
      ?.map((word) => word[0].toUpperCase() + word.slice(1))
      .join("")
      .slice(0, 80) || "Pathshift";
  const icon = (/^\d/.test(stem) ? "Pathshift" : "") + stem + (stem.endsWith("Icon") ? "" : "Icon");
  const tree = createLayerTreeModel(layers);
  const hidden = new Set(hiddenLayerIds.map(String));
  const steps = new Map<string, string>();
  const body: string[] = [];
  let pathCount = 0;

  // Compute each easing once even when hundreds of points share the same timing.
  function track(
    layer: Layer,
    key: string,
    base: () => string,
    render: (b: TimelineBlock, t: string) => string,
  ) {
    const blocks = blocksFor(animation.blocks, layer.id, key);
    if (!blocks.length) return base();
    const values = blocks.map((block, i) => {
      if (i && block.startTime < blocks[i - 1].endTime)
        throw new Error(`Resolve overlapping keyframes before exporting to ${platform}.`);
      const expr = fraction(block);
      if (!steps.has(expr)) steps.set(expr, `t${steps.size}`);
      return render(block, steps.get(expr)!);
    });
    // Clamping each segment holds its end value until the next segment starts.
    return values.reduceRight((next, value, i) =>
      dart
        ? `(ms < ${float(blocks[i + 1].startTime)} ? ${value} : ${next})`
        : `if (ms < ${float(blocks[i + 1].startTime)}) ${value} else ${next}`,
    );
  }

  function emit(layer: Layer, parentAlpha: string) {
    if (!layer.visible || hidden.has(String(layer.id))) return;
    if (
      layer.type === "clipPath" ||
      layer.fillGradient ||
      (layer.strokeDasharray && layer.strokeDasharray !== "none")
    )
      throw new Error(
        `${platform} export requires solid paints without clip paths or dashed strokes.`,
      );
    const number = (key: keyof Layer, fallback = 0) =>
      track(
        layer,
        key,
        () => float(Number(layer[key] ?? fallback)),
        (b, t) => mix(Number(b.fromValue), Number(b.toValue), t),
      );
    const brush = (key: "fillColor" | "strokeColor") =>
      track(
        layer,
        key,
        () => (layer[key] && layer[key] !== "none" ? paint(layer[key]) : "null"),
        (b, t) => paint(b.fromValue, b.toValue, clamp(t)),
      );
    const multiply = (a: string, b: string) =>
      a === float(1) ? b : b === float(1) ? a : `(${a}) * (${b})`;
    const alpha = multiply(parentAlpha, number("alpha", 1));
    const opacityFor = (key: "fillAlpha" | "strokeAlpha") => {
      const value = multiply(alpha, number(key, 1));
      return value === float(1) ? value : clamp(`(${value})`);
    };
    const transforms = [
      ["rotate", number("rotation")],
      ["pivotX", number("pivotX")],
      ["pivotY", number("pivotY")],
      ["scaleX", number("scaleX", 1)],
      ["scaleY", number("scaleY", 1)],
      ["translationX", number("translateX")],
      ["translationY", number("translateY")],
    ].filter(([key, value]) => value !== (key.startsWith("scale") ? float(1) : float(0)));
    if (dart && transforms.length) {
      const px = number("pivotX"),
        py = number("pivotY");
      body.push(
        "canvas.save();",
        `canvas.translate(${number("translateX")} + ${px}, ${number("translateY")} + ${py});`,
        `canvas.rotate(${number("rotation")} * math.pi / 180.0);`,
        `canvas.scale(${number("scaleX", 1)}, ${number("scaleY", 1)});`,
        `canvas.translate(-(${px}), -(${py}));`,
      );
    } else if (transforms.length)
      body.push(`addGroup(${transforms.map(([key, value]) => key + " = " + value).join(", ")})`);
    if (layer.type === "path") {
      pathCount++;
      const data = track(
        layer,
        "pathData",
        () => pathNodes(layer.pathData ?? layer.from),
        (b, t) => pathNodes(parsePath(String(b.fromValue)), parsePath(String(b.toValue)), t),
      );
      const cap = { round: "Round", butt: "Butt", square: "Square" }[layer.strokeLinecap ?? "butt"];
      const join = { round: "Round", bevel: "Bevel", miter: "Miter" }[
        layer.strokeLinejoin ?? "miter"
      ];
      if (dart) {
        const path = "path" + pathCount;
        body.push(
          `final ${path} = ${data}${layer.fillType === "evenOdd" ? "..fillType = PathFillType.evenOdd" : ""};`,
        );
        const start = number("trimPathStart"),
          end = number("trimPathEnd", 1),
          offset = number("trimPathOffset");
        const trim = start !== "0.0" || end !== "1.0" || offset !== "0.0";
        if (trim)
          body.push(`final trimmed${pathCount} = _trim(${path}, ${start}, ${end}, ${offset});`);
        for (const style of ["fill", "stroke"] as const) {
          const ink = brush(`${style}Color`);
          if (ink === "null") continue;
          const opacity = opacityFor(`${style}Alpha`);
          const paintId = style + pathCount;
          body.push(`final ${paintId} = ${ink};`);
          const stroke =
            style === "stroke"
              ? `
        ..style = PaintingStyle.stroke
        ..strokeWidth = ${number("strokeWidth")}
        ..strokeCap = StrokeCap.${cap.toLowerCase()}
        ..strokeJoin = StrokeJoin.${join.toLowerCase()}
        ..strokeMiterLimit = ${float(layer.strokeMiterLimit ?? 4)}`
              : "";
          body.push(`${stroke ? `if (${number("strokeWidth")} > 0) ` : ""}canvas.drawPath(${trim ? "trimmed" + pathCount : path}, Paint()${stroke}
        ..color = ${paintId}.withValues(alpha: ${paintId}.a * ${opacity}));`);
        }
      } else
        body.push(`addPath(
            pathData = ${data},
            pathFillType = PathFillType.${layer.fillType === "evenOdd" ? "EvenOdd" : "NonZero"},
            fill = ${brush("fillColor")},
            fillAlpha = ${opacityFor("fillAlpha")},
            stroke = ${brush("strokeColor")},
            strokeAlpha = ${opacityFor("strokeAlpha")},
            strokeLineWidth = ${number("strokeWidth")},
            strokeLineCap = StrokeCap.${cap},
            strokeLineJoin = StrokeJoin.${join},
            strokeLineMiter = ${float(layer.strokeMiterLimit ?? 4)},
            trimPathStart = ${number("trimPathStart")},
            trimPathEnd = ${number("trimPathEnd", 1)},
            trimPathOffset = ${number("trimPathOffset")}
        )`);
    }
    for (const child of tree.childrenOf(layer)) emit(child, alpha);
    if (transforms.length) body.push(dart ? "canvas.restore();" : "clearGroup()");
  }

  if (vector.tint) throw new Error(`Remove the Android tint before exporting to ${platform}.`);
  for (const root of tree.roots) emit(root, float(vector.alpha));
  if (!pathCount) throw new Error(`Add a visible path to export a ${platform} icon.`);
  const animated = steps.size > 0;
  const duration = Math.max(1, Math.round(animation.duration));
  if (dart) return flutterWidget(icon, vector, duration, steps, body);
  const playback = animated
    ? `
    val fraction = progress ?: run {
        val animation = remember { Animatable(0f) }
        LaunchedEffect(animation) {
            animation.animateTo(1f, tween(${duration}, easing = LinearEasing))
        }
        animation.value
    }
    val vector = remember(fraction) { ${icon}Vector(fraction) }`
    : `
    val vector = remember { ${icon}Vector() }`;
  const timing = animated
    ? `    val ms = progress.coerceIn(0f, 1f) * ${float(animation.duration)}
${Array.from(steps, ([expr, id]) => `    val ${id} = ${expr}`).join("\n")}
`
    : "";
  const content = `// Generated by Pathshift. Add your package declaration above the imports.
// Use ${icon}()${animated ? " to play once or pass progress = 0.5f to scrub." : "."}
${animated ? "import androidx.compose.animation.core.*\n" : ""}import androidx.compose.foundation.Image
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathNode
import androidx.compose.ui.unit.dp

@Composable
fun ${icon}(
    modifier: Modifier = Modifier,
    contentDescription: String? = null${animated ? ",\n    progress: Float? = null" : ""}
) {${playback}
    Image(imageVector = vector, contentDescription = contentDescription, modifier = modifier)
}

fun ${icon}Vector(${animated ? "progress: Float" : ""}): ImageVector {
${timing}    return ImageVector.Builder(
        name = "${icon}",
        defaultWidth = ${float(vector.width)}.dp,
        defaultHeight = ${float(vector.height)}.dp,
        viewportWidth = ${float(vector.viewportWidth ?? vector.width)},
        viewportHeight = ${float(vector.viewportHeight ?? vector.height)},
        autoMirror = ${!!vector.autoMirrored}
    ).apply {
        ${body.join("\n        ")}
    }.build()
}
`;
  return { filename: icon + ".kt", content };
}

function flutterWidget(
  icon: string,
  vector: VectorMetadata,
  duration: number,
  steps: Map<string, string>,
  body: string[],
) {
  const animated = steps.size > 0;
  const drawing = body.join("\n    ");
  const trim = drawing.includes("_trim(")
    ? `
  Path _trim(Path path, double start, double end, double offset) {
    if (start == 0 && end == 1) return path;
    final result = Path()..fillType = path.fillType;
    final metrics = path.computeMetrics().iterator;
    if (!metrics.moveNext()) return result;
    final metric = metrics.current;
    final a = ((start + offset) % 1) * metric.length;
    final b = ((end + offset) % 1) * metric.length;
    if (a > b) {
      result.addPath(metric.extractPath(a, metric.length), Offset.zero);
      result.addPath(metric.extractPath(0, b), Offset.zero);
    } else {
      result.addPath(metric.extractPath(a, b), Offset.zero);
    }
    return result;
  }
`
    : "";
  const widget = animated
    ? `    if (progress != null) return frame(progress!.clamp(0.0, 1.0).toDouble());
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0.0, end: 1.0),
      duration: const Duration(milliseconds: ${duration}),
      builder: (context, value, child) => frame(value),
    );`
    : "    return frame(0.0);";
  const timing = animated
    ? `final ms = progress * ${duration};
    ${Array.from(steps, ([expr, id]) => `final ${id} = ${expr};`).join("\n    ")}`
    : "";
  const content = `// Generated by Pathshift. Use const ${icon}()${animated ? " to play once or pass progress: 0.5 to scrub." : "."}
${(drawing + timing).includes("math.") ? "import 'dart:math' as math;\n" : ""}import 'package:flutter/widgets.dart';

class ${icon} extends StatelessWidget {
  const ${icon}({super.key${animated ? ", this.progress" : ""}});
  ${animated ? "final double? progress;" : ""}

  @override
  Widget build(BuildContext context) {
    Widget frame(double value) => CustomPaint(
      size: const Size(${vector.width}, ${vector.height}),
      painter: _${icon}Painter(value${vector.autoMirrored ? ", Directionality.of(context) == TextDirection.rtl" : ""}),
    );
${widget}
  }
}

class _${icon}Painter extends CustomPainter {
  const _${icon}Painter(this.progress${vector.autoMirrored ? ", this.mirror" : ""});
  final double progress;
  ${vector.autoMirrored ? "final bool mirror;" : ""}
${trim}
  @override
  void paint(Canvas canvas, Size size) {
    ${timing}
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    ${vector.autoMirrored ? "if (mirror) { canvas.translate(size.width, 0); canvas.scale(-1, 1); }" : ""}
    canvas.scale(size.width / ${vector.viewportWidth ?? vector.width}, size.height / ${vector.viewportHeight ?? vector.height});
    ${drawing}
    canvas.restore();
  }

  @override
  bool shouldRepaint(_${icon}Painter oldDelegate) =>
      progress != oldDelegate.progress${vector.autoMirrored ? " || mirror != oldDelegate.mirror" : ""};
}
`;
  return { filename: icon.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase() + ".dart", content };
}
