<p align="center">
  <img src="docs/pathshift-icon.png" alt="Pathshift pen tool drawing a Bézier path" width="160" height="160" />
</p>

<h1 align="center">Pathshift</h1>

<p align="center">
  <strong>Draw vectors. Make them move.</strong><br />
  A vector and motion editor for Android assets, right in your browser.
</p>

<p align="center">
  <a href="https://shape-shifter-pi.vercel.app/">Open Pathshift</a> ·
  <a href="#your-first-animation">Get started</a> ·
  <a href="#exports">Exports</a> ·
  <a href="docs/development.md">Run locally</a>
</p>

![Pathshift editor halfway through a play-to-pause path morph, with layers, the timeline at 400 ms, and the property inspector](docs/pathshift-editor.jpg)

Draw an icon, refine its curves, then give it motion. Pathshift brings vector
editing, path morphing, and animation into one workspace, with native
**VectorDrawable** and **AnimatedVectorDrawable** exports for Android.

Bring your own SVG or Android XML, or start with a built-in example. No account
or API key required.

## From a path to an animation

- **Draw and refine.** Pen, Rectangle, and Ellipse tools; editable anchors and
  Bézier handles; snapping; and curve-preserving Union, Subtract, Intersect,
  and Exclude operations.
- **Build your artwork.** Organize paths and groups across artboards. Adjust
  fills, linear and radial gradients, strokes, clipping, pivots, and trim paths.
- **Give it motion.** Animate position, rotation, scale, opacity, colors,
  strokes, and path geometry. Start with Spin, Tilt, Pulse, Pop, Fade, or Draw
  presets, then edit their timeline segments.
- **Shape the timing.** Drag keyframes, snap moments together, and edit exact
  values. Tune easing with Bézier presets, or open the **graph editor** to drag
  keyframes in value and time, and reshape easing handles directly. Hold keyframes jump instead of tweening.
- **See the motion.** Drag position keyframes along the motion path on the
  canvas, ghost the next keyframe, and press `U` to list only animated layers.
- **Make a morph.** Edit both endpoint shapes and prepare their path commands
  for a compatible transition.
- **Keep editing anywhere.** Use the full workspace on desktop or switch
  between Layers, Design, and Motion panels on smaller screens. Pan and pinch
  to zoom the canvas with touch gestures.

### Edit a path by number

Select a path and click **SVG** in the inspector’s **Path** row. Each command
shows a miniature of your artwork with its segment highlighted. Select a
curve to edit its handles and endpoint. Switch to **Points** to see the same
geometry organized by anchor.

Expand **Path** for inline editing. Drag an X or Y value left
or right to move the corresponding point or curve handle. A dotted line on
the canvas shows where the point started. Hold **Alt** (Option on Mac) before
dragging for finer control, or **Shift** for larger steps. Undo reverses the
entire drag.

Click or tap a value to enter an exact coordinate. Press **Enter** to apply it
or **Esc** to discard the draft. Select a point to reveal its curve handles.

## Your first animation

1. **Choose artwork.** Choose **Import SVG** on the welcome screen or **File → Import SVG as artboard**. The editor sizes a new artboard to the SVG and selects its artwork.
2. **Add motion.** In **Design → Motion**, choose **Animate → Animate Position**.
3. **Set another keyframe.** Move the playhead to 500 ms and change **X**. On a phone, the scrubber and exact time field are in **Design**, above the property fields.
4. **Make it feel right.** Press Play, scrub the timeline, and adjust easing.
   Use a preview range to focus on one part of the animation, or switch the
   timeline to the **graph editor** to see each value as a curve. Enable **Show
   next keyframe** in **Timeline options (⋯)** to see a ghost of the selected
   object at its next keyframe.
5. **Export.** Choose **Animated Vector** for an Android animation ZIP,
   **Vector Drawable** for static Android XML, or **Pathshift project** to keep
   an editable copy. The export dialog previews the artwork, names the file,
   and identifies unsupported features before you download.

For a walkthrough, open **Make an icon move** from Editor help or the command
palette. For a path morph, use **Edit → Path → Make morph-compatible** to align
the endpoint commands, then check the transition visually.

## Exports

Android is the primary target. Other formats cover specific uses rather than
promising the same result everywhere.

| Format                           | What you get                                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **VectorDrawable · XML**         | Static artwork with supported paths, groups, styling, clipping, and Android metadata.                                                                   |
| **AnimatedVectorDrawable · ZIP** | Supported animation bundled as drawable, animator, and interpolator resources, including custom and hold easing. Incompatible path morphs block export. |
| **SVG**                          | Static vector artwork, including supported clipping and trim geometry.                                                                                  |
| **Pathshift project · JSON**     | The editable document, artboards, layers, animation, and Android metadata. Reopen it to keep working.                                                   |
| **Lottie · JSON**                | Experimental export of supported geometry, transforms, opacity, colors, and easing. Trim tracks are omitted.                                            |
| **PDF**                          | Experimental static vector export; unsupported paint or transform details may be approximated.                                                          |
| **Experimental morph demos**     | Morph SVG, Morph CSS, or a sprite sheet: a From → To demonstration of the selected path, not the full artwork or timeline.                              |

Static SVG, VectorDrawable, and PDF exports use the artwork’s **base pose**,
not the current playhead. Intrinsic Android dimensions and viewport coordinates
are preserved separately. The export dialog reports format-specific limits.

Import SVG, VectorDrawable XML, project JSON, or related Android animation XML
files together. Animation ZIP import supports the uncompressed archives
produced by this editor.

See [supported features and limitations](docs/support.md) for format details.

## Your work stays in this browser

Pathshift autosaves locally and keeps recovery checkpoints in
**File → Version history**. Undo and Redo cover committed edits, including
restoring a checkpoint. Conflicting saves from another tab are detected before
newer work is overwritten.

Download a **Pathshift project** file to back up your work or move it to another browser.
Local autosave is not cloud sync; clearing browser storage removes local saves.
See the [project file guide](docs/project-file.md) for what a backup contains.

## Useful controls

`Mod` means Command on macOS or Ctrl on Windows and Linux.

| Action                     | Control                                                    |
| -------------------------- | ---------------------------------------------------------- |
| Find a command             | `Mod K`                                                    |
| Move / edit vector points  | `V` / `A`                                                  |
| Pen / Rectangle / Ellipse  | `P` / `R` / `O`                                            |
| Pan / zoom                 | Hold `Space` and drag / pinch on touch screens             |
| Play / pause               | `Space` outside focused controls                           |
| Previous / next keyframe   | `,` / `.` (hold `Shift` to step one frame)                 |
| Animated layers only       | `U`                                                        |
| Edit a keyframe            | Double-click, right-click, or press `Enter` on its diamond |
| Undo / redo                | `Mod Z` / `Mod Shift Z`                                    |
| Fit all frames / selection | `Shift 1` / `Shift 2`                                      |
| Show all shortcuts         | `?`                                                        |

## Work with an agent

Agents can inspect artwork, evaluate an animation pose, apply validated edits,
undo changes, and export through WebMCP. A batch of edits becomes one Undo step;
revision checks and gesture ownership protect work already in progress.

**Agent tools** in the main menu provides inspection and batch editing in browsers without
native WebMCP support. See the [agent editing guide](docs/agent-editor.md) for
available commands and examples.

---

## License and credits

Pathshift includes software originally developed by [Alex Lockwood](https://github.com/alexjlockwood/ShapeShifter)
for [ShapeShifter](https://shapeshifter.design), licensed under the [Apache License, Version 2.0](LICENSE).

Copyright 2016-2017 Alex Lockwood  
Copyright 2026 Pathshift contributors
