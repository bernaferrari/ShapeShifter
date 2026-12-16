import { build } from "esbuild";
import { chmod, copyFile, mkdir } from "node:fs/promises";
await mkdir("dist", { recursive: true });
for (const name of ["main", "sdk"]) {
  await build({
    entryPoints: ["src/" + name + ".ts"],
    outfile: "dist/" + name + ".js",
    bundle: true,
    packages: "external",
    platform: "node",
    target: "node24",
    format: "esm",
    banner: name === "main" ? { js: "#!/usr/bin/env node" } : undefined,
  });
}
await chmod("dist/main.js", 0o755);
await copyFile("../public/llms-full.txt", "dist/guide.txt");
await copyFile("../LICENSE", "dist/LICENSE");
