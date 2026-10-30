import { theme } from "../theme/theme.js";

/**
 * The start screen's mark: two sparrows facing each other in the top-left
 * corner, the identity lines beside them, and a blossom on the far side of
 * the lines. The banner sets the three parts in a row (see thresholdMark).
 * The whole mark is text, so it renders in every terminal without an image
 * payload.
 *
 * Every part is a grid of pixels: B ink, W wing, K beak and petal, G leaf,
 * "." clear (the birds' eyes are clear on purpose, so they read in the
 * terminal's own background). A cell shape packs pixels into one terminal
 * cell, and a cell carries at most two colours (foreground and background).
 *
 * The birds are half-block pixels, two to a terminal row.
 */

/**
 * One sparrow of Paper concept 10 · A, "Dialogue": crown, eye notch, beak,
 * wing bar, dropped tail and two legs, looking right.
 */
const SPARROW_GRID = [
	"....BBB.",
	"...BB.BK",
	"..BBBBB.",
	".BBWWWB.",
	"B..BBBB.",
	"....B.B.",
] as const;

/** Its twin is its mirror image, so the two beaks face each other across a two-pixel gap. */
const TWINS_GRID = SPARROW_GRID.map(
	(row) => `${row}..${[...row].reverse().join("")}`,
);

/**
 * The blossom from the Folio twins (concept 12), sampled from its geometry:
 * five round petals on a ring around an ink eye (petal distance to petal
 * radius 3.7 : 2), a stem with one bend, a leaf. It rises a row above the
 * birds and stands on their toe line, the mirror-symmetric bloom centred on
 * its cells, with a clear column on either side.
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

type Ink = "B" | "W" | "K" | "G";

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
		if (!"BWKG".includes(ink)) {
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

/** The pair's width in terminal columns. */
export const TWINS_WIDTH = TWINS_GRID[0]?.length ?? 0;
const TWINS = toCells("twin sparrows", TWINS_GRID, HALF_BLOCK);
const BLOSSOMS = {
	sextant: toCells("blossom", BLOSSOM_SEXTANT, SEXTANT),
	halfBlock: toCells("blossom", BLOSSOM_HALF_BLOCK, HALF_BLOCK),
} as const;

/** The text blossom's width in terminal columns. */
export const BLOSSOM_WIDTH = BLOSSOMS.sextant[0]?.length ?? 0;
if (
	BLOSSOMS.halfBlock.length !== BLOSSOMS.sextant.length ||
	BLOSSOMS.halfBlock[0]?.length !== BLOSSOM_WIDTH ||
	BLOSSOMS.sextant.length < TWINS.length
) {
	throw new Error(
		"threshold-sparrow: both blossoms must fill the same cells, at least as tall as the birds",
	);
}

/** Rows the text blossom rises above the birds. */
export const BLOSSOM_RISE = BLOSSOMS.sextant.length - TWINS.length;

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

function inkFg(ink: Ink): string {
	if (ink === "W") return theme.getFgAnsi("dim");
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

/** The twin sparrows: one row per terminal row, each exactly TWINS_WIDTH columns wide. */
export function renderTwinSparrows(): string[] {
	return TWINS.map((cells) => paintRow(cells, TWINS_WIDTH));
}

/**
 * The blossom in text, BLOSSOM_RISE rows taller than the birds, each row
 * exactly BLOSSOM_WIDTH columns wide.
 */
export function renderThresholdBlossom(
	options: { sextants?: boolean } = {},
): string[] {
	const blossom =
		(options.sextants ?? drawsSextantsNatively())
			? BLOSSOMS.sextant
			: BLOSSOMS.halfBlock;
	return blossom.map((cells) => paintRow(cells, BLOSSOM_WIDTH));
}

/** The mark as the start screen draws it. */
export interface ThresholdMark {
	/** The twin sparrows, rows of text each exactly TWINS_WIDTH columns wide. */
	readonly birds: readonly string[];
	/** The blossom, from the head's first row: rows of text each exactly `width` columns wide. */
	readonly blossom: Readonly<{ rows: readonly string[]; width: number }>;
	/** The head row the birds and the identity lines start on: the blossom rises this far above them. */
	readonly birdRow: number;
}

export function thresholdMark(): ThresholdMark {
	return {
		birds: renderTwinSparrows(),
		blossom: { rows: renderThresholdBlossom(), width: BLOSSOM_WIDTH },
		birdRow: BLOSSOM_RISE,
	};
}
