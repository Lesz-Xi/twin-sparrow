import { beforeAll, describe, expect, it, vi } from "vitest";
import { BashExecutionComponent } from "../src/modes/interactive/components/bash-execution.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";
import type { TUI } from "@twin-sparrow/tui";

beforeAll(() => {
	initTheme("dark", true);
});

// `theme` is exported as a Proxy that forwards to a real instance stored on
// globalThis (so tsx/jiti module loaders share one theme) — vi.spyOn can't
// attach to the Proxy itself, only to the live instance it forwards to.
const THEME_KEY = Symbol.for("@twin-sparrow/coding-agent:theme");
function realTheme(): { fg: (...args: unknown[]) => string } {
	// biome-ignore lint/suspicious/noExplicitAny: test-only globalThis reach
	return (globalThis as any)[THEME_KEY];
}

function fakeUi(): TUI {
	return {
		requestRender: () => {},
		requestFullRedrawPreservingViewport: () => {},
	} as unknown as TUI;
}

function stripAnsi(s: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	return s.replace(/\x1b\[[0-9;]*m/g, "");
}

function renderedText(component: BashExecutionComponent, width = 120): string {
	return stripAnsi(component.render(width).join("\n"));
}

describe("BashExecutionComponent expanded-body incremental styling", () => {
	it("streaming growth: incremental restyle count matches only the appended lines, not the whole output", () => {
		const spy = vi.spyOn(realTheme(), "fg");
		const c = new BashExecutionComponent("build", fakeUi());
		c.setExpanded(true);
		spy.mockClear();

		// "\n"-prefixed continuation chunks (rather than trailing "\n") avoid the
		// trailing-empty-line artifact of the line-splice logic, so each append
		// below adds exactly one new logical line.
		c.appendOutput("line 1");
		const callsAfterFirst = spy.mock.calls.filter((args) => args[0] === "muted").length;
		expect(callsAfterFirst).toBe(1); // styled exactly the 1 new line

		spy.mockClear();
		c.appendOutput("\nline 2");
		c.appendOutput("\nline 3");
		const callsAfterSecond = spy.mock.calls.filter((args) => args[0] === "muted").length;
		// Only the 2 NEW lines get styled — not all 3 accumulated lines. This is
		// the fix: before it, every chunk re-styled the full accumulated output.
		expect(callsAfterSecond).toBe(2);

		spy.mockRestore();
	});

	it("invalidate() forces a full restyle rather than serving stale-themed cache", () => {
		// invalidate() is the codebase's "something external changed (theme,
		// settings) — rebuild" signal. theme.fg() bakes in the CURRENT theme's
		// color codes, so the incremental cache must NOT skip restyling here —
		// unlike a plain streamed chunk, which is genuinely append-only and
		// should stay incremental (covered by the test above).
		const spy = vi.spyOn(realTheme(), "fg");
		const c = new BashExecutionComponent("build", fakeUi());
		c.setExpanded(true);
		c.appendOutput("a\nb\nc\n");
		spy.mockClear();

		c.invalidate();
		const mutedCalls = spy.mock.calls.filter((args) => args[0] === "muted").length;
		expect(mutedCalls).toBeGreaterThan(0); // restyled, not silently reused
		expect(renderedText(c)).toContain("a");
		expect(renderedText(c)).toContain("c");

		spy.mockRestore();
	});

	it("correctness: incremental growth produces the same visible content as a fresh build", () => {
		const incremental = new BashExecutionComponent("t", fakeUi());
		incremental.setExpanded(true);
		incremental.appendOutput("alpha\n");
		incremental.appendOutput("beta\n");
		incremental.appendOutput("gamma\n");

		const fresh = new BashExecutionComponent("t", fakeUi());
		fresh.setExpanded(true);
		fresh.appendOutput("alpha\nbeta\ngamma\n");

		expect(renderedText(incremental)).toBe(renderedText(fresh));
		expect(renderedText(incremental)).toContain("alpha");
		expect(renderedText(incremental)).toContain("gamma");
	});

	it("toggling expanded off then back on reuses the cache without restyling", () => {
		const spy = vi.spyOn(realTheme(), "fg");
		const c = new BashExecutionComponent("build", fakeUi());
		c.setExpanded(true);
		c.appendOutput("x\ny\n");
		c.setExpanded(false);
		spy.mockClear();

		c.setExpanded(true);
		const mutedCalls = spy.mock.calls.filter((args) => args[0] === "muted").length;
		expect(mutedCalls).toBe(0);
		expect(renderedText(c)).toContain("x");
		expect(renderedText(c)).toContain("y");

		spy.mockRestore();
	});

	it("word-wrap cache survives repeat renders between streamed chunks (the dominant cost)", () => {
		// Styling cheaply (prior tests) isn't the whole fix — word-wrapping a
		// growing document from scratch on every chunk is the dominant cost
		// (measured ~46ms for a 2000-line block vs ~1ms once wrapped). This
		// reaches the incremental visual-line cache directly and asserts the
		// SAME array reference is returned across repeat calls between chunks —
		// exactly what happens when the wider TUI re-renders for unrelated
		// reasons (another component's tick, a scroll) while output streams in.
		const c = new BashExecutionComponent("build", fakeUi());
		c.setExpanded(true);
		c.appendOutput("line 0");
		const internal = c as unknown as {
			getExpandedVisualLines: (width: number) => string[];
		};
		const first = internal.getExpandedVisualLines(120);
		const second = internal.getExpandedVisualLines(120); // no new chunk
		expect(second).toBe(first); // same array reference: cache hit, not a rewrap

		c.appendOutput("\nline 1"); // a genuinely new chunk grows the cache
		const third = internal.getExpandedVisualLines(120);
		expect(third).toBe(first); // same underlying array — mutated, not rebuilt
		expect(stripAnsi(third.join("\n"))).toContain("line 1");
	});

	it("a width change forces a full rewrap (existing wraps are the wrong width otherwise)", () => {
		const c = new BashExecutionComponent("build", fakeUi());
		c.setExpanded(true);
		c.appendOutput("a fairly long line that will wrap differently at 40 vs 100 columns of width");
		const internal = c as unknown as {
			getExpandedVisualLines: (width: number) => string[];
		};
		const wide = internal.getExpandedVisualLines(100);
		const narrow = internal.getExpandedVisualLines(40);
		expect(narrow).not.toBe(wide);
		expect(narrow.length).toBeGreaterThan(wide.length); // wraps to more rows
	});
});
