<p align="center">
  <a href="https://path-shift.vercel.app/"><img src="docs/pathshift-icon.png" alt="Pathshift pen tool drawing a Bézier path" width="160" height="160" /></a>
</p>

<h1 align="center">Pathshift</h1>

<p align="center">
  <strong>Turn an SVG into an animated icon.</strong><br />
  Draw paths and export animations for Jetpack Compose, Flutter, or Android XML. No account required.
</p>

<p align="center">
  <a href="https://path-shift.vercel.app/"><strong>Open Pathshift →</strong></a> · <a href="docs/agent-cli.md">Use with AI</a>
</p>

[![Pathshift editor during a play-to-pause path morph, with layers, the timeline at 160 ms, and the property inspector](docs/pathshift-editor.jpg)](https://path-shift.vercel.app/)

Press **Play** to watch the play button turn into a pause button. Drag the
playhead back to see how the two shapes fit together at any point in the morph.

## Edit an SVG by sight

Want a deeper notch in the heart? Select **Shape** under **Heart icon** and
click **SVG** in the inspector’s **Path** row. Each command has a tiny drawing
that highlights the part of the heart it controls.

[![The SVG inspector on the right shows the first command’s Y value at 11. A dotted line on the heart shows how far the notch moved.](docs/pathshift-svg.png)](https://path-shift.vercel.app/)

Drag the first **Y** value from **7** to **11**. The notch follows your drag,
and a dotted line marks where it started. One Undo takes it all the way back.
For a precise adjustment, click the number and type a value.

## Your first animation

Choose **Make an icon move** on the welcome screen or in Editor help.
The exercise starts with an arrow on the canvas.

1. Click **Animate Position** to set the starting point.
2. Move the playhead to **1000 ms** and set **X** to **17**. Pathshift adds the next keyframe.
3. Scrub back to **150 ms**. In **Timeline options (⋯)**, turn on **Show next keyframe**.

[![At 150 ms the purple arrow is just starting to move. A translucent arrow marks its destination at 1000 ms, with the X position curve below.](docs/pathshift-motion.png)](https://path-shift.vercel.app/)

The faint arrow shows where you’ll land. To change how quickly you get there,
select the **X** track and open the **Graph editor**. Drag a curve handle to
change the acceleration, then press **Play** to feel the difference.

### Try it with your own artwork

- **Import an icon.** Choose **File → Import SVG as artboard**. Pathshift fits the artboard to the SVG and selects the artwork.
- **Draw a stroke over time.** Select a stroked path and try the **Draw** preset. Drag the ends of its timeline segment to change the duration.
- **Morph two shapes.** Edit the start and end poses, then use **Edit → Path → Make morph-compatible** to align their commands. Scrub through the transition to check the result.

## Exports

Select the heart artboard and choose **Export → Jetpack Compose** or **Flutter**.
You get one source file. The heart turns into a star when it first appears.

[![Export dialog showing the blue heart and HeartIcon.kt ready to download, with Flutter beside Jetpack Compose.](docs/pathshift-export.png)](https://path-shift.vercel.app/)

| Platform | Play once | Drive it from a gesture |
| --- | --- | --- |
| Jetpack Compose | `HeartIcon()` | `HeartIcon(progress = fraction)` |
| Flutter | `const HeartIcon()` | `HeartIcon(progress: fraction)` |

Move `fraction` from `0` to `1` to scrub the animation. In Kotlin, add your package
declaration above the imports. You can also call `HeartIconVector(fraction)`
to get an `ImageVector` for your own UI.

<details>
<summary>Android resources, SVG, project backups, and other formats</summary>

| Format                           | What you get                                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **VectorDrawable · XML**         | Static artwork with supported paths, groups, styling, clipping, and Android metadata.                                                                   |
| **AnimatedVectorDrawable · ZIP** | Supported animation bundled as drawable, animator, and interpolator resources, including custom and hold easing. Incompatible path morphs block export. |
| **SVG**                          | Static vector artwork, including supported clipping and trim geometry.                                                                                  |
| **Pathshift project · JSON**     | The editable document, artboards, layers, animation, and Android metadata. Reopen it to keep working.                                                   |
| **Lottie · JSON**                | Exports geometry, transforms, opacity, colors, and easing. Trim tracks are omitted.                                            |
| **PDF**                          | Static vector export. Some paint and transform details may be approximated.                                                                             |
| **Experimental morph demos**     | Morph SVG, Morph CSS, or a sprite sheet: a From → To demonstration of the selected path, not the full artwork or timeline.                              |

Static SVG, VectorDrawable, and PDF exports use the artwork’s **base pose**,
not the current playhead. Intrinsic Android dimensions and viewport coordinates
are preserved separately. The export dialog reports format-specific limits.

Import SVG, VectorDrawable XML, project JSON, or related Android animation XML
files together. Animation ZIP import supports the uncompressed archives
produced by this editor.

</details>

See [supported features and limitations](docs/support.md) for format details.

## Your work stays in this browser

Pathshift autosaves locally and keeps recovery checkpoints in
**File → Version history**. Undo and Redo cover committed edits, including
restoring a checkpoint. Conflicting saves from another tab are detected before
newer work is overwritten.

Download a **Pathshift project** file to back up your work or move it to another browser.
Local autosave is not cloud sync; clearing browser storage removes local saves.
See the [project file guide](docs/project-file.md) for what a backup contains.
You can also [run Pathshift locally](docs/development.md).

<details>
<summary>Keyboard shortcuts</summary>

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

</details>

## Work with an agent

Use the [CLI, MCP server or TypeScript SDK](docs/agent-cli.md) to create an editable animation from files. Run these commands in a checkout with Node 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm build:cli
pnpm pathshift morph public/examples/heart.svg public/examples/star.svg --duration 400 --output icon.pathshift
pnpm pathshift preview icon.pathshift --frames 5 --output poses.png
pnpm pathshift export icon.pathshift --format compose --output Heart.kt
```

![Five rendered frames of the heart becoming a star](public/examples/heart.png)

For live editing, open **Agent tools** from the main menu. Pair a local MCP client, use the browser’s WebMCP integration, or paste a validated batch. Each batch becomes one undo step.

[Live editing guide](docs/agent-editor.md) · [Installable skill](public/skills/pathshift/SKILL.md) · [Examples](public/examples) · [Project schema](public/schemas/project.json)

## Try the heart morph on your phone

Pick **Shape** in **Layers**, then drag the playhead in **Design** to see the
curves change. Switch to **Motion** to move the keyframes closer together
and make the heart turn into a star faster.

<p align="center">
  <a href="https://path-shift.vercel.app/"><img src="docs/pathshift-mobile-layers.png" width="32%" alt="Layers panel with the heart selected" /></a>
  <a href="https://path-shift.vercel.app/"><img src="docs/pathshift-mobile-design.png" width="32%" alt="Design panel partway through the heart morph" /></a>
  <a href="https://path-shift.vercel.app/"><img src="docs/pathshift-mobile-motion.png" width="32%" alt="Motion panel at the last keyframe with the finished star" /></a>
</p>

<p align="center"><a href="https://path-shift.vercel.app/">Open Pathshift</a></p>

## License and credits

Pathshift includes software originally developed by [Alex Lockwood](https://github.com/alexjlockwood/ShapeShifter)
for [ShapeShifter](https://shapeshifter.design), licensed under the [Apache License, Version 2.0](LICENSE).

Copyright 2016-2017 Alex Lockwood  
Copyright 2026 Pathshift contributors
