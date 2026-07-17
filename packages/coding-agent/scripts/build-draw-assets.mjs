import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";

const outdir = resolve("dist/core/draw/assets");
await mkdir(outdir, { recursive: true });
await build({
	entryPoints: ["src/core/draw/draw-client.tsx"],
	bundle: true,
	format: "esm",
	platform: "browser",
	jsx: "automatic",
	target: ["es2022"],
	outfile: resolve(outdir, "draw.js"),
	loader: { ".css": "css" },
	legalComments: "none",
});
