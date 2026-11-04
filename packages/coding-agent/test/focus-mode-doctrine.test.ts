import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Context, fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import {
	FOCUS_MODE_LEADS,
	FOCUS_MODES,
	type FocusMode,
} from "../src/core/focus-mode-context.js";
import {
	formatFocusModePromptSection,
	loadFocusModeDoctrine,
} from "../src/core/focus-mode-doctrine.js";
import { countTextTokens } from "../src/core/token-budget.js";
import { createHarness } from "./suite/harness.js";

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "focus-doctrine-"));
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(dir, { recursive: true, force: true });
});

/** Chief's own doctrine file for `mode`, in a temp agent dir. */
function chiefDoctrine(mode: FocusMode, content: string): string {
	mkdirSync(join(dir, "modes"), { recursive: true });
	writeFileSync(join(dir, "modes", `${mode}.md`), content);
	return dir;
}

const NAMES = { solaris: "Solaris", atoman: "Atoman" } as const;

describe("focus-mode doctrine", () => {
	it.each(FOCUS_MODES)(
		"ships a valid %s doctrine: a witness duty, sourced principles, skills, a next mode",
		(mode) => {
			const loaded = loadFocusModeDoctrine(mode, { agentDir: dir });
			expect(loaded.problems).toEqual([]);
			expect(loaded.path).toMatch(new RegExp(`doctrine/modes/${mode}\\.md$`));
			const { doctrine } = loaded;
			expect(doctrine.witnessDuty).toMatch(/\?$/);
			expect(doctrine.principles.length).toBeGreaterThan(0);
			for (const principle of doctrine.principles)
				expect(principle.source.trim()).not.toBe("");
			expect(doctrine.skills.length).toBeGreaterThan(0);
			expect(doctrine.next.length).toBeGreaterThan(0);
			expect(doctrine.next).not.toContain(mode);
		},
	);

	it.each(FOCUS_MODES)(
		"carries the %s relation, doctrine and skills in a few hundred tokens",
		(mode) => {
			const loaded = loadFocusModeDoctrine(mode, { agentDir: dir });
			const section = formatFocusModePromptSection(loaded);
			const lead = FOCUS_MODE_LEADS[mode];
			const witness = lead === "solaris" ? "atoman" : "solaris";
			expect(section).toContain(`# Focus Mode: ${mode}`);
			expect(section).toContain(
				`${NAMES[lead]} leads this turn. ${NAMES[witness]} is the witness and asks: ${loaded.doctrine.witnessDuty}`,
			);
			for (const principle of loaded.doctrine.principles)
				expect(section).toContain(`- ${principle.text}`);
			for (const skill of loaded.doctrine.skills)
				expect(section).toContain(`- ${skill.name}: ${skill.when}`);
			// The old tags no code read are gone.
			expect(section).not.toMatch(/biases|soft behavioral signal|-eligible/);
			// The relation, the witness protocol and the next-mode protocol included
			// (plan 10, Phases 3 to 5): 322 to 382 tokens on 2026-10-31.
			expect(countTextTokens(section).tokens).toBeLessThanOrEqual(400);
		},
	);

	it("uses Chief's own doctrine file when it is valid, from the next turn", () => {
		const agentDir = chiefDoctrine(
			"craft",
			[
				"---",
				"mode: craft",
				"witness_duty: Does it hold up in Chief's hands?",
				"principles:",
				"  - text: Prototype before polishing.",
				"    source: Chief, 2026-10-31",
				"skills:",
				"  - name: think-different",
				"    when: converging a product decision",
				"next: [ship]",
				"---",
				"Craft, Chief's way.",
			].join("\n"),
		);
		const loaded = loadFocusModeDoctrine("craft", { agentDir });
		expect(loaded.problems).toEqual([]);
		expect(loaded.path).toBe(join(agentDir, "modes", "craft.md"));
		const section = formatFocusModePromptSection(loaded);
		expect(section).toContain("Does it hold up in Chief's hands?");
		expect(section).toContain("- Prototype before polishing.");
		expect(section).toContain("Craft, Chief's way.");
	});

	it("falls back to the built-in doctrine, saying why, when Chief's file cannot be used", () => {
		const agentDir = chiefDoctrine(
			"ship",
			"---\nmode: ship\nprinciples: []\n---\nNo duty, no principles.",
		);
		const loaded = loadFocusModeDoctrine("ship", { agentDir });
		expect(loaded.path).toMatch(/doctrine\/modes\/ship\.md$/);
		expect(loaded.problems.join("\n")).toMatch(/witness_duty.*missing/);
		expect(loaded.problems.join("\n")).toMatch(/at least one principle/);
		expect(loaded.problems.at(-1)).toBe(
			"using the built-in ship doctrine instead",
		);
	});

	it("does not let a doctrine file set who leads: the routing spec does", () => {
		const agentDir = chiefDoctrine(
			"review",
			[
				"---",
				"mode: review",
				"lead: solaris",
				"witness_duty: Is it fair?",
				"principles:",
				"  - text: Findings first.",
				"    source: ORCHESTRATOR.md",
				"---",
			].join("\n"),
		);
		const loaded = loadFocusModeDoctrine("review", { agentDir });
		expect(loaded.path).toBe(join(agentDir, "modes", "review.md"));
		expect(loaded.problems.join("\n")).toMatch(
			/routing spec.*`lead` was ignored/,
		);
		expect(formatFocusModePromptSection(loaded)).toContain(
			"Atoman leads this turn.",
		);
	});

	it("leaves out a skill that is not installed, and says so", () => {
		const loaded = loadFocusModeDoctrine("ship", {
			agentDir: dir,
			knownSkills: new Set(["expert-engineer"]),
		});
		expect(loaded.doctrine.skills.map((skill) => skill.name)).toEqual([
			"expert-engineer",
		]);
		expect(loaded.problems).toEqual([
			expect.stringMatching(/`code-quality-skill` is not installed/),
		]);
	});

	it("keeps the turn when the built-in doctrine is missing: no doctrine, a problem, no crash", () => {
		const loaded = loadFocusModeDoctrine("curious", {
			agentDir: dir,
			packageDir: join(dir, "no-package"),
		});
		expect(loaded.doctrine.principles).toEqual([]);
		expect(loaded.problems[0]).toMatch(
			/built-in curious doctrine .* could not be used/,
		);
		expect(formatFocusModePromptSection(loaded)).toContain(
			"Solaris leads this turn.",
		);
	});

	it("names this turn's relation: the mode's witness, or the other companion's own question", () => {
		const ship = loadFocusModeDoctrine("ship", { agentDir: dir });
		const asUsual = formatFocusModePromptSection(ship, "atoman");
		expect(asUsual).toContain(
			"Atoman leads this turn. Solaris is the witness and asks: Is it still the thing Chief asked for?",
		);
		expect(asUsual).toContain(
			"end the reply with one line, <witness>what the check found, in one sentence</witness>. Most turns need none",
		);
		expect(formatFocusModePromptSection(ship, "solaris")).toContain(
			"Solaris leads this turn (ship is usually Atoman's). Atoman is the witness and asks: What is the next move, and how would we check it?",
		);
		const shared = formatFocusModePromptSection(ship, "blended");
		expect(shared).toContain(
			"This turn is shared: Solaris and Atoman answer together, so it has no witness.",
		);
		expect(shared).not.toContain("<witness>");
	});

	it("tells the model this turn's witness in a session, when the turn's lead is not the mode's", async () => {
		vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
		const harness = await createHarness({ settings: { focusMode: "ship" } });
		let systemPrompt = "";
		try {
			harness.setResponses([
				(context: Context) => {
					systemPrompt = context.systemPrompt ?? "";
					return fauxAssistantMessage("One thing at a time.");
				},
			]);
			await harness.session.prompt("I'm overwhelmed by all of this");
			expect(systemPrompt).toContain(
				"Solaris leads this turn (ship is usually Atoman's). Atoman is the witness and asks: What is the next move, and how would we check it?",
			);
		} finally {
			harness.cleanup();
		}
	});

	it("gives the model the mode's doctrine in a session", async () => {
		vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
		const harness = await createHarness({ settings: { focusMode: "review" } });
		let systemPrompt = "";
		try {
			harness.setResponses([
				(context: Context) => {
					systemPrompt = context.systemPrompt ?? "";
					return fauxAssistantMessage("Verdict first.");
				},
			]);
			await harness.session.prompt("Look over this change");
			expect(systemPrompt).toContain("# Focus Mode: review");
			expect(systemPrompt).toContain(
				"Solaris is the witness and asks: What is missing, and is the judgment fair to the work?",
			);
			expect(systemPrompt).toContain(
				"- For review, findings come first and are ordered by severity.",
			);
		} finally {
			harness.cleanup();
		}
	});
});
