import chalk from "chalk";

export type TwinTerminalTone =
	| "default"
	| "muted"
	| "accent"
	| "success"
	| "warning"
	| "danger"
	| "inverse";
export type TwinTerminalSurface = "base" | "panel" | "sunken" | "elevated";
export type TwinStyle = (text: string) => string;

export type TwinTerminalTextPalette = Readonly<
	Record<TwinTerminalTone, TwinStyle>
>;
export type TwinTerminalBackgroundPalette = Readonly<
	Record<TwinTerminalSurface, TwinStyle>
>;

export interface TwinTerminalPalette {
	readonly foreground: string;
	readonly background: string;
	readonly border: string;
	readonly focusRing: string;
	readonly text: TwinTerminalTextPalette;
	readonly backgroundStyle: TwinTerminalBackgroundPalette;
}

export interface TwinTerminalTheme {
	readonly name: string;
	readonly doctrine: readonly string[];
	readonly palette: TwinTerminalPalette;
}

const passThrough: TwinStyle = (text: string) => text;
const foreground =
	(hex: string): TwinStyle =>
	(text: string) =>
		chalk.hex(hex)(text);
const background =
	(hex: string): TwinStyle =>
	(text: string) =>
		chalk.bgHex(hex)(text);

export const TWIN_AURA_THEME: TwinTerminalTheme = {
	name: "twin-aura",
	doctrine: [
		"Product structure stays legible before surface refinement.",
		"Japanese-adjacent restraint appears through interval, quiet contrast, and material calm.",
		"Terminal UI inherits shadcn semantics as tokens, not React runtime components.",
	],
	palette: {
		foreground: "#e8e2d6",
		background: "#151412",
		border: "#5d5a52",
		focusRing: "#d9a441",
		text: {
			default: foreground("#e8e2d6"),
			muted: foreground("#9f998d"),
			accent: foreground("#d9a441"),
			success: foreground("#8fbf8f"),
			warning: foreground("#d7b56d"),
			danger: foreground("#d17b73"),
			inverse: chalk.black,
		},
		backgroundStyle: {
			base: passThrough,
			panel: background("#1b1a17"),
			sunken: background("#11100e"),
			elevated: background("#24221e"),
		},
	},
};

export const TWIN_DEFAULT_THEME = TWIN_AURA_THEME;
