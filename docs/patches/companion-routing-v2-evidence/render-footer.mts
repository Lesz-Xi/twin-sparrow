// Headless source-frame evidence, not a native/installed TUI acceptance run.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage } from "@twin-sparrow/ai";
import { setKeybindings } from "@twin-sparrow/tui";
import { ENV_AGENT_DIR } from "../../../packages/coding-agent/src/config.ts";
import type { ReadonlyFooterDataProvider } from "../../../packages/coding-agent/src/core/footer-data-provider.ts";
import { KeybindingsManager } from "../../../packages/coding-agent/src/core/keybindings.ts";
import { FooterComponent } from "../../../packages/coding-agent/src/modes/interactive/components/footer.ts";
import { emptyContinuitySnapshot } from "../../../packages/coding-agent/src/modes/interactive/components/continuity-ribbon.ts";
import { stripAnsiForHitTest } from "../../../packages/coding-agent/src/modes/interactive/components/sgr-mouse.ts";
import { initTheme } from "../../../packages/coding-agent/src/modes/interactive/theme/theme.ts";
import { createHarness } from "../../../packages/coding-agent/test/suite/harness.ts";
const dir = mkdtempSync(join(tmpdir(), "routing-footer-"));
const previous = process.env[ENV_AGENT_DIR];
process.env[ENV_AGENT_DIR] = dir;
initTheme("dark", true);
setKeybindings(new KeybindingsManager());
const harness = await createHarness({ settings: { focusMode: "auto" } });
try {
	harness.setResponses([fauxAssistantMessage("Source examined.")]);
	await harness.session.prompt("Read this source");
	const footer = new FooterComponent(harness.session, {} as ReadonlyFooterDataProvider);
	footer.setContinuity(emptyContinuitySnapshot({ focus: harness.session.focusSelection, effectiveFocus: harness.session.effectiveFocusMode, posture: "plan" }));
	for (const width of [120, 80, 48, 24]) {
		console.log(`width=${width}`);
		console.log(footer.render(width).map(stripAnsiForHitTest).join("\n"));
	}
} finally {
	harness.cleanup();
	if (previous === undefined) delete process.env[ENV_AGENT_DIR]; else process.env[ENV_AGENT_DIR] = previous;
	rmSync(dir, { recursive: true, force: true });
}
