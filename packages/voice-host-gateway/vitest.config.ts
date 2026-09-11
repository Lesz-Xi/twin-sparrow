import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@twin-sparrow/conversation-kernel": resolve(
				__dirname,
				"../conversation-kernel/src/index.ts",
			),
		},
	},
});
