import { resetCapabilitiesCache } from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { looksLikeToolHeaderLine } from "../src/modes/interactive/components/tool-row-hit-test.js";
import {
	formatImageChipLabel,
	formatVisibleUserMessageText,
	getUserMessageImageBlocks,
	UserMessageComponent,
} from "../src/modes/interactive/components/user-message.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const PNG_1X1_BASE64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

beforeAll(() => {
	initTheme("dark", true);
});

afterEach(() => {
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
});

describe("user message attachment-only rendering", () => {
	it.each([
		{ host: "2041", embedded: "1", term: "iTerm.app", protocol: "iterm2" },
		{ host: "Kitty", embedded: "0", term: "kitty", protocol: "kitty" },
		{ host: "iTerm", embedded: "0", term: "iTerm.app", protocol: "iterm2" },
	])(
		"keeps attachments text-only on $host, including rebuilds",
		({ embedded, term, protocol }) => {
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", embedded);
			vi.stubEnv("TERM_PROGRAM", term);
			vi.stubEnv("AURELIAN_TERMINAL_IMAGES", protocol);
			vi.stubEnv("ITERM_SESSION_ID", "test-session");
			resetCapabilitiesCache();
			const text =
				"See [Image #1]\n\n[Attached files]\n◫ [Image #1] · image · 1 KB\n  readable_path: /tmp/image-1.png";
			const image = {
				type: "image" as const,
				mimeType: "image/png",
				data: PNG_1X1_BASE64,
			};
			const component = new UserMessageComponent(text, undefined, {
				images: [image],
			});
			const check = () => {
				const lines = component.render(80);
				const output = lines.join("\n");
				expect(lines).toHaveLength(1);
				expect(output).toContain("[Image #1]");
				expect(output).not.toContain("1×1");
				expect(output).toContain("file:///tmp/image-1.png");
				expect(output).not.toContain("\x1b_G");
				expect(output).not.toContain("\x1b]1337;File=");
				expect(output).not.toContain(PNG_1X1_BASE64);
				expect(output).not.toContain("readable_path:");
			};
			check();
			component.setExpanded(true);
			check();
			component.invalidate();
			check();
			expect(image.data).toBe(PNG_1X1_BASE64);
		},
	);

	it("omits dimensions even when they are known", () => {
		expect(formatImageChipLabel(3, { widthPx: 3002, heightPx: 1666 })).toBe(
			"[Image #3]",
		);
		expect(formatImageChipLabel(1)).toBe("[Image #1]");
	});

	it("keeps chips and file links without exposing attachment metadata", () => {
		const text =
			"use this screenshot [Image #3]\n\n[Attached files]\n◫ [Image #3] · image · 12 KB\n  readable_path: /tmp/image-3.png";
		const visible = formatVisibleUserMessageText(
			text,
			false,
			new Map([[3, { widthPx: 3002, heightPx: 1666 }]]),
		);
		expect(visible).toContain("[Image #3]");
		expect(visible).not.toContain("3002×1666");
		expect(visible).toContain("file:///tmp/image-3.png");
		expect(visible).not.toContain("[Attached files]");
		expect(visible).not.toContain("readable_path:");
	});

	it("preserves image blocks from multipart user content", () => {
		const image = {
			type: "image" as const,
			mimeType: "image/png",
			data: PNG_1X1_BASE64,
		};
		expect(getUserMessageImageBlocks("just text")).toEqual([]);
		expect(
			getUserMessageImageBlocks([{ type: "text", text: "see this" }, image]),
		).toEqual([image]);
	});
});

describe("Chief's mark", () => {
	it("starts Chief's message with ⏵, not the thin › of pickers and bullets", () => {
		const [first = ""] = new UserMessageComponent("find me this paper").render(
			80,
		);
		const line = stripAnsiForHitTest(first).trimStart();
		expect(line.startsWith("⏵ find me this paper")).toBe(true);
		expect(line).not.toContain("›");
		expect(line).not.toContain("●");
	});

	it("is not taken for a tool row's header, as › was", () => {
		expect(looksLikeToolHeaderLine("⏵ find me this paper")).toBe(false);
		expect(looksLikeToolHeaderLine("› find me this paper")).toBe(true);
	});
});
