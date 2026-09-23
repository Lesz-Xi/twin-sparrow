import { Container, type TUI, visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { findToolFromPaintedFrame } from "../src/modes/interactive/components/tool-row-hit-test.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("dark", true));
const fakeUi = (): TUI =>
	({
		requestRender: vi.fn(),
		requestFullRedrawPreservingViewport: vi.fn(),
	}) as unknown as TUI;
function tool(
	name: string,
	args: Readonly<Record<string, unknown>>,
	output: string,
	options: {
		id?: string;
		error?: boolean;
		details?: Readonly<Record<string, unknown>>;
	} = {},
): ToolExecutionComponent {
	const row = new ToolExecutionComponent(
		name,
		options.id ?? "test",
		args,
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	row.setArgsComplete();
	row.updateResult({
		content: [{ type: "text", text: output }],
		isError: options.error ?? false,
		details: options.details,
	});
	return row;
}
function plain(row: ToolExecutionComponent, width = 90): string[] {
	return row.render(width).map(stripAnsiForHitTest);
}
const CONTROL_ICONS: Record<string, string> = {
	"Show more": "+",
	"Full captured output (paged)": "≡",
	"Next page": ">",
	"Previous page": "<",
	"Back to excerpt": "←",
	Close: "-",
};
function activate(
	row: ToolExecutionComponent,
	label: string,
	width = 90,
): void {
	const lines = row.render(width);
	const index = lines.findIndex(
		(line) =>
			stripAnsiForHitTest(line).trim() ===
			`[${CONTROL_ICONS[label]}] ${label}`,
	);
	expect(index, label).toBeGreaterThan(0);
	expect(row.handleBodyAction(index, lines[index])).toBe(true);
}

describe("readable tool results", () => {
	it("uses action-first basename headers, a lighter disclosure and breathing room", () => {
		const row = tool(
			"read",
			{ path: "hoegs_runtime/stateful/model.py" },
			"    preserved_indent = True\nnext_line",
		);
		expect(plain(row)[0].trim()).toBe("▸ Read model.py");
		expect(plain(row).at(-1)).toBe("");
		row.setExpanded(true);
		const text = plain(row).join("\n");
		expect(text).toContain("▾ Read model.py");
		expect(text).toContain("hoegs_runtime/stateful/model.py");
		expect(text).toContain("│      preserved_indent");
		expect(row.render(90).join("\n")).not.toContain("\x1b[48;");
		expect(text).not.toContain("❯");
	});

	it("preserves multiline Bash commands, failed status and available exit code", () => {
		const command = "python3 - <<'PY'\n    print('hello')\nPY";
		const row = tool(
			"bash",
			{ command },
			"hello\n\nCommand exited with code 2",
			{ error: true },
		);
		row.setExpanded(true);
		const text = plain(row).join("\n");
		expect(text).toContain("Bash");
		expect(text).toContain("Failed");
		expect(text).toContain("$ python3 - <<'PY'");
		expect(text).toContain("│      print('hello')");
		expect(text).toContain("Output · Exit code 2");
		expect(text).toContain("Command exited with code 2");
	});

	it("shows more and pages through all captured text without losing the open state", () => {
		const output = Array.from(
			{ length: 250 },
			(_, i) => `source-line-${i}`,
		).join("\n");
		const row = tool("read", { path: "source.py" }, output);
		row.setExpanded(true);
		expect(plain(row).join("\n")).not.toContain("source-line-40");
		activate(row, "Show more");
		expect(plain(row).join("\n")).toContain("source-line-40");
		activate(row, "Full captured output (paged)");
		let text = plain(row).join("\n");
		while (text.includes("[>] Next page")) {
			activate(row, "Next page");
			text = plain(row).join("\n");
		}
		expect(text).toContain("source-line-249");
		activate(row, "Previous page");
		expect(plain(row).join("\n")).not.toContain("source-line-249");
		activate(row, "Back to excerpt");
		expect(plain(row).join("\n")).toContain("source-line-0");
		expect(row.isExpanded()).toBe(true);
	});

	it("routes a real card-body control without collapsing the card or stealing another row", () => {
		const card = new ToolTraceCardComponent();
		const root = new Container();
		root.addChild(card);
		const row = tool(
			"read",
			{ path: "src/a.py" },
			Array.from({ length: 100 }, (_, i) => `entry-${i}`).join("\n"),
		);
		card.addTool(row);
		row.setExpanded(true);
		const width = 80;
		const frame = root.render(width);
		const index = frame.findIndex(
			(line) => stripAnsiForHitTest(line).trim() === "[+] Show more",
		);
		const hit = findToolFromPaintedFrame(root, frame, index);
		expect(hit?.tool).toBe(row);
		const ui = fakeUi();
		const receiver = { ui, chatContainer: root };
		const apply = (
			InteractiveMode.prototype as unknown as {
				applyToolRowExpandHit(hit: unknown): void;
			}
		).applyToolRowExpandHit;
		apply.call(receiver, hit);
		expect(row.isExpanded()).toBe(true);
		expect(plain(row).join("\n")).toContain("entry-40");
		expect(ui.requestRender).toHaveBeenCalledWith({
			repaint: true,
			preserveViewport: true,
		});
		// A click on ordinary body content is inert, not an accidental collapse.
		apply.call(receiver, {
			tool: row,
			localRow: 3,
			paintedLine: "   │  entry-0",
		});
		expect(row.isExpanded()).toBe(true);
	});

	it("renders Markdown reads, with raw captured text still accessible", () => {
		const row = tool(
			"read",
			{ path: "README.md" },
			"# Title\n\n**Meaning** and [source](https://example.com).\n\n| A | B |\n| --- | --- |\n| 1 | 2 |",
		);
		row.setExpanded(true);
		const text = plain(row).join("\n");
		expect(text).toContain("Meaning");
		expect(text).not.toContain("**Meaning**");
		expect(text).not.toContain("| --- | --- |");
		activate(row, "Full captured output (paged)");
		expect(plain(row).join("\n")).toContain("**Meaning**");
	});

	it("shows confirmed edit context and labels write content separately from its receipt", () => {
		const edit = tool("edit", { path: "a.ts" }, "Replaced one block.", {
			details: { diff: "  before\n-old\n+new\n  after" },
		});
		edit.setExpanded(true);
		expect(plain(edit).join("\n")).toContain("Applied diff");
		expect(plain(edit).join("\n")).toContain("before");
		expect(plain(edit).join("\n")).toContain("after");
		const write = tool(
			"write",
			{ path: "a.ts", content: "export const value = 1;" },
			"Wrote 23 bytes.",
		);
		write.setExpanded(true);
		const text = plain(write).join("\n");
		expect(text).toContain("Tool response");
		expect(text).toContain("Wrote 23 bytes");
		expect(text).toContain("Submitted content");
	});

	it("does not imply failed edits were applied", () => {
		const edit = tool(
			"edit",
			{ path: "a.ts", oldText: "old", newText: "new" },
			"No match",
			{ error: true },
		);
		edit.setExpanded(true);
		expect(plain(edit).join("\n")).toContain("No match");
		expect(plain(edit).join("\n")).not.toContain("Applied diff");
	});

	it("distinguishes tool truncation from UI hiding", () => {
		const row = tool("bash", { command: "long-job" }, "last captured lines", {
			details: {
				truncation: { truncated: true },
				fullOutputPath: "/tmp/complete.log",
			},
		});
		row.setExpanded(true);
		const text = plain(row).join("\n");
		expect(text).toContain("Tool returned a partial capture");
		expect(text).toContain("/tmp/complete.log");
	});

	it("bounds work on giant single lines and preserves access to their tail", () => {
		const row = tool(
			"read",
			{ path: "long.txt" },
			`${"x".repeat(100_000)}END-OF-CAPTURE`,
		);
		row.setExpanded(true);
		expect(row.render(48).length).toBeLessThan(250);
		activate(row, "Full captured output (paged)");
		let text = plain(row).join("\n");
		while (text.includes("[>] Next page")) {
			activate(row, "Next page");
			text = plain(row).join("\n");
		}
		expect(text).toContain("END-OF-CAPTURE");
	});

	it("keeps cached frames stable and controls safe from output impersonation", () => {
		const row = tool("read", { path: "a.py" }, "[+] Show more\n\x1b[2Jpayload");
		row.setExpanded(true);
		const lines = row.render(60);
		expect(row.render(60)).toBe(lines);
		const forged = lines.findIndex((line) =>
			stripAnsiForHitTest(line).includes("│  [+] Show more"),
		);
		expect(row.handleBodyAction(forged, lines[forged])).toBe(false);
		expect(lines.join("\n")).not.toContain("\x1b[2J");
	});

	it("closes the preview from the footer control", () => {
		const row = tool("read", { path: "a.py" }, "body line");
		row.setExpanded(true);
		expect(plain(row).join("\n")).toContain("▾ Read a.py");
		activate(row, "Close");
		expect(row.isExpanded()).toBe(false);
		expect(plain(row)[0].trim()).toBe("▸ Read a.py");
	});

	it.each([32, 60, 120])(
		"keeps painted identity for duplicate filenames and deep controls at %s columns",
		(width) => {
			const root = new Container();
			const first = tool("read", { path: "first/model.py" }, "first", {
				id: "first",
			});
			const second = tool(
				"read",
				{ path: "second/model.py" },
				Array.from({ length: 90 }, (_, i) => `line ${i}`).join("\n"),
				{ id: "second" },
			);
			root.addChild(first);
			root.addChild(second);
			second.setExpanded(true);
			const frame = root.render(width);
			const header = frame.findIndex((line) =>
				stripAnsiForHitTest(line).includes("▾ Read model.py"),
			);
			expect(findToolFromPaintedFrame(root, frame, header)?.tool).toBe(second);
			const more = frame.findIndex(
				(line) => stripAnsiForHitTest(line).trim() === "[+] Show more",
			);
			const hit = findToolFromPaintedFrame(root, frame, more);
			expect(hit?.tool).toBe(second);
			expect(hit?.localRow).toBeGreaterThan(12);
			expect(
				second.handleBodyAction(hit?.localRow ?? -1, hit?.paintedLine ?? ""),
			).toBe(true);
			for (const line of root.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		},
	);
});
