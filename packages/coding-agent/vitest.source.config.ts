import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = dirname(fileURLToPath(import.meta.url));
const packages = resolve(root, "..");

// Opt-in source verification: old emitted .js files can sit beside .ts sources,
// and the workspace TUI package normally resolves to dist. Neither should mask
// an unbuilt patch. This config changes test resolution only, not runtime loading.
export default defineConfig({
	root,
	resolve: {
		alias: {
			"@twin-sparrow/ai/oauth": resolve(packages, "ai/src/oauth.ts"),
			"@twin-sparrow/ai": resolve(packages, "ai/src/index.ts"),
			"@twin-sparrow/tui": resolve(packages, "tui/src/index.ts"),
			"@twin-sparrow/agent": resolve(packages, "agent/src/index.ts"),
		},
	},
	plugins: [
		{
			name: "verify-workspace-typescript-source",
			enforce: "pre",
			resolveId(id, importer) {
				if (!importer || !id.endsWith(".js")) return;
				const file = id.startsWith(".") ? resolve(dirname(importer), id) : id;
				if (!file.startsWith(`${packages}/`) || !file.includes("/src/")) return;
				const source = `${file.slice(0, -3)}.ts`;
				if (existsSync(source)) return source;
			},
		},
	],
});
