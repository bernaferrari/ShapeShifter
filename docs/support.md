# Supported features and limitations

Pathshift’s canonical targets are Android VectorDrawable and AnimatedVectorDrawable. Preview, editing, persistence, and native export share that document model. Other export targets report their own fidelity constraints.

## Android VectorDrawable

| Feature                                                | Import               | Preview                                 | Export                                                        |
| ------------------------------------------------------ | -------------------- | --------------------------------------- | ------------------------------------------------------------- |
| Paths, groups, ordered clip paths                      | Yes                  | Yes                                     | Yes                                                           |
| Viewport and intrinsic dimensions/units                | Yes                  | Yes                                     | Yes                                                           |
| Solid fill/stroke, fill rules, stroke caps/joins/miter | Yes                  | Yes                                     | Yes                                                           |
| Trim start/end/offset                                  | Yes                  | Yes, including empty and wrapped ranges | Yes, native attributes                                        |
| Linear/radial `aapt` gradients                         | Yes                  | Yes                                     | Yes, in viewport space                                        |
| Tint, tint mode, auto-mirroring                        | Yes                  | Retained as root metadata               | Yes                                                           |
| Hidden layers                                          | Retained in projects | Hidden                                  | Omitted with a diagnostic                                     |
| SVG dash arrays                                        | Yes                  | Yes                                     | Not native VectorDrawable styling; inspect export diagnostics |

Static Vector XML exports base artwork, not the playhead pose. Intrinsic dimensions remain separate from viewport coordinates.

Path-relative gradients use the bounds of the trimmed base path. Android keeps these coordinates fixed during morphs and trim animations. The exporter warns when the fill may shift or when it approximates an elliptical radial gradient with a circle of equal area.

## AnimatedVectorDrawable

| Feature                                                               | Preview                                 | Export                                 |
| --------------------------------------------------------------------- | --------------------------------------- | -------------------------------------- |
| Path morphs, colors, supported alpha/stroke/trim/transform properties | Yes                                     | Native animator targets                |
| Named Android interpolators                                           | Yes                                     | Named platform resources               |
| Custom cubic Bézier easing                                            | Yes, including numeric overshoot        | `pathInterpolator` resources           |
| Incompatible path morphs                                              | Held at the start geometry              | Blocked with `INCOMPATIBLE_PATH_MORPH` |
| Property unsupported by the target layer or format                    | Authoring depends on layer capabilities | Diagnostic rather than silent loss     |

AVD exports bundle drawable, animator, and interpolator resources in a ZIP. Pathshift recognizes its own Hold interpolators when you reopen the bundle. Import accepts uncompressed Pathshift AVD ZIPs or related drawable/animated-vector/animator XML files selected together. Compressed third-party ZIPs are outside the importer’s supported archive format.

Morph endpoints need matching command types and counts. Use **Prepare for morph** to align their structure. A successful compatibility check does not replace visual review of the transition.

## Vector editing

SVG import applies transforms to geometry, stroke widths, and dash lengths. A shape with `vector-effect="non-scaling-stroke"` retains its stroke metrics during import. Under uneven scaling or skew, the editor approximates a varying stroke with one width using the geometric mean of the two stretch factors. Percentage stroke lengths use the normalized viewport diagonal.

Pen, Rectangle, Ellipse, direct anchor/handle editing, validated raw path editing, nested transforms, grouping, and layer organization are available. Ancestor locks apply to descendants.

Union, Subtract, Intersect, and Exclude use a curve-capable worker kernel. Operands must be static, closed, visibly filled paths within one owner. Animated, masked, locked, open, trimmed, and stroke-only operands are rejected. The back operand supplies the result’s appearance; Subtract removes the front operand from the back operand.

Supported static reparenting preserves appearance. Transfers involving animated ancestors, ordered masks, or unrepresentable destination transforms are refused. Resize and rotation across multiple owners are unavailable; mixed-rotation selections resize proportionally to avoid shear.

## Motion editing

The timeline supports numeric, color, and path endpoint authoring, linked keyframe insertion, custom cubic easing, compatible segment copy/paste, and a loopable preview range. Display and snapping can use 24, 30, or 60 fps; destination playback remains controlled by its renderer.

Enable **Back-and-forth playback** in Timeline options, the View menu, or the document inspector to reverse smoothly at both endpoints. It also works within a selected preview range. With **Loop playback** disabled, playback makes one outward-and-return trip and stops at the start. These preview settings do not change authored keyframes or exported motion.

Double-click, right-click, or press Enter on a keyframe diamond to edit its exact time and value in a popover. Fractional drafts validate before committing; Escape cancels. Deletion is explicit and linked endpoints remain coherent.

Magnetic snapping targets nearby keyframes, the playhead, and timeline bounds within an eight-pixel threshold at every zoom level. A visible guide identifies the target; Alt/Option bypasses snapping. Selected segments move with one shared offset and one Undo step. Linked neighbors follow their shared endpoint, unrelated segments prevent overlap, and inherited layer locks block edits. Escape, lost pointer capture, and unmount cancel an owned drag safely.

The timeline's graph editor plots every numeric track of the selected layer as a value curve, each fit to its own height. Drag a keyframe up or down to change its value and sideways to retime it (hold Shift to keep one; Position and Scale keyframes move together), or drag a Bézier handle to reshape that segment's easing. Hold segments draw as steps. Color and path tracks have no numeric curve. Inserting a keyframe into accelerate–decelerate easing preserves the current pose but changes transition timing.

## Jetpack Compose and Flutter

Choose **Jetpack Compose** for a Kotlin composable and an `ImageVector` builder,
or **Flutter** for a Dart widget backed by `CustomPainter`. Add the file to your
app and import it. Flutter output uses `Color.from` and `withValues`. Both
formats use the artboard’s intrinsic dimensions and viewport. Animated icons
play once on first appearance. Supply a progress value between 0 and 1 to
control playback yourself. Static artwork exports without a playback clock.

Both formats support compatible path morphs, nested transforms, solid fills
and strokes, opacity, trim, and named, custom cubic, and hold easing.
Gradients, clip paths, dash arrays, Android tint, and overlapping segments
on one property block source export. Arcs become cubic curves. Trim operates
on the first contour. Group opacity is applied per path, which can change
the appearance of overlapping translucent shapes.

## Interoperability exports

These targets remain experimental. Read the export dialog’s diagnostics before using the output.

| Format                          | Supported behavior                                                                          | Limits                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Static SVG                      | Base artwork, groups, paint, clipping, and static trim geometry                             | Target-specific root semantics may require diagnostics.                                                                       |
| Animated SVG                    | Selected path’s sampled From → To morph                                                     | Embedded frame-swap script; no full timeline, other property tracks, or per-track custom easing.                              |
| CSS keyframes / SVG spritesheet | Selected path’s From → To morph                                                             | No full artwork timeline.                                                                                                     |
| Lottie JSON                     | Visible hierarchy, supported path morphs, transforms, opacity, color, and easing            | Trim tracks are not emitted; unsupported clipping or paint semantics produce diagnostics. Verify in the destination renderer. |
| PDF                             | Base artwork, fill rules, clipping, transparency, trim, stroke caps/joins/miter, and dashes | Gradients and nonuniform transformed strokes may be approximated with diagnostics. No animation.                              |

Static SVG and PDF apply the same trim geometry used by the preview. Native Android and editable project exports retain the authored path and trim properties.

## Persistence and agent access

Autosave and up to 20 retained checkpoints are browser-local. Save failures expose retry and backup actions; conflicting writes from another tab are detected. **File → Version history** restores a checkpoint as one Undo step. Export project JSON for a portable backup.

Seven WebMCP tools are registered where browser support is available. **Agent tools** in the main menu provides inspection and atomic batch editing otherwise. Agent writes use explicit IDs and expected revisions; locked targets, stale revisions, playback, and active gestures reject competing edits. See [the agent guide](agent-editor.md).

Cloud sync, multiplayer editing, a document library, typography, reusable components, and layout constraints are outside the current scope. See [the quality review](./plans/editor-quality-review.md) for acceptance evidence and more detailed limits.
