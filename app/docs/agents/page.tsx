import { Copy, Setup } from "./setup";
import Image from "next/image";
import { BackLink } from "@/components/BackLink";
export const metadata = {
  title: "Use Pathshift with AI",
  alternates: { canonical: "/docs/agents" },
};
const prompt =
  "Use Pathshift to morph public/examples/heart.svg into public/examples/star.svg over 400 ms. Save a new .pathshift file, inspect five frames for twisting or clipping, and export a Jetpack Compose component. Report any export warnings.";
const commands = `pnpm install
pnpm build:cli
pnpm pathshift morph public/examples/heart.svg public/examples/star.svg --duration 400 --output icon.pathshift
pnpm pathshift preview icon.pathshift --frames 5 --output poses.png
pnpm pathshift export icon.pathshift --format compose --output Heart.kt`;
export default function Agents() {
  return (
    <main className="h-dvh overflow-y-auto mx-auto max-w-3xl space-y-12 px-6 py-12 pb-24 leading-relaxed [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_p]:mb-4 [&_p]:text-muted-foreground [&_p_a]:text-foreground [&_p_a]:underline [&_p_a]:underline-offset-4">
      <header>
        <BackLink href="/">Pathshift editor</BackLink>
        <h1 className="mt-10 mb-4 text-4xl font-semibold tracking-tight">Use Pathshift with AI</h1>
        <p>
          Turn two SVGs into an editable animation. Review the in-between frames, then generate
          Kotlin or Dart on your computer.
        </p>
        <Image
          loading="eager"
          unoptimized
          width={960}
          height={192}
          src="/examples/heart.png"
          alt="Five frames of a blue heart morphing into a star over 400 milliseconds"
          className="my-6 rounded-xl bg-muted p-4"
        />
        <p>
          <a href="/examples/heart.pathshift" download>
            Download the editable example
          </a>{" "}
          · <a href="/examples/heart.svg">Heart SVG</a> · <a href="/examples/star.svg">Star SVG</a>
        </p>
      </header>
      <section>
        <h2>Try it in the terminal</h2>
        <p>
          Use Node 24 and pnpm in a{" "}
          <a href="https://github.com/bernaferrari/ShapeShifter">Pathshift checkout</a>. Each output
          needs a fresh filename.
        </p>
        <pre className="mb-3 overflow-auto rounded-xl bg-muted p-4 font-mono text-sm whitespace-pre-wrap break-words">
          {commands}
        </pre>
        <div className="flex gap-2">
          <Copy value={commands} label="Copy commands" />
          <Copy value={prompt} label="Copy agent prompt" />
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer">Read the prompt</summary>
          {prompt}
        </details>
      </section>
      <section>
        <h2>Connect an MCP client</h2>
        <p>
          Build the CLI first. Enter absolute paths to configure the local server. Choose a
          dedicated folder where the agent can read files and create outputs. These paths stay in
          this page.
        </p>
        <Setup />
      </section>
      <section>
        <h2>Edit the open tab</h2>
        <p>
          In a browser with WebMCP, ask your agent to call <code>pathshift_inspect</code>. For a
          local MCP client, ask it to call <code>pathshift_pair</code>. Open the editor menu, choose{" "}
          <strong>Agent tools</strong> and enter the code within two minutes. Use{" "}
          <strong>Agent connected</strong> to disconnect.
        </p>
        <p>
          You can also copy a snapshot and paste a proposed batch in Agent tools. Each batch is one
          undo step.
        </p>
      </section>
      <section>
        <h2>Agent resources</h2>
        <p>
          <a href="/skills/pathshift/SKILL.md" download>
            Download the skill
          </a>{" "}
          · <a href="/llms-full.txt">Agent guide</a> ·{" "}
          <a href="/schemas/project.json">Project schema</a> · <a href="/examples/">Examples</a>
        </p>
        <p>
          Save the skill as <code>~/.agents/skills/pathshift/SKILL.md</code> for local discovery.
        </p>
      </section>
    </main>
  );
}
