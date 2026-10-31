import { describe, expect, it } from "vitest";
import { auditCompanionLeads } from "../scripts/audit-companion-leads.js";

const line = (message: object) => JSON.stringify({ type: "message", message });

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
		expect(auditCompanionLeads(jsonl)).toEqual({
			assistantTurns: 5,
			solaris: 1,
			atoman: 2,
			shared: 1,
			unstamped: 1,
		});
	});
});
