import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import {
	resolveHostScrollProfile,
	shouldEnableMouseScrollReporting,
	shouldUseAlternateScreen,
} from "./host-profile.js";
import { setKittyProtocolActive } from "./keys.js";
import { StdinBuffer } from "./stdin-buffer.js";

const cjsRequire = createRequire(import.meta.url);

/**
 * Minimal terminal interface for TUI
 */
export interface Terminal {
	// Start the terminal with input and resize handlers
	start(onInput: (data: string) => void, onResize: () => void): void;

	// Stop the terminal and restore state
	stop(): void;

	/**
	 * Drain stdin before exiting to prevent Kitty key release events from
	 * leaking to the parent shell over slow SSH connections.
	 * @param maxMs - Maximum time to drain (default: 1000ms)
	 * @param idleMs - Exit early if no input arrives within this time (default: 50ms)
	 */
	drainInput(maxMs?: number, idleMs?: number): Promise<void>;

	// Write output to terminal
	write(data: string): void;

	// Get terminal dimensions
	get columns(): number;
	get rows(): number;

	// Whether Kitty keyboard protocol is active
	get kittyProtocolActive(): boolean;

	// Cursor positioning (relative to current position)
	moveBy(lines: number): void; // Move cursor up (negative) or down (positive) by N lines

	// Cursor visibility
	hideCursor(): void; // Hide the cursor
	showCursor(): void; // Show the cursor

	// Clear operations
	clearLine(): void; // Clear current line
	clearFromCursor(): void; // Clear from cursor to end of screen
	clearScreen(): void; // Clear entire screen and move cursor to (0,0)

	// Title operations
	setTitle(title: string): void; // Set terminal window title

	/**
	 * Re-send xterm SGR mouse enable. Hosts (Aurelian/iTerm) can turn mouse
	 * reporting off after a stall/echo; the TUI only enabled it once at start.
	 */
	reassertMouseReporting?(): void;

	/** Enable pointer-motion reports for an active hover instrument. */
	setMouseMotionReporting?(enabled: boolean): void;
}

export {
	shouldEnableMouseScrollReporting,
	shouldUseAlternateScreen,
} from "./host-profile.js";

/**
 * Real terminal using process.stdin/stdout
 */
export class ProcessTerminal implements Terminal {
	private wasRaw = false;
	private inputHandler?: (data: string) => void;
	private resizeHandler?: () => void;
	private _kittyProtocolActive = false;
	private _modifyOtherKeysActive = false;
	private stdinBuffer?: StdinBuffer;
	private stdinDataHandler?: (data: string) => void;
	private mouseScrollReportingActive = false;
	private mouseMotionReportingActive = false;
	private altScreenActive = false;
	private altScreenExitHandler?: () => void;
	private writeLogPath = (() => {
		const env = process.env.PI_TUI_WRITE_LOG || "";
		if (!env) return "";
		try {
			if (fs.statSync(env).isDirectory()) {
				const now = new Date();
				const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}-${String(now.getSeconds()).padStart(2, "0")}`;
				return path.join(env, `tui-${ts}-${process.pid}.log`);
			}
		} catch {
			// Not an existing directory - use as-is (file path)
		}
		return env;
	})();

	get kittyProtocolActive(): boolean {
		return this._kittyProtocolActive;
	}

	start(onInput: (data: string) => void, onResize: () => void): void {
		this.inputHandler = onInput;
		this.resizeHandler = onResize;

		// Save previous state and enable raw mode
		this.wasRaw = process.stdin.isRaw || false;
		if (process.stdin.setRawMode) {
			process.stdin.setRawMode(true);
		}
		process.stdin.setEncoding("utf8");
		process.stdin.resume();

		// Enter the alternate screen buffer. A full-screen TUI must not paint on the
		// primary screen: every clearing repaint pushes the prior frame into scrollback,
		// and hosts that re-composite scrollback on relayout (Aurelian's embedded xterm
		// on sidebar resize / theme change / zoom) re-blit those historical frames —
		// inline banner image included — producing duplicates. The alternate screen has
		// no scrollback, so nothing accumulates. Restored on stop() and on abrupt exit.
		if (shouldUseAlternateScreen() && !this.altScreenActive) {
			// Clear explicitly right after the switch rather than relying on the
			// terminal to hand back a blank buffer. Some hosts don't guarantee that,
			// and a suspend/resume cycle (or a previous session that never restored
			// cleanly) can leave stale content sitting in the alternate buffer.
			process.stdout.write("\x1b[?1049h\x1b[2J\x1b[H");
			this.altScreenActive = true;
			this.altScreenExitHandler = () => {
				if (!this.altScreenActive) return;
				this.altScreenActive = false;
				try {
					// Restore cursor + primary screen so an abrupt exit never strands the
					// user on a blank alternate buffer. Also reset mouse pointer shape
					// and text cursor shape.
					process.stdout.write("\x1b]22;\x07\x1b[0 q\x1b[?25h\x1b[?1049l");
				} catch {
					// Nothing we can do during teardown.
				}
			};
			process.once("exit", this.altScreenExitHandler);
		}

		// Enable bracketed paste mode - terminal will wrap pastes in \x1b[200~ ... \x1b[201~
		process.stdout.write("\x1b[?2004h");

		// Steady text cursor via DECSCUSR. The host may choose the shape
		// (Aurelian's Appearance menu exports AURELIAN_CURSOR_STYLE at launch);
		// PI_TUI_CURSOR_STYLE wins when set. Default: underline. Restored to
		// host default on stop() and abrupt exit.
		process.stdout.write(ProcessTerminal.cursorShapeSequence());

		if (shouldEnableMouseScrollReporting()) {
			// Enable xterm button-event mouse reporting plus SGR encoding so wheel
			// events arrive as CSI < 64/65 ; col ; row M and can drive the TUI viewport.
			this.mouseScrollReportingActive = true;
			this.writeMouseReportingEnable();
		}

		// Aurelian owns its native IBarCursorXMR artwork, Retina variant, and
		// hotspot. Request the host-specific XMR cursor explicitly so PTYTextView
		// cannot fall back to the ordinary IBarCursor when mouse-report eligibility
		// changes; other terminal hosts retain the established classic arrow.
		this.setMousePointerShape(
			resolveHostScrollProfile().id === "aurelian"
				? "aurelian-xmr"
				: "default",
		);

		// Set up resize handler immediately
		process.stdout.on("resize", this.resizeHandler);

		// Refresh terminal dimensions - they may be stale after suspend/resume
		// (SIGWINCH is lost while process is stopped). Unix only.
		if (process.platform !== "win32") {
			process.kill(process.pid, "SIGWINCH");
		}

		// On Windows, enable ENABLE_VIRTUAL_TERMINAL_INPUT so the console sends
		// VT escape sequences (e.g. \x1b[Z for Shift+Tab) instead of raw console
		// events that lose modifier information. Must run AFTER setRawMode(true)
		// since that resets console mode flags.
		this.enableWindowsVTInput();

		// Query and enable Kitty keyboard protocol
		// The query handler intercepts input temporarily, then installs the user's handler
		// See: https://sw.kovidgoyal.net/kitty/keyboard-protocol/
		this.queryAndEnableKittyProtocol();
	}

	/**
	 * Set up StdinBuffer to split batched input into individual sequences.
	 * This ensures components receive single events, making matchesKey/isKeyRelease work correctly.
	 *
	 * Also watches for Kitty protocol response and enables it when detected.
	 * This is done here (after stdinBuffer parsing) rather than on raw stdin
	 * to handle the case where the response arrives split across multiple events.
	 */
	private setupStdinBuffer(): void {
		this.stdinBuffer = new StdinBuffer({ timeout: 10 });

		// Kitty protocol response pattern: \x1b[?<flags>u
		const kittyResponsePattern = /^\x1b\[\?(\d+)u$/;

		// Forward individual sequences to the input handler
		this.stdinBuffer.on("data", (sequence) => {
			// Check for Kitty protocol response (only if not already enabled)
			if (!this._kittyProtocolActive) {
				const match = sequence.match(kittyResponsePattern);
				if (match) {
					this._kittyProtocolActive = true;
					setKittyProtocolActive(true);

					// Enable Kitty keyboard protocol (push flags)
					// Flag 1 = disambiguate escape codes
					// Flag 2 = report event types (press/repeat/release)
					// Flag 4 = report alternate keys (shifted key, base layout key)
					// Base layout key enables shortcuts to work with non-Latin keyboard layouts
					process.stdout.write("\x1b[>7u");
					return; // Don't forward protocol response to TUI
				}
			}

			if (this.inputHandler) {
				this.inputHandler(sequence);
			}
		});

		// Re-wrap paste content with bracketed paste markers for existing editor handling
		this.stdinBuffer.on("paste", (content) => {
			if (this.inputHandler) {
				this.inputHandler(`\x1b[200~${content}\x1b[201~`);
			}
		});

		// Handler that pipes stdin data through the buffer
		this.stdinDataHandler = (data: string) => {
			this.stdinBuffer!.process(data);
		};
	}

	/**
	 * Query terminal for Kitty keyboard protocol support and enable if available.
	 *
	 * Sends CSI ? u to query current flags. If terminal responds with CSI ? <flags> u,
	 * it supports the protocol and we enable it with CSI > 1 u.
	 *
	 * If no Kitty response arrives shortly after startup, fall back to enabling
	 * xterm modifyOtherKeys mode 2. This is needed for tmux, which can forward
	 * modified enter keys as CSI-u when extended-keys is enabled, but may not
	 * answer the Kitty protocol query.
	 *
	 * The response is detected in setupStdinBuffer's data handler, which properly
	 * handles the case where the response arrives split across multiple stdin events.
	 */
	private queryAndEnableKittyProtocol(): void {
		this.setupStdinBuffer();
		process.stdin.on("data", this.stdinDataHandler!);
		process.stdout.write("\x1b[?u");
		setTimeout(() => {
			if (!this._kittyProtocolActive && !this._modifyOtherKeysActive) {
				process.stdout.write("\x1b[>4;2m");
				this._modifyOtherKeysActive = true;
			}
		}, 150);
	}

	/**
	 * On Windows, add ENABLE_VIRTUAL_TERMINAL_INPUT (0x0200) to the stdin
	 * console handle so the terminal sends VT sequences for modified keys
	 * (e.g. \x1b[Z for Shift+Tab). Without this, libuv's ReadConsoleInputW
	 * discards modifier state and Shift+Tab arrives as plain \t.
	 */
	private enableWindowsVTInput(): void {
		if (process.platform !== "win32") return;
		try {
			// Dynamic require to avoid bundling koffi's 74MB of cross-platform
			// native binaries into every compiled binary. Koffi is only needed
			// on Windows for VT input support.
			const koffi = cjsRequire("koffi");
			const k32 = koffi.load("kernel32.dll");
			const GetStdHandle = k32.func("void* __stdcall GetStdHandle(int)");
			const GetConsoleMode = k32.func(
				"bool __stdcall GetConsoleMode(void*, _Out_ uint32_t*)",
			);
			const SetConsoleMode = k32.func(
				"bool __stdcall SetConsoleMode(void*, uint32_t)",
			);

			const STD_INPUT_HANDLE = -10;
			const ENABLE_VIRTUAL_TERMINAL_INPUT = 0x0200;
			const handle = GetStdHandle(STD_INPUT_HANDLE);
			const mode = new Uint32Array(1);
			GetConsoleMode(handle, mode);
			SetConsoleMode(handle, mode[0]! | ENABLE_VIRTUAL_TERMINAL_INPUT);
		} catch {
			// koffi not available — Shift+Tab won't be distinguishable from Tab
		}
	}

	async drainInput(maxMs = 1000, idleMs = 50): Promise<void> {
		if (this._kittyProtocolActive) {
			// Disable Kitty keyboard protocol first so any late key releases
			// do not generate new Kitty escape sequences.
			process.stdout.write("\x1b[<u");
			this._kittyProtocolActive = false;
			setKittyProtocolActive(false);
		}
		if (this._modifyOtherKeysActive) {
			process.stdout.write("\x1b[>4;0m");
			this._modifyOtherKeysActive = false;
		}

		const previousHandler = this.inputHandler;
		this.inputHandler = undefined;

		let lastDataTime = Date.now();
		const onData = () => {
			lastDataTime = Date.now();
		};

		process.stdin.on("data", onData);
		const endTime = Date.now() + maxMs;

		try {
			while (true) {
				const now = Date.now();
				const timeLeft = endTime - now;
				if (timeLeft <= 0) break;
				if (now - lastDataTime >= idleMs) break;
				await new Promise((resolve) =>
					setTimeout(resolve, Math.min(idleMs, timeLeft)),
				);
			}
		} finally {
			process.stdin.removeListener("data", onData);
			this.inputHandler = previousHandler;
		}
	}

	stop(): void {
		// Disable bracketed paste mode
		process.stdout.write("\x1b[?2004l");

		// Restore the host's default text cursor shape
		process.stdout.write("\x1b[0 q");

		// Restore default mouse pointer shape
		this.setMousePointerShape("");

		if (this.mouseScrollReportingActive) {
			process.stdout.write("\x1b[?1003l\x1b[?1006l\x1b[?1000l");
			this.mouseScrollReportingActive = false;
			this.mouseMotionReportingActive = false;
		}

		// Disable Kitty keyboard protocol if not already done by drainInput()
		if (this._kittyProtocolActive) {
			process.stdout.write("\x1b[<u");
			this._kittyProtocolActive = false;
			setKittyProtocolActive(false);
		}
		if (this._modifyOtherKeysActive) {
			process.stdout.write("\x1b[>4;0m");
			this._modifyOtherKeysActive = false;
		}

		// Clean up StdinBuffer
		if (this.stdinBuffer) {
			this.stdinBuffer.destroy();
			this.stdinBuffer = undefined;
		}

		// Remove event handlers
		if (this.stdinDataHandler) {
			process.stdin.removeListener("data", this.stdinDataHandler);
			this.stdinDataHandler = undefined;
		}
		this.inputHandler = undefined;
		if (this.resizeHandler) {
			process.stdout.removeListener("resize", this.resizeHandler);
			this.resizeHandler = undefined;
		}

		// Pause stdin to prevent any buffered input (e.g., Ctrl+D) from being
		// re-interpreted after raw mode is disabled. This fixes a race condition
		// where Ctrl+D could close the parent shell over SSH.
		process.stdin.pause();

		// Restore raw mode state
		if (process.stdin.setRawMode) {
			process.stdin.setRawMode(this.wasRaw);
		}

		// Leave the alternate screen buffer last, restoring the primary screen the user
		// launched from. Runs after cursor is shown by the caller.
		if (this.altScreenActive) {
			process.stdout.write("\x1b[?1049l");
			this.altScreenActive = false;
		}
		if (this.altScreenExitHandler) {
			process.removeListener("exit", this.altScreenExitHandler);
			this.altScreenExitHandler = undefined;
		}
	}

	reassertMouseReporting(): void {
		if (!this.mouseScrollReportingActive) {
			return;
		}
		this.writeMouseReportingEnable();
	}

	setMouseMotionReporting(enabled: boolean): void {
		if (this.mouseMotionReportingActive === enabled) return;
		this.mouseMotionReportingActive = enabled;
		if (!this.mouseScrollReportingActive) return;
		// iTerm2 (and 2041) keep a single mouse mode: resetting 1003 sets it to
		// none rather than back to 1000, which silently ended wheel and click
		// reports whenever motion was dropped. Re-arm button reporting with it.
		this.write(enabled ? "\x1b[?1003h" : "\x1b[?1003l\x1b[?1000h\x1b[?1006h");
	}

	private writeMouseReportingEnable(): void {
		this.write(
			`\x1b[?1000h${this.mouseMotionReportingActive ? "\x1b[?1003h" : ""}\x1b[?1006h`,
		);
	}

	/**
	 * DECSCUSR sequence for the configured steady cursor shape.
	 * bar → 6, block → 2, underline → 4 (default).
	 */
	private static cursorShapeSequence(env: NodeJS.ProcessEnv = process.env): string {
		const style = (env.PI_TUI_CURSOR_STYLE ?? env.AURELIAN_CURSOR_STYLE ?? "")
			.trim()
			.toLowerCase();
		switch (style) {
			case "bar":
				return "\x1b[6 q";
			case "block":
				return "\x1b[2 q";
			default:
				return "\x1b[4 q";
		}
	}

	write(data: string): void {
		process.stdout.write(data);
		if (this.writeLogPath) {
			try {
				fs.appendFileSync(this.writeLogPath, data, { encoding: "utf8" });
			} catch {
				// Ignore logging errors
			}
		}
	}

	get columns(): number {
		return process.stdout.columns || 80;
	}

	get rows(): number {
		return process.stdout.rows || 24;
	}

	moveBy(lines: number): void {
		if (lines > 0) {
			// Move down
			process.stdout.write(`\x1b[${lines}B`);
		} else if (lines < 0) {
			// Move up
			process.stdout.write(`\x1b[${-lines}A`);
		}
		// lines === 0: no movement
	}

	hideCursor(): void {
		process.stdout.write("\x1b[?25l");
	}

	showCursor(): void {
		process.stdout.write("\x1b[?25h");
	}

	clearLine(): void {
		process.stdout.write("\x1b[K");
	}

	clearFromCursor(): void {
		process.stdout.write("\x1b[J");
	}

	clearScreen(): void {
		process.stdout.write("\x1b[2J\x1b[H"); // Clear screen and move to home (1,1)
	}

	setTitle(title: string): void {
		// OSC 0;title BEL - set terminal window title
		process.stdout.write(`\x1b]0;${title}\x07`);
	}

	/**
	 * OSC 22 mouse pointer shape (CSS / X11 names).
	 * Aurelian receives the host-specific `aurelian-xmr` request for its bundled
	 * IBarCursorXMR asset; other hosts receive the classic arrow (`default` plus
	 * X11 aliases).
	 * Empty string resets to host default.
	 * @see https://sw.kovidgoyal.net/kitty/pointer-shapes/
	 */
	setMousePointerShape(shape: string): void {
		const payload = shape.trim();
		// BEL-terminated OSC is widely accepted; ST also works on kitty.
		process.stdout.write(`\x1b]22;${payload}\x07`);
		// Dual-write for X11-only hosts when requesting the classic arrow
		if (payload === "default" || payload === "arrow") {
			process.stdout.write("\x1b]22;left_ptr\x07");
			process.stdout.write("\x1b]22;arrow\x07");
		}
	}
}
