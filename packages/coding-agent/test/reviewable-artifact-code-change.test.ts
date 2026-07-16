import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CodeStateAtNode } from "../src/core/code-state-resolver.js";
import {
	createCodeChangeArtifactVersionInput,
	createCommandVerificationEvaluation,
	createHashChainEvaluation,
	inspectCodeArtifactWorkspace,
	isDeterministicVerificationCommand,
} from "../src/core/reviewable-artifacts/index.js";

function state(afterHash = "after", intact = true): CodeStateAtNode {
	return {
		allChainsIntact: intact,
		files: [
			{
				path: "/workspace/src/example.ts",
				firstHash: "before",
				lastHash: afterHash,
				hashChainIntact: intact,
				events: [
					{
						nodeId: "node-1",
						toolName: "edit",
						timestamp: "2026-07-15T00:00:00.000Z",
						path: "/workspace/src/example.ts",
						touchedFiles: ["/workspace/src/example.ts"],
						beforeHash: "before",
						afterHash,
					},
				],
			},
		],
	};
}

describe("code-change artifact producer", () => {
	it("creates a canonical workspace-relative manifest", () => {
		const artifact = createCodeChangeArtifactVersionInput({
			artifactId: "code-1",
			taskRef: "Implement artifact contract",
			targetNodeId: "node-1",
			workspaceRoot: "/workspace",
			codeState: state(),
			producer: { id: "atoman", kind: "companion" },
		});
		expect(artifact.payloadRef).toMatchObject({
			kind: "code_manifest",
			targetNodeId: "node-1",
			files: [{ path: "src/example.ts", lastHash: "after" }],
		});
		expect(artifact.criteria.map((criterion) => criterion.id)).toEqual([
			"code.hash_chain_intact",
			"code.deterministic_verification",
		]);
	});

	it("changes digest when the produced code changes", () => {
		const common = {
			artifactId: "code-1",
			taskRef: "Implement artifact contract",
			targetNodeId: "node-1",
			workspaceRoot: "/workspace",
			producer: { id: "atoman", kind: "companion" } as const,
		};
		const first = createCodeChangeArtifactVersionInput({
			...common,
			codeState: state("a"),
		});
		const second = createCodeChangeArtifactVersionInput({
			...common,
			codeState: state("b"),
		});
		expect(first.digest).not.toBe(second.digest);
	});

	it("records hash-chain and command evidence separately", () => {
		const input = createCodeChangeArtifactVersionInput({
			artifactId: "code-1",
			taskRef: "Implement artifact contract",
			targetNodeId: "node-1",
			workspaceRoot: "/workspace",
			codeState: state(),
			producer: { id: "atoman", kind: "companion" },
		});
		const artifact = {
			...input,
			version: 1,
			createdAt: "2026-07-15T00:00:00.000Z",
		};
		const hashEvaluation = createHashChainEvaluation(artifact, state());
		const commandEvaluation = createCommandVerificationEvaluation({
			artifact,
			toolCallId: "tool-1",
			command: "npm test",
			passed: true,
		});
		expect(hashEvaluation.criterionResults[0]?.criterionId).toBe(
			"code.hash_chain_intact",
		);
		expect(commandEvaluation.criterionResults[0]?.criterionId).toBe(
			"code.deterministic_verification",
		);
	});

	it("detects workspace content that changed outside the artifact history", () => {
		const root = mkdtempSync(join(tmpdir(), "reviewable-artifact-"));
		const path = join(root, "example.ts");
		writeFileSync(path, "original", "utf8");
		const afterHash =
			"0682c5f2076f099c34cfdd15a9e063849ed437a49677e6fcc5b4198c76575be5";
		const input = createCodeChangeArtifactVersionInput({
			artifactId: "code-1",
			taskRef: "Implement artifact contract",
			targetNodeId: "node-1",
			workspaceRoot: root,
			codeState: {
				allChainsIntact: true,
				files: [
					{
						path,
						lastHash: afterHash,
						hashChainIntact: true,
						events: [],
					},
				],
			},
			producer: { id: "atoman", kind: "companion" },
		});
		const artifact = {
			...input,
			version: 1,
			createdAt: "2026-07-15T00:00:00.000Z",
		};
		expect(inspectCodeArtifactWorkspace(artifact, root).matches).toBe(true);
		writeFileSync(path, "changed externally", "utf8");
		expect(inspectCodeArtifactWorkspace(artifact, root)).toMatchObject({
			matches: false,
			mismatchedPaths: ["example.ts"],
		});
	});

	it("recognizes only verification-oriented commands", () => {
		expect(isDeterministicVerificationCommand("npm test")).toBe(true);
		expect(
			isDeterministicVerificationCommand("npx vitest run test/a.test.ts"),
		).toBe(true);
		expect(isDeterministicVerificationCommand("npm run check")).toBe(true);
		expect(isDeterministicVerificationCommand("git status --short")).toBe(
			false,
		);
		expect(isDeterministicVerificationCommand("rm -rf dist")).toBe(false);
	});
});
