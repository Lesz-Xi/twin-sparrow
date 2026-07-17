/**
 * Component for displaying bash command execution with streaming output.
 */

import {
	type Component,
	Container,
	Loader,
	Spacer,
	Text,
	type TUI,
	visibleWidth,
	wrapTextWithAnsi,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	type TruncationResult,
	truncateTail,
} from "../../../core/tools/truncate.js";
import { theme } from "../theme/theme.js";
import { DynamicBorder } from "./dynamic-border.js";
import { keyHint, keyText } from "./keybinding-hints.js";
import { truncateToVisualLines } from "./visual-truncate.js";

// Preview line limit when not expanded (matches tool execution behavior)
const PREVIEW_LINES = 20;

export class BashExecutionComponent extends Container {
	private command: string;
	private outputLines: string[] = [];
	private status: "running" | "complete" | "cancelled" | "error" = "running";
	private exitCode: number | undefined = undefined;
	private loader: Loader;
	private truncationResult?: TruncationResult;
	private fullOutputPath?: string;
	private expanded = false;
	private contentContainer: Container;
	// Incremental rendering pipeline for the expanded ("show all lines") body.
	// Streamed output can grow to DEFAULT_MAX_LINES (2000 lines / 50KB). The
	// original code re-ran theme.fg() styling AND word-wrapped the ENTIRE
	// accumulated output — inside a fresh Text instance — on every single
	// appendOutput() chunk: O(total lines) work paid repeatedly as a verbose
	// command streamed, growing toward ~46ms per chunk near the cap (measured).
	// Since Node is single-threaded, that synchronous cost blocked the whole
	// TUI, including scroll input, for the duration — the reported lag.
	//
	// Word-wrapping is line-independent here: theme.fg() closes its own ANSI
	// codes per line, so wrapping a new line never depends on its neighbors.
	// That lets both styling AND wrapping happen incrementally — only the
	// newly arrived lines are ever styled or wrapped; old visual lines are
	// reused byte-for-byte.
	private expandedStyledLines: string[] = [];
	private expandedStyledSourceCount = 0;
	private expandedStyledLastRawLine: string | undefined;
	// Pre-wrapped visual lines (leading "" is the blank separator row that used
	// to come from the Text component's "\n" prefix).
	private expandedVisualLines: string[] = [""];
	private expandedVisualLinesWidth = -1;
	private expandedVisualLinesStyledCount = 0;
	// Stable render target — persisted so nothing discards the caches above.
	private expandedRenderable: Component | undefined;

	constructor(command: string, ui: TUI, excludeFromContext = false) {
		super();
		this.command = command;

		// Use dim border for excluded-from-context commands (!! prefix)
		const colorKey = excludeFromContext ? "dim" : "bashMode";
		const borderColor = (str: string) => theme.fg(colorKey, str);

		// Add spacer
		this.addChild(new Spacer(1));

		// Top border
		this.addChild(new DynamicBorder(borderColor));

		// Content container (holds dynamic content between borders)
		this.contentContainer = new Container();
		this.addChild(this.contentContainer);

		// Command header
		const header = new Text(
			theme.fg(colorKey, theme.bold(`$ ${command}`)),
			1,
			0,
		);
		this.contentContainer.addChild(header);

		// Loader
		this.loader = new Loader(
			ui,
			(spinner) => theme.fg(colorKey, spinner),
			(text) => theme.fg("muted", text),
			`Running... (${keyText("tui.select.cancel")} to cancel)`, // Plain text for loader
		);
		this.contentContainer.addChild(this.loader);

		// Bottom border
		this.addChild(new DynamicBorder(borderColor));
	}

	/**
	 * Set whether the output is expanded (shows full output) or collapsed (preview only).
	 */
	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
		this.updateDisplay();
	}

	override invalidate(): void {
		super.invalidate();
		// invalidate() signals something OUTSIDE this component's own tracked
		// state may have changed (theme, settings). theme.fg() bakes in the
		// CURRENT theme's color codes, so both caches below must be forced to
		// rebuild fully — or a theme change while a row is expanded would keep
		// showing stale-themed output (the append-only fast path would see no
		// new raw lines and skip restyling/rewrapping entirely).
		this.expandedStyledSourceCount = 0;
		this.expandedStyledLastRawLine = undefined;
		this.expandedVisualLinesStyledCount = 0;
		this.expandedVisualLinesWidth = -1;
		this.updateDisplay();
	}

	appendOutput(chunk: string): void {
		// Strip ANSI codes and normalize line endings
		// Note: binary data is already sanitized in tui-renderer.ts executeBashCommand
		const clean = stripAnsi(chunk).replace(/\r\n/g, "\n").replace(/\r/g, "\n");

		// Append to output lines
		const newLines = clean.split("\n");
		if (this.outputLines.length > 0 && newLines.length > 0) {
			// Append first chunk to last line (incomplete line continuation)
			this.outputLines[this.outputLines.length - 1] += newLines[0];
			this.outputLines.push(...newLines.slice(1));
		} else {
			this.outputLines.push(...newLines);
		}

		this.updateDisplay();
	}

	setComplete(
		exitCode: number | undefined,
		cancelled: boolean,
		truncationResult?: TruncationResult,
		fullOutputPath?: string,
	): void {
		this.exitCode = exitCode;
		this.status = cancelled
			? "cancelled"
			: exitCode !== 0 && exitCode !== undefined && exitCode !== null
				? "error"
				: "complete";
		this.truncationResult = truncationResult;
		this.fullOutputPath = fullOutputPath;

		// Stop loader
		this.loader.stop();

		this.updateDisplay();
	}

	/**
	 * Style the expanded body's raw lines incrementally (theme.fg()). Width is
	 * not known at updateDisplay() time, so wrapping happens separately, at
	 * render time, in getExpandedVisualLines().
	 *
	 * - Unchanged since the last build (e.g. an invalidate() cascade with no
	 *   new output): no work.
	 * - Append-only growth (the common case while a command streams): style
	 *   only the newly arrived tail and extend the cache.
	 * - Anything else (first build, or the tail-truncation window shifted
	 *   because output passed DEFAULT_MAX_LINES/DEFAULT_MAX_BYTES and dropped
	 *   older lines): restyle from scratch — correctness over the cache.
	 */
	private updateExpandedStyledLines(availableLines: string[]): void {
		const lastRaw = availableLines[availableLines.length - 1];
		if (
			availableLines.length === this.expandedStyledSourceCount &&
			lastRaw === this.expandedStyledLastRawLine
		) {
			return;
		}
		const canExtend =
			this.expandedStyledSourceCount > 0 &&
			availableLines.length >= this.expandedStyledSourceCount &&
			availableLines[this.expandedStyledSourceCount - 1] ===
				this.expandedStyledLastRawLine;
		if (canExtend) {
			for (let i = this.expandedStyledSourceCount; i < availableLines.length; i++) {
				this.expandedStyledLines.push(theme.fg("muted", availableLines[i]!));
			}
		} else {
			this.expandedStyledLines = availableLines.map((line) =>
				theme.fg("muted", line),
			);
			// The styled-lines array was rebuilt wholesale — any previously
			// wrapped visual lines are now stale and must be rewrapped in full.
			this.expandedVisualLinesStyledCount = 0;
			this.expandedVisualLinesWidth = -1;
		}
		this.expandedStyledSourceCount = availableLines.length;
		this.expandedStyledLastRawLine = lastRaw;
	}

	/**
	 * Word-wrap + margin/pad the styled lines to `width`, incrementally, in one
	 * pass — producing lines ready to emit directly. Each styled line's wrap is
	 * independent of its neighbors (theme.fg() closes its own ANSI codes), so
	 * only newly-styled lines are ever processed; already-finished lines are
	 * reused untouched. Padding was originally a SEPARATE unconditional
	 * `.map()` over the whole array on every render() call — cheap per line,
	 * but paid on the full accumulated total every time, which is what turned
	 * a single interleaved re-render (another component's tick, a scroll)
	 * during a long stream back into O(total lines) work. Folding it into this
	 * same incremental loop closes that gap. A width change forces a full
	 * rebuild (a real, infrequent resize cost) since every existing line is
	 * now wrapped/padded to the wrong width.
	 */
	private getExpandedVisualLines(width: number): string[] {
		const contentWidth = Math.max(1, width - 2); // Text-equivalent paddingX=1 each side
		const padAndMargin = (line: string): string => {
			const withMargins = ` ${line} `;
			const pad = Math.max(0, width - visibleWidth(withMargins));
			return pad > 0 ? withMargins + " ".repeat(pad) : withMargins;
		};
		if (this.expandedVisualLinesWidth !== width) {
			this.expandedVisualLines = [
				padAndMargin(""),
				...this.expandedStyledLines.flatMap((line) =>
					wrapTextWithAnsi(line, contentWidth).map(padAndMargin),
				),
			];
			this.expandedVisualLinesWidth = width;
			this.expandedVisualLinesStyledCount = this.expandedStyledLines.length;
			return this.expandedVisualLines;
		}
		for (
			let i = this.expandedVisualLinesStyledCount;
			i < this.expandedStyledLines.length;
			i++
		) {
			this.expandedVisualLines.push(
				...wrapTextWithAnsi(this.expandedStyledLines[i]!, contentWidth).map(
					padAndMargin,
				),
			);
		}
		this.expandedVisualLinesStyledCount = this.expandedStyledLines.length;
		return this.expandedVisualLines;
	}

	private renderExpandedBody(width: number): string[] {
		return this.getExpandedVisualLines(width);
	}

	private updateDisplay(): void {
		// Apply truncation for LLM context limits (same limits as bash tool)
		const fullOutput = this.outputLines.join("\n");
		const contextTruncation = truncateTail(fullOutput, {
			maxLines: DEFAULT_MAX_LINES,
			maxBytes: DEFAULT_MAX_BYTES,
		});

		// Get the lines to potentially display (after context truncation)
		const availableLines = contextTruncation.content
			? contextTruncation.content.split("\n")
			: [];

		// Apply preview truncation based on expanded state
		const previewLogicalLines = availableLines.slice(-PREVIEW_LINES);
		const hiddenLineCount = availableLines.length - previewLogicalLines.length;

		// Rebuild content container
		this.contentContainer.clear();

		// Command header
		const header = new Text(
			theme.fg("bashMode", theme.bold(`$ ${this.command}`)),
			1,
			0,
		);
		this.contentContainer.addChild(header);

		// Output
		if (availableLines.length > 0) {
			if (this.expanded) {
				// Show all lines — style incrementally now (updateExpandedStyledLines);
				// wrapping happens lazily at render time (width isn't known here) via
				// the persisted expandedRenderable, which reuses the same instance
				// across updateDisplay() calls instead of discarding a Text component
				// (and its cache) every time.
				this.updateExpandedStyledLines(availableLines);
				this.expandedRenderable ??= {
					render: (width: number) => this.renderExpandedBody(width),
					invalidate: () => {
						this.expandedVisualLinesStyledCount = 0;
						this.expandedVisualLinesWidth = -1;
					},
				};
				this.contentContainer.addChild(this.expandedRenderable);
			} else {
				// Use shared visual truncation utility with width-aware caching
				const styledOutput = previewLogicalLines
					.map((line) => theme.fg("muted", line))
					.join("\n");
				const styledInput = `\n${styledOutput}`;
				let cachedWidth: number | undefined;
				let cachedLines: string[] | undefined;
				this.contentContainer.addChild({
					render: (width: number) => {
						if (cachedLines === undefined || cachedWidth !== width) {
							const result = truncateToVisualLines(
								styledInput,
								PREVIEW_LINES,
								width,
								1,
							);
							cachedLines = result.visualLines;
							cachedWidth = width;
						}
						return cachedLines ?? [];
					},
					invalidate: () => {
						cachedWidth = undefined;
						cachedLines = undefined;
					},
				});
			}
		}

		// Loader or status
		if (this.status === "running") {
			this.contentContainer.addChild(this.loader);
		} else {
			const statusParts: string[] = [];

			// Show how many lines are hidden (collapsed preview)
			if (hiddenLineCount > 0) {
				if (this.expanded) {
					statusParts.push(`(${keyHint("app.tools.expand", "to collapse")})`);
				} else {
					statusParts.push(
						`${theme.fg("muted", `... ${hiddenLineCount} more lines`)} (${keyHint("app.tools.expand", "to expand")})`,
					);
				}
			}

			if (this.status === "cancelled") {
				statusParts.push(theme.fg("warning", "(cancelled)"));
			} else if (this.status === "error") {
				statusParts.push(theme.fg("error", `(exit ${this.exitCode})`));
			}

			// Add truncation warning (context truncation, not preview truncation)
			const wasTruncated =
				this.truncationResult?.truncated || contextTruncation.truncated;
			if (wasTruncated && this.fullOutputPath) {
				statusParts.push(
					theme.fg(
						"warning",
						`Output truncated. Full output: ${this.fullOutputPath}`,
					),
				);
			}

			if (statusParts.length > 0) {
				this.contentContainer.addChild(
					new Text(`\n${statusParts.join("\n")}`, 1, 0),
				);
			}
		}
	}

	/**
	 * Get the raw output for creating BashExecutionMessage.
	 */
	getOutput(): string {
		return this.outputLines.join("\n");
	}

	/**
	 * Get the command that was executed.
	 */
	getCommand(): string {
		return this.command;
	}
}
