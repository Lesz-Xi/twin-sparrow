import type { TUI } from "../tui.js";
import { Text } from "./text.js";

const DEFAULT_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;
const DEFAULT_INTERVAL_MS = 80;

export type LoaderOptions = {
	/** Spinner / morph frames. Defaults to braille spinner. */
	frames?: readonly string[];
	/** Frame cadence in ms. Defaults to 80. */
	intervalMs?: number;
};

/**
 * Loader component that cycles frames on an interval.
 * Default: braille spinner @ 80ms. Pass frames/intervalMs for custom morphs.
 */
export class Loader extends Text {
	private frames: readonly string[];
	private intervalMs: number;
	private currentFrame = 0;
	private intervalId: NodeJS.Timeout | null = null;
	private ui: TUI | null = null;

	constructor(
		ui: TUI,
		private spinnerColorFn: (str: string) => string,
		private messageColorFn: (str: string) => string,
		private message: string = "Loading...",
		options?: LoaderOptions,
	) {
		super("", 1, 0);
		this.ui = ui;
		this.frames =
			options?.frames && options.frames.length > 0 ? options.frames : DEFAULT_FRAMES;
		this.intervalMs =
			options?.intervalMs !== undefined && options.intervalMs > 0
				? options.intervalMs
				: DEFAULT_INTERVAL_MS;
		this.start();
	}

	render(width: number): string[] {
		return ["", ...super.render(width)];
	}

	start() {
		this.updateDisplay();
		this.intervalId = setInterval(() => {
			this.currentFrame = (this.currentFrame + 1) % this.frames.length;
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
		this.updateDisplay();
	}

	private updateDisplay() {
		const frame = this.frames[this.currentFrame] ?? this.frames[0] ?? "";
		this.setText(`${this.spinnerColorFn(frame)} ${this.messageColorFn(this.message)}`);
		if (this.ui) {
			this.ui.requestRender();
		}
	}
}
