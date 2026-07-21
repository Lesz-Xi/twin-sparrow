import * as fs from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import {
	type Component,
	getCapabilities,
	Image,
	visibleWidth,
} from "@twin-sparrow/tui";
import { getPackageDir } from "../../../config.js";
import { theme } from "../theme/theme.js";

const cjsRequire = createRequire(import.meta.url);

type PhotonImageLike = {
	get_width(): number;
	get_height(): number;
	get_raw_pixels(): Uint8Array;
	free(): void;
};

type PhotonModuleLike = {
	PhotonImage: {
		new_from_byteslice(bytes: Uint8Array): PhotonImageLike;
	};
};

type RasterSource = {
	width: number;
	height: number;
	pixels: Uint8Array;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return (
		(typeof value === "object" && value !== null) || typeof value === "function"
	);
}

function getPhotonModule(): PhotonModuleLike | undefined {
	try {
		const candidate: unknown = cjsRequire("@silvia-odwyer/photon-node");
		if (!isRecord(candidate)) return undefined;
		const photonImage = candidate.PhotonImage;
		if (!isRecord(photonImage)) return undefined;
		const newFromByteslice = photonImage.new_from_byteslice;
		if (typeof newFromByteslice !== "function") return undefined;
		return candidate as PhotonModuleLike;
	} catch {
		return undefined;
	}
}

/**
 * SovereignMascotComponent renders the Twin Sparrow mark.
 *
 * Standalone image-capable terminals may use Kitty/iTerm2 inline images.
 * Aurelian embedded terminal can use a managed inline PNG path: Twin-Sparrow TUI
 * emits the mascot image once, owns the component lifecycle, and reserves the same
 * rows afterward so sidebar resize does not stamp duplicate image planes.
 */
function isAurelianEmbeddedTerminal(): boolean {
	return process.env.AURELIAN_EMBEDDED_TERMINAL === "1";
}

function shouldUseInlineStartupImage(): boolean {
	if (process.env.TWIN_SPARROW_STARTUP_IMAGE === "0") {
		return false;
	}
	if (isAurelianEmbeddedTerminal()) {
		const protocol = process.env.AURELIAN_TERMINAL_IMAGES?.toLowerCase();
		return protocol === "kitty" || protocol === "iterm2";
	}
	if (process.env.TWIN_SPARROW_STARTUP_IMAGE === "1") {
		return true;
	}
	return true;
}

export class SovereignMascotComponent implements Component {
	// Inline image sizing for standalone image-capable terminals.
	private static readonly IMAGE_WIDTH_CELLS = 16;
	private static readonly IMAGE_HEIGHT_CELLS = 6;

	// Text-cell raster sizing remains as a last-resort fallback if the real PNG cannot
	// be decoded/emitted. It is not the primary embedded experience.
	private static readonly RASTER_MAX_WIDTH_CELLS = 28;
	private static readonly RASTER_MIN_WIDTH_CELLS = 8;
	private static readonly RASTER_INK_THRESHOLD = 0.16;

	// Stylized Typography Mascot - last-resort fallback for tiny/unsafe terminals.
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
	private rasterSource?: RasterSource;
	private readonly rasterLineCache = new Map<number, string[]>();
	private emittedManagedAurelianInlineImage = false;
	private managedAurelianInlineImageRows = 0;
	private managedAurelianInlineImageWidth: number | undefined;
	private managedAurelianInlineImageLines: string[] | undefined;
	private typographyLines: string[];
	private readonly allowImage: boolean;

	private resolveAssetPath(): string | undefined {
		const packageDir = getPackageDir();
		const possiblePaths = [
			// Prefer the startup-sized asset. The original PNG is much larger than the
			// banner needs, and Aurelian/xterm pays image-plane cost even when the TUI
			// avoids re-sending the payload during scroll-only renders.
			join(
				packageDir,
				"src",
				"modes",
				"interactive",
				"assets",
				"ASCII-TWIN-startup.png",
			),
			join(
				packageDir,
				"dist",
				"modes",
				"interactive",
				"assets",
				"ASCII-TWIN-startup.png",
			),
			join(
				packageDir,
				"modes",
				"interactive",
				"assets",
				"ASCII-TWIN-startup.png",
			),
			join(
				packageDir,
				"src",
				"modes",
				"interactive",
				"assets",
				"ASCII-TWIN.png",
			),
			join(
				packageDir,
				"dist",
				"modes",
				"interactive",
				"assets",
				"ASCII-TWIN.png",
			),
			join(packageDir, "modes", "interactive", "assets", "ASCII-TWIN.png"),
			join(packageDir, "../../ASCII-TWIN.png"),
			join(packageDir, "../ASCII-TWIN.png"),
			join(packageDir, "ASCII-TWIN.png"),
		];

		return possiblePaths.find((path) => fs.existsSync(path));
	}

	private loadRasterSource(imagePath: string): RasterSource | undefined {
		const photon = getPhotonModule();
		if (!photon) return undefined;

		let image: PhotonImageLike | undefined;
		try {
			image = photon.PhotonImage.new_from_byteslice(fs.readFileSync(imagePath));
			const width = image.get_width();
			const height = image.get_height();
			const pixels = image.get_raw_pixels();
			if (width <= 0 || height <= 0 || pixels.length < width * height * 4) {
				return undefined;
			}
			return { width, height, pixels: new Uint8Array(pixels) };
		} catch {
			return undefined;
		} finally {
			image?.free();
		}
	}

	constructor(options: { allowImage?: boolean } = {}) {
		this.allowImage = options.allowImage ?? true;
		const caps = getCapabilities();
		const imagePath = this.resolveAssetPath();

		// Initialize Typography lines first to ensure we always have content.
		this.typographyLines = SovereignMascotComponent.TYPOGRAPHY_MASCOT.map(
			(line) => theme.fg("accent", line),
		);

		if (
			imagePath &&
			(!this.allowImage || !shouldUseInlineStartupImage() || !caps.images)
		) {
			this.rasterSource = this.loadRasterSource(imagePath);
		}

		// Standalone image terminals only. Aurelian embedded defaults to images:null
		// (raster/text banner) unless AURELIAN_TERMINAL_IMAGES opts into Kitty/iTerm —
		// dual-owning a host image plane with TUI full-clears causes mascot flicker.
		if (
			this.allowImage &&
			shouldUseInlineStartupImage() &&
			caps.images &&
			imagePath
		) {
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
				// Silently fail, render() will use raster/typography fallback.
			}
		}
	}

	render(width: number): string[] {
		// If a real terminal image is present, try it first. In Aurelian embedded mode we
		// emit the PNG only once. Subsequent renders reserve the same vertical cells without
		// resending image escape payloads, preventing sidebar-resize duplicates while keeping
		// the original PNG visible as the host-retained image plane.
		if (this.image) {
			const imageLines = this.renderInlineImageLines(width);
			const hasVisibleContent = imageLines.some(
				(line) => line.trim().length > 0,
			);

			if (hasVisibleContent || imageLines.length > 0) {
				return this.centerImageLines(imageLines, width);
			}
		}

		const rasterLines = this.renderRasterLines(width);
		if (rasterLines.length > 0) {
			return this.centerTextBlock(rasterLines, width);
		}

		return this.centerTextBlock(this.typographyLines, width);
	}

	invalidate(): void {
		// Keep Image component identity/id; only drop line cache so geometry can recompute.
		// Full reset of managed-emit flags only on true host resize (prepareForTerminalResize).
		this.image?.invalidate();
		this.rasterLineCache.clear();
	}

	/**
	 * Sidebar open/close changes terminal columns often without changing the mascot's
	 * fixed image cell budget (16×6). Hard re-arming on every resize re-encodes the PNG
	 * and restacks the Kitty/iTerm plane — the brown-flash flicker Chief sees.
	 * Soft path: keep emit-once payload; full redraw re-places the same sequence.
	 * Hard path: only when the image cell budget actually changes (very narrow terminals).
	 */
	prepareForTerminalResize(): void {
		const cols =
			typeof process !== "undefined" &&
			typeof process.stdout?.columns === "number"
				? process.stdout.columns
				: 80;
		const imageBudget = this.imageCellBudget(cols);
		if (
			this.emittedManagedAurelianInlineImage &&
			this.managedAurelianInlineImageWidth === imageBudget &&
			this.managedAurelianInlineImageLines &&
			this.managedAurelianInlineImageRows > 0
		) {
			// Width-only relayout (sidebar) — keep Kitty/iTerm payload stable.
			this.rasterLineCache.clear();
			return;
		}
		// Geometry actually changed — re-arm emit for new cell budget.
		this.image?.invalidate();
		this.emittedManagedAurelianInlineImage = false;
		this.managedAurelianInlineImageRows = 0;
		this.managedAurelianInlineImageWidth = undefined;
		this.managedAurelianInlineImageLines = undefined;
		this.rasterLineCache.clear();
	}

	private imageCellBudget(terminalWidth: number): number {
		return Math.min(
			SovereignMascotComponent.IMAGE_WIDTH_CELLS,
			Math.max(1, terminalWidth - 2),
		);
	}

	private renderInlineImageLines(width: number): string[] {
		if (!this.image) return [];
		// Cache by image cell budget, not full terminal width — sidebar toggles change
		// columns but keep the same 16-cell mascot geometry (and the same payload).
		const imageBudget = this.imageCellBudget(width);
		if (
			this.emittedManagedAurelianInlineImage &&
			this.managedAurelianInlineImageRows > 0 &&
			this.managedAurelianInlineImageWidth === imageBudget &&
			this.managedAurelianInlineImageLines
		) {
			return this.managedAurelianInlineImageLines;
		}
		const lines = this.image.render(width);
		this.managedAurelianInlineImageRows = Math.max(1, lines.length);
		this.managedAurelianInlineImageWidth = imageBudget;
		this.managedAurelianInlineImageLines = lines;
		this.emittedManagedAurelianInlineImage = lines.some(
			(line) => line.trim().length > 0,
		);
		return lines;
	}

	private renderRasterLines(width: number): string[] {
		const source = this.rasterSource;
		if (!source) return [];
		const targetWidth = Math.max(
			SovereignMascotComponent.RASTER_MIN_WIDTH_CELLS,
			Math.min(width, SovereignMascotComponent.RASTER_MAX_WIDTH_CELLS),
		);
		const cached = this.rasterLineCache.get(targetWidth);
		if (cached) return cached;

		const dotColumns = targetWidth * 2;
		const targetRows = Math.max(
			1,
			Math.ceil((source.height * dotColumns) / (source.width * 4)),
		);
		const rawLines: string[] = [];
		for (let row = 0; row < targetRows; row++) {
			let line = "";
			for (let col = 0; col < targetWidth; col++) {
				let mask = 0;
				for (let dotY = 0; dotY < 4; dotY++) {
					for (let dotX = 0; dotX < 2; dotX++) {
						const sourceX = Math.min(
							source.width - 1,
							Math.floor(((col * 2 + dotX + 0.5) / dotColumns) * source.width),
						);
						const sourceY = Math.min(
							source.height - 1,
							Math.floor(
								((row * 4 + dotY + 0.5) / (targetRows * 4)) * source.height,
							),
						);
						if (this.isInk(source, sourceX, sourceY)) {
							mask |= SovereignMascotComponent.brailleBit(dotX, dotY);
						}
					}
				}
				line += mask === 0 ? " " : String.fromCharCode(0x2800 + mask);
			}
			rawLines.push(line);
		}

		const trimmed = this.trimBlankLines(rawLines);
		const rendered = trimmed.map((line) => theme.fg("dim", line));
		this.rasterLineCache.set(targetWidth, rendered);
		return rendered;
	}

	private static brailleBit(dotX: number, dotY: number): number {
		if (dotX === 0) {
			return dotY === 3 ? 0x40 : 1 << dotY;
		}
		return dotY === 3 ? 0x80 : 1 << (dotY + 3);
	}

	private isInk(source: RasterSource, x: number, y: number): boolean {
		const offset = (y * source.width + x) * 4;
		const red = source.pixels[offset] ?? 255;
		const green = source.pixels[offset + 1] ?? 255;
		const blue = source.pixels[offset + 2] ?? 255;
		const alpha = source.pixels[offset + 3] ?? 0;
		const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
		const opacity = alpha / 255;
		return (
			opacity * (1 - luminance) >= SovereignMascotComponent.RASTER_INK_THRESHOLD
		);
	}

	private trimBlankLines(lines: string[]): string[] {
		let start = 0;
		let end = lines.length;
		while (start < end && (lines[start]?.trim().length ?? 0) === 0) start++;
		while (end > start && (lines[end - 1]?.trim().length ?? 0) === 0) end--;
		return lines.slice(start, end);
	}

	private centerImageLines(lines: string[], width: number): string[] {
		const outerPadding = Math.max(
			0,
			Math.floor((width - SovereignMascotComponent.IMAGE_WIDTH_CELLS) / 2),
		);
		const trailingPadding = Math.max(
			0,
			width - outerPadding - SovereignMascotComponent.IMAGE_WIDTH_CELLS,
		);
		return lines.map(
			(line) =>
				`${" ".repeat(outerPadding)}${line}${" ".repeat(trailingPadding)}`,
		);
	}

	private centerTextBlock(
		lines: string[],
		width: number,
		blockWidth?: number,
	): string[] {
		const contentWidth =
			blockWidth ??
			lines.reduce((max, line) => Math.max(max, visibleWidth(line)), 0);
		const outerPadding = Math.max(0, Math.floor((width - contentWidth) / 2));

		return lines.map((line) => {
			const innerPadding = Math.max(
				0,
				Math.floor((contentWidth - visibleWidth(line)) / 2),
			);
			const totalLeftPadding = outerPadding + innerPadding;
			const trailingPadding = Math.max(
				0,
				width - totalLeftPadding - visibleWidth(line),
			);
			return `${" ".repeat(totalLeftPadding)}${line}${" ".repeat(trailingPadding)}`;
		});
	}
}
