import {
	CURSOR_MARKER,
	Editor,
	type EditorOptions,
	type EditorTheme,
	resolveHostScrollProfile,
	type TUI,
} from "@twin-sparrow/tui";
import type {
	AppKeybinding,
	KeybindingsManager,
} from "../../../core/keybindings.js";
import { bandInset, bandRow } from "./composer-card.js";
import type { ContextAperture } from "./context-aperture.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";

/**
 * Rows drawn inside the prompt band, above the prompt: the prompt card's
 * head. It draws nothing at rest; while `active` it holds the keyboard.
 */
export interface BandHead {
	readonly active: boolean;
	render(width: number): string[];
	/** Keys while active; true when consumed. */
	handleInput(data: string): boolean;
	/** A press on its row `row` (0-based). */
	handleClick?(row: number): void;
	/** Let go of whatever it watches (the interactive mode is stopping). */
	dispose?(): void;
}

/**
 * Custom editor that handles app-level keybindings for coding-agent.
 */
export class CustomEditor extends Editor {
	private keybindings: KeybindingsManager;
	private readonly quietCard: boolean;
	public contextAperture?: ContextAperture;
	public bandHead?: BandHead;
	private apertureFrame: readonly string[] = [];
	private headRows = 0;
	private apertureRows = 0;
	private apertureWidth = 0;
	private apertureInset = 0;
	public actionHandlers: Map<AppKeybinding, () => void> = new Map();

	// Special handlers that can be dynamically replaced
	public onEscape?: () => void;
	public onCtrlD?: () => void;
	public onPasteImage?: (data?: string) => void;
	/** Handler for extension-registered shortcuts. Returns true if handled. */
	public onExtensionShortcut?: (data: string) => boolean;
	/**
	 * Optional handler for single-key actions when the editor is empty.
	 * Return true if the key was consumed (e.g. reopen plan aperture).
	 */
	public onEmptyEditorKey?: (data: string) => boolean;
	/** Called whenever the history gains an entry (a prompt sent, a command run). */
	public onHistoryAdd?: () => void;

	constructor(
		tui: TUI,
		theme: EditorTheme,
		keybindings: KeybindingsManager,
		options?: EditorOptions,
	) {
		// Preserve the native editor; focus belongs to the marker, not a pulsing slab.
		super(
			tui,
			{
				...theme,
				promptColor: (text) =>
					this.focused
						? (theme.promptColor?.(text) ?? text)
						: theme.borderColor(text),
			},
			{
				promptPrefix: "› ",
				renderStyle: "input-bar",
				inputBarMinHeight: 1,
				...options,
			},
		);
		this.keybindings = keybindings;
		this.quietCard =
			!options?.renderStyle || options.renderStyle === "input-bar";
	}

	render(width: number): string[] {
		const band = this.quietCard && width >= 1;
		const inset = band ? bandInset(width) : 0;
		const contentWidth = Math.max(1, width - inset * 2);
		// The band pads every row itself; erase-to-EOL would repaint past it.
		this.surfaceEraseToEol = !band;
		const focused = this.focused;
		// The native path input owns the caret while admission is open, and
		// the head while its ledger is open.
		if (this.contextAperture?.active || this.bandHead?.active)
			this.focused = false;
		let lines: string[];
		try {
			lines = super.render(contentWidth);
		} finally {
			this.focused = focused;
		}
		if (!band) return lines;
		// The head and the reference aperture take rows only while they have
		// something to show; at rest the band is one quiet row, the prompt,
		// one quiet row. A quiet row parts the head from what follows.
		const head = this.bandHead?.render(contentWidth) ?? [];
		const aperture =
			this.contextAperture && !this.contextAperture.idle
				? this.contextAperture.render(contentWidth, this.focused)
				: [];
		// The prompt marker and native caret own focus feedback.
		const result = [
			bandRow("", width),
			...head.map((line) => bandRow(line, width)),
			...(head.length > 0 ? [bandRow("", width)] : []),
			...aperture.map((line) => bandRow(line, width)),
			...lines.map((line) => bandRow(line, width)),
			bandRow("", width),
		];
		this.headRows = head.length;
		this.apertureRows = aperture.length;
		this.apertureWidth = contentWidth;
		this.apertureInset = inset;
		this.apertureFrame = result;
		return result;
	}

	/** Resolve the bottom-most exact painted composer, never a matching transcript label. */
	handleContextClick(
		frame: readonly string[],
		row: number,
		col: number,
		press: boolean,
	): boolean {
		if (
			!(this.headRows || (this.contextAperture && this.apertureRows)) ||
			!this.apertureFrame.length
		)
			return false;
		const clean = (line: string) =>
			stripAnsiForHitTest(line.replaceAll(CURSOR_MARKER, "")).trimEnd();
		const expected = this.apertureFrame.map(clean);
		for (let start = frame.length - expected.length; start >= 0; start--) {
			if (
				!expected.every(
					(line, index) => clean(frame[start + index] ?? "") === line,
				)
			)
				continue;
			const local = row - start;
			if (this.headRows && local >= 1 && local <= this.headRows) {
				if (press) this.bandHead?.handleClick?.(local - 1);
				return true;
			}
			// The aperture starts below the head and its parting row.
			const apertureLocal = local - (this.headRows ? this.headRows + 1 : 0);
			if (
				!this.contextAperture ||
				apertureLocal < 1 ||
				apertureLocal > this.apertureRows
			)
				return false;
			if (apertureLocal === 1 && press) {
				this.contextAperture.handleHeaderClick(
					col - this.apertureInset,
					this.apertureWidth,
				);
			}
			return true;
		}
		return false;
	}

	override addToHistory(text: string): void {
		super.addToHistory(text);
		this.onHistoryAdd?.();
	}

	/**
	 * Register a handler for an app action.
	 */
	onAction(action: AppKeybinding, handler: () => void): void {
		this.actionHandlers.set(action, handler);
	}

	handleInput(data: string): void {
		// Check extension-registered shortcuts first
		if (this.onExtensionShortcut?.(data)) {
			return;
		}
		// The head's open ledger holds the keys until Esc folds it.
		if (this.bandHead?.active && this.bandHead.handleInput(data)) return;

		if (
			this.contextAperture &&
			this.keybindings.matches(data, "app.context.open")
		) {
			this.contextAperture.toggle();
			return;
		}
		if (this.contextAperture?.handleInput(data)) return;
		// Native Editor clears its draft before onSubmit. Refuse a blocked send
		// here, before that irreversible UI transition, not only in the callback.
		if (
			this.contextAperture &&
			!this.isShowingAutocomplete() &&
			this.keybindings.matches(data, "tui.input.submit") &&
			!this.contextAperture.canSubmit(this.getExpandedText())
		)
			return;

		// Check for paste image keybinding
		if (this.keybindings.matches(data, "app.clipboard.pasteImage")) {
			this.onPasteImage?.(data);
			return;
		}

		// Check app keybindings first

		// Escape/interrupt - only if autocomplete is NOT active
		if (this.keybindings.matches(data, "app.interrupt")) {
			if (!this.isShowingAutocomplete()) {
				// Use dynamic onEscape if set, otherwise registered handler
				const handler =
					this.onEscape ?? this.actionHandlers.get("app.interrupt");
				if (handler) {
					handler();
					return;
				}
			}
			// Let parent handle escape for autocomplete cancellation
			super.handleInput(data);
			return;
		}

		// Exit (Ctrl+D) - only when editor is empty
		if (this.keybindings.matches(data, "app.exit")) {
			if (this.getText().length === 0) {
				const handler = this.onCtrlD ?? this.actionHandlers.get("app.exit");
				if (handler) handler();
				return;
			}
			// Fall through to editor handling for delete-char-forward when not empty
		}

		// Check all other app actions
		for (const [action, handler] of this.actionHandlers) {
			if (action === "app.interrupt" || action === "app.exit") {
				continue;
			}
			if (!this.keybindings.matches(data, action)) {
				continue;
			}
			// Shift+~ / legacy "~" always cycles autonomy posture, even with text in
			// the input. (US keyboards emit "~" for Shift+` without Kitty/modifyOtherKeys.)
			// Paste still inserts a literal tilde when needed for paths.
			handler();
			return;
		}

		// Empty-editor instrument keys (e.g. reopen plan aperture)
		if (this.getText().length === 0 && this.onEmptyEditorKey?.(data)) {
			return;
		}

		// On hosts that steal native scrollback (Warp), unused PageUp/PageDown
		// scroll the transcript when the composer already fits in its viewport.
		if (resolveHostScrollProfile().treatUnusedPageKeysAsViewport) {
			if (
				this.keybindings.matches(data, "tui.editor.pageUp") &&
				!this.hasVerticalOverflow()
			) {
				const handler = this.actionHandlers.get("app.viewport.scrollUp");
				if (handler) {
					handler();
					return;
				}
			}
			if (
				this.keybindings.matches(data, "tui.editor.pageDown") &&
				!this.hasVerticalOverflow()
			) {
				const handler = this.actionHandlers.get("app.viewport.scrollDown");
				if (handler) {
					handler();
					return;
				}
			}
		}

		// Pass to parent for editor handling
		super.handleInput(data);
	}
}
