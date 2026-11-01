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

describe("Preparation, deliberate draft reading and stop", () => {
	it("hides the streamed page/index until View draft, keeps it read-only, and returns with Escape", () => {
		const f = fixture();
		expect(screen(f.card)).toContain("d view draft");
		expect(screen(f.card)).toContain(
			"Approval opens after successful completion.",
		);
		expect(screen(f.card)).not.toContain("Implement the lifecycle");
		expect(screen(f.card)).not.toContain("§1");
		expect(screen(f.card)).not.toContain("The document will appear");
		f.card.handleInput("d");
		expect(screen(f.card)).toContain("draft (read only)");
		expect(screen(f.card, 36)).toContain("read only");
		expect(screen(f.card)).toContain("Implement the lifecycle");
		for (const key of ["a", "e", "s", "c"]) f.card.handleInput(key);
		expect(screen(f.card)).not.toContain("editing ·");
		expect(f.session.recordPlanArtifactApproval).not.toHaveBeenCalled();
		expect(f.card.getBody()).toBe(PLAN);
		f.card.handleInput("\u001b");
		expect(screen(f.card)).not.toContain("Implement the lifecycle");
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
	it("freezes both images during inspection and preserves a manual pause after returning", () => {
		vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
		vi.setSystemTime(1000);
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
		resetCapabilitiesCache();
		const f = fixture();
		f.card.render(120);
		vi.advanceTimersByTime(600);
		f.card.handleInput("d");
		const inspecting = f.card.render(120).filter(isActivityImageLine);
		expect(inspecting).toHaveLength(1);
		vi.advanceTimersByTime(600);
		expect(f.card.render(120).filter(isActivityImageLine)).toEqual(inspecting);
		f.card.handleInput("m");
		f.card.handleInput("d");
		const paused = f.card.render(120).filter(isActivityImageLine);
		expect(paused).toHaveLength(14);
		vi.advanceTimersByTime(600);
		expect(f.card.render(120).filter(isActivityImageLine)).toEqual(paused);
		f.card.handleInput("m");
		vi.advanceTimersByTime(200);
		expect(f.card.render(120).filter(isActivityImageLine)).not.toEqual(paused);
	});
	it("reduced motion is static and successful settlement opens the page without a visual exit", async () => {
		vi.stubEnv("TWIN_SPARROW_REDUCED_MOTION", "1");
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
		resetCapabilitiesCache();
		const f = fixture();
		expect(f.card.render(120).filter(isActivityImageLine)).toHaveLength(14);
		await messageEnd(f.h, "stop");
		await end(f.h);
		await f.finish();
		expect(screen(f.card)).toContain("Ready for review");
		expect(f.card.render(120).filter(isActivityImageLine)).toHaveLength(0);
	});
});

describe("Approved small-sparrow geometry and handoff", () => {
	it("matches the approved browser field at all phases and transition samples", () => {
		const html = readFileSync(
			new URL(
				"../../../docs/architecture/plan-mode-audit-2026-11-01-evidence/planning-motion-study.approved-v2.html",
				import.meta.url,
			),
			"utf8",
		);
		const pure = html.slice(
			html.indexOf("const SPEED="),
			html.indexOf("// Cycling reference:"),
		);
		for (const seconds of [
			0, 1.5, 3, 3.5, 4, 6, 8, 10, 12.333333, 13, 14, 16, 18, 21, 24, 25.9,
			26.6666666667, 28, 40, -1,
		]) {
			const expected: unknown = vm.runInNewContext(
				`${pure}\nJSON.stringify(fieldAt(${seconds}))`,
			);
			if (typeof expected !== "string")
				throw new Error("Invalid browser fixture");
			const field = JSON.parse(expected) as {
				index: number;
				kind: string;
				dots: unknown;
				mascot: unknown;
			};
			expect(planningFieldAt(seconds)).toEqual({
				index: field.index,
				kind: field.kind,
				dots: field.dots,
				mascot: field.mascot,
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
		expect(images).toHaveLength(14); // one Cycling row + thirteen field strips
		for (const line of initial)
			expect(visibleWidth(line)).toBeLessThanOrEqual(120);
		for (const [index, line] of images.entries()) {
			const payload = line.slice(
				line.indexOf(":") + 1,
				line.lastIndexOf("\u0007"),
			);
			expect(payload.length).toBeGreaterThan(0);
			expect(getPngDimensions(payload)).toEqual({
				widthPx: index === 0 ? 54 : 1800,
				heightPx: 36,
			});
			expect(line).toContain(
				Buffer.from("twin-plan-field-v1.png").toString("base64"),
			);
		}
		await messageEnd(f.h, "stop");
		await end(f.h);
		await f.finish();
		expect(screen(f.card, 120)).toContain("a approve");
		expect(f.card.render(120).filter(isActivityImageLine)).toHaveLength(13);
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
	it("does not advertise an inactive pause control on text-only hosts", () => {
		const f = fixture();
		const initial = screen(f.card, 80);
		expect(initial).not.toContain("m pause");
		expect(initial).toContain("d view draft");
		expect(initial).toContain("x stop");
		f.card.handleInput("d");
		expect(screen(f.card, 80)).toContain("draft (read only)");
		expect(screen(f.card, 80)).not.toContain("m pause");
	});
	it("unsupported hosts remain text-only, and every narrow row stays bounded", () => {
		const f = fixture();
		for (const width of [36, 60, 80, 120]) {
			const lines = f.card.render(width);
			if (width === 36) {
				expect(
					stripAnsi(lines.map(withoutActivityImage).join("\n")),
				).not.toContain("m pause motion");
				expect(stripAnsi(lines.map(withoutActivityImage).join("\n"))).toContain(
					"x stop · q close",
				);
			}
			expect(lines.some(isActivityImageLine)).toBe(false);
			for (const line of lines)
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
	});
});
