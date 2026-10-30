import {
	type EditorTheme,
	matchesKey,
	resolveHostScrollProfile,
	setKeybindings,
	shouldEnableMouseScrollReporting,
	shouldUseAlternateScreen,
	type TUI,
} from "@twin-sparrow/tui";
import { afterEach, describe, expect, it } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";

const HOST_ENV_KEYS = [
	"PI_TUI_HOST",
	"PI_TUI_ALT_SCREEN",
	"PI_TUI_MOUSE_SCROLL",
	"TERM_PROGRAM",
	"AURELIAN_EMBEDDED_TERMINAL",
	"AURELIAN_EVENT_BRIDGE",
	"WARP_IS_LOCAL_SHELL_SESSION",
	"WARP_HARNESS",
	"WARP_SESSION_ID",
	"WARP_CLI",
	"WARP_CLIENT_VERSION",
] as const;

const savedHostEnv = new Map<string, string | undefined>();

function isolateHostEnv(patch: Record<string, string | undefined> = {}): void {
	if (savedHostEnv.size === 0) {
		for (const key of HOST_ENV_KEYS) {
			savedHostEnv.set(key, process.env[key]);
		}
	}
	for (const key of HOST_ENV_KEYS) {
		delete process.env[key];
	}
	for (const [key, value] of Object.entries(patch)) {
		if (value === undefined) {
			delete process.env[key];
		} else {
			process.env[key] = value;
		}
	}
}

afterEach(() => {
	if (savedHostEnv.size === 0) return;
	for (const [key, value] of savedHostEnv) {
		if (value === undefined) {
			delete process.env[key];
		} else {
			process.env[key] = value;
		}
	}
	savedHostEnv.clear();
});

const identityTheme: EditorTheme = {
	borderColor: (str) => str,
	selectList: {
		selectedPrefix: (str) => str,
		selectedText: (str) => str,
		description: (str) => str,
		scrollInfo: (str) => str,
		noMatch: (str) => str,
	},
};

describe("resolveHostScrollProfile", () => {
	it("defaults to generic: no alt-screen, no mouse reporting", () => {
		const profile = resolveHostScrollProfile({
			TERM_PROGRAM: "iTerm.app",
		});
		expect(profile).toEqual({
			id: "generic",
			useAltScreen: false,
			enableMouseReporting: false,
			treatUnusedPageKeysAsViewport: false,
		});
	});

	it("detects Warp GUI via TERM_PROGRAM and enables alt-screen + mouse", () => {
		const profile = resolveHostScrollProfile({
			TERM_PROGRAM: "WarpTerminal",
		});
		expect(profile.id).toBe("warp");
		expect(profile.useAltScreen).toBe(true);
		expect(profile.enableMouseReporting).toBe(true);
		expect(profile.treatUnusedPageKeysAsViewport).toBe(true);
	});

	it("detects Warp CLI via WARP_CLIENT_VERSION when TERM_PROGRAM is the outer host", () => {
		const profile = resolveHostScrollProfile({
			TERM_PROGRAM: "ghostty",
			WARP_CLIENT_VERSION: "v0.2026.08.26",
		});
		expect(profile.id).toBe("warp");
		expect(profile.useAltScreen).toBe(true);
	});

	it("lets PI_TUI_HOST=warp force the profile", () => {
		const profile = resolveHostScrollProfile({
			TERM_PROGRAM: "Apple_Terminal",
			PI_TUI_HOST: "warp",
		});
		expect(profile.id).toBe("warp");
		expect(shouldUseAlternateScreen({ PI_TUI_HOST: "warp" })).toBe(true);
		expect(shouldEnableMouseScrollReporting({ PI_TUI_HOST: "warp" })).toBe(
			true,
		);
	});

	it("lets Aurelian win over Warp detection", () => {
		const profile = resolveHostScrollProfile({
			TERM_PROGRAM: "WarpTerminal",
			AURELIAN_EMBEDDED_TERMINAL: "1",
		});
		expect(profile.id).toBe("aurelian");
		expect(profile.useAltScreen).toBe(false);
		expect(profile.enableMouseReporting).toBe(true);
		expect(profile.treatUnusedPageKeysAsViewport).toBe(false);
	});

	it("keeps Aurelian mouse reporting unless PI_TUI_MOUSE_SCROLL=0", () => {
		expect(
			shouldEnableMouseScrollReporting({
				AURELIAN_EVENT_BRIDGE: "1",
			}),
		).toBe(true);
		expect(
			shouldEnableMouseScrollReporting({
				AURELIAN_EMBEDDED_TERMINAL: "1",
				PI_TUI_MOUSE_SCROLL: "0",
			}),
		).toBe(false);
	});

	it("honors PI_TUI_ALT_SCREEN=0 even on Warp", () => {
		expect(
			shouldUseAlternateScreen({
				TERM_PROGRAM: "WarpTerminal",
				PI_TUI_ALT_SCREEN: "0",
			}),
		).toBe(false);
	});

	it("honors PI_TUI_ALT_SCREEN=1 on generic hosts", () => {
		expect(
			shouldUseAlternateScreen({
				TERM_PROGRAM: "iTerm.app",
				PI_TUI_ALT_SCREEN: "1",
			}),
		).toBe(true);
	});
});

describe("app.viewport key aliases", () => {
	const kb = new KeybindingsManager();

	it("matches ctrl+up/down/end in addition to shift+page/end", () => {
		expect(kb.matches("\x1b[5$", "app.viewport.scrollUp")).toBe(true);
		expect(kb.matches("\x1bOa", "app.viewport.scrollUp")).toBe(true);
		expect(kb.matches("\x1b[6$", "app.viewport.scrollDown")).toBe(true);
		expect(kb.matches("\x1bOb", "app.viewport.scrollDown")).toBe(true);
		expect(kb.matches("\x1b[8$", "app.viewport.bottom")).toBe(true);
		expect(kb.matches("\x1b[8^", "app.viewport.bottom")).toBe(true);
		expect(matchesKey("\x1bOa", "ctrl+up")).toBe(true);
		expect(matchesKey("\x1bOb", "ctrl+down")).toBe(true);
	});
});

describe("CustomEditor PageUp routing", () => {
	function makeEditor() {
		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;
		const kb = new KeybindingsManager();
		setKeybindings(kb);
		const editor = new CustomEditor(tui, identityTheme, kb);
		return editor;
	}

	it("routes PageUp to transcript scroll when Warp and composer fits", () => {
		isolateHostEnv({ PI_TUI_HOST: "warp" });
		expect(resolveHostScrollProfile().treatUnusedPageKeysAsViewport).toBe(true);
		const editor = makeEditor();
		const calls: string[] = [];
		editor.onAction("app.viewport.scrollUp", () => calls.push("up"));
		editor.onAction("app.viewport.scrollDown", () => calls.push("down"));
		editor.handleInput("\x1b[5~");
		expect(calls).toEqual(["up"]);
		editor.handleInput("\x1b[6~");
		expect(calls).toEqual(["up", "down"]);
	});

	it("keeps PageUp on the composer when it overflows", () => {
		isolateHostEnv({ PI_TUI_HOST: "warp" });
		const editor = makeEditor();
		const calls: string[] = [];
		editor.onAction("app.viewport.scrollUp", () => calls.push("up"));
		editor.setText(
			Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n"),
		);
		expect(editor.hasVerticalOverflow()).toBe(true);
		editor.handleInput("\x1b[5~");
		expect(calls).toEqual([]);
	});

	it("does not steal PageUp on generic hosts", () => {
		isolateHostEnv({ PI_TUI_HOST: "generic", TERM_PROGRAM: "iTerm.app" });
		expect(resolveHostScrollProfile().treatUnusedPageKeysAsViewport).toBe(
			false,
		);
		const editor = makeEditor();
		const calls: string[] = [];
		editor.onAction("app.viewport.scrollUp", () => calls.push("up"));
		editor.handleInput("\x1b[5~");
		expect(calls).toEqual([]);
	});
});
