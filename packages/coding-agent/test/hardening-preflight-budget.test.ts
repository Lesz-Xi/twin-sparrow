import { describe, expect, it } from "vitest";
import { HardeningLogger } from "../src/core/hardening/hardening-logger.js";
import type { TurnLogEntry } from "../src/core/hardening/types.js";
import {
	DEFAULT_RUNTIME_BUDGET_POLICY,
	resolvePromptOverlayBudgetPolicy,
} from "../src/core/tools/runtime-budget-policy.js";

describe("hardening preflight runtime budget policy", () => {
	it("defaults maxPreflightMs to 100ms in prompt overlay budgets", () => {
		expect(DEFAULT_RUNTIME_BUDGET_POLICY.overlays.maxPreflightMs).toBe(100);
	});

	it("resolves prompt overlay budget policy with custom preflight latency budget", () => {
		const resolved = resolvePromptOverlayBudgetPolicy({
			maxPreflightMs: 50,
			maxPersonaTokens: 200,
		});
		expect(resolved.maxPreflightMs).toBe(50);
		expect(resolved.maxPersonaTokens).toBe(200);
		expect(resolved.maxMemoryTokens).toBe(500);
	});

	it("records preflightMs and injectedTokens in turn log entries", () => {
		const logger = new HardeningLogger("test-session", false);
		const loggedEntries: TurnLogEntry[] = [];
		logger.log = (entry: TurnLogEntry) => {
			loggedEntries.push(entry);
		};

		logger.logTurn({
			turn: 1,
			stepType: "analysis",
			sliceSection: "Execution",
			injectedTokens: 245,
			preflightMs: 12,
			memoryDelta: null,
			hierarchyHeaderEnabled: true,
			sliceEnabled: true,
			memoryEnabled: true,
		});

		expect(loggedEntries).toHaveLength(1);
		expect(loggedEntries[0]?.turn).toBe(1);
		expect(loggedEntries[0]?.stepType).toBe("analysis");
		expect(loggedEntries[0]?.injectedTokens).toBe(245);
		expect(loggedEntries[0]?.preflightMs).toBe(12);
		expect(loggedEntries[0]?.sessionId).toBe("test-session");
	});
});
