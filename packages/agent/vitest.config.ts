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
	test: {
		environment: "node",
	},
});
