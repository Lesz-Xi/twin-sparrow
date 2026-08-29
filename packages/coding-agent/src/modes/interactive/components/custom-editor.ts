import {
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

/**
 * Custom editor that handles app-level keybindings for coding-agent.
 */
export class CustomEditor extends Editor {
	private keybindings: KeybindingsManager;
	public actionHandlers: Map<AppKeybinding, () => void> = new Map();

	// Special handlers that can be dynamically replaced
	public onEscape?: () => void;
	public onCtrlD?: () => void;
	public onPasteImage?: () => void;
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
		// Keep the primary prompt compact and use the Codex-like input bar surface.
		// The single-glyph chevron is optically centered against the terminal cursor,
		// unlike the ASCII ">" which sits low in many terminal fonts.
		super(tui, theme, {
			promptPrefix: "› ",
			renderStyle: "input-bar",
			inputBarMinHeight: 1,
			...options,
		});
		this.keybindings = keybindings;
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

		// Check for paste image keybinding
		if (this.keybindings.matches(data, "app.clipboard.pasteImage")) {
			this.onPasteImage?.();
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
