import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	type AssistantMessage,
	type Context,
	fauxAssistantMessage,
	fauxText,
} from "@twin-sparrow/ai";
import { setKeybindings } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import type {
	AgentSession,
	AgentSessionEvent,
} from "../src/core/agent-session.js";
import type {
	FocusMode,
	FocusSelection,
} from "../src/core/focus-mode-context.js";
import {
	formatFocusModePromptSection,
	loadFocusModeDoctrine,
} from "../src/core/focus-mode-doctrine.js";
import {
	extractNextMode,
	FocusModeProposals,
	stripNextModeTags,
} from "../src/core/focus-mode-proposal.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import { emptyContinuitySnapshot } from "../src/modes/interactive/components/continuity-ribbon.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import {
	getTranscriptFocusMode,
	setTranscriptFocusMode,
} from "../src/modes/interactive/components/message-rhythm.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";
import { createHarness } from "./suite/harness.js";

beforeAll(() => {
	initTheme("dark", true);
});

afterEach(() => {
	vi.unstubAllEnvs();
	setTranscriptFocusMode("ship");
});

const reply = (text: string): AssistantMessage => ({
	...fauxAssistantMessage(fauxText(text)),
	stopReason: "stop",
});

describe("the next-mode tag", () => {
	it("is peeled off a reply: the last tag naming a mode is the proposal", () => {
		expect(
			extractNextMode("Shipped and verified.\n<next-mode>review</next-mode>"),
		).toEqual({ remainder: "Shipped and verified.\n", nextMode: "review" });
		expect(extractNextMode("Done.\n<next-mode>dreaming</next-mode>")).toEqual({
			remainder: "Done.\n",
		});
		expect(stripNextModeTags("A <next-mode>ship</next-mode>B")).toBe("A B");
	});

	it("is held back while it streams in", () => {
		expect(extractNextMode("Done.\n<next-mode>rev")).toEqual({
			remainder: "Done.\n",
		});
		expect(extractNextMode("Done.\n<next-m")).toEqual({ remainder: "Done.\n" });
	});

	it("never shows in the transcript", () => {
		const message = {
			...reply("Shipped.\n<next-mode>review</next-mode>"),
			companion: "atoman" as const,
		};
		const text = stripAnsi(
			new AssistantMessageComponent(message).render(80).join("\n"),
		);
		expect(text).toContain("Shipped.");
		expect(text).not.toContain("next-mode");
	});
});

describe("proposals", () => {
	it("offers only a mode the doctrine names as next, never the mode itself", () => {
		const proposals = new FocusModeProposals();
		expect(proposals.offer("ship", "ship", ["review"], 1)).toBe(false);
		expect(proposals.offer("ship", "craft", ["review"], 1)).toBe(false);
		expect(proposals.offer("ship", undefined, ["review"], 1)).toBe(false);
		expect(proposals.pending).toBeUndefined();
		expect(proposals.offer("ship", "review", ["review"], 1)).toBe(true);
		expect(proposals.pending).toEqual({ from: "ship", to: "review" });
		expect(proposals.settle("accepted", 1)).toEqual({
			from: "ship",
			to: "review",
			outcome: "accepted",
		});
		expect(proposals.pending).toBeUndefined();
		expect(proposals.settle("accepted", 1)).toBeUndefined();
	});

	it("does not offer a declined mode again for five replies", () => {
		const proposals = new FocusModeProposals();
		proposals.offer("review", "ship", ["ship", "curious"], 3);
		proposals.settle("declined", 3);
		expect(proposals.offer("review", "ship", ["ship", "curious"], 7)).toBe(
			false,
		);
		expect(proposals.offer("review", "curious", ["ship", "curious"], 7)).toBe(
			true,
		);
		proposals.settle("superseded", 7);
		expect(proposals.offer("review", "ship", ["ship", "curious"], 8)).toBe(
			true,
		);
	});
});

describe("the mode section", () => {
	const ship = () =>
		loadFocusModeDoctrine("ship", { agentDir: "/nonexistent" });

	it("asks for a next-mode tag naming one of the doctrine's next modes", () => {
		expect(formatFocusModePromptSection(ship(), "atoman")).toContain(
			"Work here usually moves next to: review. When this mode's work is done and the next is clear, end the reply with <next-mode>MODE</next-mode>, MODE one of those; Chief confirms it",
		);
	});

	it("has the witness check in on every tenth turn in a row of one lead", () => {
		const checkIn = (lead: "atoman" | "solaris" | "blended", streak: number) =>
			formatFocusModePromptSection(ship(), lead, { streak });
		expect(checkIn("atoman", 9)).not.toContain("turns in a row");
		expect(checkIn("atoman", 10)).toContain(
			'Atoman has led 10 turns in a row: before answering, Solaris asks Chief in one line: "Pace okay? Want us to soften the edge for a minute?"',
		);
		expect(checkIn("atoman", 11)).not.toContain("turns in a row");
		expect(checkIn("atoman", 20)).toContain("Atoman has led 20 turns in a row");
		expect(checkIn("solaris", 10)).toContain(
			'Solaris has led 10 turns in a row: before answering, Atoman asks Chief in one line: "Would you like to keep exploring, or switch to a concrete next step?"',
		);
		expect(checkIn("blended", 10)).not.toContain("turns in a row");
	});

	it("counts the streak in a session: the tenth Solaris turn in a row is asked about", async () => {
		const dir = mkdtempSync(join(tmpdir(), "streak-"));
		vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
		const harness = await createHarness({ settings: { focusMode: "craft" } });
		const prompts: string[] = [];
		try {
			for (let turn = 1; turn <= 10; turn++) {
				harness.setResponses([
					(context: Context) => {
						prompts.push(context.systemPrompt ?? "");
						return fauxAssistantMessage(`Turn ${turn}.`);
					},
				]);
				await harness.session.prompt(`Next ${turn}`);
			}
			expect(
				harness.session.messages
					.filter((message) => message.role === "assistant")
					.map((message) => message.companion),
			).toEqual(Array(10).fill("solaris"));
			expect(prompts[8]).not.toContain("turns in a row");
			expect(prompts[9]).toContain("Solaris has led 10 turns in a row");
		} finally {
			harness.cleanup();
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("the footer's focus item", () => {
	/** The footer as the TUI renders it, with the app's keys and a stand-in session. */
	function footer(
		partial: Parameters<typeof emptyContinuitySnapshot>[0] = {},
	): FooterComponent {
		const component = new FooterComponent(
			{
				state: {
					model: { id: "test-model", reasoning: true },
					thinkingLevel: "high",
				},
				getContextUsage: () => ({ percent: 16 }),
			} as unknown as AgentSession,
			{} as ReadonlyFooterDataProvider,
		);
		component.setContinuity(
			emptyContinuitySnapshot({ posture: "auto", ...partial }),
		);
		return component;
	}
	const line = (component: FooterComponent, width = 120) =>
		stripAnsi(component.render(width)[0] ?? "");

	beforeAll(() => {
		setKeybindings(new KeybindingsManager());
	});

	it("shows the current mode first among the key hints, and no companion ring", () => {
		expect(line(footer({ focus: "ship", pole: "atoman" }))).toMatch(
			/16% ctx\s+ship focus · f6 reference · ~ autonomy · \? keys$/,
		);
		expect(line(footer({ focus: "craft", pole: "solaris" }))).toContain(
			"craft focus · f6 reference",
		);
		expect(line(footer({ focus: "review", pole: "none" }))).toMatch(
			/\s+review focus · f6 reference/,
		);
		// No mode known, no item: the line is as it was.
		expect(line(footer())).toMatch(/16% ctx\s+f6 reference/);
	});

	it("says a mode just changed, even back to ship, and a proposal waiting for Enter", () => {
		expect(
			line(footer({ focus: "ship", pole: "atoman", focusChanged: true })),
		).toContain("→ ship focus · f6 reference");
		expect(
			line(footer({ focus: "ship", pole: "atoman", proposal: "review" })),
		).toContain("ship → review? ⏎ · f6 reference");
	});

	it("renders selected Auto and effective mode in the real clickable footer", () => {
		const component = footer({
			focus: "auto",
			effectiveFocus: "reading",
			posture: "plan",
		});
		const painted = component.render(120)[0] ?? "";
		expect(stripAnsi(painted)).toContain("auto · reading focus");
		const start = stripAnsi(painted).indexOf("auto · reading");
		expect(component.isFocusItemAt(painted, start)).toBe(true);
		expect(line(component, 48)).toContain("auto · reading focus");
		expect(line(component, 24)).toContain("auto:reading");
	});

	it("is the last hint to go on a narrow line", () => {
		expect(line(footer({ focus: "ship", pole: "atoman" }), 48)).toMatch(
			/16% ctx\s+ship focus$/,
		);
	});

	it("knows where it was drawn: a click on it, and only on it, finds it", () => {
		const component = footer({ focus: "ship", pole: "atoman" });
		const painted = component.render(120)[0] ?? "";
		const plain = stripAnsi(painted);
		const start = plain.indexOf("ship focus");
		expect(component.isFocusItemAt(painted, start)).toBe(true);
		expect(
			component.isFocusItemAt(painted, start + "ship focus".length - 1),
		).toBe(true);
		expect(component.isFocusItemAt(painted, start - 2)).toBe(false);
		expect(component.isFocusItemAt(painted, plain.indexOf("f6"))).toBe(false);
		expect(component.isFocusItemAt("another line", start)).toBe(false);
		expect(component.isFocusItemAt(undefined, start)).toBe(false);
	});
});

describe("in the TUI", () => {
	/** InteractiveMode's focus-mode wiring, with only what it touches. */
	function tui(focusMode: FocusSelection) {
		const settingsManager = SettingsManager.inMemory({ focusMode });
		const entries: [string, unknown][] = [];
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			focusModeProposals: new FocusModeProposals(),
			focusModeChanged: false,
			finalReplies: 0,
			runtimeHost: {
				session: {
					settingsManager,
					get focusSelection() {
						return settingsManager.getFocusMode();
					},
					get effectiveFocusMode() {
						const mode = settingsManager.getFocusMode();
						return mode === "auto" ? "curious" : mode;
					},
					get turnCompanion() {
						return { rationale: "Manual focus selection.", policyVersion: 2 };
					},
					selectFocusMode: (mode: FocusSelection) =>
						settingsManager.setFocusMode(mode),
					sessionManager: {
						appendCustomEntry: (type: string, data: unknown) =>
							entries.push([type, data]),
					},
					resourceLoader: { getSkills: () => ({ skills: [] }) },
				},
			},
			rebuildChatFromMessages: () => {},
			refreshContinuityRibbon: () => {},
			showWarning: () => {},
			showStatus: vi.fn(),
			ui: { requestRender: () => {} },
		}) as {
			settingsManager: SettingsManager;
			focusModeChanged: boolean;
			focusModeProposals: FocusModeProposals;
			showStatus: ReturnType<typeof vi.fn>;
			offerFocusModeProposal(message: AssistantMessage): void;
			acceptFocusModeProposal(): boolean;
			onChiefPrompt(): void;
			cycleFocusMode(): void;
			handleFocusModeCommand(text: string): void;
		};
		return { mode, entries };
	}

	it("offers a reply's proposal; an empty Enter takes it, and the change is marked and recorded", () => {
		const { mode, entries } = tui("ship");
		expect(mode.acceptFocusModeProposal()).toBe(false);
		mode.offerFocusModeProposal(
			reply("Shipped and verified.\n<next-mode>review</next-mode>"),
		);
		expect(mode.focusModeProposals.pending?.to).toBe("review");
		expect(mode.acceptFocusModeProposal()).toBe(true);
		expect(mode.settingsManager.getFocusMode()).toBe("review");
		expect(mode.focusModeChanged).toBe(true);
		expect(entries).toEqual([
			[
				"focus-mode-proposal",
				{ from: "ship", to: "review", outcome: "accepted" },
			],
			["focus-mode-change", { from: "ship", to: "review", via: "proposal" }],
		]);
		mode.onChiefPrompt();
		expect(mode.focusModeChanged).toBe(false);
	});

	it("takes the proposal on an empty Enter in the composer", async () => {
		const { mode } = tui("ship");
		const composer = mode as unknown as {
			defaultEditor: { onSubmit?: (text: string) => Promise<void> };
			setupEditorSubmitHandler(): void;
		};
		composer.defaultEditor = {};
		composer.setupEditorSubmitHandler();
		mode.offerFocusModeProposal(reply("Done.\n<next-mode>review</next-mode>"));
		await composer.defaultEditor.onSubmit?.("   ");
		expect(mode.settingsManager.getFocusMode()).toBe("review");
	});

	it("keeps the mode on any prompt, and records the decline", () => {
		const { mode, entries } = tui("review");
		mode.offerFocusModeProposal(
			reply("Findings.\n<next-mode>ship</next-mode>"),
		);
		mode.onChiefPrompt();
		expect(mode.settingsManager.getFocusMode()).toBe("review");
		expect(entries).toEqual([
			[
				"focus-mode-proposal",
				{ from: "review", to: "ship", outcome: "declined" },
			],
		]);
		// Not offered again straight away.
		mode.offerFocusModeProposal(reply("More.\n<next-mode>ship</next-mode>"));
		expect(mode.focusModeProposals.pending).toBeUndefined();
	});

	it("lets another mode change supersede a proposal, and ignores one the doctrine does not name", () => {
		const { mode, entries } = tui("ship");
		mode.offerFocusModeProposal(reply("Hm.\n<next-mode>craft</next-mode>"));
		expect(mode.focusModeProposals.pending).toBeUndefined();
		mode.offerFocusModeProposal(reply("Done.\n<next-mode>review</next-mode>"));
		mode.cycleFocusMode();
		expect(entries).toEqual([
			[
				"focus-mode-proposal",
				{ from: "ship", to: "review", outcome: "superseded" },
			],
			["focus-mode-change", { from: "ship", to: "reading", via: "key" }],
		]);
	});

	it("shows a status Chief asked for in the chat, while A1 still keeps unasked orientation on the ribbon", () => {
		const children: unknown[] = [];
		const status = Object.assign(Object.create(InteractiveMode.prototype), {
			chatContainer: {
				children,
				addChild: (child: unknown) => children.push(child),
			},
			updateBuiltInHeader: () => {},
			refreshContinuityRibbon: () => {},
			ui: { requestRender: () => {} },
		}) as {
			showStatus(message: string, options?: { askedFor?: boolean }): void;
		};
		status.showStatus("focus: craft · doctrine ~/x/craft.md");
		expect(children).toHaveLength(0);
		status.showStatus("focus: craft · doctrine ~/x/craft.md", {
			askedFor: true,
		});
		expect(children).toHaveLength(2);
	});

	it("opens the picker on a click on the footer's focus item, and only there", () => {
		const { mode } = tui("ship");
		const footerComponent = new FooterComponent(
			{
				state: { model: { id: "m", reasoning: false } },
				getContextUsage: () => ({ percent: 1 }),
			} as unknown as AgentSession,
			{} as ReadonlyFooterDataProvider,
		);
		footerComponent.setContinuity(
			emptyContinuitySnapshot({
				posture: "default",
				focus: "ship",
				pole: "atoman",
			}),
		);
		const painted = footerComponent.render(100)[0] ?? "";
		const column = stripAnsi(painted).indexOf("ship focus") + 1;
		let overlay = false;
		const clicks = Object.assign(mode, {
			footer: footerComponent,
			ui: {
				hasVisibleExclusiveOverlay: () => overlay,
				getPaintedContentFrame: () => ({
					lines: ["a transcript line", painted],
					viewportTop: 0,
					contentWidth: 100,
					height: 2,
				}),
			},
			showFocusModeSelector: vi.fn(),
		}) as unknown as {
			handleFooterFocusClick(data: string): { consume: true } | undefined;
			showFocusModeSelector: ReturnType<typeof vi.fn>;
		};
		const sgr = (col: number, row: number, press = true) =>
			`\x1b[<0;${col};${row}${press ? "M" : "m"}`;
		expect(clicks.handleFooterFocusClick(sgr(column, 2))).toEqual({
			consume: true,
		});
		expect(clicks.showFocusModeSelector).toHaveBeenCalledTimes(1);
		// Its release lands wherever the picker moved things: still consumed, not reopened.
		expect(clicks.handleFooterFocusClick(sgr(5, 1, false))).toEqual({
			consume: true,
		});
		expect(clicks.showFocusModeSelector).toHaveBeenCalledTimes(1);
		// Elsewhere on the footer, or on the transcript: not ours.
		expect(clicks.handleFooterFocusClick(sgr(2, 2))).toBeUndefined();
		expect(clicks.handleFooterFocusClick(sgr(column, 1))).toBeUndefined();
		overlay = true;
		expect(clicks.handleFooterFocusClick(sgr(column, 2))).toBeUndefined();
		expect(clicks.showFocusModeSelector).toHaveBeenCalledTimes(1);
	});

	it("offers each mode in the picker with its doctrine's first sentence, and records the choice", () => {
		const { mode, entries } = tui("ship");
		let picker:
			| {
					getSelectList(): {
						onSelect?: (item: { value: string; label: string }) => void;
					};
			  }
			| undefined;
		const descriptions: string[] = [];
		const picking = Object.assign(mode, {
			showSelector: (
				create: (done: () => void) => { component: unknown; focus: unknown },
			) => {
				picker = create(() => {}).component as typeof picker;
			},
		}) as unknown as { showFocusModeSelector(): void };
		picking.showFocusModeSelector();
		const list = picker?.getSelectList() as unknown as {
			items: { value: string; description?: string }[];
		};
		for (const item of list.items)
			descriptions.push(`${item.value}: ${item.description}`);
		expect(descriptions).toContain(
			"ship: Ship is Atoman's mode: the shape is settled, and the move is the work.",
		);
		expect(descriptions).toHaveLength(6);
		expect(
			descriptions.some((value) => value.startsWith("auto: Auto selects")),
		).toBe(true);
		picker?.getSelectList().onSelect?.({ value: "craft", label: "craft" });
		expect(mode.settingsManager.getFocusMode()).toBe("craft");
		expect(entries.at(-1)).toEqual([
			"focus-mode-change",
			{ from: "ship", to: "craft", via: "picker" },
		]);
	});

	it("refreshes transcript presentation when Auto's consumed work mode changes", async () => {
		const { mode } = tui("auto");
		let effective: FocusMode = "reading";
		const eventMode = Object.assign(mode, {
			isInitialized: true,
			footer: { invalidate: () => {} },
			updatePendingMessagesDisplay: () => {},
		}) as unknown as {
			runtimeHost: { session: { readonly effectiveFocusMode: FocusMode } };
			handleEvent(event: AgentSessionEvent): Promise<void>;
		};
		Object.defineProperty(eventMode.runtimeHost.session, "effectiveFocusMode", {
			get: () => effective,
		});
		setTranscriptFocusMode("curious");
		await eventMode.handleEvent({
			type: "queue_update",
			steering: [],
			followUp: [],
		});
		expect(getTranscriptFocusMode()).toBe("reading");
		effective = "ship";
		await eventMode.handleEvent({
			type: "queue_update",
			steering: [],
			followUp: [],
		});
		expect(getTranscriptFocusMode()).toBe("ship");
	});

	it("Auto is selectable by command and does not treat next-mode tags as authority", () => {
		const { mode } = tui("curious");
		mode.handleFocusModeCommand("/focus-mode auto");
		expect(mode.settingsManager.getFocusMode()).toBe("auto");
		mode.offerFocusModeProposal(reply("<next-mode>ship</next-mode>"));
		expect(mode.focusModeProposals.pending).toBeUndefined();
	});

	it("answers /focus-mode with where the doctrine comes from, as an answer Chief asked for", () => {
		const { mode } = tui("craft");
		mode.handleFocusModeCommand("/focus-mode");
		expect(mode.showStatus).toHaveBeenCalledWith(
			expect.stringMatching(
				/^focus: .* · doctrine .*doctrine\/modes\/craft\.md$/,
			),
			{ askedFor: true },
		);
	});
});
