import {
	resetCapabilitiesCache,
	setCellDimensions,
	type Terminal,
	Text,
	TUI,
} from "@twin-sparrow/tui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanApertureComponent } from "../src/modes/interactive/components/plan-aperture.js";
import type { PlanReviewPhase } from "../src/modes/interactive/plan-review-lifecycle.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

class CaptureTerminal implements Terminal {
	columns = 120;
	rows = 40;
	kittyProtocolActive = false;
	writes: string[] = [];
	start(): void {}
	stop(): void {}
	async drainInput(): Promise<void> {}
	write(data: string): void {
		this.writes.push(data);
	}
	moveBy(): void {}
	hideCursor(): void {}
	showCursor(): void {}
	clearLine(): void {}
	clearFromCursor(): void {}
	clearScreen(): void {}
	setTitle(): void {}
	take(): string {
		const output = this.writes.join("");
		this.writes = [];
		return output;
	}
}
let ui: TUI | undefined, card: PlanApertureComponent | undefined;
const flush = (): Promise<void> =>
	new Promise((resolve) => setImmediate(resolve));
afterEach(() => {
	card?.dispose();
	ui?.stop();
	card = undefined;
	ui = undefined;
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
});
describe("Plan exclusive native-row transport", () => {
	it("renders a text-only live document and immediate review without image transport or a global clear", async () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
		resetCapabilitiesCache();
		setCellDimensions({ widthPx: 9, heightPx: 18 });
		initTheme("tungsten", true);
		const term = new CaptureTerminal();
		ui = new TUI(term, false);
		ui.addChild(new Text("Underlying transcript", 0, 0));
		let phase: PlanReviewPhase = "planning";
		const body =
			"# Plan\n\n## Implementation\nKeep the plan readable during the active run and test the handoff.";
		card = new PlanApertureComponent({
			ui,
			body: "",
			getReviewPhase: () => phase,
			onAction: () => {},
		});
		card.setFrameRows(40);
		card.updateStreamingBody(body);
		const overlay = ui.showOverlay(card, {
			width: "100%",
			maxHeight: "100%",
			row: 0,
			col: 0,
			anchor: "top-left",
			exclusive: true,
		});
		ui.requestRender();
		await flush();
		const first = term.take();
		expect(first).toContain("Planning");
		expect(first).toContain("Keep the plan readable");
		expect(first).not.toContain("a approve");
		expect(first).not.toContain("\x1b]1337;File=");
		expect(first).not.toContain("view draft");
		card.handleInput("d");
		ui.requestRender();
		await flush();
		const unchanged = term.take();
		expect(unchanged).not.toContain("\x1b]1337;File=");
		expect(unchanged).not.toContain("\x1b[2J");
		expect(card.render(120).join("\n")).toContain("Keep the plan readable");
		phase = "ready";
		card.setBody(body);
		ui.requestRender();
		await flush();
		const complete = term.take();
		expect(complete).toContain("Ready for review");
		expect(complete).toContain("approve");
		expect(complete).not.toContain("\x1b]1337;File=");
		ui.requestRender();
		await flush();
		const retired = term.take();
		expect(retired).not.toContain("\x1b]1337;File=");
		expect(retired).not.toContain("\x1b[2J");
		expect(retired).not.toContain("\x1b[3J");
		card.dispose();
		overlay.hide();
		ui.requestRender();
		await flush();
		expect(term.take()).toContain("Underlying transcript");
	});
});
