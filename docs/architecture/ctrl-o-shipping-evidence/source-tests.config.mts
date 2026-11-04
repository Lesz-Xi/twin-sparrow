import { appendFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sourceConfig from "../../patches/plan-live-integration-2026-11-01-evidence/source-tests.config.mts";

// Verify the candidate's sources, not installed dist or a sibling dirty checkout.
const repository = realpathSync(
	fileURLToPath(new URL("../../../", import.meta.url)),
);
const workspace = process.env.CTRL_O_TEST_WORKSPACE ?? "coding-agent";
if (
	![
		"coding-agent",
		"ai",
		"agent",
		"conversation-kernel",
		"voice-host-gateway",
		"ana-gateway",
	].includes(workspace)
)
	throw new Error(`Unsupported verification workspace: ${workspace}`);
const audit = process.env.CTRL_O_CANDIDATE_AUDIT;
const record = (file: string) => {
	if (audit)
		appendFileSync(
			audit,
			`${JSON.stringify({ kind: "candidate-source", file })}\n`,
		);
};
export default {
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
	plugins: [
		...(sourceConfig.plugins ?? []),
		{
			name: "ctrl-o-candidate-source-boundary",
			enforce: "pre" as const,
			load(id: string) {
				const file = id.split("?")[0];
				if (
					!file.includes("/packages/") ||
					!file.includes("/src/") ||
					!/\.[cm]?[jt]sx?$/.test(file)
				)
					return;
				if (!file.startsWith(`${repository}/packages/`))
					throw new Error(
						`Implementation outside the verification candidate: ${file}`,
					);
				record(file);
			},
		},
	],
};
