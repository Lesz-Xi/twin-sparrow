import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fauxAssistantMessage } from "@twin-sparrow/ai";
import {
	getPngDimensions,
	isActivityImageLine,
	resetCapabilitiesCache,
	setCellDimensions,
	type TUI,
	visibleWidth,
	withoutActivityImage,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentSession } from "../src/core/agent-session.js";
import { PlanApertureComponent } from "../src/modes/interactive/components/plan-aperture.js";
import {
	PlanningMotion,
	planningFieldAt,
} from "../src/modes/interactive/components/planning-field.js";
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
		abort: vi.fn(),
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
function screen(card: PlanApertureComponent) {
	return stripAnsi(card.render(140).map(withoutActivityImage).join("\n"));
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

describe("Approved horizontal geometry and handoff", () => {
	it("matches the approved browser field at all phases and transition samples", () => {
		const html = readFileSync(
			new URL(
				"../../../docs/architecture/plan-mode-audit-2026-11-01-evidence/planning-motion-study.html",
				import.meta.url,
			),
			"utf8",
		);
		const pure = html.slice(
			html.indexOf("const phases="),
			html.indexOf("function draw(seconds)"),
		);
		for (const seconds of [
			0, 1.0125, 2.25, 2.6, 3, 4.5375, 6.75, 7.1, 7.5, 8.5125, 9.75, 10.1, 10.5,
			12.0375, 14.25, 14.9, 15, 23,
		]) {
			const expected: unknown = vm.runInNewContext(
				`${pure}\nJSON.stringify(fieldAt(${seconds}))`,
			);
			if (typeof expected !== "string")
				throw new Error("Invalid browser fixture");
			const field = JSON.parse(expected) as { index: number; dots: unknown };
			expect(planningFieldAt(seconds)).toEqual({
				index: field.index,
				dots: field.dots,
			});
		}
	});
	it("freezes geometry for a finite 250ms exit, and cancels it on restart", () => {
		const motion = new PlanningMotion();
		motion.start(1000);
		expect(motion.isAnimating(1300, false)).toBe(true);
		motion.complete(1400, false);
		expect(motion.isVisible(1649)).toBe(true);
		expect(motion.isVisible(1650)).toBe(false);
		motion.start(1500);
		expect(motion.isAnimating(2000, false)).toBe(true);
		motion.stop();
		expect(motion.isVisible(2000)).toBe(false);
	});
	it("reduced motion skips the success exit; pause freezes the field", () => {
		const motion = new PlanningMotion();
		motion.start(0);
		motion.complete(100, true);
		expect(motion.isVisible(100)).toBe(false);
		motion.start(200);
		motion.togglePause(300);
		const a = motion.render(300, 180, 18, 4, [220, 220, 220], false);
		const b = motion.render(900, 180, 18, 4, [220, 220, 220], false);
		expect(a).toEqual(b);
		expect(motion.isAnimating(900, false)).toBe(false);
	});
	it("emits owned bounded strips and retires all of them after completion", async () => {
		vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
		vi.setSystemTime(1000);
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
		resetCapabilitiesCache();
		const f = fixture();
		const initial = f.card.render(120),
			images = initial.filter(isActivityImageLine);
		expect(initial).toHaveLength(40);
		expect(images).toHaveLength(6);
		for (const line of initial)
			expect(visibleWidth(line)).toBeLessThanOrEqual(120);
		for (const line of images) {
			const payload = line.slice(
				line.indexOf(":") + 1,
				line.lastIndexOf("\u0007"),
			);
			expect(payload.length).toBeGreaterThan(0);
			expect(getPngDimensions(payload)).toEqual({
				widthPx: 1368,
				heightPx: 36,
			});
			expect(line).toContain(
				Buffer.from("twin-plan-field-v1.png").toString("base64"),
			);
		}
		await messageEnd(f.h, "stop");
		await end(f.h);
		await f.finish();
		expect(screen(f.card)).toContain("a approve");
		expect(f.card.render(120).filter(isActivityImageLine)).toHaveLength(6);
		vi.advanceTimersByTime(300);
		expect(f.card.render(120).filter(isActivityImageLine)).toHaveLength(0);
		f.card.dispose();
		expect(vi.getTimerCount()).toBe(0);
	});
	it("keeps pause discoverable at 80 columns and rejects invalid cell geometry", () => {
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
		resetCapabilitiesCache();
		const f = fixture();
		expect(
			stripAnsi(f.card.render(80).map(withoutActivityImage).join("\n")),
		).toContain("m pause");
		f.card.handleInput("m");
		expect(
			stripAnsi(f.card.render(80).map(withoutActivityImage).join("\n")),
		).toContain("m resume");
		for (const widthPx of [Number.NaN, Number.POSITIVE_INFINITY, 0]) {
			setCellDimensions({ widthPx, heightPx: 18 });
			expect(f.card.render(80).some(isActivityImageLine)).toBe(false);
		}
	});
	it("unsupported hosts remain text-only, and every narrow row stays bounded", () => {
		const f = fixture();
		for (const width of [36, 60, 80, 120]) {
			const lines = f.card.render(width);
			expect(lines.some(isActivityImageLine)).toBe(false);
			for (const line of lines)
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
	});
});
