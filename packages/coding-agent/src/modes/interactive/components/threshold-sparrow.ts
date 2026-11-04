import { isLightTheme, theme } from "../theme/theme.js";
import { BIRD_AT_REST, type BirdPose } from "./threshold-motion.js";

/**
 * The start screen's marks: the sparrow in the top-left corner beside the
 * identity lines, and a blossom in the greeting's margin, like a printer's
 * ornament beside an epigraph. Both marks are text, so they render in every
 * terminal without an image payload.
 *
 * Every part is a grid of pixels: B ink, W wing, S beak (orange), K petal,
 * G leaf, "." clear (the bird's eye is clear on purpose, so it reads in the
 * terminal's own background). A cell shape packs pixels into one terminal
 * cell, and a cell carries at most two colours (foreground and background).
 *
 * The sparrow is half-block pixels, two to a terminal row.
 */

/**
 * One sparrow, looking right: Paper concept 09's bird ("Folio, quiet": a
 * rounded crown, a clear eye, the orange beak, a grey wing patch, two legs
 * on their feet) with concept 10's tail ("Twin sparrows, facing"). The tail
 * runs back from the foot of the wing two pixels past the back, then steps
 * down to a flat tip, with clear pixels between it and the belly, so it
 * reaches back rather than hanging down.
 */
const SPARROW_GRID = [
	"........BBBB....",
	".......BBBBBB...",
	"......BBB.BBBBSS",
	".....BBBBBBBBB..",
	"....BBWWWWBBBB..",
	"...BBBWWWWWBBB..",
	".BBBBBWWWWBBB...",
	"BB....BBBBBB....",
	"........B..B....",
	".......BB.BB....",
] as const;

/** The clear pixel that is the sparrow's eye; a blink fills it. */
const SPARROW_EYE = { row: 2, column: 9 } as const;
if (SPARROW_GRID[SPARROW_EYE.row]?.[SPARROW_EYE.column] !== ".") {
	throw new Error("threshold-sparrow: the sparrow's eye must be a clear pixel");
}

/**
 * The blossom from the Folio twins (concept 12), sampled from its geometry:
 * five round petals on a ring around an ink eye (petal distance to petal
 * radius 3.7 : 2), a stem with one bend, a leaf. Four rows tall, as tall as
 * the greeting and its quote: the mirror-symmetric bloom beside the greeting,
 * the stem down to the author line, a clear column on either side.
 *
 * Drawn on sextant cells (2 x 3 solid sub-blocks a cell) the bloom keeps its
 * notched, round petals. Sextants are solid only where the terminal draws
 * them itself, so elsewhere the same flower is drawn in half-block pixels.
 * Both versions fill the same cells.
 */
const BLOSSOM_SEXTANT = [
	".....KKKK.....",
	"..KK.KKKK.KK..",
	"..KKKKBBKKKK..",
	"..KKKBBBBKKK..",
	"...KKKBBKKK...",
	"...KKKKKKKK...",
	"...KKKB.KKK...",
	"......B.......",
	".......B......",
	".......BGG....",
	".......BG.....",
	"......B.......",
] as const;

const BLOSSOM_HALF_BLOCK = [
	"...K...",
	".KKKKK.",
	".KKBKK.",
	"..KKK..",
	"..K.K..",
	"...B...",
	"...BG..",
	"...B...",
] as const;

type Ink = "B" | "W" | "S" | "K" | "G";

/** How pixels pack into a terminal cell, and the glyph for a set of them. */
interface CellShape {
	readonly cols: number;
	readonly rows: number;
	/** Bit (row * cols + col) set for each pixel drawn in the foreground. */
	glyph(bits: number): string;
}

/** A terminal cell: its glyph, foreground ink, and background ink if any. */
interface Cell {
	readonly glyph: string;
	readonly fg?: Ink;
	readonly bg?: Ink;
}

const HALF_BLOCK: CellShape = {
	cols: 1,
	rows: 2,
	glyph: (bits) => [" ", "▀", "▄", "█"][bits] ?? " ",
};

const SEXTANT_FULL = 0b111111;
const SEXTANT_LEFT = 0b010101;
const SEXTANT_RIGHT = 0b101010;

/**
 * U+1FB00–1FB3B hold the 60 sextants in bit order, leaving out the four that
 * already exist as block elements: empty, full, left half and right half.
 */
const SEXTANT: CellShape = {
	cols: 2,
	rows: 3,
	glyph: (bits) => {
		if (bits === 0) return " ";
		if (bits === SEXTANT_FULL) return "█";
		if (bits === SEXTANT_LEFT) return "▌";
		if (bits === SEXTANT_RIGHT) return "▐";
		const skipped =
			(bits > SEXTANT_LEFT ? 1 : 0) + (bits > SEXTANT_RIGHT ? 1 : 0);
		return String.fromCodePoint(0x1fb00 + bits - 1 - skipped);
	},
};

/**
 * Packs a pixel grid into cells, [terminal row][column]. A cell may hold one
 * ink beside clear pixels, or two inks and nothing clear; anything else, or a
 * ragged grid, is a programming error, so it fails here rather than drawing
 * wrong.
 */
function toCells(
	name: string,
	grid: readonly string[],
	shape: CellShape,
): Cell[][] {
	const width = grid[0]?.length ?? 0;
	if (grid.length % shape.rows !== 0 || width % shape.cols !== 0) {
		throw new Error(`threshold-sparrow: ${name} does not fill whole cells`);
	}
	const rows: Cell[][] = [];
	for (let row = 0; row < grid.length / shape.rows; row += 1) {
		const cells: Cell[] = [];
		for (let column = 0; column < width / shape.cols; column += 1) {
			const pixels: string[] = [];
			for (let dy = 0; dy < shape.rows; dy += 1) {
				const line = grid[row * shape.rows + dy] ?? "";
				if (line.length !== width) {
					throw new Error(
						`threshold-sparrow: ${name} rows must share one width`,
					);
				}
				for (let dx = 0; dx < shape.cols; dx += 1) {
					pixels.push(line[column * shape.cols + dx] ?? ".");
				}
			}
			cells.push(toCell(name, pixels, shape));
		}
		rows.push(cells);
	}
	return rows;
}

function toCell(
	name: string,
	pixels: readonly string[],
	shape: CellShape,
): Cell {
	const inks = [...new Set(pixels.filter((pixel) => pixel !== "."))];
	for (const ink of inks) {
		if (!"BWSKG".includes(ink)) {
			throw new Error(
				`threshold-sparrow: ${name} has an unknown pixel "${ink}"`,
			);
		}
	}
	const [fg, bg] = inks as Ink[];
	if (!fg) return { glyph: " " };
	if (inks.length > 2 || (bg && pixels.includes("."))) {
		throw new Error(
			`threshold-sparrow: a ${name} cell needs more than two colours`,
		);
	}
	const bits = pixels.reduce(
		(mask, pixel, index) => (pixel === fg ? mask | (1 << index) : mask),
		0,
	);
	return { glyph: shape.glyph(bits), fg, bg };
}

/** The sparrow's size in its own pixels. */
const SPARROW_PIXELS = {
	width: SPARROW_GRID[0].length,
	height: SPARROW_GRID.length,
} as const;
/** In text the sparrow is half-block pixels: this many terminal rows. */
export const SPARROW_TEXT_ROWS = SPARROW_PIXELS.height / HALF_BLOCK.rows;
toCells("sparrow", SPARROW_GRID, HALF_BLOCK);

/**
 * The sparrow in a pose, as a pixel grid with `headroom` clear rows above it
 * that a hop reaches: a blink fills the eye, a crouch lowers the body a pixel
 * and folds the legs under, a hop lifts it a pixel.
 */
export function posedSparrow(pose: BirdPose, headroom: number): string[] {
	const grid = Array.from({ length: headroom + SPARROW_PIXELS.height }, () => [
		...".".repeat(SPARROW_PIXELS.width),
	]);
	const top = headroom + pose.dy + (pose.crouch ? 1 : 0);
	SPARROW_GRID.forEach((line, row) => {
		if (pose.crouch && row === SPARROW_PIXELS.height - 1) return;
		[...line].forEach((pixel, x) => {
			const ink =
				pose.blink && row === SPARROW_EYE.row && x === SPARROW_EYE.column
					? "B"
					: pixel;
			const cells = grid[top + row];
			if (ink !== "." && cells) cells[x] = ink;
		});
	});
	return grid.map((row) => row.join(""));
}

/**
 * The text blossom leaning `level` pixels at its top: each pixel row shifts
 * by its height above the foot, so the stem bends and the foot holds.
 */
function leanGrid(grid: readonly string[], level: number): string[] {
	return grid.map((line, row) => {
		const height = (grid.length - row - 0.5) / grid.length;
		const shift = Math.round(level * height ** 1.6);
		const out = [...".".repeat(line.length)];
		[...line].forEach((pixel, x) => {
			if (pixel === ".") return;
			if (x + shift < 0 || x + shift >= line.length) {
				throw new Error(
					"threshold-sparrow: the leaning blossom leaves its cells",
				);
			}
			out[x + shift] = pixel;
		});
		return out.join("");
	});
}

/** A text blossom and its leaning frames: `frames[level + most]`, built and checked at load. */
interface LeaningBlossom {
	readonly most: number;
	readonly frames: readonly Cell[][][];
}

function leaning(
	grid: readonly string[],
	shape: CellShape,
	most: number,
): LeaningBlossom {
	return {
		most,
		frames: Array.from({ length: most * 2 + 1 }, (_, index) =>
			toCells("blossom", leanGrid(grid, index - most), shape),
		),
	};
}

/**
 * How far each text medium can lean the bloom, in its own pixels: a sextant
 * cell keeps to two colours only within one pixel, half blocks within two.
 */
const BLOSSOMS = {
	sextant: leaning(BLOSSOM_SEXTANT, SEXTANT, 1),
	halfBlock: leaning(BLOSSOM_HALF_BLOCK, HALF_BLOCK, 2),
} as const;
const atRest = ({ most, frames }: LeaningBlossom) => frames[most] ?? [];

/** The text blossom's width in terminal columns. */
export const BLOSSOM_WIDTH = atRest(BLOSSOMS.sextant)[0]?.length ?? 0;
/** The blossom's height in terminal rows, in both media. */
export const BLOSSOM_HEIGHT = atRest(BLOSSOMS.sextant).length;
if (
	atRest(BLOSSOMS.halfBlock).length !== BLOSSOM_HEIGHT ||
	atRest(BLOSSOMS.halfBlock)[0]?.length !== BLOSSOM_WIDTH
) {
	throw new Error("threshold-sparrow: both blossoms must fill the same cells");
}

/**
 * Aurelian and iTerm2 paint the sextant block with their own box-drawing code
 * (iTermBoxDrawingBezierCurveFactory), so it is solid there whatever the font.
 * Elsewhere sextants depend on the font, so the blossom falls back to half blocks.
 */
export function drawsSextantsNatively(
	env: NodeJS.ProcessEnv = process.env,
): boolean {
	return (
		env.AURELIAN_EMBEDDED_TERMINAL === "1" || env.TERM_PROGRAM === "iTerm.app"
	);
}

/** An sRGB colour, a byte a channel. */
type RGB = readonly [number, number, number];

/** A truecolor foreground SGR as its RGB, or undefined for any other form. */
function rgbOf(sgr: string): RGB | undefined {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: match a truecolor SGR only
	const match = sgr.match(/^\x1b\[38;2;(\d+);(\d+);(\d+)m$/u);
	return match
		? [Number(match[1]), Number(match[2]), Number(match[3])]
		: undefined;
}

/**
 * The beak's orange, one for each ground. No theme carries an orange (their
 * warnings are ochre), so the beak keeps its own: bright on a dark ground,
 * deeper on a light one, where a bright orange washes out. Each is xterm's
 * nearest 256-colour orange where the theme is not truecolor.
 */
const BEAK_ORANGE = {
	dark: { rgb: [232, 131, 58], xterm: 208 },
	light: { rgb: [196, 94, 28], xterm: 166 },
} as const;

/**
 * The beak's orange for the current theme. A theme whose text ink is dark
 * sits on a light ground; where the ink is not truecolor, the theme's name
 * says which it is.
 */
export function beakFgAnsi(): string {
	const ink = rgbOf(theme.getFgAnsi("text"));
	if (!ink) {
		const { xterm } = isLightTheme() ? BEAK_ORANGE.light : BEAK_ORANGE.dark;
		return `\x1b[38;5;${xterm}m`;
	}
	const [r, g, b] = ink;
	const onLight = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5;
	const { rgb } = onLight ? BEAK_ORANGE.light : BEAK_ORANGE.dark;
	return `\x1b[38;2;${rgb.join(";")}m`;
}

function inkFg(ink: Ink): string {
	if (ink === "W") return theme.getFgAnsi("dim");
	if (ink === "S") return beakFgAnsi();
	if (ink === "K") return theme.getFgAnsi("muted");
	if (ink === "G") return theme.getFgAnsi("success");
	return theme.getFgAnsi("text");
}

/** A foreground SGR as the matching background SGR (truecolor and 256-colour). */
export function foregroundToBackground(sgr: string): string {
	return sgr.replace("[38;", "[48;");
}

function paint({ glyph, fg, bg }: Cell): string {
	if (!fg) return glyph;
	if (!bg) return `${inkFg(fg)}${glyph}\x1b[39m`;
	return `${inkFg(fg)}${foregroundToBackground(inkFg(bg))}${glyph}\x1b[39m\x1b[49m`;
}

function paintRow(cells: readonly Cell[] | undefined, width: number): string {
	return cells ? cells.map(paint).join("") : " ".repeat(width);
}

/**
 * The sparrow in text, in a pose: a headroom row (blank unless the bird is in
 * the air) and then SPARROW_TEXT_ROWS rows, each SPARROW_PIXELS.width
 * columns wide.
 */
export function renderSparrow(pose: BirdPose = BIRD_AT_REST): string[] {
	return toCells(
		"sparrow",
		posedSparrow(pose, HALF_BLOCK.rows),
		HALF_BLOCK,
	).map((cells) => paintRow(cells, SPARROW_PIXELS.width));
}

/** The sparrow as the start screen draws it. */
export interface ThresholdSparrow {
	/** The row above the sparrow its hop reaches: the banner's blank top line. */
	readonly headroom: string;
	/** The sparrow's own rows. Rows are each exactly `width` columns wide. */
	readonly rows: readonly string[];
	readonly width: number;
}

/** The sparrow in a pose: half-block text, SPARROW_TEXT_ROWS rows under its headroom. */
export function thresholdSparrow(
	pose: BirdPose = BIRD_AT_REST,
): ThresholdSparrow {
	const [headroom = "", ...rows] = renderSparrow(pose);
	return { headroom, rows, width: SPARROW_PIXELS.width };
}

/**
 * The blossom in text: BLOSSOM_HEIGHT rows, each exactly BLOSSOM_WIDTH
 * columns wide, leaning by `lean` (-1 to 1) of the most its medium allows.
 */
export function renderThresholdBlossom(
	options: { sextants?: boolean; lean?: number } = {},
): string[] {
	const blossom =
		(options.sextants ?? drawsSextantsNatively())
			? BLOSSOMS.sextant
			: BLOSSOMS.halfBlock;
	const lean = Math.max(-1, Math.min(1, options.lean ?? 0));
	const frame = blossom.frames[Math.round(lean * blossom.most) + blossom.most];
	return (frame ?? atRest(blossom)).map((cells) =>
		paintRow(cells, BLOSSOM_WIDTH),
	);
}

/** The blossom as the start screen draws it. */
export interface ThresholdBlossom {
	/** Rows of text, each exactly `width` columns wide. */
	readonly rows: readonly string[];
	readonly width: number;
}

/** The blossom, leaning by `lean` (-1 to 1) of the most its medium allows. */
export function thresholdBlossom(lean = 0): ThresholdBlossom {
	return { rows: renderThresholdBlossom({ lean }), width: BLOSSOM_WIDTH };
}
