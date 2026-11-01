import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromHere = (path: string): string =>
	fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
	resolve: {
		alias: {
			"@twin-sparrow/conversation-kernel": fromHere(
				"../conversation-kernel/src/index.ts",
			),
		},
	},
	plugins: [
		{
			name: "verify-agent-typescript-source",
			enforce: "pre",
			resolveId(id, importer) {
				if (!importer || !id.endsWith(".js")) return;
				const file = id.startsWith(".") ? resolve(dirname(importer), id) : id;
				if (!file.startsWith(fromHere("./src/"))) return;
				const source = `${file.slice(0, -3)}.ts`;
				if (existsSync(source)) return source;
			},
		},
	],
	test: {
		environment: "node",
	},
});
