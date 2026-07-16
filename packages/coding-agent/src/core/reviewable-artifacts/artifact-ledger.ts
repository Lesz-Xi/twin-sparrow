import { randomUUID } from "node:crypto";
import { deriveArtifactGateDecision } from "./artifact-policy.js";
import type {
	ArtifactApproval,
	ArtifactEvaluation,
	ArtifactLedgerProjection,
	ReviewableArtifactEvent,
	ReviewableArtifactState,
	ReviewableArtifactVersion,
} from "./types.js";

export type ProduceArtifactVersionInput = Omit<
	ReviewableArtifactVersion,
	"version" | "createdAt"
> & {
	readonly createdAt?: string;
};

export type RecordArtifactEvaluationInput = Omit<
	ArtifactEvaluation,
	"id" | "createdAt"
> & {
	readonly id?: string;
	readonly createdAt?: string;
};

export type RecordArtifactApprovalInput = Omit<
	ArtifactApproval,
	"id" | "createdAt"
> & {
	readonly id?: string;
	readonly createdAt?: string;
};

export interface LedgerMutation<T> {
	readonly value: T;
	readonly event?: ReviewableArtifactEvent;
	readonly created: boolean;
}

function latestVersion(
	versions: readonly ReviewableArtifactVersion[],
): ReviewableArtifactVersion | undefined {
	return versions.reduce<ReviewableArtifactVersion | undefined>(
		(latest, candidate) =>
			!latest || candidate.version > latest.version ? candidate : latest,
		undefined,
	);
}

export class ReviewableArtifactLedger {
	private readonly versionsByArtifact = new Map<
		string,
		ReviewableArtifactVersion[]
	>();
	private readonly evaluationsByArtifact = new Map<
		string,
		ArtifactEvaluation[]
	>();
	private readonly approvalsByArtifact = new Map<string, ArtifactApproval[]>();
	private readonly evaluationIds = new Set<string>();
	private readonly approvalIds = new Set<string>();

	clear(): void {
		this.versionsByArtifact.clear();
		this.evaluationsByArtifact.clear();
		this.approvalsByArtifact.clear();
		this.evaluationIds.clear();
		this.approvalIds.clear();
	}

	apply(event: ReviewableArtifactEvent): void {
		switch (event.type) {
			case "artifact.version_produced":
				this.applyVersion(event.version);
				return;
			case "artifact.evaluation_recorded":
				this.applyEvaluation(event.evaluation);
				return;
			case "artifact.approval_recorded":
				this.applyApproval(event.approval);
				return;
		}
	}

	rebuild(events: readonly ReviewableArtifactEvent[]): void {
		this.clear();
		for (const event of events) {
			this.apply(event);
		}
	}

	produceVersion(
		input: ProduceArtifactVersionInput,
	): LedgerMutation<ReviewableArtifactVersion> {
		const existing = this.versionsByArtifact.get(input.artifactId) ?? [];
		const current = latestVersion(existing);
		if (current?.digest === input.digest) {
			return { value: current, created: false };
		}
		const version: ReviewableArtifactVersion = {
			...input,
			version: (current?.version ?? 0) + 1,
			createdAt: input.createdAt ?? new Date().toISOString(),
		};
		const event: ReviewableArtifactEvent = {
			schemaVersion: 1,
			type: "artifact.version_produced",
			version,
		};
		this.apply(event);
		return { value: version, event, created: true };
	}

	recordEvaluation(
		input: RecordArtifactEvaluationInput,
	): LedgerMutation<ArtifactEvaluation> {
		this.requireVersionDigest(input.artifactId, input.artifactDigest);
		const evaluation: ArtifactEvaluation = {
			...input,
			id: input.id ?? `artifact-evaluation:${randomUUID()}`,
			createdAt: input.createdAt ?? new Date().toISOString(),
		};
		if (this.evaluationIds.has(evaluation.id)) {
			const existing = this.findEvaluation(evaluation.id);
			if (!existing) {
				throw new Error(`Evaluation id collision: ${evaluation.id}`);
			}
			return { value: existing, created: false };
		}
		const event: ReviewableArtifactEvent = {
			schemaVersion: 1,
			type: "artifact.evaluation_recorded",
			evaluation,
		};
		this.apply(event);
		return { value: evaluation, event, created: true };
	}

	recordApproval(
		input: RecordArtifactApprovalInput,
	): LedgerMutation<ArtifactApproval> {
		this.requireVersionDigest(input.artifactId, input.artifactDigest);
		const approval: ArtifactApproval = {
			...input,
			id: input.id ?? `artifact-approval:${randomUUID()}`,
			createdAt: input.createdAt ?? new Date().toISOString(),
		};
		if (this.approvalIds.has(approval.id)) {
			const existing = this.findApproval(approval.id);
			if (!existing) {
				throw new Error(`Approval id collision: ${approval.id}`);
			}
			return { value: existing, created: false };
		}
		const event: ReviewableArtifactEvent = {
			schemaVersion: 1,
			type: "artifact.approval_recorded",
			approval,
		};
		this.apply(event);
		return { value: approval, event, created: true };
	}

	getCurrentVersion(artifactId: string): ReviewableArtifactVersion | undefined {
		return latestVersion(this.versionsByArtifact.get(artifactId) ?? []);
	}

	findCurrentArtifact(
		predicate: (version: ReviewableArtifactVersion) => boolean,
	): ReviewableArtifactVersion | undefined {
		let match: ReviewableArtifactVersion | undefined;
		for (const versions of this.versionsByArtifact.values()) {
			const current = latestVersion(versions);
			if (
				current &&
				predicate(current) &&
				(!match || current.createdAt > match.createdAt)
			) {
				match = current;
			}
		}
		return match;
	}

	getState(artifactId: string): ReviewableArtifactState | undefined {
		const versions = this.versionsByArtifact.get(artifactId) ?? [];
		const currentVersion = latestVersion(versions);
		if (!currentVersion) {
			return undefined;
		}
		const evaluations = this.evaluationsByArtifact.get(artifactId) ?? [];
		const approvals = this.approvalsByArtifact.get(artifactId) ?? [];
		return {
			currentVersion,
			versions: [...versions],
			evaluations: [...evaluations],
			approvals: [...approvals],
			gate: deriveArtifactGateDecision(currentVersion, evaluations, approvals),
		};
	}

	project(): ArtifactLedgerProjection {
		const artifacts = Array.from(this.versionsByArtifact.keys())
			.map((artifactId) => this.getState(artifactId))
			.filter((state): state is ReviewableArtifactState => state !== undefined)
			.sort((left, right) =>
				right.currentVersion.createdAt.localeCompare(
					left.currentVersion.createdAt,
				),
			);
		return { artifacts };
	}

	private applyVersion(version: ReviewableArtifactVersion): void {
		const versions = this.versionsByArtifact.get(version.artifactId) ?? [];
		const sameVersion = versions.find(
			(candidate) => candidate.version === version.version,
		);
		if (sameVersion) {
			if (sameVersion.digest !== version.digest) {
				throw new Error(
					`Artifact ${version.artifactId} version ${version.version} has conflicting digests.`,
				);
			}
			return;
		}
		versions.push(version);
		versions.sort((left, right) => left.version - right.version);
		this.versionsByArtifact.set(version.artifactId, versions);
	}

	private applyEvaluation(evaluation: ArtifactEvaluation): void {
		if (this.evaluationIds.has(evaluation.id)) {
			return;
		}
		this.requireVersionDigest(evaluation.artifactId, evaluation.artifactDigest);
		const evaluations =
			this.evaluationsByArtifact.get(evaluation.artifactId) ?? [];
		evaluations.push(evaluation);
		this.evaluationsByArtifact.set(evaluation.artifactId, evaluations);
		this.evaluationIds.add(evaluation.id);
	}

	private applyApproval(approval: ArtifactApproval): void {
		if (this.approvalIds.has(approval.id)) {
			return;
		}
		this.requireVersionDigest(approval.artifactId, approval.artifactDigest);
		const approvals = this.approvalsByArtifact.get(approval.artifactId) ?? [];
		approvals.push(approval);
		this.approvalsByArtifact.set(approval.artifactId, approvals);
		this.approvalIds.add(approval.id);
	}

	private requireVersionDigest(artifactId: string, digest: string): void {
		const versions = this.versionsByArtifact.get(artifactId) ?? [];
		if (!versions.some((version) => version.digest === digest)) {
			throw new Error(
				`Artifact ${artifactId} has no produced version with digest ${digest}.`,
			);
		}
	}

	private findEvaluation(id: string): ArtifactEvaluation | undefined {
		for (const evaluations of this.evaluationsByArtifact.values()) {
			const match = evaluations.find((evaluation) => evaluation.id === id);
			if (match) return match;
		}
		return undefined;
	}

	private findApproval(id: string): ArtifactApproval | undefined {
		for (const approvals of this.approvalsByArtifact.values()) {
			const match = approvals.find((approval) => approval.id === id);
			if (match) return match;
		}
		return undefined;
	}
}
