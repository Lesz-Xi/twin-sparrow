export type AnaId = string;
export type AnaIsoTimestamp = string;

export type AnaCompanionRoute = "auto" | "solaris" | "atoman" | "aurelian";

export type AnaInputMode = "voice" | "text" | "shortcut" | "share_extension";

export type AnaContextKind =
	| "image"
	| "text"
	| "url"
	| "pdf"
	| "document"
	| "audio"
	| "screenshot"
	| "workspace_file";

export type AnaSourceStatus =
	| "metadata_only"
	| "attached"
	| "retrieved"
	| "read"
	| "unverified"
	| "failed";

export type AnaClaimStatus = "fact" | "inference" | "imagination" | "uncertain";

export type AnaTaskState =
	| "captured"
	| "clarifying"
	| "queued"
	| "running"
	| "needs_approval"
	| "blocked"
	| "complete"
	| "failed";

export type AnaRiskLevel = "low" | "medium" | "high";

export type AnaApprovalDecision = "approved" | "denied" | "revise";

export type AnaNotificationKind =
	| "approval_requested"
	| "task_completed"
	| "task_failed"
	| "clarification_required"
	| "source_read_failed";

export type AnaNotificationOpenTarget =
	| "approval"
	| "task"
	| "context"
	| "ledger";

export interface AnaDevice {
	readonly id: AnaId;
	readonly name: string;
	readonly platform: "ios";
	readonly pushToken?: string;
	readonly registeredAt: AnaIsoTimestamp;
	readonly revokedAt?: AnaIsoTimestamp;
}

export interface AnaDeviceAuth {
	readonly deviceId: AnaId;
	readonly bearerToken: string;
}

export interface RegisterAnaDeviceRequest {
	readonly name: string;
	readonly platform: "ios";
	readonly pushToken?: string;
	readonly idempotencyKey: string;
}

export interface RegisterAnaDeviceResponse {
	readonly device: AnaDevice;
	readonly deviceToken: string;
}

export interface RevokeAnaDeviceRequest {
	readonly reason?: string;
	readonly idempotencyKey: string;
}

export interface RevokeAnaDeviceResponse {
	readonly device: AnaDevice;
}

export function isAnaDeviceActive(device: AnaDevice): boolean {
	return device.revokedAt === undefined;
}

export function anaAuthorizationHeader(
	deviceToken: string,
): `Bearer ${string}` {
	return `Bearer ${deviceToken}`;
}

export function redactAnaAuthorizationHeader(
	header: string | undefined,
): string | undefined {
	if (header === undefined) return undefined;
	return header.startsWith("Bearer ") ? "Bearer [redacted]" : "[redacted]";
}

export interface AnaCommand {
	readonly id: AnaId;
	readonly deviceId: AnaId;
	readonly text: string;
	readonly inputMode: AnaInputMode;
	readonly route: AnaCompanionRoute;
	readonly contextIds: readonly AnaId[];
	readonly idempotencyKey: string;
	readonly createdAt: AnaIsoTimestamp;
}

export interface CreateAnaCommandRequest {
	readonly text: string;
	readonly inputMode: AnaInputMode;
	readonly route: AnaCompanionRoute;
	readonly contextIds: readonly AnaId[];
	readonly idempotencyKey: string;
}

export interface CreateAnaCommandResponse {
	readonly command: AnaCommand;
	readonly events: readonly AnaLedgerEvent[];
}

export interface AnaContextItem {
	readonly id: AnaId;
	readonly deviceId: AnaId;
	readonly kind: AnaContextKind;
	readonly title: string;
	readonly preview: string;
	readonly sourceUrl?: string;
	readonly contentType?: string;
	readonly byteSize?: number;
	readonly status: AnaSourceStatus;
	readonly localOnly: boolean;
	readonly createdAt: AnaIsoTimestamp;
	readonly updatedAt: AnaIsoTimestamp;
	readonly failureReason?: string;
}

export interface CreateAnaContextRequest {
	readonly kind: AnaContextKind;
	readonly title: string;
	readonly preview: string;
	readonly sourceUrl?: string;
	readonly contentType?: string;
	readonly localOnly?: boolean;
	readonly idempotencyKey: string;
}

export interface CreateAnaContextResponse {
	readonly context: AnaContextItem;
	readonly events: readonly AnaLedgerEvent[];
}

export interface AnaSourceRead {
	readonly contextId: AnaId;
	readonly status: Extract<AnaSourceStatus, "retrieved" | "read" | "failed">;
	readonly extractedText?: string;
	readonly sourceTitle?: string;
	readonly sourceAuthor?: string;
	readonly sourcePublishedAt?: AnaIsoTimestamp;
	readonly failureReason?: string;
	readonly readAt: AnaIsoTimestamp;
}

export interface ReadAnaSourceRequest {
	readonly idempotencyKey: string;
}

export interface ReadAnaSourceResponse {
	readonly context: AnaContextItem;
	readonly read: AnaSourceRead;
	readonly events: readonly AnaLedgerEvent[];
}

export interface AnaSynthesisClaim {
	readonly id: AnaId;
	readonly status: AnaClaimStatus;
	readonly text: string;
	readonly sourceIds: readonly AnaId[];
}

export interface AnaSynthesis {
	readonly id: AnaId;
	readonly commandId: AnaId;
	readonly route: AnaCompanionRoute;
	readonly summary: string;
	readonly claims: readonly AnaSynthesisClaim[];
	readonly missingSourceIds: readonly AnaId[];
	readonly createdAt: AnaIsoTimestamp;
}

export interface CreateAnaSynthesisRequest {
	readonly commandId: AnaId;
	readonly route?: AnaCompanionRoute;
	readonly idempotencyKey: string;
}

export interface CreateAnaSynthesisResponse {
	readonly synthesis: AnaSynthesis;
	readonly events: readonly AnaLedgerEvent[];
}

export interface AnaTask {
	readonly id: AnaId;
	readonly commandId: AnaId;
	readonly synthesisId?: AnaId;
	readonly title: string;
	readonly route: AnaCompanionRoute;
	readonly state: AnaTaskState;
	readonly risk: AnaRiskLevel;
	readonly contextIds: readonly AnaId[];
	readonly approvalId?: AnaId;
	readonly failureReason?: string;
	readonly createdAt: AnaIsoTimestamp;
	readonly updatedAt: AnaIsoTimestamp;
}

export interface CreateAnaTaskRequest {
	readonly commandId: AnaId;
	readonly synthesisId?: AnaId;
	readonly title: string;
	readonly route: AnaCompanionRoute;
	readonly contextIds: readonly AnaId[];
	readonly requestedAction?: AnaRequestedAction;
	readonly idempotencyKey: string;
}

export interface CreateAnaTaskResponse {
	readonly task: AnaTask;
	readonly approval?: AnaApproval;
	readonly events: readonly AnaLedgerEvent[];
}

export type AnaRequestedActionKind =
	| "synthesize_only"
	| "write_workspace_artifact"
	| "modify_file"
	| "run_local_tool"
	| "post_external"
	| "send_message"
	| "delete_or_overwrite"
	| "purchase_or_payment";

export interface AnaRequestedAction {
	readonly kind: AnaRequestedActionKind;
	readonly title: string;
	readonly affectedTarget: string;
	readonly risk: AnaRiskLevel;
	readonly willDo: readonly string[];
	readonly willNotDo: readonly string[];
}

export interface AnaApproval {
	readonly id: AnaId;
	readonly taskId: AnaId;
	readonly actionTitle: string;
	readonly affectedTarget: string;
	readonly risk: AnaRiskLevel;
	readonly willDo: readonly string[];
	readonly willNotDo: readonly string[];
	readonly decision?: AnaApprovalDecision;
	readonly decidedAt?: AnaIsoTimestamp;
	readonly createdAt: AnaIsoTimestamp;
}

export interface DecideAnaApprovalRequest {
	readonly decision: AnaApprovalDecision;
	readonly note?: string;
	readonly idempotencyKey: string;
}

export interface DecideAnaApprovalResponse {
	readonly approval: AnaApproval;
	readonly task: AnaTask;
	readonly events: readonly AnaLedgerEvent[];
}

export interface ExecuteAnaTaskRequest {
	readonly idempotencyKey: string;
}

export interface ExecuteAnaTaskResponse {
	readonly task: AnaTask;
	readonly events: readonly AnaLedgerEvent[];
}

export interface AnaNotificationIntent {
	readonly id: AnaId;
	readonly kind: AnaNotificationKind;
	readonly deviceId: AnaId;
	readonly eventId: AnaId;
	readonly title: string;
	readonly body: string;
	readonly openTarget: AnaNotificationOpenTarget;
	readonly commandId?: AnaId;
	readonly taskId?: AnaId;
	readonly contextId?: AnaId;
	readonly approvalId?: AnaId;
	readonly executesAction: false;
	readonly createdAt: AnaIsoTimestamp;
	readonly deliveredAt?: AnaIsoTimestamp;
	readonly readAt?: AnaIsoTimestamp;
}

export interface ListAnaNotificationsResponse {
	readonly notifications: readonly AnaNotificationIntent[];
}

export type AnaLedgerEventType =
	| "command.created"
	| "context.attached"
	| "source.read"
	| "synthesis.created"
	| "task.created"
	| "task.updated"
	| "approval.requested"
	| "approval.decided"
	| "task.completed"
	| "task.failed";

export interface AnaLedgerEvent {
	readonly id: AnaId;
	readonly type: AnaLedgerEventType;
	readonly deviceId: AnaId;
	readonly commandId?: AnaId;
	readonly taskId?: AnaId;
	readonly contextId?: AnaId;
	readonly approvalId?: AnaId;
	readonly payload: unknown;
	readonly createdAt: AnaIsoTimestamp;
}

export type AnaErrorCode =
	| "unauthorized"
	| "device_revoked"
	| "not_found"
	| "validation_failed"
	| "idempotency_conflict"
	| "source_read_failed"
	| "approval_required"
	| "approval_already_decided"
	| "execution_blocked"
	| "rate_limited"
	| "internal_error";

export interface AnaErrorResponse {
	readonly error: {
		readonly code: AnaErrorCode;
		readonly message: string;
		readonly details?: unknown;
	};
}

export const ANA_MOBILE_API_BASE = "/v1/mobile" as const;

export const anaMobileApi = {
	registerDevice: `${ANA_MOBILE_API_BASE}/devices/register`,
	revokeDevice: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/devices/${encodeURIComponent(id)}/revoke`,
	commands: `${ANA_MOBILE_API_BASE}/commands`,
	command: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/commands/${encodeURIComponent(id)}`,
	context: `${ANA_MOBILE_API_BASE}/context`,
	contextItem: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/context/${encodeURIComponent(id)}`,
	readContextItem: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/context/${encodeURIComponent(id)}/read`,
	synthesis: `${ANA_MOBILE_API_BASE}/synthesis`,
	synthesisItem: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/synthesis/${encodeURIComponent(id)}`,
	tasks: `${ANA_MOBILE_API_BASE}/tasks`,
	task: (id: AnaId) => `${ANA_MOBILE_API_BASE}/tasks/${encodeURIComponent(id)}`,
	executeTask: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/tasks/${encodeURIComponent(id)}/execute`,
	approval: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/approvals/${encodeURIComponent(id)}`,
	decideApproval: (id: AnaId) =>
		`${ANA_MOBILE_API_BASE}/approvals/${encodeURIComponent(id)}/decision`,
	events: `${ANA_MOBILE_API_BASE}/events`,
	eventStream: `${ANA_MOBILE_API_BASE}/events/stream`,
	notifications: `${ANA_MOBILE_API_BASE}/notifications`,
} as const;

const factBearingSourceStatuses = new Set<AnaSourceStatus>([
	"attached",
	"retrieved",
	"read",
]);
const highRiskActionKinds = new Set<AnaRequestedActionKind>([
	"write_workspace_artifact",
	"modify_file",
	"run_local_tool",
	"post_external",
	"send_message",
	"delete_or_overwrite",
	"purchase_or_payment",
]);

export function canSourceSupportFact(status: AnaSourceStatus): boolean {
	return factBearingSourceStatuses.has(status);
}

export function getDefaultRiskForAction(
	kind: AnaRequestedActionKind,
): AnaRiskLevel {
	return highRiskActionKinds.has(kind) ? "high" : "low";
}

export function requiresApprovalForAction(action: AnaRequestedAction): boolean {
	return action.risk === "high" || highRiskActionKinds.has(action.kind);
}

export function canClaimBeGroundedAsFact(
	claim: AnaSynthesisClaim,
	contexts: readonly AnaContextItem[],
): boolean {
	if (claim.status !== "fact" || claim.sourceIds.length === 0) return false;

	const contextsById = new Map(
		contexts.map((context) => [context.id, context] as const),
	);
	return claim.sourceIds.every((sourceId) => {
		const context = contextsById.get(sourceId);
		return context !== undefined && canSourceSupportFact(context.status);
	});
}

export function getMissingSourceIdsForFactClaim(
	claim: AnaSynthesisClaim,
	contexts: readonly AnaContextItem[],
): readonly AnaId[] {
	if (claim.status !== "fact") return [];
	const contextsById = new Map(
		contexts.map((context) => [context.id, context] as const),
	);
	return claim.sourceIds.filter((sourceId) => {
		const context = contextsById.get(sourceId);
		return context === undefined || !canSourceSupportFact(context.status);
	});
}

export function taskStateForApprovalDecision(
	decision: AnaApprovalDecision,
): AnaTaskState {
	if (decision === "approved") return "queued";
	if (decision === "denied") return "blocked";
	return "clarifying";
}

export function canTaskExecute(task: AnaTask, approval?: AnaApproval): boolean {
	if (task.state !== "queued") return false;
	if (task.risk !== "high") return true;
	return (
		approval !== undefined &&
		approval.taskId === task.id &&
		approval.decision === "approved"
	);
}

export function getTaskExecutionBlockReason(
	task: AnaTask,
	approval?: AnaApproval,
): string | undefined {
	if (task.state === "blocked") return "Task is blocked.";
	if (task.state === "failed") return "Task has failed.";
	if (task.state === "complete") return "Task is already complete.";
	if (task.state === "running") return "Task is already running.";
	if (task.state === "needs_approval")
		return "Task requires approval before execution.";
	if (task.state !== "queued")
		return `Task state ${task.state} cannot execute.`;
	if (task.risk === "high" && approval === undefined)
		return "High-risk task has no approval record.";
	if (task.risk === "high" && approval?.decision !== "approved")
		return "High-risk task is not approved.";
	return undefined;
}

export function notificationIntentForLedgerEvent(
	event: AnaLedgerEvent,
	id: AnaId,
): AnaNotificationIntent | undefined {
	if (event.type === "approval.requested") {
		return {
			id,
			kind: "approval_requested",
			deviceId: event.deviceId,
			eventId: event.id,
			title: "Approval requested",
			body: "Ana needs your approval before continuing.",
			openTarget: "approval",
			commandId: event.commandId,
			taskId: event.taskId,
			approvalId: event.approvalId,
			executesAction: false,
			createdAt: event.createdAt,
		};
	}
	if (event.type === "task.completed") {
		return {
			id,
			kind: "task_completed",
			deviceId: event.deviceId,
			eventId: event.id,
			title: "Task complete",
			body: "Ana finished a ledgered task.",
			openTarget: "task",
			commandId: event.commandId,
			taskId: event.taskId,
			executesAction: false,
			createdAt: event.createdAt,
		};
	}
	if (event.type === "task.failed") {
		return {
			id,
			kind: "task_failed",
			deviceId: event.deviceId,
			eventId: event.id,
			title: "Task failed",
			body: "Ana needs attention on a failed task.",
			openTarget: "task",
			commandId: event.commandId,
			taskId: event.taskId,
			executesAction: false,
			createdAt: event.createdAt,
		};
	}
	if (
		event.type === "source.read" &&
		payloadHasStatus(event.payload, "failed")
	) {
		return {
			id,
			kind: "source_read_failed",
			deviceId: event.deviceId,
			eventId: event.id,
			title: "Source read failed",
			body: "Ana could not read an admitted source.",
			openTarget: "context",
			contextId: event.contextId,
			executesAction: false,
			createdAt: event.createdAt,
		};
	}
	if (
		event.type === "approval.decided" &&
		payloadHasDecision(event.payload, "revise")
	) {
		return {
			id,
			kind: "clarification_required",
			deviceId: event.deviceId,
			eventId: event.id,
			title: "Clarification required",
			body: "Ana needs a revision before continuing.",
			openTarget: "task",
			commandId: event.commandId,
			taskId: event.taskId,
			approvalId: event.approvalId,
			executesAction: false,
			createdAt: event.createdAt,
		};
	}
	return undefined;
}

export function notificationNeverExecutesAction(
	notification: AnaNotificationIntent,
): boolean {
	return notification.executesAction === false;
}

function payloadHasStatus(payload: unknown, status: string): boolean {
	return isRecord(payload) && payload.status === status;
}

function payloadHasDecision(
	payload: unknown,
	decision: AnaApprovalDecision,
): boolean {
	return isRecord(payload) && payload.decision === decision;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function applyApprovalDecision(
	task: AnaTask,
	approval: AnaApproval,
	decision: AnaApprovalDecision,
	decidedAt: AnaIsoTimestamp,
): DecideAnaApprovalResponse {
	if (approval.taskId !== task.id) {
		throw new Error("Approval does not belong to task");
	}

	const decidedApproval: AnaApproval = {
		...approval,
		decision,
		decidedAt,
	};
	const updatedTask: AnaTask = {
		...task,
		state: taskStateForApprovalDecision(decision),
		updatedAt: decidedAt,
	};
	const event: AnaLedgerEvent = {
		id: `${approval.id}:decision:${decision}`,
		type: "approval.decided",
		deviceId: "server",
		commandId: task.commandId,
		taskId: task.id,
		approvalId: approval.id,
		payload: { decision },
		createdAt: decidedAt,
	};

	return {
		approval: decidedApproval,
		task: updatedTask,
		events: [event],
	};
}
