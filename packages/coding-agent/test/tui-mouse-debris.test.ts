import { type Terminal, Text, TUI } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

class FakeTerminal implements Terminal {
	writes: string[] = [];
	private inputHandler: ((data: string) => void) | undefined;
	constructor(
		public cols = 100,
		public rowCount = 12,
	) {}
	start(onInput: (data: string) => void): void {
		this.inputHandler = onInput;
	}
	stop(): void {}
	async drainInput(): Promise<void> {}
	write(data: string): void {
		this.writes.push(data);
	}
	input(data: string): void {
		this.inputHandler?.(data);
	}
	get columns(): number {
		return this.cols;
	}
	get rows(): number {
		return this.rowCount;
	}
	get kittyProtocolActive(): boolean {
		return false;
	}
	moveBy(): void {}
	hideCursor(): void {}
	showCursor(): void {}
	clearLine(): void {}
	clearFromCursor(): void {}
	clearScreen(): void {}
	setTitle(): void {}
}

class ProbeComponent extends Text {
	received: string[] = [];
	override handleInput(data: string): void {
		this.received.push(data);
	}
}

function makeUi(): {
	ui: TUI;
	terminal: FakeTerminal;
	editor: ProbeComponent;
} {
	const terminal = new FakeTerminal();
	const ui = new TUI(terminal);
	const editor = new ProbeComponent("", 0, 0);
	ui.addChild(editor);
	ui.setFocus(editor);
	ui.start();
	return { ui, terminal, editor };
}

describe("SGR mouse debris swallow", () => {
	it("swallows decapitated wheel debris from a sequence split across an event-loop stall", () => {
		const { terminal, editor } = makeUi();
		// The ESC[ prefix was consumed separately; the tail arrives as its own
		// chunk and must never reach the editor as literal text.
		terminal.input("<65;34;28M");
		terminal.input("[<65;34;28M");
		expect(editor.received).toEqual([]);
	});

	it("swallows complete non-wheel mouse events when no overlay owns the mouse", () => {
		const { terminal, editor } = makeUi();
		terminal.input("\x1b[<2;10;5M"); // right-click press
		terminal.input("\x1b[<0;10;5m"); // left button release
		terminal.input("\x1b[<1;10;5M"); // middle-click press
		expect(editor.received).toEqual([]);
	});

	it("still passes ordinary keys and escape sequences to the focused editor", () => {
		const { terminal, editor } = makeUi();
		terminal.input("a");
		terminal.input("\x1b[3~"); // delete
		terminal.input("\x1b[D"); // arrow left
		expect(editor.received).toEqual(["a", "\x1b[3~", "\x1b[D"]);
	});

	it("routes complete mouse events to a focused overlay that owns them", () => {
		const { ui, terminal, editor } = makeUi();
		const overlay = new ProbeComponent("", 0, 0);
		ui.showOverlay(overlay);
		terminal.input("\x1b[<0;10;5M");
		expect(overlay.received).toEqual(["\x1b[<0;10;5M"]);
		expect(editor.received).toEqual([]);
	});
});
