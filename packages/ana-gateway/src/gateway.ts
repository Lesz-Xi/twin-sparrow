import { createHash, randomBytes } from "node:crypto";

import {
	type AnaApproval,
	type AnaCommand,
	type AnaCompanionRoute,
	type AnaContextItem,
	type AnaDevice,
	type AnaDeviceAuth,
	type AnaErrorCode,
	type AnaId,
	type AnaIsoTimestamp,
	type AnaLedgerEvent,
	type AnaNotificationIntent,
	type AnaRequestedAction,
	type AnaSynthesis,
	type AnaSynthesisClaim,
	type AnaTask,
	applyApprovalDecision,
	type CreateAnaCommandRequest,
	type CreateAnaCommandResponse,
	type CreateAnaContextRequest,
	type CreateAnaContextResponse,
	type CreateAnaSynthesisRequest,
	type CreateAnaSynthesisResponse,
	type CreateAnaTaskRequest,
	type CreateAnaTaskResponse,
	canSourceSupportFact,
	canTaskExecute,
	type DecideAnaApprovalRequest,
	type DecideAnaApprovalResponse,
	type ExecuteAnaTaskResponse,
	getDefaultRiskForAction,
	getTaskExecutionBlockReason,
	isAnaDeviceActive,
	notificationIntentForLedgerEvent,
	type ReadAnaSourceResponse,
	type RegisterAnaDeviceRequest,
	type RegisterAnaDeviceResponse,
	type RevokeAnaDeviceRequest,
	type RevokeAnaDeviceResponse,
	requiresApprovalForAction,
} from "@twin-sparrow/agent";
import {
	type AnaAuditAction,
	type AnaAuditLog,
	type AnaAuditOutcome,
	InMemoryAnaAuditLog,
	redactAnaAuditMetadata,
} from "./audit-log.js";
import { type AnaEventStore, InMemoryAnaEventStore } from "./event-store.js";
import {
	type AnaRateLimiter,
	type AnaRateLimitPolicy,
	InMemoryAnaRateLimiter,
} from "./rate-limiter.js";
import {
	type AnaSourceReader,
	applyAnaSourceRead,
	PreviewAnaSourceReader,
} from "./source-reader.js";

export class AnaGatewayError extends Error {
	readonly code: AnaErrorCode;
	readonly details?: unknown;

	constructor(code: AnaErrorCode, message: string, details?: unknown) {
		super(message);
		this.name = "AnaGatewayError";
		this.code = code;
		this.details = details;
	}
}

export interface AnaGatewayClock {
	now(): AnaIsoTimestamp;
}

export interface AnaGatewayIdGenerator {
	next(prefix: string): AnaId;
}

export interface AnaGatewayOptions {
	readonly deviceId: AnaId;
	readonly clock?: AnaGatewayClock;
	readonly ids?: AnaGatewayIdGenerator;
	readonly eventStore?: AnaEventStore;
	readonly sourceReader?: AnaSourceReader;
	readonly auditLog?: AnaAuditLog;
	readonly rateLimiter?: AnaRateLimiter;
	readonly rateLimit?: AnaRateLimitPolicy;
}

interface IdempotencyRecord<T> {
	readonly fingerprint: string;
	readonly response: T;
}

interface AnaGatewayState {
	readonly devices: Map<AnaId, AnaDevice>;
	readonly deviceTokenHashes: Map<AnaId, string>;
	readonly commands: Map<AnaId, AnaCommand>;
	readonly contexts: Map<AnaId, AnaContextItem>;
	readonly syntheses: Map<AnaId, AnaSynthesis>;
	readonly tasks: Map<AnaId, AnaTask>;
	readonly approvals: Map<AnaId, AnaApproval>;
	readonly notifications: AnaNotificationIntent[];
	readonly idempotency: Map<string, IdempotencyRecord<unknown>>;
}

class SystemClock implements AnaGatewayClock {
	now(): AnaIsoTimestamp {
		return new Date().toISOString();
	}
}

class SequentialIds implements AnaGatewayIdGenerator {
	#nextId = 1;

	next(prefix: string): AnaId {
		const id = `${prefix}-${this.#nextId}`;
		this.#nextId += 1;
		return id;
	}
}

export class AnaGateway {
	readonly deviceId: AnaId;
	readonly clock: AnaGatewayClock;
	readonly ids: AnaGatewayIdGenerator;
	readonly eventStore: AnaEventStore;
	readonly sourceReader: AnaSourceReader;
	readonly auditLog: AnaAuditLog;
	readonly rateLimiter: AnaRateLimiter;
	readonly rateLimit: AnaRateLimitPolicy;
	readonly state: AnaGatewayState;

	constructor(options: AnaGatewayOptions) {
		this.deviceId = options.deviceId;
		this.clock = options.clock ?? new SystemClock();
		this.ids = options.ids ?? new SequentialIds();
		this.eventStore = options.eventStore ?? new InMemoryAnaEventStore();
		this.sourceReader = options.sourceReader ?? new PreviewAnaSourceReader();
		this.auditLog = options.auditLog ?? new InMemoryAnaAuditLog();
		this.rateLimiter = options.rateLimiter ?? new InMemoryAnaRateLimiter();
		this.rateLimit = options.rateLimit ?? {
			maxRequests: 120,
			windowMs: 60_000,
		};
		this.state = {
			devices: new Map(),
			deviceTokenHashes: new Map(),
			commands: new Map(),
			contexts: new Map(),
			syntheses: new Map(),
			tasks: new Map(),
			approvals: new Map(),
			notifications: [],
			idempotency: new Map(),
		};
	}

	registerDevice(request: RegisterAnaDeviceRequest): RegisterAnaDeviceResponse {
		return this.withIdempotency(request.idempotencyKey, request, () => {
			this.enforceRateLimit(`register:${request.name}`, "device.register");
			if (request.name.trim().length === 0) {
				this.appendAuditEvent({
					action: "device.register",
					outcome: "failure",
					errorCode: "validation_failed",
				});
				throw new AnaGatewayError(
					"validation_failed",
					"Device name is required",
				);
			}
			const deviceToken = createDeviceToken();
			const registeredAt = this.clock.now();
			const device: AnaDevice = {
				id: this.ids.next("device"),
				name: request.name,
				platform: request.platform,
				pushToken: request.pushToken,
				registeredAt,
			};
			this.state.devices.set(device.id, device);
			this.state.deviceTokenHashes.set(device.id, hashDeviceToken(deviceToken));
			this.appendAuditEvent({
				action: "device.register",
				outcome: "success",
				targetDeviceId: device.id,
				metadata: { platform: device.platform, pushToken: request.pushToken },
			});
			return { device, deviceToken };
		});
	}

	revokeDevice(
		id: AnaId,
		request: RevokeAnaDeviceRequest,
	): RevokeAnaDeviceResponse {
		return this.withIdempotency(
			request.idempotencyKey,
			{ id, reason: request.reason },
			() => {
				this.enforceRateLimit(`revoke:${id}`, "device.revoke");
				const device = this.requireFound(
					this.state.devices.get(id),
					"Device not found",
				);
				if (device.revokedAt !== undefined) return { device };
				const revoked: AnaDevice = { ...device, revokedAt: this.clock.now() };
				this.state.devices.set(revoked.id, revoked);
				this.appendAuditEvent({
					action: "device.revoke",
					outcome: "success",
					targetDeviceId: revoked.id,
					metadata: { reason: request.reason },
				});
				return { device: revoked };
			},
		);
	}

	authorizeDevice(auth: AnaDeviceAuth): AnaDevice {
		this.enforceRateLimit(
			`auth:${auth.deviceId}`,
			"device.authorize",
			auth.deviceId,
		);
		const device = this.state.devices.get(auth.deviceId);
		if (device === undefined) {
			this.appendAuditEvent({
				action: "device.authorize",
				outcome: "failure",
				actorDeviceId: auth.deviceId,
				errorCode: "unauthorized",
			});
			throw new AnaGatewayError("unauthorized", "Device is not registered");
		}
		if (!isAnaDeviceActive(device)) {
			this.appendAuditEvent({
				action: "device.authorize",
				outcome: "failure",
				actorDeviceId: auth.deviceId,
				targetDeviceId: auth.deviceId,
				errorCode: "device_revoked",
			});
			throw new AnaGatewayError("device_revoked", "Device has been revoked");
		}
		const expectedHash = this.state.deviceTokenHashes.get(auth.deviceId);
		if (
			expectedHash === undefined ||
			expectedHash !== hashDeviceToken(auth.bearerToken)
		) {
			this.appendAuditEvent({
				action: "device.authorize",
				outcome: "failure",
				actorDeviceId: auth.deviceId,
				targetDeviceId: auth.deviceId,
				errorCode: "unauthorized",
			});
			throw new AnaGatewayError("unauthorized", "Device token is invalid");
		}
		this.appendAuditEvent({
			action: "device.authorize",
			outcome: "success",
			actorDeviceId: auth.deviceId,
			targetDeviceId: auth.deviceId,
		});
		return device;
	}

	withAuthorizedDevice<T>(
		auth: AnaDeviceAuth,
		work: (device: AnaDevice) => T,
	): T {
		return work(this.authorizeDevice(auth));
	}

	createCommand(request: CreateAnaCommandRequest): CreateAnaCommandResponse {
		return this.withIdempotency(request.idempotencyKey, request, () => {
			if (request.text.trim().length === 0 && request.contextIds.length === 0) {
				throw new AnaGatewayError(
					"validation_failed",
					"Command text or context is required",
				);
			}

			const createdAt = this.clock.now();
			const command: AnaCommand = {
				id: this.ids.next("command"),
				deviceId: this.deviceId,
				text: request.text,
				inputMode: request.inputMode,
				route: request.route,
				contextIds: request.contextIds,
				idempotencyKey: request.idempotencyKey,
				createdAt,
			};
			this.state.commands.set(command.id, command);
			const event = this.appendEvent({
				type: "command.created",
				commandId: command.id,
				payload: {
					route: command.route,
					inputMode: command.inputMode,
					contextIds: command.contextIds,
				},
			});
			return { command, events: [event] };
		});
	}

	getCommand(id: AnaId): AnaCommand {
		return this.requireFound(this.state.commands.get(id), "Command not found");
	}

	createContext(request: CreateAnaContextRequest): CreateAnaContextResponse {
		return this.withIdempotency(request.idempotencyKey, request, () => {
			this.validateContextRequest(request);
			const createdAt = this.clock.now();
			const status = request.kind === "url" ? "metadata_only" : "attached";
			const context: AnaContextItem = {
				id: this.ids.next("context"),
				deviceId: this.deviceId,
				kind: request.kind,
				title: request.title,
				preview: request.preview,
				sourceUrl: request.sourceUrl,
				contentType: request.contentType,
				status,
				localOnly: request.localOnly ?? false,
				createdAt,
				updatedAt: createdAt,
			};
			this.state.contexts.set(context.id, context);
			const event = this.appendEvent({
				type: "context.attached",
				contextId: context.id,
				payload: { kind: context.kind, status: context.status },
			});
			return { context, events: [event] };
		});
	}

	getContext(id: AnaId): AnaContextItem {
		return this.requireFound(
			this.state.contexts.get(id),
			"Context item not found",
		);
	}

	readContext(id: AnaId, idempotencyKey: string): ReadAnaSourceResponse {
		return this.withIdempotency(idempotencyKey, { id }, () => {
			const context = this.getContext(id);
			const read = this.sourceReader.read({
				context,
				readAt: this.clock.now(),
			});
			const updated = applyAnaSourceRead(context, read);
			this.state.contexts.set(updated.id, updated);
			const event = this.appendEvent({
				type: "source.read",
				contextId: updated.id,
				payload: {
					status: updated.status,
					failureReason: updated.failureReason,
				},
			});
			return { context: updated, read, events: [event] };
		});
	}

	createSynthesis(
		request: CreateAnaSynthesisRequest,
	): CreateAnaSynthesisResponse {
		return this.withIdempotency(request.idempotencyKey, request, () => {
			const command = this.getCommand(request.commandId);
			const contexts = command.contextIds.map((id) => this.getContext(id));
			const missingSourceIds = contexts
				.filter((context) => !canSourceSupportFact(context.status))
				.map((context) => context.id);
			const route = request.route ?? command.route;
			const createdAt = this.clock.now();
			const claims = this.createClaims(
				command.text,
				contexts,
				missingSourceIds,
			);
			const synthesis: AnaSynthesis = {
				id: this.ids.next("synthesis"),
				commandId: command.id,
				route,
				summary: this.summaryForRoute(route, command.text, missingSourceIds),
				claims,
				missingSourceIds,
				createdAt,
			};
			this.state.syntheses.set(synthesis.id, synthesis);
			const event = this.appendEvent({
				type: "synthesis.created",
				commandId: command.id,
				payload: {
					synthesisId: synthesis.id,
					route: synthesis.route,
					missingSourceIds,
				},
			});
			return { synthesis, events: [event] };
		});
	}

	getSynthesis(id: AnaId): AnaSynthesis {
		return this.requireFound(
			this.state.syntheses.get(id),
			"Synthesis not found",
		);
	}

	createTask(request: CreateAnaTaskRequest): CreateAnaTaskResponse {
		return this.withIdempotency(request.idempotencyKey, request, () => {
			this.getCommand(request.commandId);
			const createdAt = this.clock.now();
			const action = request.requestedAction;
			const risk =
				action?.risk ??
				getDefaultRiskForAction(action?.kind ?? "synthesize_only");
			const approvalRequired =
				action !== undefined && requiresApprovalForAction(action);
			const task: AnaTask = {
				id: this.ids.next("task"),
				commandId: request.commandId,
				synthesisId: request.synthesisId,
				title: request.title,
				route: request.route,
				state: approvalRequired ? "needs_approval" : "queued",
				risk,
				contextIds: request.contextIds,
				createdAt,
				updatedAt: createdAt,
			};
			const approval = approvalRequired
				? this.createApproval(task.id, action)
				: undefined;
			const taskWithApproval: AnaTask =
				approval === undefined ? task : { ...task, approvalId: approval.id };
			this.state.tasks.set(taskWithApproval.id, taskWithApproval);
			if (approval !== undefined)
				this.state.approvals.set(approval.id, approval);
			const taskEvent = this.appendEvent({
				type: "task.created",
				commandId: request.commandId,
				taskId: taskWithApproval.id,
				payload: { state: taskWithApproval.state, risk: taskWithApproval.risk },
			});
			const events =
				approval === undefined
					? [taskEvent]
					: [
							taskEvent,
							this.appendApprovalRequestedEvent(taskWithApproval, approval),
						];
			return { task: taskWithApproval, approval, events };
		});
	}

	listTasks(): readonly AnaTask[] {
		return [...this.state.tasks.values()];
	}

	getTask(id: AnaId): AnaTask {
		return this.requireFound(this.state.tasks.get(id), "Task not found");
	}

	executeTask(id: AnaId, idempotencyKey: string): ExecuteAnaTaskResponse {
		return this.withIdempotency(idempotencyKey, { id }, () => {
			const task = this.getTask(id);
			const approval =
				task.approvalId === undefined
					? undefined
					: this.getApproval(task.approvalId);
			if (!canTaskExecute(task, approval)) {
				const reason =
					getTaskExecutionBlockReason(task, approval) ?? "Task cannot execute.";
				throw new AnaGatewayError(
					task.state === "needs_approval"
						? "approval_required"
						: "execution_blocked",
					reason,
					{
						taskId: task.id,
						approvalId: task.approvalId,
						state: task.state,
						risk: task.risk,
					},
				);
			}
			const updated: AnaTask = {
				...task,
				state: "running",
				updatedAt: this.clock.now(),
			};
			this.state.tasks.set(updated.id, updated);
			const event = this.appendEvent({
				type: "task.updated",
				commandId: updated.commandId,
				taskId: updated.id,
				approvalId: updated.approvalId,
				payload: { state: updated.state, previousState: task.state },
			});
			return { task: updated, events: [event] };
		});
	}

	getApproval(id: AnaId): AnaApproval {
		return this.requireFound(
			this.state.approvals.get(id),
			"Approval not found",
		);
	}

	decideApproval(
		id: AnaId,
		request: DecideAnaApprovalRequest,
	): DecideAnaApprovalResponse {
		return this.withIdempotency(
			request.idempotencyKey,
			{ id, decision: request.decision },
			() => {
				const approval = this.getApproval(id);
				if (approval.decision !== undefined) {
					throw new AnaGatewayError(
						"approval_already_decided",
						"Approval has already been decided",
					);
				}
				const task = this.getTask(approval.taskId);
				const result = applyApprovalDecision(
					task,
					approval,
					request.decision,
					this.clock.now(),
				);
				this.state.approvals.set(result.approval.id, result.approval);
				this.state.tasks.set(result.task.id, result.task);
				const event = this.appendEvent({
					type: "approval.decided",
					commandId: result.task.commandId,
					taskId: result.task.id,
					approvalId: result.approval.id,
					payload: { decision: request.decision },
				});
				return { ...result, events: [event] };
			},
		);
	}

	listEvents(after?: AnaId, limit = 100): readonly AnaLedgerEvent[] {
		return this.eventStore.list({ after, limit });
	}

	listNotifications(
		after?: AnaId,
		limit = 100,
	): readonly AnaNotificationIntent[] {
		const start =
			after === undefined
				? 0
				: this.state.notifications.findIndex((item) => item.id === after) + 1;
		const safeStart = start < 0 ? 0 : start;
		return this.state.notifications.slice(safeStart, safeStart + limit);
	}

	private validateContextRequest(request: CreateAnaContextRequest): void {
		if (request.title.trim().length === 0) {
			throw new AnaGatewayError(
				"validation_failed",
				"Context title is required",
			);
		}
		if (
			request.kind === "url" &&
			(request.sourceUrl === undefined || request.sourceUrl.trim().length === 0)
		) {
			throw new AnaGatewayError(
				"validation_failed",
				"URL context sourceUrl is required",
			);
		}
	}

	private createClaims(
		commandText: string,
		contexts: readonly AnaContextItem[],
		missingSourceIds: readonly AnaId[],
	): readonly AnaSynthesisClaim[] {
		const sourceIds = contexts.map((context) => context.id);
		const status =
			missingSourceIds.length === 0 && sourceIds.length > 0
				? "fact"
				: "uncertain";
		return [
			{
				id: this.ids.next("claim"),
				status,
				text:
					commandText.trim().length > 0
						? commandText
						: "Command captured from admitted context.",
				sourceIds,
			},
		];
	}

	private summaryForRoute(
		route: AnaCompanionRoute,
		commandText: string,
		missingSourceIds: readonly AnaId[],
	): string {
		const sourceBoundary =
			missingSourceIds.length === 0
				? "Sources are ready."
				: "Some sources still need reading.";
		return `${route} synthesis prepared. ${sourceBoundary} ${commandText}`.trim();
	}

	private createApproval(
		taskId: AnaId,
		action: AnaRequestedAction,
	): AnaApproval {
		return {
			id: this.ids.next("approval"),
			taskId,
			actionTitle: action.title,
			affectedTarget: action.affectedTarget,
			risk: action.risk,
			willDo: action.willDo,
			willNotDo: action.willNotDo,
			createdAt: this.clock.now(),
		};
	}

	private appendApprovalRequestedEvent(
		task: AnaTask,
		approval: AnaApproval,
	): AnaLedgerEvent {
		return this.appendEvent({
			type: "approval.requested",
			commandId: task.commandId,
			taskId: task.id,
			approvalId: approval.id,
			payload: { risk: approval.risk, actionTitle: approval.actionTitle },
		});
	}

	private appendEvent(
		input: Omit<AnaLedgerEvent, "id" | "deviceId" | "createdAt">,
	): AnaLedgerEvent {
		const event: AnaLedgerEvent = {
			...input,
			id: this.ids.next("event"),
			deviceId: this.deviceId,
			createdAt: this.clock.now(),
		};
		const appended = this.eventStore.append(event);
		if (isNotificationCandidate(appended)) {
			const notification = notificationIntentForLedgerEvent(
				appended,
				this.ids.next("notification"),
			);
			if (notification !== undefined)
				this.state.notifications.push(notification);
		}
		return appended;
	}

	private enforceRateLimit(
		key: string,
		action: AnaAuditAction,
		actorDeviceId?: AnaId,
	): void {
		const result = this.rateLimiter.check({
			key,
			now: this.clock.now(),
			...this.rateLimit,
		});
		if (result.allowed) return;
		this.appendAuditEvent({
			action: "rate.limit",
			outcome: "failure",
			actorDeviceId,
			errorCode: "rate_limited",
			metadata: { limitedAction: action, resetAt: result.resetAt },
		});
		throw new AnaGatewayError("rate_limited", "Rate limit exceeded", {
			resetAt: result.resetAt,
		});
	}

	private appendAuditEvent(input: {
		readonly action: AnaAuditAction;
		readonly outcome: AnaAuditOutcome;
		readonly actorDeviceId?: AnaId;
		readonly targetDeviceId?: AnaId;
		readonly errorCode?: AnaErrorCode;
		readonly message?: string;
		readonly metadata?: Readonly<Record<string, unknown>>;
	}): void {
		this.auditLog.append({
			...input,
			id: this.ids.next("audit"),
			createdAt: this.clock.now(),
			metadata:
				input.metadata === undefined
					? undefined
					: redactAnaAuditMetadata(input.metadata),
		});
	}

	private withIdempotency<T>(
		idempotencyKey: string,
		request: unknown,
		create: () => T,
	): T {
		const fingerprint = stableFingerprint(request);
		const existing = this.state.idempotency.get(idempotencyKey);
		if (existing !== undefined) {
			if (existing.fingerprint !== fingerprint) {
				throw new AnaGatewayError(
					"idempotency_conflict",
					"Idempotency key was reused with a different request",
				);
			}
			return existing.response as T;
		}
		const response = create();
		this.state.idempotency.set(idempotencyKey, { fingerprint, response });
		return response;
	}

	private requireFound<T>(value: T | undefined, message: string): T {
		if (value === undefined) throw new AnaGatewayError("not_found", message);
		return value;
	}
}

function isNotificationCandidate(event: AnaLedgerEvent): boolean {
	if (
		event.type === "approval.requested" ||
		event.type === "task.completed" ||
		event.type === "task.failed"
	)
		return true;
	if (event.type === "source.read")
		return payloadFieldEquals(event.payload, "status", "failed");
	if (event.type === "approval.decided")
		return payloadFieldEquals(event.payload, "decision", "revise");
	return false;
}

function payloadFieldEquals(
	payload: unknown,
	field: string,
	value: string,
): boolean {
	return isPlainRecord(payload) && payload[field] === value;
}

function createDeviceToken(): string {
	return randomBytes(32).toString("base64url");
}

function hashDeviceToken(token: string): string {
	return createHash("sha256").update(token, "utf8").digest("base64url");
}

function stableFingerprint(value: unknown): string {
	return JSON.stringify(sortJson(value));
}

function sortJson(value: unknown): unknown {
	if (Array.isArray(value)) return value.map((item) => sortJson(item));
	if (!isPlainRecord(value)) return value;
	const sorted: Record<string, unknown> = {};
	for (const key of Object.keys(value).sort()) {
		sorted[key] = sortJson(value[key]);
	}
	return sorted;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
