import {
	resetCapabilitiesCache,
	setCellDimensions,
	visibleWidth,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatSessionDate } from "../src/modes/interactive/components/session-selector.js";
import {
	greetingForHour,
	quoteForDay,
	THRESHOLD_QUOTES,
} from "../src/modes/interactive/components/threshold-content.js";
import {
	drawsSextantsNatively,
	foregroundToBackground,
	renderThresholdSparrow,
	SPARROW_BIRD_ROW,
	SPARROW_HEIGHT,
	SPARROW_WIDTH,
} from "../src/modes/interactive/components/threshold-sparrow.js";
import {
	StartupBannerComponent,
	type StartupBannerOptions,
} from "../src/modes/interactive/interactive-mode.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

const ESC = String.fromCharCode(27);
const EVENING = new Date(2026, 9, 30, 20, 15);
/** The sextant block (U+1FB00–U+1FB3B), spelled as escapes. */
const SEXTANT_RANGE = "\\u{1fb00}-\\u{1fb3b}";
/** The mark's glyphs: a space, the block elements, and sextants for the blossom. */
const MARK_GLYPHS = new RegExp(`^[ ▀▄█▌▐${SEXTANT_RANGE}]+$`, "u");
const MARK_INK = new RegExp(`[▀▄█▌▐${SEXTANT_RANGE}]`, "u");

/**
 * Terminal columns, counted in code points: the blossom's sextants are astral,
 * two UTF-16 units each, so String#slice and #indexOf would miscount them.
 */
function columns(row: string, start: number, end?: number): string {
	return [...row].slice(start, end).join("");
}

function columnOf(row: string | undefined, text: string): number {
	const at = row?.indexOf(text) ?? -1;
	return at < 0 ? -1 : [...(row ?? "").slice(0, at)].length;
}

function banner(overrides: Partial<StartupBannerOptions> = {}) {
	return new StartupBannerComponent({
		cwd: "/tmp/Twin-Sparrow",
		version: "4.12",
		now: () => EVENING,
		...overrides,
	});
}

/** A terminal that takes no images and draws no sextants, whatever runs the tests. */
const NEUTRAL_TERMINAL = {
	AURELIAN_EMBEDDED_TERMINAL: "",
	AURELIAN_TERMINAL_IMAGES: "",
	TERM_PROGRAM: "",
	ITERM_SESSION_ID: "",
	KITTY_WINDOW_ID: "",
	GHOSTTY_RESOURCES_DIR: "",
	WEZTERM_PANE: "",
	TERM: "xterm-256color",
	COLORTERM: "truecolor",
};

beforeEach(() => {
	for (const [name, value] of Object.entries(NEUTRAL_TERMINAL))
		vi.stubEnv(name, value);
	resetCapabilitiesCache();
	setCellDimensions({ widthPx: 9, heightPx: 18 });
});

afterEach(() => {
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
	setCellDimensions({ widthPx: 9, heightPx: 18 });
});

describe("startup banner (threshold)", () => {
	it("greets, quotes with attribution, and shows version and cwd without images", () => {
		initTheme("light");
		const rawOutput = banner().render(160).join("\n");
		const output = stripAnsi(rawOutput);

		expect(output).toContain("Good evening, Chief.");
		expect(output).toContain('"Good explanations are hard to vary."');
		expect(output).toContain("— David Deutsch");
		expect(output).toContain("4.12");
		expect(output).toContain("/tmp/Twin-Sparrow");
		expect(rawOutput).not.toContain(`${ESC}]1337;File=`);
		expect(rawOutput).not.toContain(`${ESC}_G`);
		expect(output).not.toContain("[Image:");
	});

	it("sits top left: the mark at the band inset, three identity lines beside the birds", () => {
		initTheme("light");
		const lines = banner({
			identity: () => "Claude Opus 5.5 with high effort",
		})
			.render(120)
			.map((line) => stripAnsi(line));
		const textCol = 2 + SPARROW_WIDTH + 2;
		const head = lines.slice(1, 1 + SPARROW_HEIGHT);
		// The blossom rises above the birds; the lines start beside the birds.
		expect(head.slice(0, SPARROW_BIRD_ROW).join("")).not.toContain(
			"Twin-Sparrow",
		);
		const beside = head.slice(SPARROW_BIRD_ROW);
		expect(columnOf(beside[0], "Twin-Sparrow 4.12")).toBe(textCol);
		expect(columnOf(beside[1], "Claude Opus 5.5 with high effort")).toBe(
			textCol,
		);
		expect(columnOf(beside[2], "/tmp/Twin-Sparrow")).toBe(textCol);
		for (const row of head) {
			expect(row.startsWith("  ")).toBe(true);
			expect(columns(row, 2, 2 + SPARROW_WIDTH)).toMatch(MARK_GLYPHS);
		}
		// No rule under the head: the mark and the lines are the whole header.
		expect(lines.join("\n")).not.toContain("─");
	});

	it("lets the greeting breathe: four quiet rows above it, six above the threads", () => {
		initTheme("light");
		// As in the app: the model line fills the mark's third row.
		const component = banner({
			identity: () => "Claude Opus 5.5 with high effort",
		});
		component.setRecentArcs([
			{ title: "Start-screen redesign", modified: EVENING },
		]);
		const lines = component.render(120).map((line) => stripAnsi(line));
		const cwd = lines.findIndex((line) => line.includes("/tmp/Twin-Sparrow"));
		const greeting = lines.findIndex((line) => line.includes("Good evening"));
		const author = lines.findIndex((line) => line.includes("— David Deutsch"));
		const thread = lines.findIndex((line) => line.includes("Start-screen"));
		expect(greeting - cwd - 1).toBe(4);
		expect(thread - author - 1).toBe(6);
		for (const row of [
			...lines.slice(cwd + 1, greeting),
			...lines.slice(author + 1, thread),
		])
			expect(row.trim()).toBe("");
	});

	it("drops the mark on a narrow terminal and keeps the lines", () => {
		initTheme("light");
		const lines = banner()
			.render(24)
			.map((line) => stripAnsi(line));
		expect(lines[1]?.trim()).toBe("Twin-Sparrow 4.12");
		expect(lines.join("\n")).not.toMatch(MARK_INK);
	});

	it("brings the mark in exactly where its box and a short line fit", () => {
		initTheme("light");
		// The row beside the birds' crowns, where the name sits once the mark is in.
		const head = (width: number) =>
			stripAnsi(banner().render(width)[1 + SPARROW_BIRD_ROW] ?? "");
		const hasMark = (width: number) => /[▀▄█]/.test(head(width));
		const first = Array.from({ length: 80 }, (_, i) => 20 + i).find(hasMark);
		expect(first).toBeDefined();
		const width = first ?? 0;
		expect(hasMark(width - 1)).toBe(false);
		// Within the band inset, the head needs the mark, its two-column gap
		// and twelve columns of text.
		const inset = columnOf(head(width), "Twin-Sparrow") - SPARROW_WIDTH - 2;
		expect(width - inset * 2).toBe(SPARROW_WIDTH + 2 + 12);
	});

	it("drops the old splash: no tips, no session tree, no user@host", () => {
		initTheme("light");
		const output = stripAnsi(banner().render(160).join("\n"));
		for (const gone of ["GET STARTED", "SESSION", "@Twin-Sparrow", "wake-up"])
			expect(output).not.toContain(gone);
	});

	it("shows no arc rows until the session store supplies them", () => {
		initTheme("light");
		const component = banner();
		const before = stripAnsi(component.render(160).join("\n"));
		expect(before).not.toContain(" ago");

		component.setRecentArcs([
			{
				title: "Start-screen redesign",
				modified: new Date(EVENING.getTime() - 7 * 60_000),
			},
			{
				title: "Damasio · somatic markers",
				modified: new Date(EVENING.getTime() - 2 * 86_400_000),
			},
			{
				title: "Firecrawl routing policy",
				modified: new Date(EVENING.getTime() - 5 * 86_400_000),
			},
			{
				title: "A fourth arc",
				modified: new Date(EVENING.getTime() - 6 * 86_400_000),
			},
			{
				title: "A fifth arc",
				modified: new Date(EVENING.getTime() - 6 * 86_400_000),
			},
			{
				title: "A sixth arc",
				modified: new Date(EVENING.getTime() - 6 * 86_400_000),
			},
			{ title: "   ", modified: EVENING },
		]);
		const after = stripAnsi(component.render(160).join("\n"));
		expect(after).toContain("Start-screen redesign 7m ago");
		expect(after).toContain("Damasio · somatic markers 2d ago");
		expect(after).toContain("Firecrawl routing policy 5d ago");
		expect(after).toContain("A fourth arc");
		expect(after).toContain("A fifth arc");
		// Five threads at most.
		expect(after).not.toContain("A sixth arc");
	});

	it.each([20, 39, 40, 41, 52, 80, 160])(
		"never exceeds %i columns",
		(width) => {
			initTheme("light");
			const component = banner({
				cwd: "/a/very/long/path/that/keeps/going/to/Twin-Sparrow",
			});
			component.setRecentArcs([{ title: "x".repeat(300), modified: EVENING }]);
			for (const line of component.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		},
	);
});

describe("threshold content", () => {
	it("greets by local hour", () => {
		expect(greetingForHour(6)).toBe("Good morning");
		expect(greetingForHour(13)).toBe("Good afternoon");
		expect(greetingForHour(20)).toBe("Good evening");
		expect(greetingForHour(2)).toBe("Good evening");
	});

	it("keeps every quote attributed and stable within a day", () => {
		expect(THRESHOLD_QUOTES.length).toBeGreaterThan(0);
		for (const quote of THRESHOLD_QUOTES) {
			expect(quote.text.trim()).not.toBe("");
			expect(quote.author.trim()).not.toBe("");
		}
		const morning = new Date(2026, 9, 30, 6);
		const night = new Date(2026, 9, 30, 23);
		expect(quoteForDay(morning)).toBe(quoteForDay(night));
		const two = [
			{ text: "a", author: "A" },
			{ text: "b", author: "B" },
		];
		expect(quoteForDay(morning, two)).not.toBe(
			quoteForDay(new Date(2026, 9, 31, 6), two),
		);
	});

	it("dates threads with the same helper as /resume, and says just now", () => {
		const now = new Date(2026, 9, 30, 12);
		const ago = (ms: number) =>
			formatSessionDate(new Date(now.getTime() - ms), now);
		expect(ago(10_000)).toBe("now");
		expect(ago(-60_000)).toBe("now");
		expect(ago(7 * 60_000)).toBe("7m");
		expect(ago(3 * 3_600_000)).toBe("3h");
		expect(ago(2 * 86_400_000)).toBe("2d");
		expect(ago(400 * 86_400_000)).toBe("1y");
		initTheme("light");
		const component = new StartupBannerComponent({
			cwd: "/tmp",
			version: "4.12",
			now: () => now,
		});
		component.setRecentArcs([{ title: "Fresh", modified: now }]);
		const text = stripAnsi(component.render(100).join("\n"));
		expect(text).toContain("Fresh just now");
		expect(text).not.toContain("now ago");
	});

	it.each([true, false])(
		"draws the mark as text in a fixed box (sextants: %s)",
		(sextants) => {
			initTheme("light");
			const rows = renderThresholdSparrow({ sextants });
			expect(rows).toHaveLength(SPARROW_HEIGHT);
			for (const row of rows) {
				expect(visibleWidth(row)).toBe(SPARROW_WIDTH);
				expect(stripAnsi(row)).toMatch(MARK_GLYPHS);
			}
			// The fallback uses block elements only, which every font has.
			const sextant = new RegExp(`[${SEXTANT_RANGE}]`, "u");
			expect(rows.some((row) => sextant.test(stripAnsi(row)))).toBe(sextants);
			expect(foregroundToBackground("\x1b[38;2;1;2;3m")).toBe(
				"\x1b[48;2;1;2;3m",
			);
			expect(foregroundToBackground("\x1b[38;5;42m")).toBe("\x1b[48;5;42m");
		},
	);

	it("draws sextants only where the terminal paints them itself", () => {
		expect(drawsSextantsNatively({ AURELIAN_EMBEDDED_TERMINAL: "1" })).toBe(
			true,
		);
		expect(drawsSextantsNatively({ TERM_PROGRAM: "iTerm.app" })).toBe(true);
		expect(drawsSextantsNatively({ TERM_PROGRAM: "Apple_Terminal" })).toBe(
			false,
		);
		expect(drawsSextantsNatively({ TERM_PROGRAM: "tmux" })).toBe(false);
		expect(drawsSextantsNatively({})).toBe(false);
	});

	describe.each([true, false])(
		"one sparrow facing the blossom (sextants: %s)",
		(sextants) => {
			const BIRD = 11;
			const GAP = SPARROW_WIDTH - BIRD;
			const SHAPE = sextants ? { cols: 2, rows: 3 } : { cols: 1, rows: 2 };
			const plain = () =>
				renderThresholdSparrow({ sextants }).map((row) => stripAnsi(row));

			/** The glyph's foreground pixels, bit (row * cols + col), as the renderer packs them. */
			function glyphBits(glyph: string): number {
				const half = [" ", "▀", "▄", "█"].indexOf(glyph);
				if (!sextants) return half;
				if (glyph === " ") return 0;
				if (glyph === "█") return 0b111111;
				if (glyph === "▌") return 0b010101;
				if (glyph === "▐") return 0b101010;
				// U+1FB00 + n - 1 holds the nth sextant once the left (21) and right (42) halves are skipped.
				const n = (glyph.codePointAt(0) ?? 0) - 0x1fb00 + 1;
				return n + (n >= 21 ? 1 : 0) + (n >= 41 ? 1 : 0);
			}

			/** The blossom's pixels, one ink letter each: t text, m muted, g success, "." clear. */
			function blossomPixels(): string[] {
				const ink = (sgr: string | undefined) => {
					const fg = sgr?.replace("[48;", "[38;");
					if (fg === theme.getFgAnsi("text")) return "t";
					if (fg === theme.getFgAnsi("muted")) return "m";
					if (fg === theme.getFgAnsi("success")) return "g";
					return sgr ? "?" : ".";
				};
				const cellPattern = new RegExp(
					`(?:(${ESC}\\[38;[0-9;]*m)(${ESC}\\[48;[0-9;]*m)?)?([^${ESC}])(?:${ESC}\\[39m)?(?:${ESC}\\[49m)?`,
					"gu",
				);
				const pixels: string[] = [];
				for (const row of renderThresholdSparrow({ sextants })) {
					const cells = [...row.matchAll(cellPattern)].slice(BIRD, BIRD + GAP);
					expect(cells).toHaveLength(GAP);
					for (let dy = 0; dy < SHAPE.rows; dy += 1) {
						let line = "";
						for (const [, fg, bg, glyph] of cells) {
							const bits = glyphBits(glyph ?? " ");
							for (let dx = 0; dx < SHAPE.cols; dx += 1) {
								const on = (bits >> (dy * SHAPE.cols + dx)) & 1;
								line += on ? ink(fg) : ink(bg);
							}
						}
						pixels.push(line);
					}
				}
				return pixels;
			}

			it("draws one half-block sparrow, its beak toward the blossom, and nothing after", () => {
				initTheme("light");
				plain().forEach((row, index) => {
					const bird = columns(row, 0, BIRD);
					expect([...row]).toHaveLength(BIRD + GAP);
					if (index < SPARROW_BIRD_ROW) expect(bird.trim()).toBe("");
					else expect(bird).toMatch(/^[ ▀▄█]+$/);
				});
				// The beak (the lower half of the bird's first row) is its last column.
				const crown = [...(plain()[SPARROW_BIRD_ROW] ?? "")];
				expect(crown[BIRD - 1]).toBe("▄");
			});

			it("centres the bloom on its cells: mirror-symmetric, one clear column from the beak", () => {
				initTheme("light");
				const pixels = blossomPixels();
				// The bloom fills the rows above the bird and the bird's first row.
				const bloom = pixels.slice(0, (SPARROW_BIRD_ROW + 1) * SHAPE.rows);
				expect(bloom.join("")).toMatch(/m/);
				for (const line of bloom)
					expect(line).toBe([...line].reverse().join(""));
				// Clear of the beak, and of the text beside it: no ink in the outermost pixel columns.
				for (const line of pixels) {
					expect(line[0]).toBe(".");
					expect(line[line.length - 1]).toBe(".");
				}
			});

			it("rises above the birds and stands on their toe line", () => {
				initTheme("light");
				const pixels = blossomPixels();
				expect(pixels[0]).toMatch(/[tmg]/);
				expect(pixels[pixels.length - 1]).toMatch(/t/);
			});

			it("paints petals muted, the eye and stem in ink, and only the leaf green", () => {
				initTheme("light");
				const pixels = blossomPixels();
				expect(pixels.join("")).toMatch(/^[.tmg]+$/);
				const bloom = pixels
					.slice(0, (SPARROW_BIRD_ROW + 1) * SHAPE.rows)
					.join("");
				expect(bloom).toMatch(/m/);
				expect(bloom).toMatch(/t/);
				expect(bloom).not.toMatch(/g/);
				expect(pixels.join("")).toMatch(/g/);
			});
		},
	);
});
