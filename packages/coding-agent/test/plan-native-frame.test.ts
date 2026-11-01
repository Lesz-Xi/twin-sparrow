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
	it("retires the field on successful handoff and close without a global clear", async () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
		resetCapabilitiesCache();
		setCellDimensions({ widthPx: 9, heightPx: 18 });
		initTheme("tungsten", true);
		const term = new CaptureTerminal();
		ui = new TUI(term, false);
		ui.addChild(new Text("Underlying transcript", 0, 0));
		let now = 1000,
			phase: PlanReviewPhase = "planning";
		const body =
			"# Plan\n\n## Implementation\nKeep the plan readable during the active run and test the handoff.";
		card = new PlanApertureComponent({
			ui,
			body: "",
			now: () => now,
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
		expect(first).toContain(
			Buffer.from("twin-plan-field-v1.png").toString("base64"),
		);
		expect(first).not.toContain("a approve");
		expect(first).not.toContain("Keep the plan readable");
		expect(first.match(/\]1337;File=/g)).toHaveLength(14);
		now += 500;
		ui.requestRender();
		await flush();
		const working = term.take();
		expect(working).not.toContain("\x1b[2J");
		expect(working).not.toContain("\x1b[3J");
		card.handleInput("d");
		ui.requestRender();
		await flush();
		const draft = term.take();
		expect(draft).toContain("draft (read only)");
		expect(draft).toContain("Keep the plan readable");
		expect(draft).not.toContain("a approve");
		expect(draft).not.toContain("\x1b[2J");
		card.handleInput("\x1b");
		ui.requestRender();
		await flush();
		term.take();
		phase = "ready";
		card.setBody(body);
		ui.requestRender();
		await flush();
		const complete = term.take();
		expect(complete).toContain("Ready for review");
		now += 300;
		ui.requestRender();
		await flush();
		const retired = term.take();
		expect(retired).not.toContain("\x1b]1337;File=");
		expect(retired).not.toContain("\x1b[2J");
		expect(retired).not.toContain("\x1b[3J");
		expect(retired).toContain("\x1b[2K");
		card.dispose();
		overlay.hide();
		ui.requestRender();
		await flush();
		expect(term.take()).toContain("Underlying transcript");
	});
});
