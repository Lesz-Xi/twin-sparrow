import type { AnaSourceRead } from "@twin-sparrow/agent";
import { describe, expect, it } from "vitest";
import type { AnaSourceReader, AnaSourceReadInput } from "../src/index.js";
import {
	AnaGateway,
	AnaGatewayError,
	anaGatewayRoutes,
	handleAnaGatewayHttpRequest,
	InMemoryAnaAuditLog,
	InMemoryAnaEventStore,
} from "../src/index.js";

class FixedClock {
	#tick = 0;

	now(): string {
		this.#tick += 1;
		return `2026-06-29T00:00:${String(this.#tick).padStart(2, "0")}.000Z`;
	}
}

class FailingSourceReader implements AnaSourceReader {
	read(input: AnaSourceReadInput): AnaSourceRead {
		return {
			contextId: input.context.id,
			status: "failed",
			failureReason: "Reader could not access source.",
			readAt: input.readAt,
		};
	}
}

describe("AnaGateway", () => {
	it("exposes the expected mobile route skeleton", () => {
		expect(
			anaGatewayRoutes.map((route) => `${route.method} ${route.path}`),
		).toEqual([
			"POST /v1/mobile/devices/register",
			"POST /v1/mobile/devices/:id/revoke",
			"POST /v1/mobile/commands",
			"GET /v1/mobile/commands/:id",
			"POST /v1/mobile/context",
			"GET /v1/mobile/context/:id",
			"POST /v1/mobile/context/:id/read",
			"POST /v1/mobile/synthesis",
			"GET /v1/mobile/synthesis/:id",
			"POST /v1/mobile/tasks",
			"GET /v1/mobile/tasks",
			"GET /v1/mobile/tasks/:id",
			"POST /v1/mobile/tasks/:id/execute",
			"GET /v1/mobile/approvals/:id",
			"POST /v1/mobile/approvals/:id/decision",
			"GET /v1/mobile/events",
			"GET /v1/mobile/notifications",
		]);
	});

	it("registers, authorizes, and revokes device credentials without accepting invalid tokens", () => {
		const gateway = new AnaGateway({
			deviceId: "server-device",
			clock: new FixedClock(),
		});

		const registration = gateway.registerDevice({
			name: "Chief iPhone",
			platform: "ios",
			pushToken: "push-token-1",
			idempotencyKey: "device-register-1",
		});

		expect(registration.device.name).toBe("Chief iPhone");
		expect(registration.deviceToken.length).toBeGreaterThan(20);
		expect(
			gateway.authorizeDevice({
				deviceId: registration.device.id,
				bearerToken: registration.deviceToken,
			}),
		).toEqual(registration.device);
		expect(() =>
			gateway.authorizeDevice({
				deviceId: registration.device.id,
				bearerToken: "wrong-token",
			}),
		).toThrow("Device token is invalid");
		expect(
			gateway.withAuthorizedDevice(
				{
					deviceId: registration.device.id,
					bearerToken: registration.deviceToken,
				},
				(device) => device.id,
			),
		).toBe(registration.device.id);

		const revoked = gateway.revokeDevice(registration.device.id, {
			reason: "lost_device",
			idempotencyKey: "device-revoke-1",
		}).device;

		expect(revoked.revokedAt).toBeDefined();
		expect(() =>
			gateway.authorizeDevice({
				deviceId: registration.device.id,
				bearerToken: registration.deviceToken,
			}),
		).toThrow("Device has been revoked");
	});

	it("rate limits authorization attempts and writes redacted audit events", () => {
		const auditLog = new InMemoryAnaAuditLog();
		const gateway = new AnaGateway({
			deviceId: "server-device",
			clock: new FixedClock(),
			auditLog,
			rateLimit: { maxRequests: 2, windowMs: 60_000 },
		});
		const registration = gateway.registerDevice({
			name: "Chief iPhone",
			platform: "ios",
			pushToken: "secret-push-token",
			idempotencyKey: "device-register-audit",
		});

		gateway.authorizeDevice({
			deviceId: registration.device.id,
			bearerToken: registration.deviceToken,
		});
		gateway.authorizeDevice({
			deviceId: registration.device.id,
			bearerToken: registration.deviceToken,
		});
		expect(() =>
			gateway.authorizeDevice({
				deviceId: registration.device.id,
				bearerToken: registration.deviceToken,
			}),
		).toThrow("Rate limit exceeded");

		expect(JSON.stringify(auditLog.list())).not.toContain(
			registration.deviceToken,
		);
		expect(JSON.stringify(auditLog.list())).not.toContain("secret-push-token");
		expect(auditLog.list().map((event) => event.action)).toContain(
			"rate.limit",
		);
		expect(auditLog.list()[0]?.metadata).toEqual({
			platform: "ios",
			pushToken: "[redacted]",
		});
	});

	it("enforces device auth at the HTTP adapter boundary", () => {
		const gateway = new AnaGateway({
			deviceId: "server-device",
			clock: new FixedClock(),
		});

		const registration = handleAnaGatewayHttpRequest(gateway, {
			method: "POST",
			path: "/v1/mobile/devices/register",
			body: {
				name: "Chief iPhone",
				platform: "ios",
				idempotencyKey: "http-register-1",
			},
		});

		expect(registration.status).toBe(200);
		const registrationBody = registration.body as {
			readonly device: { readonly id: string };
			readonly deviceToken: string;
		};

		const unauthorized = handleAnaGatewayHttpRequest(gateway, {
			method: "POST",
			path: "/v1/mobile/commands",
			body: {
				text: "No auth.",
				inputMode: "text",
				route: "aurelian",
				contextIds: [],
				idempotencyKey: "http-command-unauthorized",
			},
		});
		expect(unauthorized.status).toBe(401);

		const authorized = handleAnaGatewayHttpRequest(gateway, {
			method: "POST",
			path: "/v1/mobile/commands",
			headers: {
				Authorization: `Bearer ${registrationBody.deviceToken}`,
				"X-Ana-Device-ID": registrationBody.device.id,
			},
			body: {
				text: "Authorized command.",
				inputMode: "text",
				route: "aurelian",
				contextIds: [],
				idempotencyKey: "http-command-authorized",
			},
		});

		expect(authorized.status).toBe(200);
		expect(gateway.listEvents().map((event) => event.type)).toContain(
			"command.created",
		);
	});

	it("runs the MVP command, source, synthesis, task, approval, and event loop", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});

		const context = gateway.createContext({
			kind: "url",
			title: "Ana contract",
			preview: "Source-grounded synthesis needs evidence.",
			sourceUrl: "https://example.test/ana",
			idempotencyKey: "ctx-1",
		}).context;
		expect(context.status).toBe("metadata_only");

		const command = gateway.createCommand({
			text: "Prepare the Ana gateway contract.",
			inputMode: "text",
			route: "aurelian",
			contextIds: [context.id],
			idempotencyKey: "cmd-1",
		}).command;

		const firstSynthesis = gateway.createSynthesis({
			commandId: command.id,
			idempotencyKey: "syn-1",
		}).synthesis;
		expect(firstSynthesis.missingSourceIds).toEqual([context.id]);
		expect(firstSynthesis.claims[0]?.status).toBe("uncertain");

		const read = gateway.readContext(context.id, "read-1").context;
		expect(read.status).toBe("retrieved");

		const synthesis = gateway.createSynthesis({
			commandId: command.id,
			idempotencyKey: "syn-2",
		}).synthesis;
		expect(synthesis.missingSourceIds).toEqual([]);
		expect(synthesis.claims[0]?.status).toBe("fact");

		const taskResponse = gateway.createTask({
			commandId: command.id,
			synthesisId: synthesis.id,
			title: "Publish synthesis to workspace",
			route: "aurelian",
			contextIds: [context.id],
			requestedAction: {
				kind: "write_workspace_artifact",
				title: "Publish synthesis",
				affectedTarget: "Aurelian workspace",
				risk: "high",
				willDo: ["Write artifact"],
				willNotDo: ["Post externally"],
			},
			idempotencyKey: "task-1",
		});
		expect(taskResponse.task.state).toBe("needs_approval");
		expect(taskResponse.approval?.risk).toBe("high");

		const approvalId = taskResponse.approval?.id;
		expect(approvalId).toBeDefined();
		if (approvalId === undefined) throw new Error("approval id expected");

		const decision = gateway.decideApproval(approvalId, {
			decision: "approved",
			idempotencyKey: "approval-1",
		});
		expect(decision.task.state).toBe("queued");
		expect(decision.approval.decision).toBe("approved");

		expect(gateway.listEvents().map((event) => event.type)).toEqual([
			"context.attached",
			"command.created",
			"synthesis.created",
			"source.read",
			"synthesis.created",
			"task.created",
			"approval.requested",
			"approval.decided",
		]);
	});

	it("blocks high-risk execution until approval is recorded", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});
		const command = gateway.createCommand({
			text: "Publish this.",
			inputMode: "text",
			route: "aurelian",
			contextIds: [],
			idempotencyKey: "cmd-exec-high",
		}).command;
		const taskResponse = gateway.createTask({
			commandId: command.id,
			title: "Publish externally",
			route: "aurelian",
			contextIds: [],
			requestedAction: {
				kind: "post_external",
				title: "Post externally",
				affectedTarget: "External channel",
				risk: "high",
				willDo: ["Post the approved note"],
				willNotDo: ["Modify local files"],
			},
			idempotencyKey: "task-exec-high",
		});

		expect(() =>
			gateway.executeTask(taskResponse.task.id, "execute-before-approval"),
		).toThrow(AnaGatewayError);

		const approvalId = taskResponse.approval?.id;
		if (approvalId === undefined) throw new Error("approval id expected");
		gateway.decideApproval(approvalId, {
			decision: "approved",
			idempotencyKey: "approve-execute",
		});
		const execution = gateway.executeTask(
			taskResponse.task.id,
			"execute-after-approval",
		);

		expect(execution.task.state).toBe("running");
		expect(execution.events[0]?.type).toBe("task.updated");
		expect(gateway.listEvents().map((event) => event.type)).toContain(
			"approval.decided",
		);
	});

	it("blocks denied high-risk actions instead of retrying execution", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});
		const command = gateway.createCommand({
			text: "Delete the thing.",
			inputMode: "text",
			route: "aurelian",
			contextIds: [],
			idempotencyKey: "cmd-denied",
		}).command;
		const taskResponse = gateway.createTask({
			commandId: command.id,
			title: "Delete workspace artifact",
			route: "aurelian",
			contextIds: [],
			requestedAction: {
				kind: "delete_or_overwrite",
				title: "Delete artifact",
				affectedTarget: "Workspace artifact",
				risk: "high",
				willDo: ["Delete selected artifact"],
				willNotDo: ["Touch unrelated files"],
			},
			idempotencyKey: "task-denied",
		});
		const approvalId = taskResponse.approval?.id;
		if (approvalId === undefined) throw new Error("approval id expected");

		const decision = gateway.decideApproval(approvalId, {
			decision: "denied",
			idempotencyKey: "deny-execute",
		});

		expect(decision.task.state).toBe("blocked");
		expect(() =>
			gateway.executeTask(taskResponse.task.id, "execute-denied"),
		).toThrow("Task is blocked.");
	});

	it("allows low-risk queued tasks to enter running state without approval", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});
		const command = gateway.createCommand({
			text: "Summarize locally.",
			inputMode: "text",
			route: "aurelian",
			contextIds: [],
			idempotencyKey: "cmd-low-risk",
		}).command;
		const task = gateway.createTask({
			commandId: command.id,
			title: "Prepare local synthesis",
			route: "aurelian",
			contextIds: [],
			idempotencyKey: "task-low-risk",
		}).task;

		const execution = gateway.executeTask(task.id, "execute-low-risk");

		expect(execution.task.state).toBe("running");
		expect(execution.events[0]?.payload).toEqual({
			state: "running",
			previousState: "queued",
		});
	});

	it("creates non-executing notification intents for approval requests", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});
		const command = gateway.createCommand({
			text: "Publish this.",
			inputMode: "text",
			route: "aurelian",
			contextIds: [],
			idempotencyKey: "cmd-notify-approval",
		}).command;
		const taskResponse = gateway.createTask({
			commandId: command.id,
			title: "Publish externally",
			route: "aurelian",
			contextIds: [],
			requestedAction: {
				kind: "post_external",
				title: "Post externally",
				affectedTarget: "External channel",
				risk: "high",
				willDo: ["Post approved note"],
				willNotDo: ["Execute from notification"],
			},
			idempotencyKey: "task-notify-approval",
		});

		const notifications = gateway.listNotifications();

		expect(taskResponse.approval).toBeDefined();
		expect(notifications).toHaveLength(1);
		expect(notifications[0]?.kind).toBe("approval_requested");
		expect(notifications[0]?.openTarget).toBe("approval");
		expect(notifications[0]?.executesAction).toBe(false);
		expect(notifications[0]?.approvalId).toBe(taskResponse.approval?.id);
	});

	it("creates clarification and source-failure notification intents", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
			sourceReader: new FailingSourceReader(),
		});
		const context = gateway.createContext({
			kind: "text",
			title: "Unreadable note",
			preview: "Unreadable.",
			idempotencyKey: "ctx-notify-fail",
		}).context;
		gateway.readContext(context.id, "read-notify-fail");
		const command = gateway.createCommand({
			text: "Revise this.",
			inputMode: "text",
			route: "aurelian",
			contextIds: [],
			idempotencyKey: "cmd-notify-revise",
		}).command;
		const taskResponse = gateway.createTask({
			commandId: command.id,
			title: "Revise task",
			route: "aurelian",
			contextIds: [],
			requestedAction: {
				kind: "write_workspace_artifact",
				title: "Write artifact",
				affectedTarget: "Workspace",
				risk: "high",
				willDo: ["Write approved revision"],
				willNotDo: ["Execute from notification"],
			},
			idempotencyKey: "task-notify-revise",
		});
		const approvalId = taskResponse.approval?.id;
		if (approvalId === undefined) throw new Error("approval id expected");
		gateway.decideApproval(approvalId, {
			decision: "revise",
			idempotencyKey: "approval-notify-revise",
		});

		expect(
			gateway.listNotifications().map((notification) => notification.kind),
		).toEqual([
			"source_read_failed",
			"approval_requested",
			"clarification_required",
		]);
		expect(
			gateway
				.listNotifications()
				.every((notification) => notification.executesAction === false),
		).toBe(true);
	});

	it("stores events through an explicit append-only event store boundary", () => {
		const eventStore = new InMemoryAnaEventStore();
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
			eventStore,
		});

		gateway.createCommand({
			text: "Capture this.",
			inputMode: "text",
			route: "auto",
			contextIds: [],
			idempotencyKey: "cmd-store-1",
		});
		gateway.createCommand({
			text: "Capture that.",
			inputMode: "text",
			route: "solaris",
			contextIds: [],
			idempotencyKey: "cmd-store-2",
		});

		const firstPage = gateway.listEvents(undefined, 1);
		expect(firstPage).toHaveLength(1);
		expect(firstPage[0]?.type).toBe("command.created");

		const secondPage = gateway.listEvents(firstPage[0]?.id, 10);
		expect(secondPage).toHaveLength(1);
		expect(secondPage[0]?.type).toBe("command.created");
		expect(eventStore.list().map((event) => event.id)).toEqual(
			gateway.listEvents().map((event) => event.id),
		);
	});

	it("uses a source-reader boundary for context admission failures", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
			sourceReader: new FailingSourceReader(),
		});
		const context = gateway.createContext({
			kind: "text",
			title: "Local note",
			preview: "Untrusted local text.",
			idempotencyKey: "ctx-fail",
		}).context;

		const response = gateway.readContext(context.id, "read-fail");

		expect(response.context.status).toBe("failed");
		expect(response.read.failureReason).toBe("Reader could not access source.");
		expect(gateway.listEvents().at(-1)?.payload).toEqual({
			status: "failed",
			failureReason: "Reader could not access source.",
		});
	});

	it("rejects URL contexts without a source URL", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});

		expect(() =>
			gateway.createContext({
				kind: "url",
				title: "Missing URL",
				preview: "No source URL.",
				idempotencyKey: "ctx-missing-url",
			}),
		).toThrow("URL context sourceUrl is required");
	});

	it("returns idempotent responses and rejects idempotency conflicts", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});
		const first = gateway.createCommand({
			text: "Capture this.",
			inputMode: "text",
			route: "auto",
			contextIds: [],
			idempotencyKey: "same-key",
		});
		const second = gateway.createCommand({
			text: "Capture this.",
			inputMode: "text",
			route: "auto",
			contextIds: [],
			idempotencyKey: "same-key",
		});

		expect(second.command).toBe(first.command);
		expect(() =>
			gateway.createCommand({
				text: "Different body.",
				inputMode: "text",
				route: "auto",
				contextIds: [],
				idempotencyKey: "same-key",
			}),
		).toThrow(AnaGatewayError);
	});

	it("blocks empty commands without context", () => {
		const gateway = new AnaGateway({
			deviceId: "device-1",
			clock: new FixedClock(),
		});

		expect(() =>
			gateway.createCommand({
				text: "  ",
				inputMode: "text",
				route: "auto",
				contextIds: [],
				idempotencyKey: "empty",
			}),
		).toThrow("Command text or context is required");
	});
});
