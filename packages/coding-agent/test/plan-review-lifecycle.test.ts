import { fauxAssistantMessage } from "@twin-sparrow/ai";
import {
	resetCapabilitiesCache,
	setCellDimensions,
	type TUI,
	withoutActivityImage,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentSession } from "../src/core/agent-session.js";
import { PlanApertureComponent } from "../src/modes/interactive/components/plan-aperture.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { PlanReviewLifecycle } from "../src/modes/interactive/plan-review-lifecycle.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const PLAN =
	"# Plan\n\n## Approach\nImplement the lifecycle guard and verify all transitions before execution.";
const cards: PlanApertureComponent[] = [];
const noop = () => {};
function call(h: object, key: string, ...args: unknown[]): unknown {
	const fn: unknown = Reflect.get(InteractiveMode.prototype, key);
	if (typeof fn !== "function")
		throw new Error(`Missing production method ${key}`);
	return Reflect.apply(fn, h, args);
}
function fixture() {
	let finishRun: () => void = noop;
	const idle = new Promise<void>((resolve) => {
		finishRun = resolve;
	});
	const session = {
		isStreaming: true,
		retryAttempt: 0,
		agent: { waitForIdle: () => idle },
		abort: vi.fn(async () => {}),
		recordPlanArtifactApproval: vi.fn(),
		getWorkingState: () => ({ nextStep: "" }),
	};
	const ui = {
		terminal: { rows: 40 },
		requestRender: vi.fn(),
		reassertMouseReporting: noop,
		setFocus: noop,
	} as unknown as TUI;
	const h = Object.create(InteractiveMode.prototype) as Record<string, unknown>;
	const review = new PlanReviewLifecycle();
	review.beginRun(true);
	const card = new PlanApertureComponent({
		ui,
		body: "",
		getReviewPhase: () => review.view(session.isStreaming),
		onAction: (action) => {
			call(h, "handlePlanApertureAction", action);
		},
		onBodyChange: (body) => {
			h.lastPlanBody = body;
		},
	});
	cards.push(card);
	card.setFrameRows(40);
	card.updateStreamingBody(PLAN);
	Object.assign(h, {
		isInitialized: true,
		ui,
		runtimeHost: { session },
		editor: {},
		footer: { invalidate: noop },
		planReview: review,
		planAperture: card,
		planApertureHandle: { focus: noop, hide: noop },
		lastPlanBody: PLAN,
		planApertureStreaming: true,
		planApertureSessionActive: true,
		planApertureDismissedThisTurn: false,
		pendingTools: new Map(),
		streamingComponent: { updateContent: noop, setThinkingShimmerActive: noop },
		shouldBufferViewportLiveUpdates: () => false,
		addAssistantThinkingTraceToLedger: noop,
		reconcilePendingAdmissionCommandArtifacts: noop,
		offerFocusModeProposal: noop,
		shouldRouteTurnToPlanAperture: () => true,
		ensurePlanApertureChatMarker: noop,
		refreshContinuityRibbon: noop,
		requestPlanAperturePaint: noop,
		updateBuiltInHeader: vi.fn(),
		showStatus: vi.fn(),
		showWarning: vi.fn(),
		replacePlanApertureChatMarker: noop,
		reportAgentEndToAurelian: noop,
		libraryLink: { turnEnded: noop },
		clearDeferredViewportUpdates: noop,
		syncOperationRail: noop,
		playAudioForLatestAssistant: async () => {},
		handleStandingGoalObserveOnly: async () => {},
		checkShutdownRequested: async () => {},
		updateArtifactGateSignal: noop,
	});
	return {
		h,
		card,
		session,
		review,
		finish: async () => {
			session.isStreaming = false;
			finishRun();
			await Promise.resolve();
			await Promise.resolve();
		},
	};
}
function screen(card: PlanApertureComponent, width = 140) {
	return stripAnsi(card.render(width).map(withoutActivityImage).join("\n"));
}
async function messageEnd(
	h: object,
	stopReason: "toolUse" | "stop" | "aborted" | "error" | "length" = "toolUse",
	text = PLAN,
) {
	await call(h, "handleEvent", {
		type: "message_end",
		message: fauxAssistantMessage(text, { stopReason }),
	});
}
async function end(
	h: object,
	stopReason: "stop" | "aborted" | "error" | "length" = "stop",
) {
	await call(h, "handleEvent", {
		type: "agent_end",
		messages: [fauxAssistantMessage(PLAN, { stopReason })],
	});
}
beforeEach(() => {
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
	vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "none");
	resetCapabilitiesCache();
	setCellDimensions({ widthPx: 9, heightPx: 18 });
	initTheme("tungsten", true);
});
afterEach(() => {
	for (const card of cards.splice(0)) card.dispose();
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
});

describe("Plan run eligibility", () => {
	it("core approval rejects live runs and empty documents before recording a judgment", () => {
		const approve = AgentSession.prototype.recordPlanArtifactApproval;
		expect(() =>
			Reflect.apply(approve, { isStreaming: true }, [{ body: PLAN }]),
		).toThrow("agent run is active");
		expect(() =>
			Reflect.apply(approve, { isStreaming: false }, [{ body: "  " }]),
		).toThrow("empty plan");
	});
	it("keeps every review key hidden and inert through message/tool boundaries", async () => {
		const f = fixture();
		await messageEnd(f.h);
		expect(screen(f.card)).not.toContain("a approve");
		for (const key of ["a", "e", "s", "c"]) f.card.handleInput(key);
		expect(screen(f.card)).not.toContain("editing ·");
		expect(screen(f.card)).not.toContain("commenting");
		expect(f.session.recordPlanArtifactApproval).not.toHaveBeenCalled();
		f.card.updateStreamingBody(`${PLAN}\nLater text survives.`);
		expect(f.card.getBody()).toContain("Later text survives.");
	});
	it("waits for idle after successful agent_end, then exposes review immediately", async () => {
		const f = fixture();
		await messageEnd(f.h, "stop");
		await end(f.h);
		expect(f.review.phase).toBe("settling");
		expect(screen(f.card)).not.toContain("a approve");
		await f.finish();
		expect(f.review.phase).toBe("ready");
		expect(screen(f.card)).toContain("Ready for review");
		expect(screen(f.card)).toContain("a approve");
	});
	it.each(["aborted", "error", "length"] as const)(
		"does not promote %s drafts to review",
		async (reason) => {
			const f = fixture();
			await messageEnd(f.h, reason);
			await end(f.h, reason);
			await f.finish();
			expect(f.review.phase).toBe(
				reason === "error" ? "failed" : "interrupted",
			);
			expect(screen(f.card)).not.toContain("a approve");
			expect(screen(f.card)).toContain("s revise unfinished draft");
			f.card.handleInput("a");
			expect(f.session.recordPlanArtifactApproval).not.toHaveBeenCalled();
		},
	);
	it("close/reopen retains interruption; stale settlement cannot resurrect success", async () => {
		const f = fixture();
		await messageEnd(f.h, "stop");
		await end(f.h);
		f.card.handleInput("q");
		await f.finish();
		expect(f.review.phase).toBe("interrupted");
		f.h.ui = {
			terminal: { rows: 40 },
			requestRender: noop,
			reassertMouseReporting: noop,
			showOverlay: () => ({ focus: noop, hide: noop }),
		};
		expect(call(f.h, "reopenPlanAperture")).toBe(true);
		const reopened = f.h.planAperture;
		if (!(reopened instanceof PlanApertureComponent))
			throw new Error("No reopened card");
		cards.push(reopened);
		expect(screen(reopened)).toContain("Interrupted");
		expect(screen(reopened)).not.toContain("a approve");
	});
	it("ignores a late idle callback after a newer run takes ownership", async () => {
		const f = fixture();
		await messageEnd(f.h, "stop");
		await end(f.h);
		f.review.beginRun(true);
		await f.finish();
		expect(f.review.phase).toBe("planning");
		expect(screen(f.card)).not.toContain("a approve");
	});
	it("does not turn a still-busy ready draft into an editable document", () => {
		const f = fixture();
		const token = f.review.settling();
		f.review.settle(token, "stop", true);
		f.card.setBody(PLAN);
		f.card.handleInput("e");
		expect(screen(f.card)).not.toContain("editing ·");
	});
});

describe("Plain live document and stop", () => {
	it("shows the streamed document immediately and keeps every review action read-only", () => {
		const f = fixture();
		expect(screen(f.card)).toContain("Planning");
		expect(screen(f.card)).toContain(
			"Approval opens after successful completion.",
		);
		expect(screen(f.card)).toContain("Implement the lifecycle");
		expect(screen(f.card)).toContain("§1");
		expect(screen(f.card)).not.toContain("view draft");
		for (const key of ["a", "e", "s", "c"]) f.card.handleInput(key);
		expect(screen(f.card)).not.toContain("editing ·");
		expect(screen(f.card)).not.toContain("commenting");
		expect(f.session.recordPlanArtifactApproval).not.toHaveBeenCalled();
		expect(f.card.getBody()).toBe(PLAN);
		f.card.handleInput("d");
		expect(screen(f.card)).toContain("Implement the lifecycle");
	});
	it("stops into the retained visible draft and fences late message success or new-message capture", async () => {
		const f = fixture();
		f.card.handleInput("x");
		expect(f.session.abort).toHaveBeenCalledOnce();
		expect(f.h.planAperture).toBe(f.card);
		expect(screen(f.card)).toContain("Stop requested");
		await messageEnd(f.h, "stop");
		call(f.h, "beginPlanApertureStreaming");
		call(
			f.h,
			"feedPlanApertureStreamingText",
			`${PLAN}\nLate result must not replace the stopped draft.`,
		);
		await end(f.h);
		await f.finish();
		expect(f.review.phase).toBe("interrupted");
		expect(f.card.getBody()).toBe(PLAN);
		expect(screen(f.card)).toContain("s revise");
		expect(screen(f.card)).not.toContain("a approve");
		expect(screen(f.card)).not.toContain("Ready for review");
		f.review.beginRun(true);
		call(f.h, "beginPlanApertureStreaming");
		expect(f.h.planApertureDismissedThisTurn).toBe(false);
		expect(f.review.phase).toBe("planning");
	});
	it("reports abort failure without losing the draft or opening approval", async () => {
		const f = fixture();
		f.session.abort.mockRejectedValueOnce(
			new Error("cancellation unavailable"),
		);
		f.card.handleInput("x");
		await Promise.resolve();
		await Promise.resolve();
		expect(screen(f.card)).toContain("Stop failed · run may still be active");
		expect(f.h.showWarning).toHaveBeenCalledWith(
			"Plan stop failed; draft retained: cancellation unavailable",
		);
		expect(f.card.getBody()).toBe(PLAN);
		expect(screen(f.card)).not.toContain("a approve");
	});
});
