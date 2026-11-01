import { existsSync, realpathSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Source-only precommit verification. Canonical paths prevent /tmp and
// /private/tmp from creating different module identities for Vitest mocks.
const repository = realpathSync(
	fileURLToPath(new URL("../../../", import.meta.url)),
);
const packages = resolve(repository, "packages");
export default defineConfig({
	root: resolve(packages, "coding-agent"),
	resolve: {
		alias: {
			...Object.fromEntries(
				builtinModules
					.filter((id) => !id.startsWith("node:"))
					.map((id) => [id, `node:${id}`]),
			),
			"@twin-sparrow/ai/oauth": resolve(packages, "ai/src/oauth.ts"),
			"@twin-sparrow/ai": resolve(packages, "ai/src/index.ts"),
			"@twin-sparrow/agent": resolve(packages, "agent/src/index.ts"),
			"@twin-sparrow/tui": resolve(packages, "tui/src/index.ts"),
		},
	},
	plugins: [
		{
			name: "plan-audit-workspace-source",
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
