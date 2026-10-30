import {
	Box,
	Container,
	Editor,
	type EditorTheme,
	SGR_MOUSE_HOLD_CAP_MS,
	Spacer,
	StdinBuffer,
	type Terminal,
	Text,
	TUI,
} from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { resolveToolRowClick } from "../src/modes/interactive/components/tool-row-hit-test.js";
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
	reassertMouseReporting(): void {
		this.write("\x1b[?1000h\x1b[?1006h");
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

function flush(): Promise<void> {
	return new Promise((resolve) => setImmediate(resolve));
}

afterEach(() => {
	TUI.mouseReassertAfterMs = 50;
	vi.useRealTimers();
});

describe("incomplete SGR mouse hold", () => {
	it("does not flush a partial SGR click after the 10ms sequence timeout", async () => {
		vi.useFakeTimers();
		const buf = new StdinBuffer({ timeout: 10 });
		const received: string[] = [];
		buf.on("data", (sequence) => received.push(sequence));
		buf.process("\x1b[<0;12;8");
		await vi.advanceTimersByTimeAsync(20);
		expect(received).toEqual([]);
		buf.process("M");
		expect(received).toEqual(["\x1b[<0;12;8M"]);
	});

	it("holds a split ESC[ prefix so the click can reassemble", async () => {
		vi.useFakeTimers();
		const buf = new StdinBuffer({ timeout: 10 });
		const received: string[] = [];
		buf.on("data", (sequence) => received.push(sequence));
		buf.process("\x1b[");
		await vi.advanceTimersByTimeAsync(20);
		expect(received).toEqual([]);
		buf.process("<0;12;8M");
		expect(received).toEqual(["\x1b[<0;12;8M"]);
	});

	it("drops incomplete SGR after the hold cap instead of emitting it as text", async () => {
		vi.useFakeTimers();
		const buf = new StdinBuffer({ timeout: 10 });
		const received: string[] = [];
		buf.on("data", (sequence) => received.push(sequence));
		buf.process("\x1b[<0;12;8");
		await vi.advanceTimersByTimeAsync(SGR_MOUSE_HOLD_CAP_MS + 20);
		expect(received).toEqual([]);
		expect(buf.getBuffer()).toBe("");
	});

	it("still flushes a lone ESC after the short timeout", async () => {
		vi.useFakeTimers();
		const buf = new StdinBuffer({ timeout: 10 });
		const received: string[] = [];
		buf.on("data", (sequence) => received.push(sequence));
		buf.process("\x1b");
		await vi.advanceTimersByTimeAsync(15);
		expect(received).toEqual(["\x1b"]);
	});
});

describe("mouse reporting re-assert", () => {
	it("re-sends SGR mouse enable after a paint when the threshold is 0", async () => {
		const terminal = new FakeTerminal();
		const ui = new TUI(terminal);
		ui.addChild(new Text("hello", 0, 0));
		ui.start();
		terminal.writes = [];
		TUI.mouseReassertAfterMs = 0;
		ui.requestRender();
		await flush();
		expect(terminal.writes.join("")).toContain("\x1b[?1000h\x1b[?1006h");
		ui.stop();
	});
});

describe("subtree render cache", () => {
	it("returns the same line array for an unchanged Container tree", () => {
		const root = new Container();
		root.addChild(new Text("alpha", 0, 0));
		root.addChild(new Spacer(1));
		root.addChild(new Text("beta", 0, 0));
		const first = root.render(40);
		const second = root.render(40);
		expect(second).toBe(first);
	});

	it("misses the Container cache after a child mutates", () => {
		const root = new Container();
		const text = new Text("alpha", 0, 0);
		root.addChild(text);
		const first = root.render(40);
		text.setText("omega");
		const second = root.render(40);
		expect(second).not.toBe(first);
		expect(second.some((line) => line.includes("omega"))).toBe(true);
	});

	it("returns the same line array for an unchanged Box", () => {
		const box = new Box(1, 0);
		box.addChild(new Text("card", 0, 0));
		const first = box.render(40);
		const second = box.render(40);
		expect(second).toBe(first);
	});
});

describe("painted-frame click after a large ledger", () => {
	it("resolves the 2nd and last ❯ headers among 80 tool rows", () => {
		const root = new Container();
		const tools: ToolExecutionComponent[] = [];
		const painted: string[] = [];
		const fakeUi = { requestRender: () => {} } as unknown as TUI;
		for (let i = 0; i < 80; i++) {
			const tool = new ToolExecutionComponent(
				"read",
				`id-${i}`,
				{ path: `packages/tui/src/row-${i}.ts` },
				{},
				undefined,
				fakeUi,
				"/tmp",
			);
			tool.setArgsComplete();
			tool.updateResult({
				content: [{ type: "text", text: `ok ${i}` }],
				isError: false,
			});
			root.addChild(tool);
			tools.push(tool);
			const item = tool.getOperationDockItem();
			painted.push(`❯  ${item?.summary}  ${item?.toolName}`);
		}

		const second = resolveToolRowClick({
			root,
			contentWidth: 80,
			contentLine: 1,
			paintedLines: painted,
		});
		expect(second?.tool).toBe(tools[1]);

		const last = resolveToolRowClick({
			root,
			contentWidth: 80,
			contentLine: 79,
			paintedLines: painted,
		});
		expect(last?.tool).toBe(tools[79]);
	});

	it("still resolves a live tool header after the container is rebuilt", () => {
		const fakeUi = { requestRender: () => {} } as unknown as TUI;
		const makeTool = (id: string, filePath: string) => {
			const tool = new ToolExecutionComponent(
				"read",
				id,
				{ path: filePath },
				{},
				undefined,
				fakeUi,
				"/tmp",
			);
			tool.setArgsComplete();
			tool.updateResult({
				content: [{ type: "text", text: "ok" }],
				isError: false,
			});
			return tool;
		};

		const root = new Container();
		root.addChild(makeTool("pre", "packages/old.ts"));
		root.clear();
		const live = makeTool("post", "packages/coding-agent/src/journal.ts");
		root.addChild(live);
		const item = live.getOperationDockItem();
		const painted = [`❯  ${item?.summary}  ${item?.toolName}`];
		const hit = resolveToolRowClick({
			root,
			contentWidth: 80,
			contentLine: 0,
			paintedLines: painted,
		});
		expect(hit?.tool).toBe(live);
	});
});

describe("paste must not submit", () => {
	const theme: EditorTheme = {
		borderColor: (str) => str,
		selectList: {
			selectedPrefix: (str) => str,
			selectedText: (str) => str,
			description: (str) => str,
			scrollInfo: (str) => str,
			noMatch: (str) => str,
		},
	};

	it("emits an unbracketed clipboard chunk with trailing CR as paste, not Enter", () => {
		const buf = new StdinBuffer({ timeout: 10 });
		const data: string[] = [];
		const pastes: string[] = [];
		buf.on("data", (sequence) => data.push(sequence));
		buf.on("paste", (content) => pastes.push(content));
		buf.process("A short description.\r");
		expect(pastes).toEqual(["A short description.\r"]);
		expect(data).toEqual([]);
	});

	it("leaves pasted text in the composer instead of submitting", () => {
		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;
		const editor = new Editor(tui, theme);
		let submitted: string | undefined;
		editor.onSubmit = (text) => {
			submitted = text;
		};
		editor.handleInput("\x1b[200~A short description.\r\n\x1b[201~\r");
		expect(submitted).toBeUndefined();
		expect(editor.getText()).toBe("A short description.");
	});

	it("still submits a lone Enter", () => {
		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;
		const editor = new Editor(tui, theme);
		let submitted: string | undefined;
		editor.onSubmit = (text) => {
			submitted = text;
		};
		editor.handleInput("typed by hand");
		editor.handleInput("\r");
		expect(submitted).toBe("typed by hand");
	});
});
