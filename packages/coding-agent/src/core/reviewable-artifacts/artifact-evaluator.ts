import type {
	ArtifactCriterion,
	ArtifactCriterionResult,
	ArtifactEvaluationVerdict,
	ArtifactEvaluatorReference,
	ArtifactEvidenceReference,
	ReviewableArtifactVersion,
} from "./types.js";

export interface ArtifactEvaluationRequest {
	readonly artifact: ReviewableArtifactVersion;
	readonly criteria: readonly ArtifactCriterion[];
	readonly evidenceRefs: readonly ArtifactEvidenceReference[];
}

export interface ArtifactEvaluatorOutput {
	readonly verdict: ArtifactEvaluationVerdict;
	readonly criterionResults: readonly ArtifactCriterionResult[];
	readonly evidenceRefs: readonly ArtifactEvidenceReference[];
}

export interface ArtifactEvaluator {
	readonly id: string;
	readonly evaluator: ArtifactEvaluatorReference;
	evaluate(
		request: ArtifactEvaluationRequest,
	): Promise<ArtifactEvaluatorOutput> | ArtifactEvaluatorOutput;
}

export class ArtifactEvaluatorRegistry {
	private readonly evaluators = new Map<string, ArtifactEvaluator>();

	register(evaluator: ArtifactEvaluator): this {
		if (this.evaluators.has(evaluator.id)) {
			throw new Error(`Artifact evaluator already registered: ${evaluator.id}`);
		}
		this.evaluators.set(evaluator.id, evaluator);
		return this;
	}

	get(id: string): ArtifactEvaluator | undefined {
		return this.evaluators.get(id);
	}

	values(): readonly ArtifactEvaluator[] {
		return Array.from(this.evaluators.values());
	}
}

export interface DeterministicCriterionInput {
	readonly criterion: ArtifactCriterion;
	readonly passed: boolean;
	readonly rationale: string;
	readonly evidenceRefs: readonly ArtifactEvidenceReference[];
}

export function createDeterministicCriterionResult(
	input: DeterministicCriterionInput,
): ArtifactCriterionResult {
	return {
		criterionId: input.criterion.id,
		status:
			input.evidenceRefs.length === 0
				? "inconclusive"
				: input.passed
					? "pass"
					: "fail",
		rationale:
			input.evidenceRefs.length === 0
				? "Deterministic evaluation has no addressable evidence."
				: input.rationale,
		evidenceRefs: input.evidenceRefs,
	};
}
