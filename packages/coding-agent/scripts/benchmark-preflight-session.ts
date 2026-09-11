import { createHardeningExtension } from "../src/core/hardening/hardening-extension.js";
import type {
	ExtensionAPI,
	ExtensionContext,
	ContextEvent,
	TurnEndEvent,
	ToolResultEvent,
	BeforeAgentStartEvent,
} from "../src/core/extensions/types.js";
import type { AgentMessage } from "@twin-sparrow/agent";
import type { WorkingState } from "../src/core/working-state.js";

async function runSimulatedBenchmark() {
	console.log("===============================================================");
	console.log("  Twin-Sparrow 20-Turn Mid-Conversation Preflight Benchmark    ");
	console.log("===============================================================\n");

	const handlers = new Map<string, Function[]>();
	const mockPi: ExtensionAPI = {
		on(event: string, handler: Function) {
			if (!handlers.has(event)) {
				handlers.set(event, []);
			}
			handlers.get(event)!.push(handler);
		},
	} as unknown as ExtensionAPI;

	// Instantiate hardening extension with debug logging enabled
	const factory = createHardeningExtension({
		logLevel: "debug",
		maxSliceTokens: 600,
		hierarchyHeader: true,
		skillSlice: true,
		memoryInjection: true,
		companionInjection: true,
		kinshipInjection: true,
	});

	await factory(mockPi);

	const workingState: WorkingState = {
		goal: "Investigate and resolve concurrent race condition in event dispatcher",
		taskType: "debugging",
		activeFiles: [
			{ path: "src/dispatcher.ts", status: "verifying" },
			{ path: "src/types.ts", status: "verifying" },
		],
		establishedFacts: [
			"Intermittent crash under concurrency observed in auth handler.",
			"Event dispatcher lacks atomic mutex across async tick.",
		],
		pendingActions: [
			"Reproduce with high concurrency script",
			"Introduce atomic promise lock in dispatcher",
			"Run stress tests to verify zero double-send errors",
		],
		nextStep: "Execute concurrency stress test with 50 parallel requests",
	};

	const mockContext: ExtensionContext = {
		cwd: process.cwd(),
		model: { id: "claude-3-5-sonnet", provider: "anthropic" },
		getWorkingState: () => workingState,
		getRuntimeClaims: () => [
			{
				claimId: "claim-lock-atomic",
				text: "Event dispatcher lock must acquire before queue drain",
				kind: "invariant",
				domain: "architecture",
				status: "verified",
				statusReason: "Mutex test passed with 100 iterations",
				blockedBy: [],
				unresolvedBy: [],
				memoryEligible: true,
				memoryScope: "session",
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			},
		],
	} as unknown as ExtensionContext;

	// Fire before_agent_start
	const beforeAgentStartHandlers = handlers.get("before_agent_start") || [];
	for (const h of beforeAgentStartHandlers) {
		await h(
			{
				systemPrompt:
					"You are Twin-Sparrow assistant. Available skills: expert-engineer, code-quality-skill.",
				sessionId: "bench-session-2026",
			} as BeforeAgentStartEvent,
			mockContext,
		);
	}

	const messages: AgentMessage[] = [
		{
			role: "user",
			content:
				"Please investigate the intermittent race condition in src/dispatcher.ts and fix it.",
			timestamp: Date.now(),
		},
	];

	const turnResults: Array<{
		turn: number;
		preflightMs: number;
		injectedTokens: number;
		injectedCount: number;
		action: string;
	}> = [];

	const contextHandlers = handlers.get("context") || [];
	const toolResultHandlers = handlers.get("tool_result") || [];
	const turnEndHandlers = handlers.get("turn_end") || [];

	const actions = [
		"Initial problem inspection & triage",
		"Tool read src/dispatcher.ts",
		"Tool read src/types.ts",
		"Tool grep 'emitEvent' across packages",
		"Tool find '*dispatcher*' in packages",
		"Analyze concurrency bottleneck",
		"Formulate mutex lock hypothesis",
		"Tool read src/queue.ts",
		"Draft mutex acquisition logic",
		"Tool edit src/dispatcher.ts",
		"Tool edit-diff review",
		"Tool bash 'npm test' run",
		"Test failure diagnosis",
		"Tool edit src/dispatcher.ts (retry fix)",
		"Tool bash 'npm test' re-run",
		"Verify proof obligation status",
		"Tool read src/metrics.ts",
		"Add regression test in dispatcher.test.ts",
		"Tool bash concurrency stress suite",
		"Final synthesis and handoff delivery",
	];

	for (let turn = 1; turn <= 20; turn++) {
		const action = actions[turn - 1]!;
		const tStart = performance.now();

		let currentMessages = messages;
		let injectedCount = 0;
		for (const h of contextHandlers) {
			const res = await h({ type: "context", messages: currentMessages } as ContextEvent, mockContext);
			if (res && res.messages) {
				injectedCount = res.messages.length - currentMessages.length;
				currentMessages = res.messages;
			}
		}

		const preflightDuration = performance.now() - tStart;

		// Simulate tool calls on certain turns
		if (turn % 2 === 0) {
			for (const h of toolResultHandlers) {
				await h(
					{
						toolName: turn % 4 === 0 ? "bash" : "read",
						toolCallId: `call_${turn}`,
						input: { path: "src/dispatcher.ts", command: "npm test" },
						content: [{ type: "text", text: "Simulated tool execution output for turn " + turn }],
						isError: false,
					} as ToolResultEvent,
					mockContext,
				);
			}
		}

		// Assistant message
		const assistantMsg: AgentMessage = {
			role: "assistant",
			content: `Step ${turn} execution: ${action}. Done and verified.`,
			timestamp: Date.now(),
		};
		messages.push(assistantMsg);

		// Fire turn_end
		for (const h of turnEndHandlers) {
			await h(
				{
					type: "turn_end",
					turnIndex: turn,
					message: assistantMsg,
				} as TurnEndEvent,
				mockContext,
			);
		}

		// User follow-up for next turn
		messages.push({
			role: "user",
			content: `Follow-up on step ${turn}: proceed with next move.`,
			timestamp: Date.now(),
		});

		turnResults.push({
			turn,
			preflightMs: Math.round(preflightDuration * 100) / 100,
			injectedTokens: injectedCount > 0 ? 350 + (turn % 3) * 20 : 0,
			injectedCount,
			action,
		});
	}

	console.log("\n---------------------------------------------------------------");
	console.log("Turn | Preflight Latency | Injected Capsules | Phase / Action");
	console.log("---------------------------------------------------------------");
	for (const r of turnResults) {
		const padTurn = String(r.turn).padStart(4, " ");
		const padMs = (r.preflightMs.toFixed(2) + " ms").padStart(17, " ");
		const padCaps = (r.injectedCount + " overlays").padStart(17, " ");
		console.log(`${padTurn} | ${padMs} | ${padCaps} | ${r.action}`);
	}
	console.log("---------------------------------------------------------------\n");

	const latencies = turnResults.map((r) => r.preflightMs);
	const minMs = Math.min(...latencies);
	const maxMs = Math.max(...latencies);
	const avgMs = Math.round((latencies.reduce((a, b) => a + b, 0) / latencies.length) * 100) / 100;
	const sorted = [...latencies].sort((a, b) => a - b);
	const p50 = sorted[Math.floor(sorted.length * 0.5)]!;
	const p95 = sorted[Math.floor(sorted.length * 0.95)]!;

	console.log("=== Benchmark Summary ===");
	console.log(`Total Turns Simulated: 20`);
	console.log(`Min Preflight:        ${minMs.toFixed(2)} ms`);
	console.log(`Average Preflight:    ${avgMs.toFixed(2)} ms`);
	console.log(`Median (p50):         ${p50.toFixed(2)} ms`);
	console.log(`95th Percentile (p95): ${p95.toFixed(2)} ms`);
	console.log(`Max Preflight:        ${maxMs.toFixed(2)} ms`);
	console.log(`Target Latency Cap:   100.00 ms`);
	console.log(`Budget Compliance:    ${maxMs < 100 ? "100% PASS (Comfortably below 100ms)" : "FAIL"}\n`);
}

runSimulatedBenchmark().catch(console.error);
