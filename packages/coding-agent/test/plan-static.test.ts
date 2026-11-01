import {
	isActivityImageLine,
	resetCapabilitiesCache,
	setCellDimensions,
	type TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanApertureComponent } from "../src/modes/interactive/components/plan-aperture.js";
import type { PlanReviewPhase } from "../src/modes/interactive/plan-review-lifecycle.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const PLAN =
	"# Plan\n\n## Approach\nA readable live draft without decorative motion.";
let card: PlanApertureComponent | undefined;
afterEach(() => {
	card?.dispose();
	card = undefined;
	vi.useRealTimers();
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
});

describe("Plan is a static document, not a preparation animation", () => {
	it("scrolls the live read-only document without a draft toggle and Escape closes it", () => {
		initTheme("tungsten", true);
		const onAction = vi.fn();
		const body = `# Plan\n\n## Approach\n${Array.from({ length: 50 }, (_, i) => `Line ${i + 1}`).join("\n")}`;
		card = new PlanApertureComponent({
			ui: { terminal: { rows: 18 }, requestRender: () => {} } as unknown as TUI,
			body: "",
			getReviewPhase: () => "planning",
			onAction,
		});
		card.setFrameRows(18);
		card.updateStreamingBody(body);
		const tail = card.render(120);
		expect(stripAnsi(tail.join("\n"))).toContain("Line 50");
		card.scrollBy(-4);
		expect(card.render(120)).not.toEqual(tail);
		card.handleInput("\x1b[H");
		const top = card.render(120);
		expect(stripAnsi(top.join("\n"))).toContain("Line 1");
		card.updateStreamingBody(`${body}\nLine 51`);
		expect(card.render(120)).toEqual(top);
		card.handleInput("\x1b[F");
		expect(stripAnsi(card.render(120).join("\n"))).toContain("Line 51");
		card.handleInput("\x1b");
		expect(onAction).toHaveBeenLastCalledWith("close");
	});
	it.each(["none", "iterm2"])(
		"has no images, timers or time-driven repaint on %s hosts",
		(images) => {
			vi.useFakeTimers();
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
			vi.stubEnv("AURELIAN_TERMINAL_IMAGES", images);
			resetCapabilitiesCache();
			setCellDimensions({ widthPx: 9, heightPx: 18 });
			initTheme("tungsten", true);
			let phase: PlanReviewPhase = "planning";
			const requestRender = vi.fn();
			card = new PlanApertureComponent({
				ui: { terminal: { rows: 40 }, requestRender } as unknown as TUI,
				body: "",
				getReviewPhase: () => phase,
				onAction: () => {},
			});
			card.setFrameRows(40);
			card.updateStreamingBody(PLAN);
			for (const width of [24, 36, 60, 80, 120, 190]) {
				const frame = card.render(width);
				const text = stripAnsi(frame.join("\n"));
				expect(frame.some(isActivityImageLine)).toBe(false);
				for (const line of frame)
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
				expect(text).toContain("Planning");
				for (const obsolete of [
					"Indexing",
					"Tilling",
					"Weaving",
					"pause motion",
					"view draft",
					"back to preparation",
				])
					expect(text).not.toContain(obsolete);
			}
			const before = card.render(120);
			expect(stripAnsi(before.join("\n"))).toContain("A readable live draft");
			expect(vi.getTimerCount()).toBe(0);
			requestRender.mockClear();
			vi.advanceTimersByTime(120_000);
			expect(card.render(120)).toEqual(before);
			expect(requestRender).not.toHaveBeenCalled();
			card.handleInput("m");
			card.handleInput("d");
			expect(card.render(120)).toEqual(before);
			phase = "settling";
			card.setBody(PLAN);
			expect(stripAnsi(card.render(120).join("\n"))).not.toContain("a approve");
			phase = "ready";
			card.refreshReviewPhase();
			const ready = card.render(120);
			expect(stripAnsi(ready.join("\n"))).toContain("a approve");
			expect(ready.some(isActivityImageLine)).toBe(false);
			vi.advanceTimersByTime(5000);
			expect(card.render(120)).toEqual(ready);
			expect(vi.getTimerCount()).toBe(0);
		},
	);
});
