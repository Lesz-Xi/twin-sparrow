import { describe, expect, it } from "vitest";
import { auditCompanionLeads } from "../scripts/audit-companion-leads.js";

const line = (message: object) => JSON.stringify({ type: "message", message });
const text = (value: string) => [{ type: "text", text: value }];

describe("the companion lead audit", () => {
	it("counts each assistant turn by its lead, and the turns without one", () => {
		const jsonl = [
			line({ role: "user", content: "hello" }),
			line({ role: "assistant", companion: "solaris" }),
			line({ role: "assistant", companion: "atoman" }),
			line({ role: "assistant", companion: "atoman" }),
			line({ role: "assistant", companion: "blended" }),
			line({ role: "assistant" }),
			"not json",
			JSON.stringify({ type: "session" }),
		].join("\n");
		expect(auditCompanionLeads(jsonl)).toMatchObject({
			assistantTurns: 5,
			solaris: 1,
			atoman: 2,
			shared: 1,
			unstamped: 1,
		});
	});

	it("counts the witness lines on replies that end a turn, with who led", () => {
		const jsonl = [
			// A tool step is not a reply.
			line({
				role: "assistant",
				companion: "atoman",
				stopReason: "toolUse",
				content: text("<witness>not counted</witness>"),
			}),
			line({
				role: "assistant",
				companion: "atoman",
				stopReason: "stop",
				content: text(
					"Shipped.\n<witness>The migration has no down step.</witness>",
				),
			}),
			line({
				role: "assistant",
				companion: "solaris",
				stopReason: "stop",
				content: text("Here is the shape."),
			}),
		].join("\n");
		const audit = auditCompanionLeads(jsonl);
		expect(audit.replies).toBe(2);
		expect(audit.witnessLines).toEqual([
			{ lead: "atoman", line: "The migration has no down step." },
		]);
	});

	it("counts focus-mode changes and what became of next-mode proposals", () => {
		const custom = (customType: string, data: object) =>
			JSON.stringify({ type: "custom", customType, data });
		const jsonl = [
			custom("focus-mode-proposal", {
				from: "ship",
				to: "review",
				outcome: "accepted",
			}),
			custom("focus-mode-change", {
				from: "ship",
				to: "review",
				via: "proposal",
			}),
			custom("focus-mode-proposal", {
				from: "review",
				to: "ship",
				outcome: "declined",
			}),
			custom("focus-mode-proposal", {
				from: "review",
				to: "curious",
				outcome: "superseded",
			}),
			custom("focus-mode-change", {
				from: "review",
				to: "reading",
				via: "key",
			}),
			custom("reviewable-artifact", {}),
		].join("\n");
		const audit = auditCompanionLeads(jsonl);
		expect(audit.modeChanges).toBe(2);
		expect(audit.proposals).toEqual({
			accepted: 1,
			declined: 1,
			superseded: 1,
		});
		expect(audit.assistantTurns).toBe(0);
	});
});
