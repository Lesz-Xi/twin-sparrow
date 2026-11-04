import { type TUI, visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
	countOperationStatuses,
	OperationRailComponent,
} from "../src/modes/interactive/components/operation-rail.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	type OperationDockStatus,
	ToolExecutionComponent,
} from "../src/modes/interactive/components/tool-execution.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("dark", true));
function fakeUi(rows = 30): TUI {
	return {
		terminal: { rows },
		requestRender: vi.fn(),
		scrollViewport: vi.fn(),
		scrollViewportToBottom: vi.fn(),
	} as unknown as TUI;
}
function operation(
	id: string,
	status: OperationDockStatus = "done",
	name = "bash",
	target = `test ${id}`,
): ToolExecutionComponent {
	const args = name === "bash" ? { command: target } : { path: target };
	const tool = new ToolExecutionComponent(
		name,
		id,
		args,
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	if (status === "running") tool.markExecutionStarted();
	if (status === "done" || status === "error")
		tool.updateResult({
			content: [{ type: "text", text: "captured output" }],
			isError: status === "error",
		});
	return tool;
}
function group(...tools: ToolExecutionComponent[]): ToolTraceCardComponent {
	const card = new ToolTraceCardComponent();
	for (const tool of tools) card.addTool(tool);
	return card;
}
function text(rail: OperationRailComponent, width = 110): string {
	return rail.render(width).map(stripAnsiForHitTest).join("\n");
}

describe("operations index", () => {
	it("counts failures separately rather than folding them into completed", () => {
		const card = group(
			...Array.from({ length: 5 }, (_, i) => operation(`done-${i}`)),
			operation("failed", "error"),
		);
		expect(
			countOperationStatuses(card.getOperationDockSnapshot().items),
		).toEqual({ queued: 0, running: 0, done: 5, error: 1 });
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		const out = text(rail);
		expect(out).toContain("1 failed · 6");
		expect(out).not.toMatch(
			/completed|running ·|queued ·|Target:|Showing|\[x\]|\[ \]/,
		);
		expect(out).not.toContain("6 done");
		expect(out).not.toContain("✓");
		expect(out).not.toContain("execute 6");
	});

	it("shows only the current operation in the automatic live line", () => {
		const rail = new OperationRailComponent({
			traceCard: group(
				operation("a", "running", "bash", "curl example.com"),
				operation("b", "running"),
				operation("c", "queued"),
			),
			ui: fakeUi(),
		});
		expect(rail.render(130)).toHaveLength(1);
		expect(text(rail, 130)).toContain("Bash  command");
		expect(text(rail, 130)).toContain("now");
		expect(text(rail, 130)).not.toMatch(/curl|example.com|2 running|1 queued/);
	});

	it("shows completion at rest only when explicitly opened", () => {
		const rail = new OperationRailComponent({
			traceCard: group(operation("done")),
			ui: fakeUi(),
		});
		expect(rail.render(100)).toEqual([]);
		expect(rail.toggleExpanded()).toBe(true);
		expect(text(rail)).toMatch(/Operations\s+1/);
		expect(text(rail)).not.toContain("Showing");
		expect(rail.toggleExpanded()).toBe(false);
	});

	it("shows filename-first rows and purpose labels without paths or raw commands", () => {
		const card = group(
			operation("file", "done", "read", "packages/tui/src/terminal.ts"),
			operation(
				"check",
				"done",
				"bash",
				"npx vitest --run test/terminal-mouse-pointer.test.ts",
			),
		);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		const out = text(rail, 160);
		expect(out).toMatch(/Read\s+terminal\.ts/);
		expect(out).not.toContain("packages/tui/src/");
		expect(out).toContain("terminal-mouse-pointer.test.ts");
		expect(out).not.toContain("npx vitest --run");
		expect(out.split("\n").at(-1)).toBe("  ↑↓ select · Enter result · Esc");
	});

	it("never switches into a filename-triggered proof/contract presentation", () => {
		const card = group(
			operation(
				"design",
				"done",
				"read",
				"04-twin-sparrow-tui-handoff-prompt.md",
			),
			operation("check", "done", "bash", "test -f standalone.html"),
		);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		const out = text(rail);
		expect(out).toContain("Operations");
		expect(out).not.toMatch(
			/latest group|pinned group|test -f standalone.html/,
		);
		expect(out).not.toContain("operations contract");
		expect(out).not.toContain("proof");
		expect(out).not.toContain("verified");
	});

	it("keeps selection by ID while new rows arrive and status changes", () => {
		const selected = operation("selected", "running");
		const card = group(operation("before"), selected);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		rail.focused = true;
		expect(rail.getSelectedId()).toBe("selected");
		card.addTool(operation("after"));
		selected.updateResult({
			content: [{ type: "text", text: "failed" }],
			isError: true,
		});
		card.addTool(operation("successful-retry"));
		expect(text(rail)).toContain("1 failed");
		expect(rail.getSelectedId()).toBe("selected");
		expect(text(rail)).toContain("failed");
	});

	it("pins a viewed group until Latest is explicitly chosen", () => {
		const card = group(operation("old"));
		const latest = group(operation("new", "running"));
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		rail.focused = true;
		expect(rail.getSelectedId()).toBe("old");
		rail.setTraceCard(latest);
		expect(text(rail)).toContain("Operations · earlier");
		expect(text(rail)).toContain("L latest");
		expect(rail.getSelectedId()).toBe("old");
		rail.handleInput("l");
		expect(rail.getSelectedId()).toBe("new");
		expect(text(rail)).not.toContain("earlier");
	});

	it("rebinds a reconstructed group without losing an existing selected ID", () => {
		const rail = new OperationRailComponent({
			traceCard: group(operation("a"), operation("b")),
			ui: fakeUi(),
		});
		rail.setExpanded(true);
		rail.select("a");
		rail.replaceTraceCard(
			group(operation("a"), operation("b"), operation("c")),
		);
		expect(rail.getSelectedId()).toBe("a");
		rail.replaceTraceCard(group(operation("new")));
		expect(rail.getSelectedId()).toBe("new");
	});

	it("navigates every item through a bounded window and can jump to old failures", () => {
		const card = group(
			...Array.from({ length: 30 }, (_, i) =>
				operation(`op-${i}`, i === 1 ? "error" : "done"),
			),
		);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		rail.focused = true;
		expect(text(rail)).toContain("25–30/30");
		rail.handleInput("f");
		expect(rail.getSelectedId()).toBe("op-1");
		expect(text(rail)).toContain("2–7/30");
		rail.handleInput("\x1b[B");
		expect(rail.getSelectedId()).toBe("op-2");
		rail.handleInput("\x1b[F");
		expect(rail.getSelectedId()).toBe("op-29");
		rail.handleInput("\x1b[H");
		expect(rail.getSelectedId()).toBe("op-0");
	});

	it("routes Enter by ID, scrolls the result, and never submits a draft", () => {
		const ui = fakeUi();
		const onOpen = vi.fn(() => true);
		const onReturn = vi.fn();
		const card = group(operation("id"));
		const rail = new OperationRailComponent({
			traceCard: card,
			ui,
			onOpen,
			onReturnToComposer: onReturn,
		});
		rail.setExpanded(true);
		rail.focused = true;
		rail.handleInput("\r");
		expect(onOpen).toHaveBeenCalledWith("id", card);
		expect(rail.isInspectingResult()).toBe(true);
		rail.handleInput("\x1b[B");
		expect(ui.scrollViewport).toHaveBeenCalledWith(1);
		rail.handleInput("\r");
		expect(onOpen).toHaveBeenCalledTimes(1);
		expect(onReturn).not.toHaveBeenCalled();
		rail.handleInput("\x1b");
		expect(onReturn).toHaveBeenCalledWith();
	});

	it("forwards normal text and bracketed paste once, only while focused", () => {
		const onReturn = vi.fn();
		const rail = new OperationRailComponent({
			traceCard: group(operation("id")),
			ui: fakeUi(),
			onReturnToComposer: onReturn,
		});
		rail.setExpanded(true);
		rail.handleInput("x");
		expect(onReturn).not.toHaveBeenCalled();
		rail.focused = true;
		const paste = "\x1b[200~draft\nunchanged\x1b[201~";
		rail.handleInput(paste);
		expect(onReturn).toHaveBeenCalledExactlyOnceWith(paste);
	});

	it("respects the configured toggle and returns from result view to the index", () => {
		const onClose = vi.fn();
		const ui = fakeUi();
		const rail = new OperationRailComponent({
			traceCard: group(operation("id")),
			ui,
			onOpen: () => true,
			onClose,
			isToggleKey: (data) => data === "custom-toggle",
		});
		rail.setExpanded(true);
		rail.focused = true;
		rail.handleInput("\r");
		rail.handleInput("custom-toggle");
		expect(rail.isInspectingResult()).toBe(false);
		expect(onClose).not.toHaveBeenCalled();
		expect(ui.scrollViewportToBottom).toHaveBeenCalled();
		rail.handleInput("custom-toggle");
		expect(onClose).toHaveBeenCalledOnce();
	});

	it("maps painted panel rows to stable IDs despite identical labels", () => {
		const rail = new OperationRailComponent({
			traceCard: group(
				operation("a", "done", "read", "x/file.ts"),
				operation("b", "done", "read", "x/file.ts"),
			),
			ui: fakeUi(),
		});
		rail.setExpanded(true);
		const lines = rail.render(90);
		const frame = ["earlier content", ...lines, "composer"];
		const matches = frame.flatMap((_, index) => {
			const hit = rail.resolveClick(frame, index);
			return hit?.id ? [hit.id] : [];
		});
		expect(matches).toEqual(["a", "b"]);
		expect(rail.resolveClick(frame, 0)).toBeUndefined();
		expect(rail.resolveClick(frame, frame.length - 1)).toBeUndefined();
	});

	it("reports missing results instead of opening a different operation", () => {
		const rail = new OperationRailComponent({
			traceCard: group(operation("gone")),
			ui: fakeUi(),
			onOpen: () => false,
		});
		rail.setExpanded(true);
		expect(rail.openSelected()).toBe(false);
		expect(text(rail)).toContain("Result no longer available");
	});

	it("keeps an opaque command behind Enter and opens its original captured identity", () => {
		const command = "printf 'OPAQUE_COMMAND_PAYLOAD'; echo original";
		const card = group(operation("opaque", "done", "bash", command));
		const onOpen = vi.fn((_id: string, capture: ToolTraceCardComponent) => {
			expect(capture.getOperationDockSnapshot().items[0]?.target).toBe(command);
			return true;
		});
		const rail = new OperationRailComponent({
			traceCard: card,
			ui: fakeUi(),
			onOpen,
		});
		rail.setExpanded(true);
		rail.focused = true;
		expect(text(rail)).toContain("Bash  command");
		expect(text(rail)).not.toMatch(
			/OPAQUE_COMMAND_PAYLOAD|printf|echo original/,
		);
		rail.handleInput("\r");
		expect(onOpen).toHaveBeenCalledExactlyOnceWith("opaque", card);
	});

	it("keeps failures visible in both states at 24 columns without a second key line", () => {
		const rail = new OperationRailComponent({
			traceCard: group(
				operation("failed", "error"),
				operation("live", "running"),
			),
			ui: fakeUi(),
		});
		for (const expanded of [false, true]) {
			rail.setExpanded(expanded);
			const lines = rail.render(24).map(stripAnsiForHitTest);
			expect(lines.join("\n")).toContain("failed");
			if (expanded) {
				expect(lines.filter((line) => line.includes("↑↓"))).toHaveLength(1);
				expect(lines.at(-1)).toContain("Esc");
			}
		}
	});

	for (const width of [24, 40, 60, 80, 104, 188]) {
		it(`fits width ${width} with long Unicode paths and a bounded list`, () => {
			const card = group(
				...Array.from({ length: 100 }, (_, i) =>
					operation(
						`id-${i}`,
						"done",
						"read",
						`目录/👩‍💻/${"long-path/".repeat(10)}file-${i}.ts`,
					),
				),
			);
			const rail = new OperationRailComponent({
				traceCard: card,
				ui: fakeUi(24),
			});
			for (const expanded of [false, true]) {
				rail.setExpanded(expanded);
				const lines = rail.render(width);
				for (const line of lines)
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
				expect(lines.length).toBeLessThan(18);
			}
		});
	}
});
