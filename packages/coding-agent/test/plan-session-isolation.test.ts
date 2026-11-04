import type { TUI } from "@twin-sparrow/tui";
import { describe, expect, it, vi } from "vitest";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { PlanReviewLifecycle } from "../src/modes/interactive/plan-review-lifecycle.js";

/**
 * Plan state is per session. A plan drafted in one session must not be
 * reopenable (`o`, or Esc after revise) or approvable in the next one:
 * approval would record and execute it under the new session.
 */

const PLAN = "# Plan\n\n## Approach\nCarry nothing across sessions.";
const noop = () => {};

function call(h: object, key: string, ...args: unknown[]): unknown {
	const fn: unknown = Reflect.get(InteractiveMode.prototype, key);
	if (typeof fn !== "function")
		throw new Error(`Missing production method ${key}`);
	return Reflect.apply(fn, h, args);
}

function fixture(options: { cardOpen: boolean; ready: boolean }) {
	const session = { isStreaming: false, abort: vi.fn(async () => {}) };
	const ui = {
		terminal: { rows: 40 },
		requestRender: vi.fn(),
		setFocus: vi.fn(),
	} as unknown as TUI;
	const review = new PlanReviewLifecycle();
	review.beginRun(true);
	if (options.ready) {
		const token = review.settling();
		review.settle(token, "stop", true);
	}
	const hide = vi.fn();
	const dispose = vi.fn();
	const openPlanAperture = vi.fn();
	const h = Object.create(InteractiveMode.prototype) as Record<string, unknown>;
	Object.assign(h, {
		ui,
		runtimeHost: { session },
		editor: { getText: () => "" },
		planReview: review,
		planAperture: options.cardOpen
			? { dispose, getBody: () => PLAN }
			: undefined,
		planApertureHandle: options.cardOpen ? { hide, focus: noop } : undefined,
		lastPlanBody: PLAN,
		planApertureAwaitingRevision: !options.cardOpen,
		planApertureStreaming: false,
		planApertureSessionActive: options.cardOpen,
		planApertureDismissedThisTurn: true,
		planSkillTurnActive: true,
		planApertureMarkerAdded: true,
		planApertureMarkerComponents: [{}, {}, {}],
		openPlanAperture,
		replacePlanApertureChatMarker: noop,
		refreshContinuityRibbon: noop,
		// Collaborators of handleRuntimeSessionChange, inert here.
		goalController: undefined,
		resetExtensionUI: noop,
		unsubscribe: undefined,
		applyRuntimeSettings: noop,
		bindCurrentSessionExtensions: async () => {},
		subscribeToAgent: noop,
		libraryLink: { attach: async () => {} },
		updateAvailableProviderCount: async () => {},
		updateEditorBorderColor: noop,
		updateTerminalTitle: noop,
	});
	return { h, review, hide, dispose, openPlanAperture };
}

describe("plan state does not cross a session change", () => {
	it("`o` on an empty prompt cannot reopen the previous session's plan", async () => {
		const { h, openPlanAperture } = fixture({ cardOpen: false, ready: true });
		// Control: before the change, the closed plan is reopenable.
		expect(call(h, "canReopenPlanAperture")).toBe(true);

		await call(h, "handleRuntimeSessionChange");

		expect(call(h, "canReopenPlanAperture")).toBe(false);
		expect(call(h, "tryReopenPlanApertureFromEditorKey", "o")).toBe(false);
		expect(call(h, "tryReopenPlanApertureFromEditorKey", "O")).toBe(false);
		expect(openPlanAperture).not.toHaveBeenCalled();
		expect(h.lastPlanBody).toBeUndefined();
	});

	it("Esc after revise no longer reopens it either", async () => {
		const { h } = fixture({ cardOpen: false, ready: true });
		expect(h.planApertureAwaitingRevision).toBe(true);

		await call(h, "handleRuntimeSessionChange");

		expect(h.planApertureAwaitingRevision).toBe(false);
	});

	it("an open, reviewable card is closed and loses review eligibility", async () => {
		const { h, review, hide, dispose } = fixture({
			cardOpen: true,
			ready: true,
		});
		expect(review.phase).toBe("ready");

		await call(h, "handleRuntimeSessionChange");

		expect(hide).toHaveBeenCalledTimes(1);
		expect(dispose).toHaveBeenCalledTimes(1);
		expect(h.planAperture).toBeUndefined();
		expect(h.planApertureHandle).toBeUndefined();
		expect(review.phase).toBe("interrupted");
		expect(h.planApertureSessionActive).toBe(false);
		expect(h.planSkillTurnActive).toBe(false);
		expect(h.planApertureDismissedThisTurn).toBe(false);
		expect(h.planApertureMarkerComponents).toEqual([]);
		expect(h.planApertureMarkerAdded).toBe(false);
	});

	it("does not abort anything: switching sessions is not a stop request", async () => {
		const { h } = fixture({ cardOpen: true, ready: false });
		const session = (h.runtimeHost as { session: { abort: () => unknown } })
			.session;

		await call(h, "handleRuntimeSessionChange");

		expect(session.abort).not.toHaveBeenCalled();
	});
});
