import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@twin-sparrow/agent": resolve(__dirname, "../agent/src/index.ts"),
			"@twin-sparrow/conversation-kernel": resolve(
				__dirname,
				"../conversation-kernel/src/index.ts",
			),
		},
	},
});
