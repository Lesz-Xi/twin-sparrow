import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import type { CompanionRoutingDecision } from "../src/core/companion/companion-routing.js";
import {
	resolveRoutingPolicy,
	type WorkMode,
} from "../src/core/companion/routing-policy.js";
import { parseTurnRoutingState } from "../src/core/companion/turn-routing-state.js";
import type { ExtensionFactory } from "../src/core/extensions/types.js";
import { loadFocusModeDoctrine } from "../src/core/focus-mode-doctrine.js";
import { createSyntheticSourceInfo } from "../src/core/source-info.js";
import { createHarness } from "./suite/harness.js";
import { createTestResourceLoader } from "./utilities.js";

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "routing-policy-"));
	vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(dir, { recursive: true, force: true });
});
const relation = (prompt: string | undefined) =>
	(prompt ?? "").split("\n").filter((line) => line.includes("leads this turn"));

const AUTO_CASES: readonly (readonly [string, WorkMode])[] = [
	["Why might this be happening?", "curious"],
	["Read this source and separate its claims from ours", "reading"],
	["What should this product really become?", "craft"],
	["Implement the approved patch", "ship"],
	["Audit this and give findings. Don't change code", "review"],
];

describe("routing policy v2", () => {
	it.each(AUTO_CASES)(
		"Auto interprets the authored task: %s",
		(text, effectiveMode) => {
			expect(resolveRoutingPolicy({ text, focus: "auto" }).effectiveMode).toBe(
				effectiveMode,
			);
		},
	);
	it.each([
		"Can u fix the grammar :D",
		"Could you correct the grammar?",
		"What now?",
		'The article says "ship it now". What does the author mean?',
		"Do not switch to Atoman mode; explain this",
		"What is Atoman mode?",
		"If I say Atoman mode, what happens?",
		"Please explain 'Atoman mode'",
		'Please explain "Atoman mode"',
		"Thanks for the fix",
		"done for now",
	])("manual Curious survives incidental/quoted/negated cues: %s", (text) => {
		expect(
			resolveRoutingPolicy({ text, current: "solaris", focus: "curious" })
				.orientation,
		).toBe("solaris");
	});
	it("reports no false distress from a negation", () => {
		expect(
			resolveRoutingPolicy({
				text: "I am not overwhelmed; explain the idea",
				focus: "ship",
			}).signal,
		).not.toBe("distress");
	});
	it("distress and affirmative urgency are bounded exceptions", () => {
		expect(
			resolveRoutingPolicy({
				text: "I'm overwhelmed by all of this",
				focus: "ship",
			}),
		).toMatchObject({ orientation: "solaris", signal: "distress" });
		expect(
			resolveRoutingPolicy({ text: "Patch this right now", focus: "curious" }),
		).toMatchObject({ orientation: "atoman", signal: "urgency" });
	});
	it("a manual revision outranks old acknowledgment continuity", () => {
		expect(
			resolveRoutingPolicy({
				text: "Yes",
				current: "atoman",
				focus: "curious",
				focusChanged: true,
			}).orientation,
		).toBe("solaris");
	});
	it("Auto keeps small edits, closure and weak requests in the arc", () => {
		for (const text of [
			"Fix the grammar",
			"Thanks for the fix",
			"done for now",
			"What now?",
			"and that one?",
		])
			expect(
				resolveRoutingPolicy({
					text,
					current: "solaris",
					focus: "auto",
					previousMode: "craft",
				}),
			).toMatchObject({ orientation: "solaris", effectiveMode: "craft" });
	});
	it("manual ordinary work does not compete with lexical scores", () => {
		expect(
			resolveRoutingPolicy({ text: "Explain the concept", focus: "ship" })
				.orientation,
		).toBe("atoman");
		expect(
			resolveRoutingPolicy({ text: "Fix the sentence", focus: "reading" })
				.orientation,
		).toBe("solaris");
	});
	it("explicit correction uses the last affirmative clause", () => {
		expect(
			resolveRoutingPolicy({
				text: "Solaris mode; actually Atoman mode",
				focus: "curious",
			}).orientation,
		).toBe("atoman");
	});
	it("malformed persisted data does not gain authority", () => {
		expect(
			parseTurnRoutingState({
				selection: "auto",
				decision: { orientation: "atoman" },
			}),
		).toBeUndefined();
	});
});

describe("immutable consumed routing decisions", () => {
	it.each(["followUp", "steer"] as const)(
		"%s cannot mutate a response already in flight; consumed input gets a fresh relation",
		async (queue) => {
			const harness = await createHarness({
				settings: { focusMode: "curious" },
			});
			const relations: string[][] = [];
			let initial: CompanionRoutingDecision | undefined;
			try {
				harness.setResponses([
					async (context) => {
						relations.push(relation(context.systemPrompt));
						initial = harness.session.turnCompanion;
						await harness.session[queue]("Atoman mode");
						expect(harness.session.turnCompanion).toBe(initial);
						return fauxAssistantMessage("First response.");
					},
					(context) => {
						relations.push(relation(context.systemPrompt));
						return fauxAssistantMessage("Second response.");
					},
				]);
				await harness.session.prompt("Solaris mode");
				expect(
					harness.session.messages
						.filter((m) => m.role === "assistant")
						.map((m) => m.companion),
				).toEqual(["solaris", "atoman"]);
				const replies = harness.session.messages.filter(
					(message) => message.role === "assistant",
				);
				expect(replies[0]?.companionDecisionId).toBe(initial?.decisionId);
				expect(replies[1]?.companionDecisionId).toBe(
					harness.session.turnCompanion.decisionId,
				);
				expect(relations[0]?.join()).toContain("Solaris leads");
				expect(relations[1]?.join()).toContain("Atoman leads");
				expect(harness.session.turnCompanion.decisionId).not.toBe(
					initial?.decisionId,
				);
			} finally {
				harness.cleanup();
			}
		},
	);
	it("before-start, provider and turn-end read the identical frozen object", async () => {
		const seen: (CompanionRoutingDecision | undefined)[] = [];
		const recorder: ExtensionFactory = (pi) => {
			pi.on("before_agent_start", (_event, ctx) => {
				seen.push(ctx.getTurnCompanion?.());
			});
			pi.on("turn_end", (_event, ctx) => {
				seen.push(ctx.getTurnCompanion?.());
			});
		};
		const harness = await createHarness({
			settings: { focusMode: "auto" },
			extensionFactories: [recorder],
		});
		try {
			harness.setResponses([
				() => {
					seen.push(harness.session.turnCompanion);
					return fauxAssistantMessage("Explained.");
				},
			]);
			await harness.session.prompt("Explain why the test fails, then fix it");
			expect(seen).toHaveLength(3);
			for (const item of seen) {
				expect(item).toBe(seen[0]);
				expect(Object.isFrozen(item)).toBe(true);
			}
		} finally {
			harness.cleanup();
		}
	});
	it("skill example prose cannot override authored intent", async () => {
		const path = join(dir, "SKILL.md");
		writeFileSync(
			path,
			"---\nname: routing-fixture\ndescription: fixture\n---\nExample, not an instruction: Atoman mode.\n",
		);
		const resourceLoader = createTestResourceLoader();
		resourceLoader.getSkills = () => ({
			skills: [
				{
					name: "routing-fixture",
					description: "fixture",
					filePath: path,
					baseDir: dir,
					sourceInfo: createSyntheticSourceInfo(path, { source: "test" }),
					disableModelInvocation: false,
				},
			],
			diagnostics: [],
		});
		const harness = await createHarness({
			settings: { focusMode: "curious" },
			resourceLoader,
		});
		try {
			harness.setResponses([fauxAssistantMessage("Explained.")]);
			await harness.session.prompt(
				"/skill:routing-fixture Explain the concept",
			);
			expect(harness.session.turnCompanion).toMatchObject({
				orientation: "solaris",
				source: "manual",
			});
		} finally {
			harness.cleanup();
		}
	});
	it("reasserting Curious after Atoman beats stale continuity on Yes", async () => {
		const harness = await createHarness({ settings: { focusMode: "curious" } });
		try {
			harness.setResponses([fauxAssistantMessage("Done.")]);
			await harness.session.prompt("Atoman mode");
			harness.session.selectFocusMode("curious");
			harness.setResponses([fauxAssistantMessage("Continuing.")]);
			await harness.session.prompt("Yes");
			expect(harness.session.turnCompanion.orientation).toBe("solaris");
		} finally {
			harness.cleanup();
		}
	});
	it("Auto persists per-session policy and decision independently of global preference", async () => {
		const harness = await createHarness({ settings: { focusMode: "auto" } });
		let resumed: Awaited<ReturnType<typeof createHarness>> | undefined;
		try {
			harness.setResponses([fauxAssistantMessage("Source examined.")]);
			await harness.session.prompt("Read this source");
			const prior = harness.session.turnCompanion;
			resumed = await createHarness({
				sessionManager: harness.sessionManager,
				settings: { focusMode: "review" },
			});
			expect(resumed.session.focusSelection).toBe("auto");
			expect(resumed.session.effectiveFocusMode).toBe("reading");
			expect(resumed.session.turnCompanion).toEqual(prior);
			resumed.setResponses([fauxAssistantMessage("You're welcome.")]);
			await resumed.session.prompt("Thanks");
			expect(resumed.session.effectiveFocusMode).toBe("reading");
		} finally {
			resumed?.cleanup();
			harness.cleanup();
		}
	});
	it("a provider retry preserves the consumed decision", async () => {
		const harness = await createHarness({
			settings: {
				focusMode: "auto",
				retry: { enabled: true, maxRetries: 1, baseDelayMs: 1 },
			},
		});
		const decisions: CompanionRoutingDecision[] = [];
		try {
			harness.setResponses([
				() => {
					decisions.push(harness.session.turnCompanion);
					return fauxAssistantMessage("", {
						stopReason: "error",
						errorMessage: "429 rate limit exceeded",
					});
				},
				() => {
					decisions.push(harness.session.turnCompanion);
					return fauxAssistantMessage("Recovered.");
				},
			]);
			await harness.session.prompt("Read this source");
			expect(decisions).toHaveLength(2);
			expect(decisions[1]).toBe(decisions[0]);
		} finally {
			harness.cleanup();
		}
	});

	it("explicit shared response restores prior arc and does not leak to a queued request", async () => {
		const harness = await createHarness({ settings: { focusMode: "curious" } });
		try {
			harness.setResponses([fauxAssistantMessage("Here.")]);
			await harness.session.prompt("Solaris mode");
			harness.setResponses([
				async () => {
					await harness.session.followUp("Atoman mode");
					return fauxAssistantMessage("Shared reply.");
				},
				() => fauxAssistantMessage("Queued Atoman reply."),
			]);
			await harness.session.promptTwin({
				mode: "default",
				subject: "Consider this tradeoff",
			});
			expect(
				harness.session.messages
					.filter((m) => m.role === "assistant")
					.map((m) => m.companion),
			).toEqual(["solaris", "blended", "atoman"]);
			expect(harness.session.turnCompanion.orientation).toBe("atoman");
		} finally {
			harness.cleanup();
		}
	});

	it("a plain shared response restores its prior explicit arc", async () => {
		const harness = await createHarness({ settings: { focusMode: "curious" } });
		try {
			harness.setResponses([fauxAssistantMessage("Here.")]);
			await harness.session.prompt("Atoman mode");
			const prior = harness.session.turnCompanion;
			harness.setResponses([fauxAssistantMessage("Shared.")]);
			await harness.session.promptTwin({
				mode: "default",
				subject: "This tradeoff",
			});
			expect(harness.session.turnCompanion).toBe(prior);
		} finally {
			harness.cleanup();
		}
	});

	it("request preparation rejects concurrent unqueued input without changing its decision", async () => {
		let attempted = false;
		let harness: Awaited<ReturnType<typeof createHarness>>;
		const guard: ExtensionFactory = (pi) => {
			pi.on("before_agent_start", async () => {
				if (attempted) return;
				attempted = true;
				const prior = harness.session.turnCompanion;
				await expect(harness.session.prompt("Atoman mode")).rejects.toThrow(
					"already processing",
				);
				expect(harness.session.turnCompanion).toBe(prior);
			});
		};
		harness = await createHarness({
			settings: { focusMode: "curious" },
			extensionFactories: [guard],
		});
		try {
			harness.setResponses([fauxAssistantMessage("Unchanged.")]);
			await harness.session.prompt("Explain this");
			expect(attempted).toBe(true);
		} finally {
			harness.cleanup();
		}
	});

	it("branch navigation recovers its own selected/effective work mode", async () => {
		const harness = await createHarness({ settings: { focusMode: "auto" } });
		try {
			harness.setResponses([fauxAssistantMessage("Read.")]);
			await harness.session.prompt("Read this source");
			const leaf = harness.sessionManager.getLeafId();
			if (!leaf) throw new Error("Missing branch leaf");
			harness.session.selectFocusMode("review");
			harness.setResponses([fauxAssistantMessage("Reviewed.")]);
			await harness.session.prompt("Audit the patch");
			await harness.session.navigateTree(leaf, { summarize: false });
			expect(harness.session.focusSelection).toBe("auto");
			expect(harness.session.effectiveFocusMode).toBe("reading");
		} finally {
			harness.cleanup();
		}
	});

	it("typed approval can inform Auto without creating any approval", async () => {
		const harness = await createHarness({ settings: { focusMode: "auto" } });
		try {
			harness.setResponses([fauxAssistantMessage("Here is the design.")]);
			await harness.session.prompt("What should the product become?");
			harness.session.recordPlanArtifactApproval({
				body: "Implement the bounded routing patch",
				label: "Routing patch",
			});
			harness.setResponses([
				fauxAssistantMessage("Proceeding within approval."),
			]);
			await harness.session.prompt("Proceed");
			expect(harness.session.effectiveFocusMode).toBe("ship");
		} finally {
			harness.cleanup();
		}
	});

	it("a cancelled and cleared queue never commits its companion", async () => {
		const harness = await createHarness({ settings: { focusMode: "curious" } });
		try {
			harness.setResponses([
				async () => {
					const prior = harness.session.turnCompanion;
					await harness.session.followUp("Atoman mode");
					expect(harness.session.clearQueue().followUp).toEqual([
						"Atoman mode",
					]);
					harness.session.agent.abort();
					expect(harness.session.turnCompanion).toBe(prior);
					return fauxAssistantMessage("", { stopReason: "aborted" });
				},
			]);
			await harness.session.prompt("Solaris mode");
			expect(harness.session.turnCompanion.orientation).toBe("solaris");
			expect(harness.session.pendingMessageCount).toBe(0);
		} finally {
			harness.cleanup();
		}
	});

	it("manual compaction preserves policy/decision and subsequent closure", async () => {
		const compact: ExtensionFactory = (pi) => {
			pi.on("session_before_compact", (event) => ({
				compaction: {
					summary: "Preserve the source-reading arc",
					firstKeptEntryId: event.preparation.firstKeptEntryId,
					tokensBefore: event.preparation.tokensBefore,
				},
			}));
		};
		const harness = await createHarness({
			settings: {
				focusMode: "auto",
				compaction: { enabled: true, reserveTokens: 50, keepRecentTokens: 50 },
			},
			extensionFactories: [compact],
		});
		try {
			harness.setResponses([fauxAssistantMessage("Read.")]);
			await harness.session.prompt("Read this source");
			const prior = harness.session.turnCompanion;
			for (const text of ["a".repeat(4000), "b".repeat(4000), "recent"])
				harness.sessionManager.appendMessage({
					role: "user",
					content: text,
					timestamp: 1,
				});
			await harness.session.compact();
			expect(harness.session.turnCompanion).toBe(prior);
			harness.setResponses([fauxAssistantMessage("You're welcome.")]);
			await harness.session.prompt("Thanks");
			expect(harness.session.effectiveFocusMode).toBe("reading");
		} finally {
			harness.cleanup();
		}
	});

	it("turn-scoped companion requests retain closure but do not leak into substantive manual work", async () => {
		const harness = await createHarness({ settings: { focusMode: "curious" } });
		try {
			for (const text of [
				"Atoman mode for this reply",
				"Thanks",
				"Explain this idea",
			]) {
				harness.setResponses([fauxAssistantMessage("Response.")]);
				await harness.session.prompt(text);
			}
			expect(
				harness.session.messages
					.filter((m) => m.role === "assistant")
					.map((m) => m.companion),
			).toEqual(["atoman", "atoman", "solaris"]);
		} finally {
			harness.cleanup();
		}
	});

	it("extension prompt changes keep only one canonical runtime relation", async () => {
		const extension: ExtensionFactory = (pi) => {
			pi.on("before_agent_start", (event) => ({
				systemPrompt: `${event.systemPrompt}\nKeep this extension instruction.`,
			}));
		};
		const harness = await createHarness({
			settings: { focusMode: "auto" },
			extensionFactories: [extension],
		});
		try {
			harness.setResponses([
				(context) => {
					expect(context.systemPrompt?.match(/# Turn routing/g)).toHaveLength(
						1,
					);
					expect(context.systemPrompt).toContain(
						harness.session.turnCompanion.decisionId,
					);
					expect(context.systemPrompt).toContain(
						"Keep this extension instruction.",
					);
					return fauxAssistantMessage("Read.");
				},
			]);
			await harness.session.prompt("Read this source");
		} finally {
			harness.cleanup();
		}
	});

	it("a fork recovers branch-local routing rather than the later branch or global default", async () => {
		const harness = await createHarness({ settings: { focusMode: "auto" } });
		let fork: Awaited<ReturnType<typeof createHarness>> | undefined;
		try {
			harness.setResponses([fauxAssistantMessage("Read.")]);
			await harness.session.prompt("Read this source");
			const leaf = harness.sessionManager.getLeafId();
			if (!leaf) throw new Error("Missing fork leaf");
			harness.session.selectFocusMode("review");
			harness.setResponses([fauxAssistantMessage("Review.")]);
			await harness.session.prompt("Audit this patch");
			harness.sessionManager.createBranchedSession(leaf);
			fork = await createHarness({
				sessionManager: harness.sessionManager,
				settings: { focusMode: "ship" },
			});
			expect(fork.session.focusSelection).toBe("auto");
			expect(fork.session.effectiveFocusMode).toBe("reading");
		} finally {
			fork?.cleanup();
			harness.cleanup();
		}
	});

	it("unreadable custom doctrine falls back without claiming a new work mode", () => {
		mkdirSync(join(dir, "modes", "curious.md"), { recursive: true });
		const loaded = loadFocusModeDoctrine("curious", { agentDir: dir });
		expect(loaded.path).toMatch(/doctrine\/modes\/curious\.md$/);
		expect(loaded.problems.join()).toContain(
			"using the built-in curious doctrine",
		);
	});

	it("extension-generated user text is context, not a companion command from Chief", async () => {
		const harness = await createHarness({ settings: { focusMode: "curious" } });
		try {
			harness.setResponses([fauxAssistantMessage("Explained.")]);
			await harness.session.prompt("Explain this");
			const prior = harness.session.turnCompanion;
			harness.setResponses([
				(context) => {
					expect(relation(context.systemPrompt).join()).toContain(
						"Solaris leads",
					);
					return fauxAssistantMessage("Context received.");
				},
			]);
			await harness.session.sendUserMessage("Atoman mode");
			expect(harness.session.turnCompanion).toBe(prior);
			expect(
				harness.session.messages.filter((m) => m.role === "assistant").at(-1)
					?.companion,
			).toBe("solaris");
		} finally {
			harness.cleanup();
		}
	});

	it("focus selection does not change autonomy or the active request", async () => {
		const harness = await createHarness({
			settings: { focusMode: "curious", autonomyPosture: "plan" },
		});
		try {
			harness.setResponses([
				() => {
					const decision = harness.session.turnCompanion;
					harness.session.selectFocusMode("auto");
					expect(harness.session.turnCompanion).toBe(decision);
					expect(harness.settingsManager.getAutonomyPosture()).toBe("plan");
					return fauxAssistantMessage("Unchanged.");
				},
			]);
			await harness.session.prompt("Explain this");
		} finally {
			harness.cleanup();
		}
	});
});
