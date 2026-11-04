import type { TUI } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { ThoughtRowComponent } from "../src/modes/interactive/components/thought-row.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

function fakeUi(): TUI {
	return {
		requestRender: () => {},
		requestFullRedrawPreservingViewport: () => {},
	} as unknown as TUI;
}

function makeTool(id: string, path: string): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"read",
		id,
		{ path },
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	tool.setArgsComplete();
	tool.updateResult({
		content: [{ type: "text", text: `# ${path}\nbody for ${id}\n` }],
		isError: false,
	});
	return tool;
}

describe("tool trace accordion (ctrl+o)", () => {
	it("expands only the latest tool and collapses siblings", () => {
		const card = new ToolTraceCardComponent();
		const soul = makeTool("call-soul", "SOUL.md");
		const continuity = makeTool("call-cont", "CONTINUITY.md");
		card.addTool(soul);
		card.addTool(continuity);

		// Expand older tool first (simulates mid-stream ctrl+o while it was latest)
		soul.setExpanded(true);
		expect(soul.isExpanded()).toBe(true);
		expect(continuity.isExpanded()).toBe(false);

		// Latest becomes CONTINUITY; ctrl+o expands it and must collapse SOUL
		const next = card.toggleLatestToolExpanded();
		expect(next).toBe(true);
		expect(continuity.isExpanded()).toBe(true);
		expect(soul.isExpanded()).toBe(false);
	});

	it("resolves the trace group's thought row via the structural hit-test", () => {
		// Regression: the group aperture header (traceThought) used to be reachable
		// only through the painted frame, so clicking it did nothing whenever the
		// structural fallback ran. It must now resolve like a leaf row.
		const card = new ToolTraceCardComponent();
		// A thought opens only on reasoning its heading doesn't already say.
		card.setTraceSummary(
			"Searching artifacts with grep\nThe session log holds three matches, and the newest names the footer.",
			{ mode: "aperture" },
		);
		card.addTool(makeTool("call-soul", "SOUL.md"));

		const width = 100;
		const thoughtRow = card.getToolsForHitTest()[0];
		expect(thoughtRow).toBeInstanceOf(ThoughtRowComponent);

		// Some local line must map to the thought row.
		const scan = card.render(width).length + 4;
		let headerHit: { tool: unknown; localRow: number } | undefined;
		for (let i = 0; i < scan; i += 1) {
			const hit = card.hitTestLocalLine(width, i);
			if (hit?.tool === thoughtRow) {
				headerHit = hit;
				break;
			}
		}
		expect(headerHit).toBeDefined();

		// And resolving it actually expands the group header (accordion toggle).
		expect(
			card.toggleToolExpanded(
				thoughtRow as Parameters<typeof card.toggleToolExpanded>[0],
			),
		).toBe(true);

		// Leaf tools remain reachable too (no regression to the existing path).
		const leaf = card.getToolsForHitTest()[1];
		let leafHit = false;
		for (let i = 0; i < scan; i += 1) {
			if (card.hitTestLocalLine(width, i)?.tool === leaf) {
				leafHit = true;
				break;
			}
		}
		expect(leafHit).toBe(true);
	});

	it("collapse latest leaves siblings collapsed", () => {
		const card = new ToolTraceCardComponent();
		const a = makeTool("a", "a.md");
		const b = makeTool("b", "b.md");
		card.addTool(a);
		card.addTool(b);

		expect(card.toggleLatestToolExpanded()).toBe(true);
		expect(b.isExpanded()).toBe(true);

		expect(card.toggleLatestToolExpanded()).toBe(false);
		expect(b.isExpanded()).toBe(false);
		expect(a.isExpanded()).toBe(false);
	});
});
