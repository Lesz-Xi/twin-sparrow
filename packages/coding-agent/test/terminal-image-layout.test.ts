import { afterEach, describe, expect, it, vi } from "vitest";
import { Image } from "../../tui/src/components/image.js";
import { Text } from "../../tui/src/components/text.js";
import type { Terminal } from "../../tui/src/terminal.js";
import {
	getCellDimensions,
	renderImage,
	resetCapabilitiesCache,
	setCellDimensions,
} from "../../tui/src/terminal-image.js";
import { TUI } from "../../tui/src/tui.js";

const initialCellDimensions = { ...getCellDimensions() };
let activeUi: TUI | undefined;

afterEach(() => {
	activeUi?.stop();
	activeUi = undefined;
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
	setCellDimensions(initialCellDimensions);
});

class ImageTestTerminal implements Terminal {
	writes: string[] = [];
	columns = 80;
	rows = 10;
	kittyProtocolActive = false;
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
	takeOutput(): string {
		const output = this.writes.join("");
		this.writes = [];
		return output;
	}
}

const flush = (): Promise<void> =>
	new Promise((resolve) => setImmediate(resolve));

describe("terminal image layout contract", () => {
	it("does not replay a full image whose top is clipped by scrolling", async () => {
		vi.stubEnv("PI_TUI_STRIP_IMAGE_PAYLOADS_FROM_VIEWPORT_CACHE", "0");
		const terminal = new ImageTestTerminal();
		const ui = new TUI(terminal, false);
		activeUi = ui;
		for (let i = 0; i < 5; i++) ui.addChild(new Text(`before ${i}`, 0, 0));
		// 8 columns at the default cell ratio gives exactly 4 reserved rows.
		setCellDimensions({ widthPx: 9, heightPx: 18 });
		ui.addChild(
			new Image(
				"fixture",
				"image/png",
				{ fallbackColor: (s) => s },
				{ protocol: "iterm2", maxWidthCells: 8 },
				{ widthPx: 100, heightPx: 100 },
			),
		);
		for (let i = 0; i < 21; i++) ui.addChild(new Text(`after ${i}`, 0, 0));
		ui.requestRender();
		await flush();
		terminal.takeOutput();
		ui.scrollViewport(-15); // top = 5; the complete image fits.
		await flush();
		expect(terminal.takeOutput()).toContain("\x1b]1337;File=");
		ui.scrollViewport(1); // top = 6; the first image row is outside the viewport.
		await flush();
		const clipped = terminal.takeOutput();
		expect(clipped).toContain("\x1b[2J");
		expect(clipped).not.toContain("\x1b]1337;File=");
		expect(clipped).toContain("after 0");
		ui.scrollViewport(-1);
		await flush();
		expect(terminal.takeOutput()).toContain("\x1b]1337;File=");
	});
	it.each([
		{ widthPx: 9, heightPx: 18 },
		{ widthPx: 11, heightPx: 24 },
	])("sends the reserved row count to iTerm with cells %j", (cells) => {
		setCellDimensions(cells);
		const result = renderImage(
			"fixture",
			{ widthPx: 2258, heightPx: 1754 },
			{
				protocol: "iterm2",
				maxWidthCells: 48,
			},
		);
		expect(result).not.toBeNull();
		expect(result?.sequence).toContain(`;height=${result?.rows}:`);
		expect(result?.sequence).not.toContain("height=auto");
	});

	it("explicit null disables rendering even on an image-capable terminal", () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
		vi.stubEnv("TERM_PROGRAM", "kitty");
		resetCapabilitiesCache();
		expect(
			renderImage("fixture", { widthPx: 10, heightPx: 10 }, { protocol: null }),
		).toBeNull();
		const lines = new Image(
			"fixture",
			"image/png",
			{ fallbackColor: (s) => s },
			{ protocol: null },
			{ widthPx: 10, heightPx: 10 },
		).render(80);
		expect(lines).toEqual(["[Image: [image/png] 10x10]"]);
	});

	it("still auto-detects the protocol when no override is provided", () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
		vi.stubEnv("TERM_PROGRAM", "kitty");
		resetCapabilitiesCache();
		expect(
			renderImage("fixture", { widthPx: 10, heightPx: 10 })?.sequence,
		).toContain("\x1b_G");
	});
});
