import { readFileSync } from "node:fs";
import type { AssistantCompanion } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import { routeAssistantCompanion } from "../src/core/companion/companion-routing.js";
import { FOCUS_MODES, type FocusMode } from "../src/core/focus-mode-context.js";

/** The opening of the craft-mode session of 2026-10-31, whose 53 turns all lost their header. */
const CRAFT_SESSION = [
	"Chief, can u find me this Paper: [Image #1]",
	"Chief, Vercel has this Geist Serif new fonts. Can web search on how can I used it especially when I'm doing Web design?",
	"Yes",
];
/** Both poles' cues, within one of each other: the router sees a blend. */
const MIXED = "Explain why the test fails, then fix it";

describe("companion routing: every turn has a lead", () => {
	it("never leaves an ordinary turn without a lead, in any mode or state", () => {
		const prompts = [
			...CRAFT_SESSION,
			MIXED,
			"",
			"I'm overwhelmed by all of this",
			"ship it now",
			"Solaris mode",
		];
		const modes: (FocusMode | undefined)[] = [undefined, ...FOCUS_MODES];
		const currents: (AssistantCompanion | undefined)[] = [
			undefined,
			"solaris",
			"atoman",
			"blended",
		];
		for (const focusMode of modes)
			for (const current of currents)
				for (const prompt of prompts)
					expect(
						routeAssistantCompanion(prompt, current, { focusMode }).orientation,
						`${JSON.stringify(prompt)} from ${current} in ${focusMode}`,
					).not.toBe("blended");
	});

	it("leads the craft session of 2026-10-31 with Solaris, turn after turn", () => {
		let current: AssistantCompanion | undefined;
		for (const prompt of CRAFT_SESSION) {
			current = routeAssistantCompanion(prompt, current, {
				focusMode: "craft",
			}).orientation;
			expect(current, prompt).toBe("solaris");
		}
	});

	it.each([
		[undefined, "solaris"],
		["craft", "solaris"],
		["reading", "solaris"],
		["curious", "solaris"],
		["ship", "atoman"],
		["review", "atoman"],
	] as const)(
		"gives a blend of both poles to the mode's lead (%s → %s)",
		(focusMode, lead) => {
			const decision = routeAssistantCompanion(MIXED, undefined, { focusMode });
			expect(decision.source).toBe(focusMode ? "manual" : "auto");
			expect(decision.orientation).toBe(lead);
		},
	);

	it("treats a blended current as no lead to keep: the turn takes the mode's", () => {
		expect(
			routeAssistantCompanion("Yes", "blended", { focusMode: "ship" })
				.orientation,
		).toBe("atoman");
		expect(
			routeAssistantCompanion("Yes", "blended", { focusMode: "craft" })
				.orientation,
		).toBe("solaris");
	});

	it("still lets Chief's word, distress and urgency decide first", () => {
		const override = routeAssistantCompanion("Solaris mode", "atoman", {
			focusMode: "ship",
		});
		expect(override).toMatchObject({
			orientation: "solaris",
			signal: "explicit_override",
		});
		expect(
			routeAssistantCompanion("I'm overwhelmed by all of this", "atoman")
				.signal,
		).toBe("distress");
		expect(routeAssistantCompanion("ship it now", "solaris").signal).toBe(
			"urgency",
		);
	});
});

/** The contract every router runs: the runtime here, the Claude plugin's capsule next. */
const SPEC = JSON.parse(
	readFileSync(
		new URL("./fixtures/companion-routing-spec.json", import.meta.url),
		"utf8",
	),
) as {
	cases: {
		prompt: string;
		current: AssistantCompanion | null;
		mode: FocusMode | null;
		lead: "solaris" | "atoman";
		why: string;
	}[];
};

describe("the companion routing spec", () => {
	it.each(SPEC.cases)("$why: $lead", ({ prompt, current, mode, lead }) => {
		expect(
			routeAssistantCompanion(prompt, current ?? undefined, {
				focusMode: mode ?? undefined,
			}).orientation,
		).toBe(lead);
	});
});
