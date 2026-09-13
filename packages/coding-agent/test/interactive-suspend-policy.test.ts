import { describe, expect, it } from "vitest";
import { shouldCloseInsteadOfSuspend } from "../src/modes/interactive/interactive-mode.js";

describe("interactive suspend policy", () => {
	it("closes a directly embedded Aurelian session instead of stranding its waiting shell", () => {
		expect(
			shouldCloseInsteadOfSuspend({
				AURELIAN_EMBEDDED_TERMINAL: "1",
			}),
		).toBe(true);
	});

	it("preserves suspend semantics when tmux owns the embedded runtime", () => {
		expect(
			shouldCloseInsteadOfSuspend({
				AURELIAN_EMBEDDED_TERMINAL: "1",
				TMUX: "/private/tmp/tmux-501/default,123,0",
			}),
		).toBe(false);
	});

	it("does not treat the event bridge alone as a direct embedded session", () => {
		expect(
			shouldCloseInsteadOfSuspend({
				AURELIAN_EVENT_BRIDGE: "1",
			}),
		).toBe(false);
	});

	it("keeps native job-control suspension in ordinary terminals", () => {
		expect(shouldCloseInsteadOfSuspend({ TERM_PROGRAM: "iTerm.app" })).toBe(
			false,
		);
	});
});
