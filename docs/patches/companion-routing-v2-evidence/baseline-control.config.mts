// Reproduce wider-suite failures with task-clean routing sources loaded from the audited 3c273b2 base.
// Unrelated dirty files remain current; this is a bounded control, not a pristine-tree qualification.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import base from "../../../packages/coding-agent/vitest.source.config.ts";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const baseline = new Set([
	"packages/agent/src/agent-loop.ts", "packages/agent/src/agent.ts", "packages/agent/src/types.ts",
	"packages/coding-agent/src/core/agent-session.ts", "packages/coding-agent/src/core/companion/companion-routing.ts",
	"packages/coding-agent/src/core/focus-mode-context.ts", "packages/coding-agent/src/core/focus-mode-doctrine.ts",
	"packages/coding-agent/src/core/settings-manager.ts", "packages/coding-agent/src/modes/interactive/components/footer.ts",
	"packages/coding-agent/src/modes/interactive/components/continuity-ribbon.ts", "packages/coding-agent/src/modes/interactive/components/focus-mode-selector.ts",
]);
export default {
	...base,
	plugins: [...(base.plugins ?? []), {
		name: "head-control-for-task-clean-sources", enforce: "pre" as const,
		load(id: string) {
			const relative = (id.split("?")[0] ?? "").replace(root, "");
			if (baseline.has(relative)) return execFileSync("git", ["show", `3c273b2043fd186b08acc57568772c23f69ec5e6:${relative}`], { cwd: root, encoding: "utf8" });
		},
	}],
};
