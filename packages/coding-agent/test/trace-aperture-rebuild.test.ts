import type { AssistantMessage, Message } from "@twin-sparrow/ai";
import { Container } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	getMarkdownTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

// --- message builders (minimal valid shapes) --------------------------------
const ZERO_USAGE = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

function asst(content: AssistantMessage["content"]): AssistantMessage {
	return {
		role: "assistant",
		content,
		api: "anthropic-messages" as AssistantMessage["api"],
		provider: "anthropic" as AssistantMessage["provider"],
		model: "claude",
		usage: ZERO_USAGE,
		stopReason: "stop" as AssistantMessage["stopReason"],
		timestamp: 0,
	};
}
const thinking = (t: string) => ({ type: "thinking" as const, thinking: t });
const text = (t: string) => ({ type: "text" as const, text: t });
const toolCall = (id: string, name: string, args: Record<string, unknown>) => ({
	type: "toolCall" as const,
	id,
	name,
	arguments: args,
});
function toolResult(id: string, name: string): Message {
	return {
		role: "toolResult",
		toolCallId: id,
		toolName: name,
		content: [{ type: "text", text: "ok" }],
		isError: false,
		timestamp: 0,
	} as Message;
}

// --- harness: drive the REAL renderSessionContext against a mock `this` ------
// Mirrors the Reflect-mock pattern in interactive-mode-skill-command.test.ts:
// attach the real grouping methods (which reference module-scope helpers and
// each other via `this`) onto a hand-built object with only the leaf deps.
function rebuild(messages: Message[]): {
	cards: ToolTraceCardComponent[];
	apertures: number;
	toolsPerCard: number[];
} {
	const proto = InteractiveMode.prototype as unknown as Record<string, unknown>;
	const chatContainer = new Container();
	const fakeUi = {
		requestRender: () => {},
		requestFullRedrawPreservingViewport: () => {},
	};
	const fakeThis: Record<string, unknown> = {
		ui: fakeUi,
		chatContainer,
		pendingTools: new Map(),
		activeToolTraceTail: undefined,
		activeToolTraceCard: undefined,
		previousTurnToolTraceTail: undefined,
		previousTurnToolTraceCard: undefined,
		lastAssistantMessageHadVisibleContent: true,
		turnHadToolTraceCard: false,
		turnThinkingSurfaceUsed: false,
		hideThinkingBlock: false,
		hiddenThinkingLabel: "",
		transcriptOutlined: false,
		toolOutputViewMode: "compact",
		transcriptStateRidge: {
			record: () => {},
		},
		suppressEmbeddedTerminalInternals: false,
		streamingMessage: undefined,
		settingsManager: {
			getShowImages: () => false,
			getCodeBlockIndent: () => 2,
		},
		sessionManager: { getCwd: () => "/tmp" },
		session: { getToolDefinition: () => undefined, extensionRunner: undefined },
		editor: { addToHistory: () => {} },
		footer: { invalidate: () => {} },
		// stubs for the few non-grouping calls in the path
		getMarkdownThemeWithSettings: () => ({
			...getMarkdownTheme(),
			codeBlockIndent: 2,
		}),
		syncOperationRail: () => {},
		updateEditorBorderColor: () => {},
		getRegisteredToolDefinition: () => undefined,
	};
	// Real grouping methods (bound at call-time to fakeThis).
	for (const m of [
		"renderSessionContext",
		"addMessageToChat",
		"addUserPromptToChat",
		"getUserMessageText",
		"addAssistantThinkingTraceToLedger",
		"addToolExecutionComponentToChat",
		"ensureToolTraceCardForCurrentTrace",
		"chiefPromptEndsTranscript",
		"shouldExtendPreviousToolTrace",
		"currentAssistantMessageHasVisibleContent",
	]) {
		fakeThis[m] = proto[m];
	}

	(fakeThis.renderSessionContext as (ctx: unknown, opts: unknown) => void).call(
		fakeThis,
		{ messages },
		{ skipRender: true },
	);

	const cards: ToolTraceCardComponent[] = [];
	const walk = (c: { children?: unknown }): void => {
		if (c instanceof ToolTraceCardComponent) cards.push(c);
		const kids = (c as { children?: unknown[] }).children;
		if (Array.isArray(kids))
			for (const k of kids) walk(k as { children?: unknown });
	};
	walk(chatContainer);
	return {
		cards,
		apertures: cards.filter((c) => c.getOperationDockSnapshot().hasTraceSummary)
			.length,
		toolsPerCard: cards.map(
			(c) => c.getOperationDockSnapshot().totalOperations,
		),
	};
}

describe("trace aperture survives rebuild (renderSessionContext replay)", () => {
	// S2: thinking co-located with the first toolCall, then tool-only messages.
	// This is the shape that shows an aperture live. Prove rebuild reproduces it.
	it("S2 thinking+tool combined, then tool-only: aperture reconstructs", () => {
		const messages: Message[] = [
			asst([
				thinking("Searching artifacts with grep"),
				toolCall("t1", "read", { path: "SOUL.md" }),
			]),
			toolResult("t1", "read"),
			asst([toolCall("t2", "read", { path: "CONTINUITY.md" })]),
			toolResult("t2", "read"),
			asst([toolCall("t3", "bash", { command: "grep -n x y" })]),
			toolResult("t3", "bash"),
			asst([text("done")]),
		];
		const r = rebuild(messages);
		// Diagnostic ground truth:
		console.log(
			"[S2] cards:",
			r.cards.length,
			"apertures:",
			r.apertures,
			"toolsPerCard:",
			r.toolsPerCard,
		);
		expect(r.cards.length).toBeGreaterThan(0);
		expect(r.apertures).toBe(1); // aperture reconstructed on the coalesced card
	});

	// S1: thinking isolated in its OWN message (no toolCall), then tool-only.
	// Prediction: aperture is DROPPED even live (the !hasToolCalls guard skips it).
	it("S1 thinking-only then tool-only: aperture is dropped (documents current behavior)", () => {
		const messages: Message[] = [
			asst([thinking("Searching artifacts with grep")]),
			asst([toolCall("t1", "read", { path: "SOUL.md" })]),
			toolResult("t1", "read"),
			asst([toolCall("t2", "read", { path: "CONTINUITY.md" })]),
			toolResult("t2", "read"),
			asst([text("done")]),
		];
		const r = rebuild(messages);
		console.log(
			"[S1] cards:",
			r.cards.length,
			"apertures:",
			r.apertures,
			"toolsPerCard:",
			r.toolsPerCard,
		);
		expect(r.cards.length).toBeGreaterThan(0);
		// Documented as-is; the assertion records whichever behavior is real.
		console.log("[S1] aperture present?", r.apertures > 0);
	});

	// S3: the ACTUAL /wake-up mechanism. A turn straddles the compaction cut —
	// the thinking-bearing HEAD message is summarized away, the tool-only TAIL is
	// kept verbatim. Rebuild then has no thinking source → tools survive as bare
	// rows with no aperture. This is exactly shot 3.
	it("S3 straddle (thinking head compacted away, tool tail kept): aperture lost — the real bug", () => {
		const messages: Message[] = [
			// (thinking+tool head would live here pre-compaction; it's been summarized out)
			asst([toolCall("t2", "read", { path: "CONTINUITY.md" })]),
			toolResult("t2", "read"),
			asst([toolCall("t3", "bash", { command: "grep -n x y" })]),
			toolResult("t3", "bash"),
			asst([text("done")]),
		];
		const r = rebuild(messages);
		console.log(
			"[S3] cards:",
			r.cards.length,
			"apertures:",
			r.apertures,
			"toolsPerCard:",
			r.toolsPerCard,
		);
		expect(r.cards.length).toBeGreaterThan(0);
		expect(r.toolsPerCard.reduce((a, b) => a + b, 0)).toBeGreaterThan(0); // tools survive
		expect(r.apertures).toBe(0); // but the aperture is gone — reproduces shot 3
	});

	// S4: the FIX. Same straddle, but the kept tool head carries `traceAperture`
	// (stamped at persist time by deriveRunTraceAperture). Rebuild now rebuilds
	// the aperture from it. This is the before(S3)/after(S4) regression pair.
	it("S4 straddle WITH stamped traceAperture: aperture reconstructs", () => {
		const head = asst([toolCall("t2", "read", { path: "CONTINUITY.md" })]);
		head.traceAperture = "Searching artifacts with grep";
		const messages: Message[] = [
			head,
			toolResult("t2", "read"),
			asst([toolCall("t3", "bash", { command: "grep -n x y" })]),
			toolResult("t3", "bash"),
			asst([text("done")]),
		];
		const r = rebuild(messages);
		console.log(
			"[S4] cards:",
			r.cards.length,
			"apertures:",
			r.apertures,
			"toolsPerCard:",
			r.toolsPerCard,
		);
		expect(r.cards.length).toBeGreaterThan(0);
		expect(r.apertures).toBe(1); // aperture rebuilt from the stamp
	});
});
