import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it } from "vitest";
import { reviewableArtifactToGateSignal } from "../src/core/admission/reviewable-artifact-adapter.js";
import type { ReviewableArtifactState } from "../src/core/reviewable-artifacts/index.js";
import { createHarness, type Harness } from "./suite/harness.js";

function currentCodeArtifact(harness: Harness): ReviewableArtifactState {
	const state = harness.session.getCurrentCodeArtifactState();
	expect(state).toBeDefined();
	return state as ReviewableArtifactState;
}

async function runToolTurn(
	harness: Harness,
	prompt: string,
	toolCalls:
		| ReturnType<typeof fauxToolCall>
		| ReturnType<typeof fauxToolCall>[],
): Promise<void> {
	harness.setResponses([
		fauxAssistantMessage(toolCalls, { stopReason: "toolUse" }),
		fauxAssistantMessage("done"),
	]);
	await harness.session.prompt(prompt);
}

async function produceFixtureArtifact(harness: Harness): Promise<void> {
	const packageJson = JSON.stringify(
		{
			private: true,
			scripts: {
				"check:fail": 'node -e "process.exit(1)"',
				"check:pass": 'node -e "process.exit(0)"',
			},
		},
		null,
		2,
	);
	await runToolTurn(harness, "Implement the fixture code artifact", [
		fauxToolCall("write", {
			path: "package.json",
			content: `${packageJson}\n`,
		}),
		fauxToolCall("write", {
			path: "source.ts",
			content: "export const value = 1;\n",
		}),
	]);
}

describe("AgentSession reviewable artifact lifecycle", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
	});

	it("produces one cumulative artifact for multiple mutations in one turn", async () => {
		const harness = await createHarness();
		harnesses.push(harness);

		await runToolTurn(harness, "Implement two source files", [
			fauxToolCall("write", {
				path: "one.ts",
				content: "export const one = 1;\n",
			}),
			fauxToolCall("write", {
				path: "two.ts",
				content: "export const two = 2;\n",
			}),
		]);

		const state = currentCodeArtifact(harness);
		expect(state.versions).toHaveLength(1);
		expect(state.currentVersion.payloadRef).toMatchObject({
			kind: "code_manifest",
			files: [{ path: "one.ts" }, { path: "two.ts" }],
		});
		expect(
			state.evaluations.filter(
				(evaluation) =>
					evaluation.artifactDigest === state.currentVersion.digest,
			),
		).toHaveLength(1);
	});

	it("makes prior command evidence stale after a later code revision", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		await produceFixtureArtifact(harness);

		await runToolTurn(
			harness,
			"Implement verification by running the passing check",
			fauxToolCall("bash", { command: "npm run check:pass --silent" }),
		);
		const verified = currentCodeArtifact(harness);
		const verifiedDigest = verified.currentVersion.digest;
		const commandEvaluation = verified.evaluations.find((evaluation) =>
			evaluation.criterionResults.some(
				(result) => result.criterionId === "code.deterministic_verification",
			),
		);
		expect(verified.gate.state).toBe("ready");
		expect(commandEvaluation).toBeDefined();

		await runToolTurn(
			harness,
			"Implement the next code revision",
			fauxToolCall("edit", {
				path: "source.ts",
				edits: [
					{
						oldText: "export const value = 1;\n",
						newText: "export const value = 2;\n",
					},
				],
			}),
		);

		const revised = currentCodeArtifact(harness);
		expect(revised.currentVersion.version).toBe(2);
		expect(revised.currentVersion.digest).not.toBe(verifiedDigest);
		expect(revised.gate.state).toBe("locked");
		expect(revised.gate.unresolvedCriteria).toContain(
			"code.deterministic_verification",
		);
		expect(revised.gate.staleEvaluationIds).toContain(commandEvaluation?.id);
	});

	it("moves the live gate from blocked to ready after a passing rerun", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		await produceFixtureArtifact(harness);

		await runToolTurn(
			harness,
			"Implement verification by running the failing check",
			fauxToolCall("bash", { command: "npm run check:fail --silent" }),
		);
		expect(currentCodeArtifact(harness).gate.state).toBe("blocked");
		// Proves the ambient continuity-ribbon signal's read timing: by the time
		// agent_end fires and calls getCurrentCodeArtifactState(), turn_end's
		// _captureReviewableArtifactsForTurn() has already applied. If that
		// ordering were wrong, this would read stale pre-turn state and fail.
		expect(
			reviewableArtifactToGateSignal(harness.session.getCurrentCodeArtifactState()!)
				.gateState,
		).toBe("blocked");

		await runToolTurn(
			harness,
			"Implement verification by rerunning the passing check",
			fauxToolCall("bash", { command: "npm run check:pass --silent" }),
		);
		const recovered = currentCodeArtifact(harness);
		expect(recovered.gate.state).toBe("ready");
		expect(recovered.gate.satisfiedCriteria).toEqual([
			"code.hash_chain_intact",
			"code.deterministic_verification",
		]);
		expect(
			reviewableArtifactToGateSignal(harness.session.getCurrentCodeArtifactState()!)
				.gateState,
		).toBe("ready");
	});

	it("does not produce artifacts for read-only or casual turns", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		writeFileSync(join(harness.tempDir, "existing.ts"), "export {};\n", "utf8");

		await runToolTurn(
			harness,
			"Analyze the existing file",
			fauxToolCall("read", { path: "existing.ts" }),
		);
		harness.setResponses([fauxAssistantMessage("Nothing to change.")]);
		await harness.session.prompt("thanks");

		expect(harness.session.getReviewableArtifactStates()).toEqual([]);
	});

	it("rebuilds the ledger when session-tree navigation restores a branch", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		await produceFixtureArtifact(harness);

		const expected = harness.session.reviewableArtifactLedger.project();
		const artifactLeafId = harness.sessionManager.getLeafId();
		const firstUserEntry = harness.sessionManager
			.getEntries()
			.find(
				(entry) => entry.type === "message" && entry.message.role === "user",
			);
		expect(artifactLeafId).toBeTruthy();
		expect(firstUserEntry).toBeDefined();
		if (!artifactLeafId || !firstUserEntry) {
			throw new Error(
				"Expected artifact and user entries in the test session.",
			);
		}

		await harness.session.navigateTree(firstUserEntry.id);
		expect(
			harness.session.reviewableArtifactLedger.project().artifacts,
		).toEqual([]);

		await harness.session.navigateTree(artifactLeafId);
		expect(harness.session.reviewableArtifactLedger.project()).toEqual(
			expected,
		);
		expect(currentCodeArtifact(harness).currentVersion.version).toBe(1);
	});
});
