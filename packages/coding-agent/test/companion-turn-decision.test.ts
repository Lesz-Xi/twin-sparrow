import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentMessage } from "@twin-sparrow/agent";
import { type Context, fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import { inferCompanionSummaryFrame } from "../src/core/compaction/companion-summary-style.js";
import type { CompanionRoutingDecision } from "../src/core/companion/companion-routing.js";
import type { ExtensionFactory } from "../src/core/extensions/types.js";
import { createHardeningExtension } from "../src/core/hardening/hardening-extension.js";
import { updateMemory } from "../src/core/hardening/memory-updater.js";
import { initTaskMemory } from "../src/core/hardening/task-memory.js";
import { createHarness } from "./suite/harness.js";

const ATOMAN: CompanionRoutingDecision = {
	orientation: "atoman",
	certainty: "low",
	signal: "default",
	preservedContinuity: false,
	rationale: "The focus mode softly biases ambiguous new turns toward Atoman.",
};
/** Prose a router would read as Solaris: the assistant's own words must not move memory. */
const SOLARIS_PROSE =
	"Let me explain why this matters and reflect on what it means.";

describe("one companion decision per turn", () => {
	it("records the session's decision in memory, never the assistant's prose", () => {
		const memory = initTaskMemory("Find me this paper", null, null, ATOMAN);
		const turn = {
			assistantText: SOLARIS_PROSE,
			toolResults: [],
			turnIndex: 1,
		};
		expect(updateMemory(memory, { ...turn, companion: ATOMAN })).toMatchObject({
			companionOrientation: "atoman",
			companionRationale: ATOMAN.rationale,
		});
		// Without a decision the memory keeps what it had.
		expect(updateMemory(memory, turn).companionOrientation).toBe("atoman");
	});

	it("opens a task with the session's decision, routing the goal only where none was made", () => {
		const goal = "Help me reflect on why this matters";
		expect(initTaskMemory(goal, null, null, ATOMAN).companionOrientation).toBe(
			"atoman",
		);
		expect(initTaskMemory(goal, null, null).companionOrientation).toBe(
			"solaris",
		);
	});

	it("writes a compaction summary through the companion that led the last turn", () => {
		const user = (content: string): AgentMessage => ({
			role: "user",
			content,
			timestamp: 0,
		});
		const led = (companion: "solaris" | "atoman"): AgentMessage => ({
			...fauxAssistantMessage("Done."),
			companion,
		});
		// The stamp outranks the text: the text alone would lean Atoman.
		expect(
			inferCompanionSummaryFrame([
				user("Fix the failing build and ship it"),
				led("solaris"),
			]).orientation,
		).toBe("solaris");
		// A history from before stamps is read from its text.
		expect(
			inferCompanionSummaryFrame([user("Fix the failing build and ship it")])
				.orientation,
		).toBe("atoman");
		// And it is never neither.
		expect(inferCompanionSummaryFrame([]).orientation).toBe("solaris");
	});

	describe("in a session, with hardening", () => {
		let dir: string;
		beforeEach(() => {
			dir = mkdtempSync(join(tmpdir(), "turn-companion-"));
			vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
		});
		afterEach(() => {
			vi.unstubAllEnvs();
			rmSync(dir, { recursive: true, force: true });
		});

		it("gives the stamp, what extensions read and the task memory one companion", async () => {
			const seen: (string | undefined)[] = [];
			const recorder: ExtensionFactory = (pi) => {
				pi.on("before_agent_start", (_event, ctx) => {
					seen.push(ctx.getTurnCompanion?.()?.orientation);
				});
				pi.on("turn_end", (_event, ctx) => {
					seen.push(ctx.getTurnCompanion?.()?.orientation);
				});
			};
			const harness = await createHarness({
				// Ship leads ambiguous turns with Atoman; routing the prompt
				// without the mode, as task memory used to, says Solaris.
				settings: { focusMode: "ship" },
				extensionFactories: [
					createHardeningExtension({
						logLevel: "off",
						kinshipInjection: false,
						companionRootDir: join(dir, "companion"),
					}),
					recorder,
				],
			});
			const modelSaw: string[] = [];
			const reply = (context: Context) => {
				modelSaw.push(JSON.stringify(context.messages));
				return fauxAssistantMessage(SOLARIS_PROSE);
			};
			try {
				harness.setResponses([reply]);
				await harness.session.prompt("Chief, can u find me this Paper");
				harness.setResponses([reply]);
				await harness.session.prompt("Yes");

				const stamps = harness.session.messages
					.filter((message) => message.role === "assistant")
					.map((message) => message.companion);
				expect(stamps).toEqual(["atoman", "atoman"]);
				expect(seen).toEqual(["atoman", "atoman", "atoman", "atoman"]);
				expect(harness.session.turnCompanion.orientation).toBe("atoman");
				// Both turns' task memory names Atoman, despite the Solaris prose between them.
				expect(modelSaw).toHaveLength(2);
				for (const request of modelSaw) {
					expect(request).toContain("Companion: Atoman");
					expect(request).not.toContain("Companion: Solaris");
				}
			} finally {
				harness.cleanup();
			}
		});
	});
});
