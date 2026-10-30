import type { TUI } from "../tui.js";
import { visibleWidth } from "../utils.js";
import { Text } from "./text.js";

const DEFAULT_FRAMES = [
	"⠋",
	"⠙",
	"⠹",
	"⠸",
	"⠼",
	"⠴",
	"⠦",
	"⠧",
	"⠇",
	"⠏",
] as const;
const DEFAULT_INTERVAL_MS = 80;

/** Fixed-width ellipsis steps so the label never shifts horizontally. */
const ELLIPSIS_DOT_FRAMES = ["   ", ".  ", ".. ", "..."] as const;
/** Target cadence for one step of the trailing-dot animation (~seijaku). */
const DEFAULT_DOT_INTERVAL_MS = 420;

export type LoaderOptions = {
	/** Spinner / morph frames. Defaults to braille spinner. */
	frames?: readonly string[];
	/** Frame-aligned narrower text frames when the status would wrap. */
	fallbackFrames?: readonly string[];
	/** Frame cadence in ms. Defaults to 80. */
	intervalMs?: number;
	/**
	 * Animate trailing `...` on the message (Working. → Working.. → Working...).
	 * Defaults to true when the message contains an ellipsis.
	 */
	animateDots?: boolean;
	/** Cadence for each ellipsis step in ms. Defaults to ~420. */
	dotIntervalMs?: number;
};

/**
 * Loader component that cycles frames on an interval.
 * Default: braille spinner @ 80ms. Pass frames/intervalMs for custom morphs.
 * Optional trailing-dot animation on messages that contain `...`.
 */
export class Loader extends Text {
	private frames: readonly string[];
	private fallbackFrames: readonly string[] | undefined;
	private intervalMs: number;
	private currentFrame = 0;
	private intervalId: NodeJS.Timeout | null = null;
	private ui: TUI | null = null;
	private animateDots: boolean;
	private dotsEveryN: number;
	private currentDot = 0;
	private tickCount = 0;
	private messagePrefix: string;
	private messageSuffix: string;
	private lastPaintedLine: string | undefined;
	private lastFormattedWidth: number | undefined;

	constructor(
		ui: TUI,
		// Shared tick and content width let formatters adapt without owning a timer.
		// Existing unary formatters remain valid.
		private spinnerColorFn: (
			str: string,
			elapsedMs: number,
			width: number,
		) => string,
		private messageColorFn: (
			str: string,
			elapsedMs: number,
			width: number,
		) => string,
		private message: string = "Loading...",
		options?: LoaderOptions,
	) {
		super("", 1, 0);
		this.ui = ui;
		this.frames =
			options?.frames && options.frames.length > 0
				? options.frames
				: DEFAULT_FRAMES;
		this.fallbackFrames = options?.fallbackFrames?.length
			? options.fallbackFrames
			: undefined;
		this.intervalMs =
			options?.intervalMs !== undefined && options.intervalMs > 0
				? options.intervalMs
				: DEFAULT_INTERVAL_MS;
		const parsed = parseEllipsisMessage(this.message);
		this.messagePrefix = parsed.prefix;
		this.messageSuffix = parsed.suffix;
		this.animateDots =
			options?.animateDots !== undefined
				? options.animateDots
				: parsed.hasEllipsis;
		const dotIntervalMs =
			options?.dotIntervalMs !== undefined && options.dotIntervalMs > 0
				? options.dotIntervalMs
				: DEFAULT_DOT_INTERVAL_MS;
		this.dotsEveryN = Math.max(1, Math.round(dotIntervalMs / this.intervalMs));
		this.start();
	}

	render(width: number): string[] {
		// Resize re-evaluates styling without advancing the shared animation clock.
		if (width !== this.lastFormattedWidth) this.formatDisplay(width);
		return ["", ...super.render(width)];
	}

	invalidate(): void {
		super.invalidate();
		this.lastFormattedWidth = undefined;
	}

	start() {
		if (this.intervalId) return;
		this.updateDisplay();
		this.intervalId = setInterval(() => {
			this.currentFrame = (this.currentFrame + 1) % this.frames.length;
			this.tickCount += 1;
			if (this.animateDots && this.tickCount % this.dotsEveryN === 0) {
				this.currentDot = (this.currentDot + 1) % ELLIPSIS_DOT_FRAMES.length;
			}
			this.updateDisplay();
		}, this.intervalMs);
	}

	stop() {
		if (this.intervalId) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
	}

	setMessage(message: string) {
		this.message = message;
		const parsed = parseEllipsisMessage(message);
		this.messagePrefix = parsed.prefix;
		this.messageSuffix = parsed.suffix;
		// Keep animateDots preference; re-enable when message gains an ellipsis
		// and animateDots was left on auto path (current true already covers).
		if (parsed.hasEllipsis) {
			this.animateDots = true;
		}
		this.updateDisplay();
	}

	private formatMessage(): string {
		if (!this.animateDots) {
			return this.message;
		}
		const dots = ELLIPSIS_DOT_FRAMES[this.currentDot] ?? "...";
		return `${this.messagePrefix}${dots}${this.messageSuffix}`;
	}

	private formatDisplay(width: number) {
		let frame = this.frames[this.currentFrame] ?? this.frames[0] ?? "";
		const elapsedMs = this.tickCount * this.intervalMs;
		const message = this.formatMessage();
		if (
			this.fallbackFrames &&
			(/[\r\n]/u.test(message) ||
				visibleWidth(message) + visibleWidth(frame) + 3 > width)
		) {
			frame =
				this.fallbackFrames[this.currentFrame % this.fallbackFrames.length];
		}
		const glyph = this.spinnerColorFn(frame, elapsedMs, width);
		const markerWidth = visibleWidth(frame);
		this.setText(
			`${glyph} ${this.messageColorFn(message, elapsedMs, width - Math.max(0, markerWidth - 1))}`,
		);
		this.lastFormattedWidth = width;
	}

	private updateDisplay() {
		const renderWidth = this.ui?.contentRenderWidth;
		const width =
			typeof renderWidth === "number" && Number.isFinite(renderWidth)
				? renderWidth
				: 80;
		this.formatDisplay(width);
		if (!this.ui) {
			return;
		}
		const painted = this.render(width);
		const line = painted[painted.length - 1] ?? "";
		if (
			this.lastPaintedLine !== undefined &&
			this.ui.patchLiveLine(this.lastPaintedLine, line)
		) {
			this.lastPaintedLine = line;
			return;
		}
		this.lastPaintedLine = line;
		// Missed the live line (compaction rebuild, overlay, pending content).
		// Never force-clear — that re-emits the Aurelian image plane.
		this.ui.requestRender();
	}
}

function parseEllipsisMessage(message: string): {
	prefix: string;
	suffix: string;
	hasEllipsis: boolean;
} {
	// Prefer ASCII `...`, then unicode ellipsis. First match only.
	const match = message.match(/^(.*?)(\.\.\.|…)(.*)$/s);
	if (!match) {
		return { prefix: message, suffix: "", hasEllipsis: false };
	}
	return {
		prefix: match[1] ?? "",
		suffix: match[3] ?? "",
		hasEllipsis: true,
	};
}
