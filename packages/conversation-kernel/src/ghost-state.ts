import type {
	AnyConversationEvent,
	GhostResourceId,
	InferenceId,
	SessionId,
	ToolCallId,
} from "./types.js";

export type GhostResourcePersistence =
	| "persistent"
	| "affine"
	| "linear"
	| "oneshot";
export type GhostResourceStatus =
	| "available"
	| "consumed"
	| "resolved"
	| "invalidated";

export type GhostResourceKind =
	| "session-invariant"
	| "turn-witness"
	| "tool-obligation"
	| "tool-result"
	| "objective-obligation"
	| "objective-completion"
	| "guardrail-observation"
	| "memory-candidate"
	| "source-evidence"
	| "context-agreement";

export type GhostResource<TPayload = unknown> = {
	readonly id: GhostResourceId;
	readonly kind: GhostResourceKind;
	readonly sessionId: SessionId;
	readonly turnIdx?: number;
	readonly inferenceId?: InferenceId;
	readonly persistence: GhostResourcePersistence;
	readonly status: GhostResourceStatus;
	readonly payload: TPayload;
	readonly createdByEventSeq: number;
	readonly evidenceEventSeq: readonly number[];
};

export type GhostValidityIssueCode =
	| "MISSING_OBLIGATION"
	| "DUPLICATE_CONSUMPTION"
	| "DUPLICATE_OBJECTIVE_COMPLETION"
	| "UNSUPPORTED_MEMORY_PROMOTION"
	| "MISSING_EVIDENCE"
	| "SESSION_PROFILE_MUTATION"
	| "TURN_WITNESS_MISMATCH";

export type GhostValidityIssue = {
	readonly code: GhostValidityIssueCode;
	readonly message: string;
	readonly resourceId?: GhostResourceId;
	readonly eventSeq?: number;
};

type MutableToolWitness = {
	readonly sessionId: SessionId;
	readonly turnIdx?: number;
	readonly inferenceId?: InferenceId;
	consumedBySeq: number[];
};

const keyParts = (parts: readonly string[]): string => parts.join("::");

const sessionKey = (sessionId: SessionId): string => sessionId;

const toolKey = (sessionId: SessionId, toolCallId: ToolCallId): string =>
	keyParts([sessionKey(sessionId), toolCallId]);

const objectiveKey = (sessionId: SessionId, objectiveId: string): string =>
	keyParts([sessionKey(sessionId), objectiveId]);

const hasEvidence = (event: {
	readonly properties: { readonly evidenceEventSeq: readonly number[] };
}): boolean => event.properties.evidenceEventSeq.length > 0;

const pushIssue = (
	issues: GhostValidityIssue[],
	issue: GhostValidityIssue,
): void => {
	issues.push(issue);
};

export const validateGhostState = (
	events: readonly AnyConversationEvent[],
): readonly GhostValidityIssue[] => {
	const issues: GhostValidityIssue[] = [];
	const toolCalls = new Map<string, MutableToolWitness>();
	const objectiveCompletions = new Map<string, number>();
	const sessionProfiles = new Map<string, string>();

	for (const event of events) {
		switch (event.eventType) {
			case "session.created": {
				const existing = sessionProfiles.get(sessionKey(event.sessionId));
				if (
					existing !== undefined &&
					existing !== event.properties.companionId
				) {
					pushIssue(issues, {
						code: "SESSION_PROFILE_MUTATION",
						message:
							"A session was created with conflicting companion profile identities.",
						eventSeq: event.seq,
					});
				}
				sessionProfiles.set(
					sessionKey(event.sessionId),
					event.properties.companionId,
				);
				break;
			}
			case "tool.call": {
				if (event.turnIdx === undefined || event.inferenceId === undefined) {
					pushIssue(issues, {
						code: "TURN_WITNESS_MISMATCH",
						message:
							"tool.call must carry both turnIdx and inferenceId witnesses.",
						eventSeq: event.seq,
					});
				}
				toolCalls.set(toolKey(event.sessionId, event.properties.toolCallId), {
					sessionId: event.sessionId,
					...(event.turnIdx === undefined ? {} : { turnIdx: event.turnIdx }),
					...(event.inferenceId === undefined
						? {}
						: { inferenceId: event.inferenceId }),
					consumedBySeq: [],
				});
				break;
			}
			case "tool.result":
			case "tool.error": {
				const key = toolKey(event.sessionId, event.properties.toolCallId);
				const matchingCall = toolCalls.get(key);
				if (matchingCall === undefined) {
					pushIssue(issues, {
						code: "MISSING_OBLIGATION",
						message:
							"Tool resolution event has no prior matching tool.call obligation.",
						eventSeq: event.seq,
					});
					break;
				}

				if (matchingCall.consumedBySeq.length > 0) {
					pushIssue(issues, {
						code: "DUPLICATE_CONSUMPTION",
						message:
							"Tool obligation was resolved more than once for the same toolCallId.",
						eventSeq: event.seq,
					});
				}
				matchingCall.consumedBySeq.push(event.seq);

				if (
					event.turnIdx === undefined ||
					event.inferenceId === undefined ||
					event.turnIdx !== matchingCall.turnIdx ||
					event.inferenceId !== matchingCall.inferenceId
				) {
					pushIssue(issues, {
						code: "TURN_WITNESS_MISMATCH",
						message:
							"Tool resolution does not preserve the turnIdx/inferenceId witnesses from its tool.call.",
						eventSeq: event.seq,
					});
				}
				break;
			}
			case "assistant.utterance": {
				if (event.turnIdx === undefined || event.inferenceId === undefined) {
					pushIssue(issues, {
						code: "TURN_WITNESS_MISMATCH",
						message:
							"assistant.utterance must carry both turnIdx and inferenceId witnesses.",
						eventSeq: event.seq,
					});
				}
				break;
			}
			case "objective.completed": {
				const key = objectiveKey(event.sessionId, event.properties.objectiveId);
				const previousCompletionSeq = objectiveCompletions.get(key);
				if (previousCompletionSeq !== undefined) {
					pushIssue(issues, {
						code: "DUPLICATE_OBJECTIVE_COMPLETION",
						message: "Objective completed more than once in the same session.",
						eventSeq: event.seq,
					});
				}
				objectiveCompletions.set(key, event.seq);
				if (!hasEvidence(event)) {
					pushIssue(issues, {
						code: "MISSING_EVIDENCE",
						message:
							"objective.completed must cite evidence event sequence numbers.",
						eventSeq: event.seq,
					});
				}
				break;
			}
			case "guardrail.triggered": {
				if (!hasEvidence(event)) {
					pushIssue(issues, {
						code: "MISSING_EVIDENCE",
						message:
							"guardrail.triggered must cite evidence event sequence numbers.",
						eventSeq: event.seq,
					});
				}
				break;
			}
			case "memory.candidate": {
				if (!hasEvidence(event)) {
					pushIssue(issues, {
						code: "MISSING_EVIDENCE",
						message:
							"memory.candidate must cite evidence event sequence numbers.",
						eventSeq: event.seq,
					});
				}
				break;
			}
			case "memory.promoted": {
				pushIssue(issues, {
					code: "UNSUPPORTED_MEMORY_PROMOTION",
					message: "memory.promoted is explicitly out of scope for M1.",
					eventSeq: event.seq,
				});
				break;
			}
			case "context.appended":
			case "context.overwritten":
			case "session.started":
			case "session.ending":
			case "session.ended":
			case "summary.ready":
			case "transcript.ready":
			case "user.input.text":
				break;
			default: {
				const exhaustiveCheck: never = event;
				return exhaustiveCheck;
			}
		}
	}

	return issues;
};
