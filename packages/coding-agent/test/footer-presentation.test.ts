import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { setKeybindings, visibleWidth } from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	type ArtifactReviewSummary,
	buildAdmissionInstrumentState,
	canArtifactUnlockAction,
} from "../src/core/admission/index.js";
import type { AgentSession } from "../src/core/agent-session.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { createWorkingState } from "../src/core/working-state.js";
import { AdmissionInstrumentComponent } from "../src/modes/interactive/components/admission-instrument.js";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import { emptyContinuitySnapshot } from "../src/modes/interactive/components/continuity-ribbon.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { PlanReviewLifecycle } from "../src/modes/interactive/plan-review-lifecycle.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
	// The footer names real bound keys; install the app bindings as the TUI does.
	setKeybindings(new KeybindingsManager());
});
afterEach(() => vi.unstubAllEnvs());

function footer(): FooterComponent {
	const session = {
		state: {
			model: { id: "test-model", reasoning: true },
			thinkingLevel: "high",
		},
		getContextUsage: () => ({ percent: 39 }),
		sessionManager: {
			getCwd: () => "/tmp/workspace",
			getSessionName: () => undefined,
		},
	} as unknown as AgentSession;
	const data = {
		getGitBranch: () => "main",
		getSidecarContextDisplay: () => undefined,
		getExtensionStatuses: () => new Map<string, string>(),
	} as unknown as ReadonlyFooterDataProvider;
	return new FooterComponent(session, data);
}

const blockedArtifact: ArtifactReviewSummary = {
	id: "footer-polish",
	artifactType: "plan",
	label: "Footer polish",
	source: "test",
	approvalState: "required",
	status: "blocked",
	actionGate: "locked",
	actionGateReason: "Implementation section requires approval.",
	sections: [
		{
			heading: "Implementation",
			preview: "Change presentation only.",
			approvalState: "required",
		},
	],
};

describe("footer presentation boundaries", () => {
	it.each(["solaris", "atoman"] as const)(
		"removes %s only from the footer, preserving transcript identity and useful signals",
		(pole) => {
			vi.stubEnv("TWIN_TUI_SHOW_COMPANION_LABELS", "1");
			const component = footer();
			component.setContinuity(
				emptyContinuitySnapshot({
					pole,
					posture: "auto",
					focus: "curious",
					artifactGate: { state: "blocked" },
				}),
			);
			const rendered = component
				.render(180)
				.map(stripAnsiForHitTest)
				.join("\n");
			for (const label of ["Solaris", "Atoman", "blocked"])
				expect(rendered).not.toContain(label);
			for (const value of ["/tmp/workspace", "main", "ready"])
				expect(rendered).not.toContain(value);
			// The focus mode is shown and clickable, at Chief's request (2026-10-31);
			// the companion's identity stays in the transcript.
			for (const value of [
				"39% ctx",
				"test-model",
				"high",
				"curious focus",
				"~ autonomy",
			])
				expect(rendered).toContain(value);
			// The default posture is rest; it is not repeated on the line.
			expect(rendered).not.toMatch(/·\s*auto\s*·/);
			const message = {
				...fauxAssistantMessage(
					fauxText("Presentation is separate from enforcement."),
				),
				companion: pole,
			};
			const transcript = new AssistantMessageComponent(message)
				.render(100)
				.map(stripAnsiForHitTest)
				.join("\n");
			expect(transcript).toContain(pole === "solaris" ? "Solaris" : "Atoman");
			for (const width of [24, 48, 90])
				for (const line of component.render(width))
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		},
	);

	it("starts directly with the model when nothing departs from rest", () => {
		const component = footer();
		component.setContinuity(
			emptyContinuitySnapshot({
				pole: "atoman",
				posture: "auto",
				artifactGate: { state: "blocked" },
			}),
		);
		expect(
			stripAnsiForHitTest(component.render(180)[0] ?? "").startsWith(
				"test-model · high · 39% ctx",
			),
		).toBe(true);
	});

	it("lets key hints yield one at a time, the posture key last", () => {
		const component = footer();
		component.setContinuity(emptyContinuitySnapshot({ posture: "auto" }));
		const at = (width: number) =>
			stripAnsiForHitTest(component.render(width)[0] ?? "");
		expect(at(120)).toMatch(/f6 reference · ~ autonomy · \? keys$/);
		expect(at(60)).toMatch(/39% ctx\s+f6 reference · ~ autonomy$/);
		expect(at(42)).toMatch(/39% ctx\s+~ autonomy$/);
	});

	it("keeps the context percentage when the model yields on a narrow line", () => {
		const component = footer();
		component.setContinuity(
			emptyContinuitySnapshot({ posture: "always-approve" }),
		);
		const narrow = stripAnsiForHitTest(component.render(28)[0] ?? "");
		expect(narrow).toContain("always-approve");
		expect(narrow).toContain("39% ctx");
		expect(narrow).not.toContain("test-model");
	});

	it("keeps the artifact's blocker and reason in Artifact Review", () => {
		const state = buildAdmissionInstrumentState({
			workingState: createWorkingState("Footer polish", "implementation"),
			supplemental: { artifactReview: [blockedArtifact] },
		});
		const output = new AdmissionInstrumentComponent({ state })
			.render(140)
			.map(stripAnsiForHitTest)
			.join("\n");
		expect(output).toContain("Footer polish");
		expect(output).toContain("action gate: locked");
		expect(output).toContain("Implementation section requires approval.");
		expect(canArtifactUnlockAction(blockedArtifact)).toBe(false);
	});

	it("keeps a blocked plan's reason on its approval surface", () => {
		const planReview = new PlanReviewLifecycle();
		planReview.beginRun(true);
		planReview.settle(planReview.settling(), "stop", true);
		const status = vi.fn();
		const warning = vi.fn();
		const close = vi.fn();
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			runtimeHost: {
				session: {
					isStreaming: false,
					recordPlanArtifactApproval: () => ({
						gate: { state: "blocked", reasons: ["Required review missing."] },
					}),
				},
			},
			planReview,
			planAperture: { getBody: () => "Approved plan text", setStatus: status },
			showWarning: warning,
			closePlanAperture: close,
			ui: { requestRender: vi.fn() },
		}) as { handlePlanApertureAction(action: "approve"): void };
		mode.handlePlanApertureAction("approve");
		expect(close).not.toHaveBeenCalled();
		expect(status).toHaveBeenCalledWith(
			"plan gate blocked · Required review missing.",
		);
		expect(warning).toHaveBeenCalledWith(
			"Plan execution held: Required review missing.",
		);
	});

	it("still refuses an unapproved artifact action and identifies the artifact in the warning", async () => {
		const prompt = vi.fn();
		const warning = vi.fn();
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			runtimeHost: { session: { isCompacting: false, prompt } },
			resolveAdmissionCommandArtifact: () => blockedArtifact,
			showWarning: warning,
		}) as { handleArtifactActionCommand(text: string): Promise<void> };
		await mode.handleArtifactActionCommand(
			'/artifact-action --artifact footer-polish --instruction "Continue"',
		);
		expect(prompt).not.toHaveBeenCalled();
		expect(warning).toHaveBeenCalledExactlyOnceWith(
			"Artifact action gate locked: Footer polish — Implementation section requires approval.",
		);
	});
});
