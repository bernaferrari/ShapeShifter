import { BackLink } from "@/components/BackLink";
import Image from "next/image";
export default function Examples() {
  return (
    <main className="h-dvh overflow-y-auto mx-auto max-w-3xl px-6 py-12">
      <BackLink href="/docs/agents">Use with AI</BackLink>
      <h1 className="mt-10 text-3xl font-semibold">Animation examples</h1>
      {[
        ["heart", "Heart to star", "400 ms · Path morph"],
        ["check", "Draw a checkmark", "320 ms · Stroke trim"],
        ["menu", "Menu to close", "240 ms · Three paths"],
        ["spinner", "Loading indicator", "800 ms · Rotation"],
      ].map(([id, title, caption]) => (
        <section key={id} className="mt-10 space-y-3">
          <h2 className="text-xl font-medium">{title}</h2>
          <p className="text-muted-foreground">{caption}</p>
          <Image
            unoptimized
            width={960}
            height={192}
            src={`/examples/${id}.png`}
            alt={`Five frames of the ${title} animation`}
            className="rounded-xl bg-muted p-4"
          />
          <a className="underline underline-offset-4" href={`/examples/${id}.pathshift`} download>
            Download project
          </a>
        </section>
      ))}
    </main>
  );
}
