import type {
	AnaCompanionRoute,
	AnaDeviceAuth,
	AnaErrorCode,
	AnaRequestedAction,
	CreateAnaCommandRequest,
	CreateAnaContextRequest,
	CreateAnaSynthesisRequest,
	CreateAnaTaskRequest,
	DecideAnaApprovalRequest,
	RegisterAnaDeviceRequest,
	RevokeAnaDeviceRequest,
} from "@twin-sparrow/agent";
import { type AnaGateway, AnaGatewayError } from "./gateway.js";

export interface AnaGatewayHttpRequest {
	readonly method: "GET" | "POST";
	readonly path: string;
	readonly headers?: Readonly<Record<string, string | undefined>>;
	readonly query?: Readonly<Record<string, string | undefined>>;
	readonly body?: unknown;
}

export interface AnaGatewayHttpResponse {
	readonly status: number;
	readonly body: unknown;
	readonly headers?: Readonly<Record<string, string>>;
}

type ProtectedHandler = (auth: AnaDeviceAuth) => unknown;

export function handleAnaGatewayHttpRequest(
	gateway: AnaGateway,
	request: AnaGatewayHttpRequest,
): AnaGatewayHttpResponse {
	try {
		const responseBody = dispatchAnaGatewayHttpRequest(gateway, request);
		return { status: 200, body: responseBody };
	} catch (error) {
		return errorResponse(error);
	}
}

function dispatchAnaGatewayHttpRequest(
	gateway: AnaGateway,
	request: AnaGatewayHttpRequest,
): unknown {
	const segments = pathSegments(request.path);
	if (
		request.method === "POST" &&
		request.path === "/v1/mobile/devices/register"
	) {
		return gateway.registerDevice(parseRegisterDeviceRequest(request.body));
	}

	return withProtectedRoute(request, (auth) => {
		if (
			request.method === "POST" &&
			segments.length === 5 &&
			matches(segments, ["v1", "mobile", "devices", undefined, "revoke"])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.revokeDevice(
					segments[3] ?? "",
					parseRevokeDeviceRequest(request.body),
				),
			);
		}
		if (request.method === "POST" && request.path === "/v1/mobile/commands") {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.createCommand(parseCreateCommandRequest(request.body)),
			);
		}
		if (
			request.method === "GET" &&
			segments.length === 4 &&
			matches(segments, ["v1", "mobile", "commands", undefined])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.getCommand(segments[3] ?? ""),
			);
		}
		if (request.method === "POST" && request.path === "/v1/mobile/context") {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.createContext(parseCreateContextRequest(request.body)),
			);
		}
		if (
			request.method === "GET" &&
			segments.length === 4 &&
			matches(segments, ["v1", "mobile", "context", undefined])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.getContext(segments[3] ?? ""),
			);
		}
		if (
			request.method === "POST" &&
			segments.length === 5 &&
			matches(segments, ["v1", "mobile", "context", undefined, "read"])
		) {
			const body = expectRecord(request.body);
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.readContext(
					segments[3] ?? "",
					requiredString(body, "idempotencyKey"),
				),
			);
		}
		if (request.method === "POST" && request.path === "/v1/mobile/synthesis") {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.createSynthesis(parseCreateSynthesisRequest(request.body)),
			);
		}
		if (
			request.method === "GET" &&
			segments.length === 4 &&
			matches(segments, ["v1", "mobile", "synthesis", undefined])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.getSynthesis(segments[3] ?? ""),
			);
		}
		if (request.method === "POST" && request.path === "/v1/mobile/tasks") {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.createTask(parseCreateTaskRequest(request.body)),
			);
		}
		if (request.method === "GET" && request.path === "/v1/mobile/tasks") {
			return gateway.withAuthorizedDevice(auth, () => gateway.listTasks());
		}
		if (
			request.method === "GET" &&
			segments.length === 4 &&
			matches(segments, ["v1", "mobile", "tasks", undefined])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.getTask(segments[3] ?? ""),
			);
		}
		if (
			request.method === "POST" &&
			segments.length === 5 &&
			matches(segments, ["v1", "mobile", "tasks", undefined, "execute"])
		) {
			const body = expectRecord(request.body);
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.executeTask(
					segments[3] ?? "",
					requiredString(body, "idempotencyKey"),
				),
			);
		}
		if (
			request.method === "GET" &&
			segments.length === 4 &&
			matches(segments, ["v1", "mobile", "approvals", undefined])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.getApproval(segments[3] ?? ""),
			);
		}
		if (
			request.method === "POST" &&
			segments.length === 5 &&
			matches(segments, ["v1", "mobile", "approvals", undefined, "decision"])
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.decideApproval(
					segments[3] ?? "",
					parseDecideApprovalRequest(request.body),
				),
			);
		}
		if (request.method === "GET" && request.path === "/v1/mobile/events") {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.listEvents(
					request.query?.after,
					optionalInteger(request.query?.limit) ?? 100,
				),
			);
		}
		if (
			request.method === "GET" &&
			request.path === "/v1/mobile/notifications"
		) {
			return gateway.withAuthorizedDevice(auth, () =>
				gateway.listNotifications(
					request.query?.after,
					optionalInteger(request.query?.limit) ?? 100,
				),
			);
		}
		throw new AnaGatewayError("not_found", "Route not found");
	});
}

function withProtectedRoute(
	request: AnaGatewayHttpRequest,
	handler: ProtectedHandler,
): unknown {
	return handler(extractAuth(request.headers));
}

function extractAuth(
	headers: Readonly<Record<string, string | undefined>> | undefined,
): AnaDeviceAuth {
	const authorization = getHeader(headers, "authorization");
	const deviceId = getHeader(headers, "x-ana-device-id");
	if (
		authorization === undefined ||
		!authorization.startsWith("Bearer ") ||
		deviceId === undefined ||
		deviceId.trim().length === 0
	) {
		throw new AnaGatewayError(
			"unauthorized",
			"Device authorization is required",
		);
	}
	return { deviceId, bearerToken: authorization.slice("Bearer ".length) };
}

function getHeader(
	headers: Readonly<Record<string, string | undefined>> | undefined,
	name: string,
): string | undefined {
	if (headers === undefined) return undefined;
	const direct = headers[name];
	if (direct !== undefined) return direct;
	const found = Object.entries(headers).find(
		([key]) => key.toLowerCase() === name,
	);
	return found?.[1];
}

function parseRegisterDeviceRequest(body: unknown): RegisterAnaDeviceRequest {
	const record = expectRecord(body);
	return {
		name: requiredString(record, "name"),
		platform: literal(record, "platform", ["ios"]),
		...optionalStringProperty(record, "pushToken"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function parseRevokeDeviceRequest(body: unknown): RevokeAnaDeviceRequest {
	const record = expectRecord(body);
	return {
		...optionalStringProperty(record, "reason"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function parseCreateCommandRequest(body: unknown): CreateAnaCommandRequest {
	const record = expectRecord(body);
	return {
		text: requiredString(record, "text"),
		inputMode: literal(record, "inputMode", [
			"voice",
			"text",
			"shortcut",
			"share_extension",
		]),
		route: literal(record, "route", ["auto", "solaris", "atoman", "aurelian"]),
		contextIds: stringArray(record, "contextIds"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function parseCreateContextRequest(body: unknown): CreateAnaContextRequest {
	const record = expectRecord(body);
	return {
		kind: literal(record, "kind", [
			"image",
			"text",
			"url",
			"pdf",
			"document",
			"audio",
			"screenshot",
			"workspace_file",
		]),
		title: requiredString(record, "title"),
		preview: requiredString(record, "preview"),
		...optionalStringProperty(record, "sourceUrl"),
		...optionalStringProperty(record, "contentType"),
		...optionalBooleanProperty(record, "localOnly"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function parseCreateSynthesisRequest(body: unknown): CreateAnaSynthesisRequest {
	const record = expectRecord(body);
	return {
		commandId: requiredString(record, "commandId"),
		...optionalRouteProperty(record, "route"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function parseCreateTaskRequest(body: unknown): CreateAnaTaskRequest {
	const record = expectRecord(body);
	return {
		commandId: requiredString(record, "commandId"),
		...optionalStringProperty(record, "synthesisId"),
		title: requiredString(record, "title"),
		route: literal(record, "route", ["auto", "solaris", "atoman", "aurelian"]),
		contextIds: stringArray(record, "contextIds"),
		...optionalRequestedActionProperty(record, "requestedAction"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function parseDecideApprovalRequest(body: unknown): DecideAnaApprovalRequest {
	const record = expectRecord(body);
	return {
		decision: literal(record, "decision", ["approved", "denied", "revise"]),
		...optionalStringProperty(record, "note"),
		idempotencyKey: requiredString(record, "idempotencyKey"),
	};
}

function optionalRequestedActionProperty(
	record: Readonly<Record<string, unknown>>,
	key: string,
): { readonly requestedAction?: AnaRequestedAction } {
	const value = record[key];
	if (value === undefined) return {};
	const action = expectRecord(value);
	return {
		requestedAction: {
			kind: literal(action, "kind", [
				"synthesize_only",
				"write_workspace_artifact",
				"modify_file",
				"run_local_tool",
				"post_external",
				"send_message",
				"delete_or_overwrite",
				"purchase_or_payment",
			]),
			title: requiredString(action, "title"),
			affectedTarget: requiredString(action, "affectedTarget"),
			risk: literal(action, "risk", ["low", "medium", "high"]),
			willDo: stringArray(action, "willDo"),
			willNotDo: stringArray(action, "willNotDo"),
		},
	};
}

function expectRecord(value: unknown): Readonly<Record<string, unknown>> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		throw new AnaGatewayError(
			"validation_failed",
			"Request body must be an object",
		);
	}
	return value as Readonly<Record<string, unknown>>;
}

function requiredString(
	record: Readonly<Record<string, unknown>>,
	key: string,
): string {
	const value = record[key];
	if (typeof value !== "string")
		throw new AnaGatewayError("validation_failed", `${key} must be a string`);
	return value;
}

function optionalStringProperty<K extends string>(
	record: Readonly<Record<string, unknown>>,
	key: K,
): Partial<Record<K, string>> {
	const value = record[key];
	if (value === undefined) return {};
	if (typeof value !== "string")
		throw new AnaGatewayError("validation_failed", `${key} must be a string`);
	return { [key]: value } as Partial<Record<K, string>>;
}

function optionalBooleanProperty<K extends string>(
	record: Readonly<Record<string, unknown>>,
	key: K,
): Partial<Record<K, boolean>> {
	const value = record[key];
	if (value === undefined) return {};
	if (typeof value !== "boolean")
		throw new AnaGatewayError("validation_failed", `${key} must be a boolean`);
	return { [key]: value } as Partial<Record<K, boolean>>;
}

function optionalRouteProperty(
	record: Readonly<Record<string, unknown>>,
	key: string,
): { readonly route?: AnaCompanionRoute } {
	const value = record[key];
	if (value === undefined) return {};
	return {
		route: literal(record, key, [
			"auto",
			"solaris",
			"atoman",
			"aurelian",
		] as const),
	};
}

function stringArray(
	record: Readonly<Record<string, unknown>>,
	key: string,
): readonly string[] {
	const value = record[key];
	if (
		!Array.isArray(value) ||
		!value.every((item) => typeof item === "string")
	) {
		throw new AnaGatewayError(
			"validation_failed",
			`${key} must be a string array`,
		);
	}
	return value;
}

function literal<T extends string>(
	record: Readonly<Record<string, unknown>>,
	key: string,
	allowed: readonly T[],
): T {
	const value = record[key];
	if (typeof value !== "string" || !allowed.includes(value as T)) {
		throw new AnaGatewayError("validation_failed", `${key} is invalid`);
	}
	return value as T;
}

function optionalInteger(value: string | undefined): number | undefined {
	if (value === undefined) return undefined;
	const parsed = Number.parseInt(value, 10);
	return Number.isFinite(parsed) ? parsed : undefined;
}

function pathSegments(path: string): readonly string[] {
	return path.split("/").filter(Boolean).map(decodeURIComponent);
}

function matches(
	segments: readonly string[],
	pattern: readonly (string | undefined)[],
): boolean {
	return (
		segments.length === pattern.length &&
		pattern.every(
			(segment, index) => segment === undefined || segments[index] === segment,
		)
	);
}

function errorResponse(error: unknown): AnaGatewayHttpResponse {
	if (error instanceof AnaGatewayError) {
		return {
			status: statusForError(error.code),
			body: {
				error: {
					code: error.code,
					message: error.message,
					details: error.details,
				},
			},
		};
	}
	return {
		status: 500,
		body: {
			error: {
				code: "internal_error" satisfies AnaErrorCode,
				message: "Internal gateway error",
			},
		},
	};
}

function statusForError(code: AnaErrorCode): number {
	if (code === "unauthorized" || code === "device_revoked") return 401;
	if (code === "not_found") return 404;
	if (code === "rate_limited") return 429;
	if (code === "validation_failed" || code === "idempotency_conflict")
		return 400;
	if (
		code === "approval_required" ||
		code === "approval_already_decided" ||
		code === "execution_blocked"
	)
		return 409;
	return 500;
}
