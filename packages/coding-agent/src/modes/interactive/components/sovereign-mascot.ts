import * as fs from "node:fs";
import { join } from "node:path";
import { type Component, getCapabilities, Image, visibleWidth } from "@twin-sparrow/tui";
import { getPackageDir } from "../../../config.js";
import { theme } from "../theme/theme.js";

/**
 * SovereignMascotComponent renders the Twin Sparrow mark.
 * Primary: a stylized Typography mascot for a clean, tech-native feel.
 * Secondary: the repository mascot PNG for image-capable terminals.
 */
function hasConfiguredAurelianTerminalImageProtocol(): boolean {
	const protocol = process.env.AURELIAN_TERMINAL_IMAGES?.toLowerCase();
	return protocol === "iterm2" || protocol === "kitty";
}

function isITerm2ImageHost(): boolean {
	return Boolean(process.env.ITERM_SESSION_ID) || process.env.TERM_PROGRAM?.toLowerCase() === "iterm.app";
}

function shouldUseStartupImage(): boolean {
	if (process.env.TWIN_SPARROW_STARTUP_IMAGE === "1") {
		return true;
	}
	if (process.env.AURELIAN_EMBEDDED_TERMINAL === "1") {
		return hasConfiguredAurelianTerminalImageProtocol() || isITerm2ImageHost();
	}
	if (process.env.TWIN_SPARROW_STARTUP_IMAGE === "0") {
		return false;
	}
	return true;
}

export class SovereignMascotComponent implements Component {
	private static readonly IMAGE_WIDTH_CELLS = 20;
	private static readonly IMAGE_HEIGHT_CELLS = 5;

	// Stylized Typography Mascot - designed to be visually robust across all CLI hosts
	private static readonly TYPOGRAPHY_MASCOT = [
		"      .      ",
		"     / \\     ",
		"    / _ \\    ",
		"   | / \\ |   ",
		"   ||   ||   ",
		"   \\_/^\\_/   ",
		"    ' v '    ",
	];

	private image?: Image;
	private typographyLines: string[];
	private readonly allowImage: boolean;

	private resolveAssetPath(): string | undefined {
		const packageDir = getPackageDir();
		const possiblePaths = [
			// Prefer the startup-sized asset. The original PNG is much larger than the
			// 20×5-cell banner needs, and Aurelian/xterm still pays image-tile cost even
			// when the TUI avoids re-sending the payload during scroll-only renders.
			join(packageDir, "src", "modes", "interactive", "assets", "ASCII-TWIN-startup.png"),
			join(packageDir, "dist", "modes", "interactive", "assets", "ASCII-TWIN-startup.png"),
			join(packageDir, "modes", "interactive", "assets", "ASCII-TWIN-startup.png"),
			join(packageDir, "src", "modes", "interactive", "assets", "ASCII-TWIN.png"),
			join(packageDir, "dist", "modes", "interactive", "assets", "ASCII-TWIN.png"),
			join(packageDir, "modes", "interactive", "assets", "ASCII-TWIN.png"),
			join(packageDir, "../../ASCII-TWIN.png"),
			join(packageDir, "../ASCII-TWIN.png"),
			join(packageDir, "ASCII-TWIN.png"),
		];

		return possiblePaths.find((path) => fs.existsSync(path));
	}

	constructor(options: { allowImage?: boolean } = {}) {
		this.allowImage = options.allowImage ?? true;
		const caps = getCapabilities();
		const imagePath = this.resolveAssetPath();

		// Initialize Typography lines first to ensure we always have content
		this.typographyLines = SovereignMascotComponent.TYPOGRAPHY_MASCOT.map((line) => theme.fg("accent", line));

		// Attempt to load PNG if the terminal claims image capability.
		// Startup image emission can be disabled for hosts where inline-image painting is unstable.
		if (this.allowImage && shouldUseStartupImage() && caps.images && imagePath) {
			try {
				const data = fs.readFileSync(imagePath).toString("base64");
				this.image = new Image(
					data,
					"image/png",
					{ fallbackColor: (s) => theme.fg("dim", s) },
					{
						maxWidthCells: SovereignMascotComponent.IMAGE_WIDTH_CELLS,
						maxHeightCells: SovereignMascotComponent.IMAGE_HEIGHT_CELLS,
						filename: imagePath,
					},
				);
			} catch {
				// Silently fail, render() will use typographyLines
			}
		}
	}

	render(width: number): string[] {
		// If image is present, try to render it.
		// We'll also check if the image output is likely empty strings (silent failure).
		if (this.image) {
			const imageLines = this.image.render(width);
			const hasVisibleContent = imageLines.some((line) => line.trim().length > 0);

			if (hasVisibleContent) {
				return this.centerImageLines(imageLines, width);
			}
		}

		// Fallback to Typography Mascot if image is missing or renders empty
		return this.centerTextBlock(this.typographyLines, width);
	}

	invalidate(): void {
		this.image?.invalidate();
	}

	private centerImageLines(lines: string[], width: number): string[] {
		const outerPadding = Math.max(0, Math.floor((width - SovereignMascotComponent.IMAGE_WIDTH_CELLS) / 2));
		const trailingPadding = Math.max(0, width - outerPadding - SovereignMascotComponent.IMAGE_WIDTH_CELLS);
		return lines.map((line) => `${" ".repeat(outerPadding)}${line}${" ".repeat(trailingPadding)}`);
	}

	private centerTextBlock(lines: string[], width: number, blockWidth?: number): string[] {
		const contentWidth = blockWidth ?? lines.reduce((max, line) => Math.max(max, visibleWidth(line)), 0);
		const outerPadding = Math.max(0, Math.floor((width - contentWidth) / 2));

		return lines.map((line) => {
			const innerPadding = Math.max(0, Math.floor((contentWidth - visibleWidth(line)) / 2));
			const totalLeftPadding = outerPadding + innerPadding;
			const trailingPadding = Math.max(0, width - totalLeftPadding - visibleWidth(line));
			return `${" ".repeat(totalLeftPadding)}${line}${" ".repeat(trailingPadding)}`;
		});
	}
}
