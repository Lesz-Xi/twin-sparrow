import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import sourceConfig from "../plan-live-integration-2026-11-01-evidence/source-tests.config.mts";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const workspace = process.env.PLAN_AUDIT_WORKSPACE;
if (
	!workspace ||
	![
		"ai",
		"agent",
		"conversation-kernel",
		"voice-host-gateway",
		"ana-gateway",
	].includes(workspace)
)
	throw new Error("Expected an audited workspace");
export default defineConfig({
	...sourceConfig,
	root: resolve(repository, "packages", workspace),
	resolve: {
		...sourceConfig.resolve,
		alias: {
			...sourceConfig.resolve?.alias,
			"@twin-sparrow/conversation-kernel": resolve(
				repository,
				"packages/conversation-kernel/src/index.ts",
			),
			"@twin-sparrow/voice-host-gateway": resolve(
				repository,
				"packages/voice-host-gateway/src/index.ts",
			),
			"@twin-sparrow/ana-gateway": resolve(
				repository,
				"packages/ana-gateway/src/index.ts",
			),
		},
	},
});
