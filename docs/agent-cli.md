# Pathshift for coding agents

Build with Node 24 in this checkout. No API key or remote rendering service is needed.

```sh
pnpm install --frozen-lockfile
pnpm build:cli
pnpm pathshift --help
pnpm pathshift manifest --json
pnpm pathshift morph public/examples/heart.svg public/examples/star.svg --duration 400 --output heart.pathshift
pnpm pathshift inspect heart.pathshift
pnpm pathshift evaluate heart.pathshift --time 200
pnpm pathshift preview heart.pathshift --frames 5 --output poses.png
pnpm pathshift preview heart.pathshift --time 125 --output frame.png
pnpm pathshift preview heart.pathshift --frames 16 --output motion.gif
pnpm pathshift export heart.pathshift --format compose --output Heart.kt
pnpm pathshift export heart.pathshift --format flutter --output heart.dart
```

Run `pnpm pathshift import icon.svg --duration 800 --output icon.pathshift` to start with one SVG. Morph pairs paths in drawing order across equal viewports and keeps the first SVG's paint. Convert text to paths first. Check complex SVG effects visually. The preview uses Pathshift's scene evaluator and static SVG renderer. Bounds warnings are geometric estimates. Stroke edges, masks and platform-specific rendering can differ. GIF frame delays round to centiseconds with a 20 ms minimum.

## Edit files

Use `inspect` for owner and layer IDs and the content revision. Use `--owner ID` to choose an artboard for evaluate, preview or export. The default is the active owner, then the first frame or page. All commands write JSON to stdout except top-level help and the MCP transport. Errors go to stderr with nonzero status. Use a fresh output filename every time.

Save a batch as batch.json after substituting the actual revision and IDs.

```json
{
  "expectedRevision": "hash from inspect",
  "commands": [
    { "type": "setProperties", "ownerId": "icon", "layerId": "layer from inspect", "properties": { "fillColor": "#6840E5" } }
  ]
}
```

```sh
pnpm pathshift apply heart.pathshift --batch batch.json --output revised.pathshift
pnpm pathshift validate revised.pathshift
```

The CLI reads the batch from a file. MCP accepts the batch object directly. The command manifest gives the input schema for each operation. File revisions are SHA-256 strings. Browser revisions are session-local integers. Keep the two separate.

## Standalone MCP

Configure a stdio client with absolute paths. Give it a dedicated directory for artwork. It can read files up to 32 MiB under that directory and create new output files there. Keep unrelated files elsewhere. The browser is optional.

```json
{
  "mcpServers": {
    "pathshift": {
      "command": "node",
      "args": ["/absolute/checkout/cli/dist/main.js", "mcp", "--root", "/absolute/artwork"]
    }
  }
}
```

Call pathshift_manifest or pathshift_docs for discovery. File tools use pathshift_ followed by the CLI command name. Provide input and output paths relative to the root. For inline import or morph, supply svg and optionally targetSvg alongside nominal input and target filenames. MCP preview returns image content as well as writing the file.

For live work, call pathshift_pair and enter its code in the editor's main menu under Agent tools. The loopback listener accepts one connection for two minutes from the production Pathshift origin or a local HTTP development tab. Some browsers require local network permission. The connected client can read, edit, undo and export the open document until you disconnect or reload. Only pair a trusted local client. Use pathshift_live_inspect and the other pathshift_live_ tools below. To end the session, use Disconnect in the editor or call pathshift_disconnect. After a timeout inspect again before attempting an edit.

## SDK and local installation

Run `pnpm --filter @pathshift/cli pack` to create a local tarball. Install that tarball in a Node project with pnpm add and its absolute filename. The package exposes the pathshift executable and an ESM SDK. The same SDK is available at ./cli/dist/sdk.js in a built checkout.

```js
import { createProject, inspect, preview, exportAgentSnapshot } from "@pathshift/cli"
const project = createProject(sourceSvg, targetSvg, 400, "Favorite")
const { activeOwnerId } = inspect(project)
const { data, warnings } = await preview(project, { frames: 5 })
const result = exportAgentSnapshot(project.document, 0, { ownerId: activeOwnerId, format: "compose" })
if (!result.ready) throw Error(JSON.stringify(result.diagnostics))
```

Install the skill by copying public/skills/pathshift into ~/.agents/skills or your client's skills directory. Four example projects under public/examples show a heart morph, a checkmark, a menu transition and a spinner.
