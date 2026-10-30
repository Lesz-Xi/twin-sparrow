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
	QUOTE_WINDOW_MS,
	quoteForOpening,
	THRESHOLD_QUOTES,
} from "../src/modes/interactive/components/threshold-content.js";
import {
	BREEZE_FRAME_MS,
	BREEZE_MS,
	BREEZE_TURN_MS,
	breezeLean,
	TWINS_AT_REST,
	TWINS_GREETING_MS,
	twinsGreeting,
} from "../src/modes/interactive/components/threshold-motion.js";
import {
	BLOSSOM_HEIGHT,
	BLOSSOM_WIDTH,
	drawsSextantsNatively,
	foregroundToBackground,
	renderThresholdBlossom,
	renderTwinSparrows,
	TWINS_HEADROOM,
	TWINS_WIDTH,
} from "../src/modes/interactive/components/threshold-sparrow.js";
import {
	StartupBannerComponent,
	type StartupBannerOptions,
} from "../src/modes/interactive/interactive-mode.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

const ESC = String.fromCharCode(27);
const EVENING = new Date(2026, 9, 30, 20, 15);
/** The quote a screen opened at EVENING carries: the tests follow it, whichever it is. */
const QUOTE = quoteForOpening(EVENING);
/** The model line the app shows; the widest of the three identity lines here. */
const MODEL_LINE = "Claude Opus 5.5 with high effort";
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
		expect(output).toContain(`"${QUOTE.text}"`);
		expect(output).toContain(`— ${QUOTE.author}`);
		expect(output).toContain("4.12");
		expect(output).toContain("/tmp/Twin-Sparrow");
		expect(rawOutput).not.toContain(`${ESC}]1337;File=`);
		expect(rawOutput).not.toContain(`${ESC}_G`);
		expect(output).not.toContain("[Image:");
	});

	it("sits top left: the birds at the band inset, the identity lines beside them, and nothing after", () => {
		initTheme("light");
		const lines = banner({ identity: () => MODEL_LINE })
			.render(120)
			.map((line) => stripAnsi(line));
		const textCol = 2 + TWINS_WIDTH + 2;
		const head = lines.slice(1, 4);
		expect(columnOf(head[0], "Twin-Sparrow 4.12")).toBe(textCol);
		expect(columnOf(head[1], MODEL_LINE)).toBe(textCol);
		expect(columnOf(head[2], "/tmp/Twin-Sparrow")).toBe(textCol);
		for (const row of head) {
			expect(row.startsWith("  ")).toBe(true);
			expect(columns(row, 2, 2 + TWINS_WIDTH)).toMatch(/^[ ▀▄█]+$/);
		}
		// The birds and the lines are the whole header: nothing after the lines, no rule under them.
		expect(columns(head[1] ?? "", textCol + MODEL_LINE.length).trim()).toBe("");
		expect(lines[4]?.trim()).toBe("");
		expect(lines.join("\n")).not.toContain("─");
	});

	/** The front matter's rows as drawn: the greeting, its blank row, the quote and its author. */
	function frontRows(
		width: number,
		overrides: Partial<StartupBannerOptions> = {},
	): string[] {
		const lines = banner(overrides)
			.render(width)
			.map((line) => stripAnsi(line));
		const greeting = lines.findIndex((line) => line.includes("Good evening"));
		return lines.slice(greeting, greeting + BLOSSOM_HEIGHT);
	}

	it("sets the blossom in the greeting's margin: the bloom by the greeting, the stem on the author line, two columns before the text", () => {
		initTheme("light");
		const front = frontRows(120, { identity: () => MODEL_LINE });
		expect(BLOSSOM_HEIGHT).toBe(4);
		expect(front[3]).toContain(`— ${QUOTE.author}`);
		const textCol = columnOf(front[0], "Good evening");
		const flowerCol = textCol - 2 - BLOSSOM_WIDTH;
		expect(flowerCol).toBeGreaterThan(2);
		expect(columnOf(front[2], '"')).toBe(textCol);
		for (const row of front) {
			expect(columns(row, 0, flowerCol).trim()).toBe("");
			expect(columns(row, flowerCol, flowerCol + BLOSSOM_WIDTH)).toMatch(
				MARK_GLYPHS,
			);
			expect(columns(row, flowerCol + BLOSSOM_WIDTH, textCol)).toBe("  ");
		}
		expect(columns(front[0] ?? "", flowerCol, textCol)).toMatch(MARK_INK);
		expect(columns(front[3] ?? "", flowerCol, textCol)).toMatch(MARK_INK);
		// Exactly the drawn blossom in those cells, not shifted within its clear border.
		expect(
			front.map((row) => columns(row, flowerCol, flowerCol + BLOSSOM_WIDTH)),
		).toEqual(renderThresholdBlossom().map((row) => stripAnsi(row)));
	});

	it("keeps the blossom where it is whatever the model and the folder", () => {
		initTheme("light");
		const short = frontRows(120, { identity: () => "Haiku" });
		const long = frontRows(120, {
			identity: () => "Claude Haiku 4.5 (latest) with high effort",
			cwd: "/a/much/longer/project/folder/that/keeps/going/Twin-Sparrow",
		});
		expect(long).toEqual(short);
		expect(short.join("\n")).toMatch(MARK_INK);
	});

	it("leaves the blossom out where the greeting has no margin", () => {
		initTheme("light");
		const hasBlossom = (width: number) =>
			MARK_INK.test(frontRows(width).join("\n"));
		const first = Array.from({ length: 100 }, (_, i) => 40 + i).find(
			hasBlossom,
		);
		expect(first).toBeDefined();
		const width = first ?? 0;
		// The front matter is indented from 72 content columns (inset two each side).
		expect(width - 4).toBe(72);
		const narrower = frontRows(width - 1);
		expect(narrower.join("\n")).not.toMatch(MARK_INK);
		expect(narrower[0]?.startsWith("  Good evening")).toBe(true);
	});

	it("lets the greeting breathe: seven quiet rows above it, nine above the threads", () => {
		initTheme("light");
		// As in the app: the model line fills the mark's third row.
		const component = banner({ identity: () => MODEL_LINE });
		component.setRecentArcs([
			{ title: "Start-screen redesign", modified: EVENING },
		]);
		const lines = component.render(120).map((line) => stripAnsi(line));
		const cwd = lines.findIndex((line) => line.includes("/tmp/Twin-Sparrow"));
		const greeting = lines.findIndex((line) => line.includes("Good evening"));
		const author = lines.findIndex((line) =>
			line.includes(`— ${QUOTE.author}`),
		);
		const thread = lines.findIndex((line) => line.includes("Start-screen"));
		expect(greeting - cwd - 1).toBe(7);
		expect(thread - author - 1).toBe(9);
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

	it("brings the birds in exactly where they and a short line fit", () => {
		initTheme("light");
		// The name's row: beside the birds' crowns once they are in.
		const head = (width: number) =>
			stripAnsi(
				banner()
					.render(width)
					.find((line) => line.includes("Twin-Sparrow")) ?? "",
			);
		const hasBirds = (width: number) => /[▀▄█]/.test(head(width));
		const first = Array.from({ length: 80 }, (_, i) => 20 + i).find(hasBirds);
		expect(first).toBeDefined();
		const width = first ?? 0;
		expect(hasBirds(width - 1)).toBe(false);
		// Within the band inset, the head needs the birds, their two-column gap
		// and twelve columns of text.
		const inset = columnOf(head(width), "Twin-Sparrow") - TWINS_WIDTH - 2;
		expect(width - inset * 2).toBe(TWINS_WIDTH + 2 + 12);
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

	it.each([20, 39, 40, 41, 42, 43, 52, 75, 76, 80, 160])(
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

	it("keeps every quote attributed and sourced, the voices never twice in a row", () => {
		expect(THRESHOLD_QUOTES.length).toBeGreaterThan(0);
		THRESHOLD_QUOTES.forEach((quote, index) => {
			expect(quote.text.trim()).not.toBe("");
			expect(quote.author.trim()).not.toBe("");
			expect(quote.source.trim()).not.toBe("");
			const next = THRESHOLD_QUOTES[(index + 1) % THRESHOLD_QUOTES.length];
			expect(next?.author).not.toBe(quote.author);
		});
	});

	it("gives a screen opened in the next three minutes the next quote", () => {
		const start = new Date(
			Math.floor(EVENING.getTime() / QUOTE_WINDOW_MS) * QUOTE_WINDOW_MS,
		);
		const at = (ms: number) => quoteForOpening(new Date(start.getTime() + ms));
		const index = THRESHOLD_QUOTES.indexOf(at(0));
		expect(index).toBeGreaterThanOrEqual(0);
		// Tabs opened in the same window share it.
		expect(at(QUOTE_WINDOW_MS - 1)).toBe(at(0));
		// The next window brings the next quote, wrapping at the end.
		expect(at(QUOTE_WINDOW_MS)).toBe(
			THRESHOLD_QUOTES[(index + 1) % THRESHOLD_QUOTES.length],
		);
		const two = [
			{ text: "a", author: "A", source: "a" },
			{ text: "b", author: "B", source: "b" },
		];
		expect(quoteForOpening(start, two)).not.toBe(
			quoteForOpening(new Date(start.getTime() + QUOTE_WINDOW_MS), two),
		);
	});

	it("keeps the quote it opened with, however long it stays on screen", () => {
		initTheme("light");
		let now = EVENING;
		const component = banner({ now: () => now });
		const opened = stripAnsi(component.render(120).join("\n"));
		expect(opened).toContain(`"${QUOTE.text}"`);
		// Ten minutes on: other windows, other quotes, but not on this screen.
		now = new Date(EVENING.getTime() + 10 * 60 * 1000);
		expect(quoteForOpening(now)).not.toBe(QUOTE);
		expect(stripAnsi(component.render(120).join("\n"))).toContain(
			`"${QUOTE.text}"`,
		);
		// A screen opened then carries its own.
		expect(
			stripAnsi(
				banner({ now: () => now })
					.render(120)
					.join("\n"),
			),
		).toContain(`"${quoteForOpening(now).text}"`);
	});

	it("sets every quote whole on its line at the start screen's full width", () => {
		initTheme("light");
		// Aurelian's content width is the narrower of the start screen's two widest.
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
		const seen = new Set<string>();
		for (let step = 0; step < THRESHOLD_QUOTES.length; step += 1) {
			const now = new Date(EVENING.getTime() + step * QUOTE_WINDOW_MS);
			const quote = quoteForOpening(now);
			seen.add(quote.text);
			const text = stripAnsi(
				banner({ now: () => now })
					.render(200)
					.join("\n"),
			);
			expect(text).toContain(`"${quote.text}"`);
			expect(text).toContain(`— ${quote.author}`);
		}
		// A window for each quote: every one of them was set.
		expect(seen.size).toBe(THRESHOLD_QUOTES.length);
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
		"draws the birds and the blossom as text in fixed boxes (sextants: %s)",
		(sextants) => {
			initTheme("light");
			const birds = renderTwinSparrows();
			const blossom = renderThresholdBlossom({ sextants });
			expect(blossom).toHaveLength(BLOSSOM_HEIGHT);
			for (const row of birds) {
				expect(visibleWidth(row)).toBe(TWINS_WIDTH);
				expect(stripAnsi(row)).toMatch(/^[ ▀▄█]+$/);
			}
			for (const row of blossom) {
				expect(visibleWidth(row)).toBe(BLOSSOM_WIDTH);
				expect(stripAnsi(row)).toMatch(MARK_GLYPHS);
			}
			// The fallback uses block elements only, which every font has.
			const sextant = new RegExp(`[${SEXTANT_RANGE}]`, "u");
			expect(blossom.some((row) => sextant.test(stripAnsi(row)))).toBe(
				sextants,
			);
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

	const HALF = { cols: 1, rows: 2 };
	const SEXTANT = { cols: 2, rows: 3 };
	type Shape = typeof HALF;

	/** The glyph's foreground pixels, bit (row * cols + col), as the renderer packs them. */
	function glyphBits(glyph: string, shape: Shape): number {
		const half = [" ", "▀", "▄", "█"].indexOf(glyph);
		if (shape === HALF) return half;
		if (glyph === " ") return 0;
		if (glyph === "█") return 0b111111;
		if (glyph === "▌") return 0b010101;
		if (glyph === "▐") return 0b101010;
		// U+1FB00 + n - 1 holds the nth sextant once the left (21) and right (42) halves are skipped.
		const n = (glyph.codePointAt(0) ?? 0) - 0x1fb00 + 1;
		return n + (n >= 21 ? 1 : 0) + (n >= 41 ? 1 : 0);
	}

	/** Rendered rows back to pixels, one ink letter each: t text, d dim, m muted, g success, "." clear. */
	function cellPixels(rows: readonly string[], shape: Shape): string[] {
		const ink = (sgr: string | undefined) => {
			const fg = sgr?.replace("[48;", "[38;");
			if (fg === theme.getFgAnsi("text")) return "t";
			if (fg === theme.getFgAnsi("dim")) return "d";
			if (fg === theme.getFgAnsi("muted")) return "m";
			if (fg === theme.getFgAnsi("success")) return "g";
			return sgr ? "?" : ".";
		};
		const cellPattern = new RegExp(
			`(?:(${ESC}\\[38;[0-9;]*m)(${ESC}\\[48;[0-9;]*m)?)?([^${ESC}])(?:${ESC}\\[39m)?(?:${ESC}\\[49m)?`,
			"gu",
		);
		const lines: string[] = [];
		for (const row of rows) {
			const cells = [...row.matchAll(cellPattern)];
			for (let dy = 0; dy < shape.rows; dy += 1) {
				let line = "";
				for (const [, fg, bg, glyph] of cells) {
					const bits = glyphBits(glyph ?? " ", shape);
					for (let dx = 0; dx < shape.cols; dx += 1) {
						const on = (bits >> (dy * shape.cols + dx)) & 1;
						line += on ? ink(fg) : ink(bg);
					}
				}
				lines.push(line);
			}
		}
		return lines;
	}

	it("draws the Dialogue pair pixel for pixel: ink, wing in dim, beaks in muted", () => {
		initTheme("light");
		/** Paper concept 10 · A, "Dialogue", as its artboard prints it. */
		const DIALOGUE = [
			"....BBB....BBB....",
			"...BB.BK..KB.BB...",
			"..BBBBB....BBBBB..",
			".BBWWWB....BWWWBB.",
			"B..BBBB....BBBB..B",
			"....B.B....B.B....",
		];
		const pixels = cellPixels(renderTwinSparrows(), HALF);
		// The headroom above them, where a hop lands, is clear at rest.
		const headroom = TWINS_HEADROOM * HALF.rows;
		for (const line of pixels.slice(0, headroom))
			expect(line).toBe(".".repeat(TWINS_WIDTH));
		expect(pixels.slice(headroom)).toEqual(
			DIALOGUE.map((row) =>
				row.replace(/B/g, "t").replace(/W/g, "d").replace(/K/g, "m"),
			),
		);
	});

	describe.each([true, false])(
		"the blossom in text (sextants: %s)",
		(sextants) => {
			const SHAPE = sextants ? SEXTANT : HALF;
			const blossomPixels = () =>
				cellPixels(renderThresholdBlossom({ sextants }), SHAPE);
			/** The bloom: the flower's first two rows, by the greeting and the row under it. */
			const BLOOM_ROWS = 2 * SHAPE.rows;

			it("centres the bloom on its cells: mirror-symmetric, a clear column either side", () => {
				initTheme("light");
				const pixels = blossomPixels();
				const bloom = pixels.slice(0, BLOOM_ROWS);
				expect(bloom.join("")).toMatch(/m/);
				for (const line of bloom)
					expect(line).toBe([...line].reverse().join(""));
				// Clear of the text before it: no ink in the outermost pixel columns.
				for (const line of pixels) {
					expect(line[0]).toBe(".");
					expect(line[line.length - 1]).toBe(".");
				}
			});

			it("fills its four rows: the bloom at the top, the stem down to the foot", () => {
				initTheme("light");
				const pixels = blossomPixels();
				expect(pixels[0]).toMatch(/[tmg]/);
				expect(pixels[pixels.length - 1]).toMatch(/t/);
			});

			it("paints petals muted, the eye and stem in ink, and only the leaf green", () => {
				initTheme("light");
				const pixels = blossomPixels();
				expect(pixels.join("")).toMatch(/^[.tmg]+$/);
				const bloom = pixels.slice(0, BLOOM_ROWS).join("");
				expect(bloom).toMatch(/m/);
				expect(bloom).toMatch(/t/);
				expect(bloom).not.toMatch(/g/);
				expect(pixels.join("")).toMatch(/g/);
			});
		},
	);
});

describe("the marks' gestures", () => {
	type Beat = "blink" | "crouch" | "air";
	/** Each bird's beats in order, with the time (ms) each one starts. */
	function beats(side: "left" | "right"): [Beat, number][] {
		const out: [Beat, number][] = [];
		let last = "rest";
		for (let t = 0; t < TWINS_GREETING_MS; t += 5) {
			const pose = twinsGreeting(t)[side];
			const beat = pose.blink
				? "blink"
				: pose.crouch
					? "crouch"
					: pose.dy
						? "air"
						: "rest";
			if (beat !== last && beat !== "rest") out.push([beat, t]);
			last = beat;
		}
		return out;
	}

	it("greets in order: a blink each, left then right, then the call and the answer", () => {
		const left = beats("left");
		const right = beats("right");
		expect(left.map(([beat]) => beat)).toEqual(["blink", "crouch", "air"]);
		expect(right.map(([beat]) => beat)).toEqual(["blink", "crouch", "air"]);
		const start = (side: [Beat, number][], beat: Beat) =>
			side.find(([b]) => b === beat)?.[1] ?? Number.NaN;
		expect(start(left, "blink")).toBeLessThan(start(right, "blink"));
		// Both have blinked before either hops; the left calls, the right answers.
		expect(start(right, "blink")).toBeLessThan(start(left, "crouch"));
		expect(start(left, "air")).toBeLessThan(start(right, "crouch"));
		expect(twinsGreeting(-1)).toBe(TWINS_AT_REST);
		expect(twinsGreeting(TWINS_GREETING_MS)).toBe(TWINS_AT_REST);
		expect(TWINS_GREETING_MS).toBeLessThanOrEqual(1000);
	});

	it("sways toward the greeting first, back once, damped to rest, fifteen frames a second", () => {
		const lean = Array.from({ length: BREEZE_MS }, (_, t) => breezeLean(t));
		expect(lean.find((value) => value !== 0)).toBeGreaterThan(0);
		expect(Math.min(...lean)).toBeLessThan(0);
		expect(Math.max(...lean.map(Math.abs))).toBeLessThanOrEqual(1);
		expect(Math.abs(lean[BREEZE_MS - 1] ?? 1)).toBeLessThan(0.1);
		expect(new Set(lean).size).toBeLessThanOrEqual(
			Math.ceil(BREEZE_MS / BREEZE_FRAME_MS),
		);
		expect(breezeLean(-1)).toBe(0);
		expect(breezeLean(BREEZE_MS)).toBe(0);
	});

	it("plays the twins once per click, moving only the birds, and ends where it began", () => {
		initTheme("light");
		let now = EVENING;
		const component = banner({ identity: () => MODEL_LINE, now: () => now });
		const rest = component.render(120);
		expect(component.isMoving()).toBe(false);
		expect(component.play("twins")).toBe(true);
		expect(component.play("twins")).toBe(false);
		expect(component.isMoving()).toBe(true);
		// The left bird blinks first.
		now = new Date(EVENING.getTime() + 50);
		expect(component.render(120)[1]).not.toBe(rest[1]);
		// In the air, it rises into the blank top line; only the birds' cells change.
		now = new Date(EVENING.getTime() + 550);
		const air = component.render(120);
		expect(stripAnsi(air[0] ?? "")).toMatch(/[▀▄█]/);
		const besideBirds = 2 + TWINS_WIDTH;
		air.forEach((line, row) => {
			if (row > 3) expect(line).toBe(rest[row]);
			else
				expect(columns(stripAnsi(line), besideBirds)).toBe(
					columns(stripAnsi(rest[row] ?? ""), besideBirds),
				);
		});
		now = new Date(EVENING.getTime() + TWINS_GREETING_MS);
		expect(component.isMoving()).toBe(false);
		expect(component.render(120)).toEqual(rest);
		expect(component.play("twins")).toBe(true);
	});

	it("sways the flower and turns the quote at the first lean, moving nothing else", () => {
		initTheme("light");
		let now = EVENING;
		const component = banner({ identity: () => MODEL_LINE, now: () => now });
		const plain = () => component.render(120).map((line) => stripAnsi(line));
		const rest = plain();
		const greeting = rest.findIndex((line) => line.includes("Good evening"));
		const textCol = columnOf(rest[greeting], "Good evening");
		const flower = (lines: string[]) =>
			lines
				.slice(greeting, greeting + BLOSSOM_HEIGHT)
				.map((row) => columns(row, 0, textCol));
		const next =
			THRESHOLD_QUOTES[
				(THRESHOLD_QUOTES.indexOf(QUOTE) + 1) % THRESHOLD_QUOTES.length
			];
		expect(component.play("blossom")).toBe(true);
		expect(component.play("blossom")).toBe(false);
		// Leaning, before the turn: the flower moves, nothing else does. (The
		// first frame is upright; dates hold whole milliseconds.)
		now = new Date(EVENING.getTime() + Math.ceil(BREEZE_FRAME_MS));
		const leaning = plain();
		expect(flower(leaning)).not.toEqual(flower(rest));
		leaning.forEach((line, row) => {
			if (row < greeting || row >= greeting + BLOSSOM_HEIGHT)
				expect(line).toBe(rest[row]);
			else
				expect(columns(line, textCol)).toBe(columns(rest[row] ?? "", textCol));
		});
		// At the first lean the quote turns, and stays turned.
		now = new Date(EVENING.getTime() + BREEZE_TURN_MS);
		expect(plain().join("\n")).toContain(`"${next?.text}"`);
		now = new Date(EVENING.getTime() + BREEZE_MS);
		const after = plain();
		expect(component.isMoving()).toBe(false);
		expect(after.join("\n")).toContain(`"${next?.text}"`);
		expect(after.join("\n")).toContain(`— ${next?.author}`);
		expect(flower(after)).toEqual(flower(rest));
	});

	it("plays nothing once the conversation has begun", () => {
		initTheme("light");
		const component = banner();
		component.render(120);
		component.dismissThreads();
		expect(component.play("twins")).toBe(false);
		expect(component.play("blossom")).toBe(false);
	});

	it("knows where its marks are painted, and nothing else is a mark", () => {
		initTheme("light");
		const component = banner({ identity: () => MODEL_LINE });
		const lines = component.render(120);
		const plain = lines.map((line) => stripAnsi(line));
		// The banner sits two lines down in the painted frame.
		const frame = ["a transcript line", "another", ...lines, "the composer"];
		const at = (row: number, column: number) =>
			component.markAt(frame, 2 + row, column);
		const name = plain.findIndex((line) => line.includes("Twin-Sparrow"));
		expect(at(name, 2)).toBe("twins");
		expect(at(name + 2, 2 + TWINS_WIDTH - 1)).toBe("twins");
		expect(at(name, 2 + TWINS_WIDTH + 2)).toBeUndefined();
		expect(at(name - 1, 5)).toBeUndefined();
		const greeting = plain.findIndex((line) => line.includes("Good evening"));
		const textCol = columnOf(plain[greeting], "Good evening");
		for (let row = 0; row < BLOSSOM_HEIGHT; row += 1)
			expect(at(greeting + row, textCol - 3)).toBe("blossom");
		expect(at(greeting, textCol - 3 - BLOSSOM_WIDTH)).toBeUndefined();
		expect(at(greeting, textCol)).toBeUndefined();
		expect(at(greeting - 1, textCol - 4)).toBeUndefined();
		// A frame the banner is not on has no marks.
		expect(component.markAt(["unrelated"], 0, 2)).toBeUndefined();
	});

	it.each([true, false])(
		"leans the text flower within its cells, the foot still (sextants: %s)",
		(sextants) => {
			initTheme("light");
			const rest = renderThresholdBlossom({ sextants });
			for (const lean of [-1, 1]) {
				const leaning = renderThresholdBlossom({ sextants, lean });
				expect(leaning).not.toEqual(rest);
				expect(leaning).toHaveLength(BLOSSOM_HEIGHT);
				for (const row of leaning)
					expect(visibleWidth(row)).toBe(BLOSSOM_WIDTH);
				expect(leaning[BLOSSOM_HEIGHT - 1]).toBe(rest[BLOSSOM_HEIGHT - 1]);
			}
			// Toward the greeting is to the right: the top row's ink moves right.
			const inkFrom = (row: string | undefined) =>
				[...stripAnsi(row ?? "")].findIndex((glyph) => glyph !== " ");
			expect(
				inkFrom(renderThresholdBlossom({ sextants, lean: 1 })[0]),
			).toBeGreaterThanOrEqual(inkFrom(rest[0]));
			expect(renderThresholdBlossom({ sextants, lean: 5 })).toEqual(
				renderThresholdBlossom({ sextants, lean: 1 }),
			);
		},
	);
});
