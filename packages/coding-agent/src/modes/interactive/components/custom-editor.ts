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
import { cardGeometry, cardRail, cardTopBorder } from "./composer-card.js";
import type { ContextAperture } from "./context-aperture.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";

/**
 * Custom editor that handles app-level keybindings for coding-agent.
 */
export class CustomEditor extends Editor {
	private keybindings: KeybindingsManager;
	private readonly promptTheme: EditorTheme;
	private readonly quietCard: boolean;
	public contextAperture?: ContextAperture;
	private apertureFrame: readonly string[] = [];
	private apertureRows = 0;
	private apertureWidth = 0;
	private apertureInset = 0;
	public actionHandlers: Map<AppKeybinding, () => void> = new Map();
	/** Label embedded in the card's top border (e.g. the context shortcut). */
	public cardHint?: () => string;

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
		this.promptTheme = theme;
		this.quietCard =
			!options?.renderStyle || options.renderStyle === "input-bar";
	}

	render(width: number): string[] {
		const geometry =
			this.quietCard && width >= 1 ? cardGeometry(width) : undefined;
		const inset =
			!geometry && this.contextAperture && this.quietCard && width >= 4 ? 1 : 0;
		const contentWidth = geometry
			? Math.max(1, geometry.cardWidth - 2)
			: Math.max(1, width - inset * 2);
		// Inside the card the rail pads the row; erase-to-EOL would paint the flank.
		this.surfaceEraseToEol = !geometry;
		const focused = this.focused;
		// The native path input owns the caret while admission is open.
		if (this.contextAperture?.active) this.focused = false;
		let lines: string[];
		try {
			lines = super.render(contentWidth);
		} finally {
			this.focused = focused;
		}
		if (!this.quietCard || width < 1) return lines;
		const aperture =
			this.contextAperture?.render(contentWidth, this.focused) ?? [];
		let result: string[];
		let frameInset: number;
		if (geometry) {
			// Centered card: rounded border and rails; the flanks stay quiet.
			const leftPad = " ".repeat(geometry.left);
			result = [
				cardTopBorder(geometry.cardWidth, this.cardHint?.() ?? ""),
				...aperture.map((line) => cardRail(line, geometry.cardWidth)),
				...lines.map((line) => cardRail(line, geometry.cardWidth)),
			].map((line) => leftPad + line);
			frameInset = geometry.left + 1;
		} else {
			// Uniform hairline. The prompt marker and native caret own focus feedback.
			const boundary = this.promptTheme.borderColor("─".repeat(contentWidth));
			result = [boundary, ...aperture, ...lines].map((line, index) => {
				if (!inset) return line;
				const pad =
					index === 0 ? " " : (this.promptTheme.surfaceColor?.(" ") ?? " ");
				return `${pad}${line}${pad}`;
			});
			frameInset = inset;
		}
		this.apertureRows = aperture.length;
		this.apertureWidth = contentWidth;
		this.apertureInset = frameInset;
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
			!this.contextAperture ||
			!this.apertureRows ||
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
			if (local < 1 || local > this.apertureRows) return false;
			if (local === 1 && press) {
				this.contextAperture.handleHeaderClick(
					col - this.apertureInset,
					this.apertureWidth,
				);
			}
			return true;
		}
		return false;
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
