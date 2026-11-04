import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import type { CodeStateAtNode } from "../code-state-resolver.js";
import type { ProduceArtifactVersionInput } from "./artifact-ledger.js";
import type {
	ArtifactActorReference,
	ArtifactCriterion,
	ArtifactEvaluation,
	ArtifactEvidenceReference,
	ReviewableArtifactVersion,
} from "./types.js";

export const CODE_HASH_CHAIN_CRITERION: ArtifactCriterion = {
	id: "code.hash_chain_intact",
	label: "Code mutation hash chain is intact",
	required: true,
	requiresIndependentEvaluation: true,
	acceptedRelationships: ["deterministic_tool"],
};

export const CODE_DETERMINISTIC_VERIFICATION_CRITERION: ArtifactCriterion = {
	id: "code.deterministic_verification",
	label: "A declared deterministic code check passed",
	required: true,
	requiresIndependentEvaluation: true,
	acceptedRelationships: ["deterministic_tool", "external_authority"],
};

export interface CreateCodeChangeArtifactInput {
	readonly artifactId: string;
	readonly taskRef: string;
	readonly targetNodeId: string;
	readonly workspaceRoot: string;
	readonly codeState: CodeStateAtNode;
	readonly producer: ArtifactActorReference;
	readonly createdAt?: string;
}

function canonicalDigest(value: unknown): string {
	return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function workspacePath(workspaceRoot: string, absolutePath: string): string {
	const candidate = relative(workspaceRoot, absolutePath);
	return candidate && !candidate.startsWith("..") ? candidate : absolutePath;
}

export function createCodeChangeArtifactVersionInput(
	input: CreateCodeChangeArtifactInput,
): ProduceArtifactVersionInput {
	const files = input.codeState.files
		.map((file) => ({
			path: workspacePath(input.workspaceRoot, file.path),
			...(file.firstHash ? { firstHash: file.firstHash } : {}),
			...(file.lastHash ? { lastHash: file.lastHash } : {}),
			mutationEntryIds: file.events.map((event) => event.nodeId),
		}))
		.sort((left, right) => left.path.localeCompare(right.path));
	const digest = canonicalDigest({
		targetNodeId: input.targetNodeId,
		files: files.map((file) => ({
			path: file.path,
			lastHash: file.lastHash ?? null,
			mutationEntryIds: file.mutationEntryIds,
		})),
	});
	const contextRefs: ArtifactEvidenceReference[] = files.flatMap((file) =>
		file.mutationEntryIds.map((entryId) => ({
			id: entryId,
			kind: "session_entry" as const,
			description: `Code mutation for ${file.path}`,
			location: file.path,
		})),
	);
	return {
		artifactId: input.artifactId,
		digest,
		kind: "code_change",
		gateKind: "acceptance",
		taskRef: input.taskRef,
		label: `Code change · ${input.taskRef}`,
		payloadRef: {
			kind: "code_manifest",
			targetNodeId: input.targetNodeId,
			files,
		},
		producer: input.producer,
		contextRefs,
		criteria: [
			CODE_HASH_CHAIN_CRITERION,
			CODE_DETERMINISTIC_VERIFICATION_CRITERION,
		],
		approvalRequired: false,
		...(input.createdAt ? { createdAt: input.createdAt } : {}),
	};
}

export function createHashChainEvaluation(
	artifact: ReviewableArtifactVersion,
	codeState: CodeStateAtNode,
	createdAt?: string,
): Omit<ArtifactEvaluation, "id" | "createdAt"> & {
	readonly id: string;
	readonly createdAt?: string;
} {
	const evidenceRefs: ArtifactEvidenceReference[] = codeState.files.flatMap(
		(file) =>
			file.events.map((event) => ({
				id: event.nodeId,
				kind: "session_entry" as const,
				description: `Hash-bearing ${event.toolName} result for ${file.path}`,
				location: file.path,
			})),
	);
	return {
		id: `artifact-evaluation:${artifact.digest}:hash-chain`,
		artifactId: artifact.artifactId,
		artifactDigest: artifact.digest,
		evaluator: {
			id: "code-state-resolver",
			kind: "tool",
			role: "deterministic hash-chain verifier",
			relationship: "deterministic_tool",
		},
		verdict: codeState.allChainsIntact ? "pass" : "fail",
		criterionResults: [
			{
				criterionId: CODE_HASH_CHAIN_CRITERION.id,
				status: codeState.allChainsIntact ? "pass" : "fail",
				rationale: codeState.allChainsIntact
					? "Every available before/after content hash forms an intact mutation chain."
					: "At least one file has a broken before/after content hash chain.",
				evidenceRefs,
			},
		],
		evidenceRefs,
		...(createdAt ? { createdAt } : {}),
	};
}

const VERIFICATION_COMMAND_RE =
	/(^|[\s/])(vitest|jest|pytest|cargo\s+test|go\s+test|swift\s+test|tsc\b|tsgo\b|npm\s+(run\s+)?(test|check|lint)|pnpm\s+(run\s+)?(test|check|lint)|yarn\s+(run\s+)?(test|check|lint))\b/i;

export function isDeterministicVerificationCommand(command: string): boolean {
	return VERIFICATION_COMMAND_RE.test(command.trim());
}

export interface CodeArtifactWorkspaceInspection {
	readonly matches: boolean;
	readonly mismatchedPaths: readonly string[];
}

export function inspectCodeArtifactWorkspace(
	artifact: ReviewableArtifactVersion,
	workspaceRoot: string,
): CodeArtifactWorkspaceInspection {
	if (artifact.payloadRef.kind !== "code_manifest") {
		return { matches: true, mismatchedPaths: [] };
	}
	const mismatchedPaths: string[] = [];
	for (const file of artifact.payloadRef.files) {
		const path = isAbsolute(file.path)
			? file.path
			: resolve(workspaceRoot, file.path);
		if (!file.lastHash || !existsSync(path)) {
			mismatchedPaths.push(file.path);
			continue;
		}
		const actualHash = createHash("sha256")
			.update(readFileSync(path))
			.digest("hex");
		if (actualHash !== file.lastHash) {
			mismatchedPaths.push(file.path);
		}
	}
	return {
		matches: mismatchedPaths.length === 0,
		mismatchedPaths,
	};
}

export interface CreateCommandVerificationEvaluationInput {
	readonly artifact: ReviewableArtifactVersion;
	readonly toolCallId: string;
	readonly command: string;
	readonly passed: boolean;
	readonly createdAt?: string;
}

export function createCommandVerificationEvaluation(
	input: CreateCommandVerificationEvaluationInput,
): Omit<ArtifactEvaluation, "id" | "createdAt"> & {
	readonly id: string;
	readonly createdAt?: string;
} {
	const evidence: ArtifactEvidenceReference = {
		id: input.toolCallId,
		kind: "tool_result",
		description: `${input.passed ? "Successful" : "Failed"} deterministic command: ${input.command}`,
		location: input.toolCallId,
	};
	return {
		id: `artifact-evaluation:${input.artifact.digest}:command:${input.toolCallId}`,
		artifactId: input.artifact.artifactId,
		artifactDigest: input.artifact.digest,
		evaluator: {
			id: `bash:${input.toolCallId}`,
			kind: "tool",
			role: "deterministic command verifier",
			runId: input.toolCallId,
			relationship: "deterministic_tool",
		},
		verdict: input.passed ? "pass" : "fail",
		criterionResults: [
			{
				criterionId: CODE_DETERMINISTIC_VERIFICATION_CRITERION.id,
				status: input.passed ? "pass" : "fail",
				rationale: input.passed
					? `Command completed successfully: ${input.command}`
					: `Command failed: ${input.command}`,
				evidenceRefs: [evidence],
			},
		],
		evidenceRefs: [evidence],
		...(input.createdAt ? { createdAt: input.createdAt } : {}),
	};
}
