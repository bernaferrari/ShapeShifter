# Run Pathshift locally

Pathshift uses Node.js 24.x and pnpm 12.25.1. The application and internal modules use the Pathshift name; the GitHub repository retains its original URL.

## Start the editor

```bash
git clone https://github.com/bernaferrari/PathShift.git
cd PathShift
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). If that port is occupied, use `pnpm dev --port 3001` and open the corresponding address. No account or API key is required for local editing.

For a production build:

```bash
pnpm build
pnpm start
```

Set `NEXT_PUBLIC_SITE_URL` to the public origin (for example, `https://your-domain.example`) when deploying. Vercel's production URL is detected automatically. This resolves the canonical link and Open Graph/Twitter share-image URLs. The generated share card lives in `app/opengraph-image.tsx`; `app/layout.tsx` links to `public/pathshift.png`, `public/icon.svg`, and `public/apple-touch-icon.png`. The fallback is `public/favicon.ico`.

The README screenshot and the share card show the real editor. To refresh both after a UI change, serve a production build on port 3077 (`pnpm build && pnpm start --port 3077`), run `node scripts/capture-docs-screenshots.mjs` (or set `PATHSHIFT_PREVIEW_URL`), then rebuild.

## Working on the project

The app uses **Next.js 16, React 19, TypeScript, Tailwind CSS 4, and Zustand**. Vitest covers behavior; Oxlint and Oxfmt handle linting and formatting. Paper.js supplies the curve Boolean kernel.

| Command          | Purpose                                      |
| ---------------- | -------------------------------------------- |
| `pnpm dev`       | Start the development server with Turbopack. |
| `pnpm build`     | Build for production.                        |
| `pnpm start`     | Serve the production build.                  |
| `pnpm typecheck` | Check TypeScript types.                      |
| `pnpm lint`      | Run Oxlint.                                  |
| `pnpm test`      | Run the Vitest suite.                        |
| `pnpm format`    | Format the repository with Oxfmt.            |

Run the local checks before submitting a change. [CI](../.github/workflows/ci.yml) also runs the browser suite and Android resource test.

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

The suite uses up to four workers. On machines with limited memory, run `pnpm test --maxWorkers=2`. To focus on a regression, pass its test-file path to `pnpm test`.

### Code map

| Path                                                                      | Responsibility                                                             |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [`app/`](../app/)                                                         | Application shell, editor page, and global styles.                         |
| [`components/editor/`](../components/editor/)                             | Canvas, layers, inspector, timeline, dialogs, and keyboard interaction.    |
| [`lib/pathshift/path/`](../lib/pathshift/path/)                           | Geometry, direct editing, validation, trim evaluation, and Boolean worker. |
| [`lib/pathshift/scene/`](../lib/pathshift/scene/)                         | Evaluated scene shared by rendering, selection, bounds, and hit testing.   |
| [`lib/pathshift/motion/`](../lib/pathshift/motion/)                       | Timeline authoring, keyframes, preview ranges, easing, and motion presets. |
| [`lib/pathshift/androidCompiler.ts`](../lib/pathshift/androidCompiler.ts) | Native Android resource compilation and diagnostics.                       |
| [`lib/pathshift/export/`](../lib/pathshift/export/)                       | Project, Lottie, and PDF exporters.                                        |
| [`lib/store/`](../lib/store/)                                             | Editor state, document transactions, history, and local recovery.          |
| [`lib/agent/`](../lib/agent/)                                             | Validated agent commands and WebMCP registration.                          |
| [`plans/`](./plans/)                                                     | Implementation plans, acceptance criteria, and review evidence.            |

### Contributing

Keep the canvas, selection, hit testing, persistence, and exports consistent for the same document. Geometry and animation changes should include regression coverage for the behavior they affect. Test cancellation and Undo as well as the successful edit; document target-specific approximations instead of silently discarding unsupported data.

The [editor quality review](./plans/editor-quality-review.md) records production-browser acceptance checks, regression results, screenshots, and remaining limits. Include a reproducible asset or project file when reporting an import, morph, or export issue.

## Android resource validation

With Android SDK Platform 36 and Build Tools 36.0.0 installed, point the test at your SDK root.

```bash
PATHSHIFT_ANDROID_SDK="$ANDROID_HOME" pnpm test lib/pathshift/__tests__/androidResources.test.ts
```

The test compiles and links a generated animation with AAPT2, including a gradient, a transform wrapper and custom easing. Without this variable, Vitest skips the SDK check. Verify visual fidelity separately on a device or emulator.

## Browser workflows

```bash
pnpm exec playwright install chromium webkit
pnpm build
pnpm test:browser
```

The browser suite covers drawing, grouping, animation, duplication, undo, save/reload, downloads, morph previews, and the guided exercise on desktop Chromium and phone WebKit.

[Back to Pathshift](../README.md)

## Agent tooling

Run `pnpm test:cli` for CLI, SDK and MCP integration tests. After a production build with the app serving on port 3077, run `pnpm --filter @pathshift/cli run test:live` to pair a disposable Chromium tab with the real stdio server. Set PATHSHIFT_PREVIEW_URL for another local port.

Run `pnpm --filter @pathshift/cli run resources` after changing project types, CLI contracts, the agent guides or the skill. This refreshes both JSON schemas and llms-full.txt. Run `pnpm --filter @pathshift/cli run examples` to regenerate the downloadable projects and their previews. Regeneration creates new document IDs.
