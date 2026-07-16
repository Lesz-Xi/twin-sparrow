import { createHash } from "node:crypto";
import type { ProduceArtifactVersionInput } from "./artifact-ledger.js";
import type {
	ArtifactActorReference,
	ArtifactEvidenceReference,
} from "./types.js";

export interface CreatePlanArtifactInput {
	readonly artifactId: string;
	readonly taskRef: string;
	readonly label: string;
	readonly body: string;
	readonly producer: ArtifactActorReference;
	readonly sourceEntryId?: string;
	readonly createdAt?: string;
}

export function createPlanArtifactVersionInput(
	input: CreatePlanArtifactInput,
): ProduceArtifactVersionInput {
	const normalizedBody = input.body.replace(/\r\n/g, "\n").trimEnd();
	const digest = createHash("sha256").update(normalizedBody).digest("hex");
	const contextRefs: ArtifactEvidenceReference[] = input.sourceEntryId
		? [
				{
					id: input.sourceEntryId,
					kind: "session_entry",
					description: "Assistant message that produced the plan artifact.",
				},
			]
		: [];
	return {
		artifactId: input.artifactId,
		digest,
		kind: "plan",
		gateKind: "execution",
		taskRef: input.taskRef,
		label: input.label,
		payloadRef: {
			kind: "inline",
			mediaType: "text/markdown",
			content: normalizedBody,
		},
		producer: input.producer,
		contextRefs,
		criteria: [],
		approvalRequired: true,
		...(input.createdAt ? { createdAt: input.createdAt } : {}),
	};
}
