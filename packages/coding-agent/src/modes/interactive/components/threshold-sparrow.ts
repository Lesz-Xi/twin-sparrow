import { theme } from "../theme/theme.js";

/**
 * The start screen's mark: a small pixel sparrow in the top-left corner,
 * three terminal rows tall beside the identity lines. It is drawn as text,
 * so it renders in every terminal (Aurelian embedded mode included) without
 * an image payload.
 *
 * Each grid row is one pixel row: B body, W wing, K beak, "." clear (the eye
 * is clear on purpose, so it reads in the terminal's own background). Two
 * pixel rows share one terminal row through the upper/lower half blocks.
 */
const SPARROW_GRID = [
	".....BBBB..",
	"....BB.BBKK",
	"...BBBBBBB.",
	".BBBWWWBBB.",
	"BB..BBBBB..",
	".....B..B..",
] as const;

type Pixel = "B" | "W" | "K" | ".";

export const SPARROW_WIDTH = SPARROW_GRID[0].length;
export const SPARROW_HEIGHT = Math.ceil(SPARROW_GRID.length / 2);

function pixelFg(pixel: Exclude<Pixel, ".">): string {
	if (pixel === "W") return theme.getFgAnsi("dim");
	if (pixel === "K") return theme.getFgAnsi("muted");
	return theme.getFgAnsi("text");
}

/** A foreground SGR as the matching background SGR (truecolor and 256-colour). */
export function foregroundToBackground(sgr: string): string {
	return sgr.replace("[38;", "[48;");
}

function cell(top: Pixel, bottom: Pixel): string {
	if (top === "." && bottom === ".") return " ";
	if (bottom === ".") return `${pixelFg(top as Exclude<Pixel, ".">)}▀\x1b[39m`;
	if (top === ".") return `${pixelFg(bottom)}▄\x1b[39m`;
	if (top === bottom) return `${pixelFg(top)}█\x1b[39m`;
	return `${pixelFg(top)}${foregroundToBackground(pixelFg(bottom))}▀\x1b[39m\x1b[49m`;
}

/** SPARROW_HEIGHT terminal rows, each exactly SPARROW_WIDTH columns wide. */
export function renderThresholdSparrow(): string[] {
	const rows: string[] = [];
	for (let y = 0; y < SPARROW_GRID.length; y += 2) {
		const top = SPARROW_GRID[y] ?? "";
		const bottom = SPARROW_GRID[y + 1] ?? "";
		let line = "";
		for (let x = 0; x < SPARROW_WIDTH; x += 1) {
			line += cell((top[x] ?? ".") as Pixel, (bottom[x] ?? ".") as Pixel);
		}
		rows.push(line);
	}
	return rows;
}
