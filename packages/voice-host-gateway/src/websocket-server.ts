import type { IncomingMessage } from "node:http";
import { createServer, type Server as HttpsServer } from "node:https";
import { isIP } from "node:net";
import type { Duplex } from "node:stream";
import {
	type ConversationAdapterCapability,
	evaluateVoiceHostProtocolSequence,
	type VoiceHostProtocolBody,
	type VoiceHostProtocolMessage,
	validateVoiceHostProtocolMessage,
} from "@twin-sparrow/conversation-kernel";
import WebSocket, { type RawData, WebSocketServer } from "ws";
import type { VoiceHostAuditLog } from "./audit.js";
import type {
	VoiceHostGatewayIdentityProvider,
	VoiceHostGatewayPublicIdentity,
} from "./gateway-identity.js";
import { resolveVoiceHostGatewayIdentity } from "./gateway-identity.js";
import type {
	VoiceHostFixedWindowRateLimiter,
	VoiceHostGatewayLimits,
} from "./limits.js";
import {
	TWIN_VOICE_HOST_TRANSPORT_FAMILY,
	TWIN_VOICE_HOST_TRANSPORT_VERSION,
	type VoiceHostTransportControlEnvelope,
	type VoiceHostTransportPublicErrorCode,
	validateVoiceHostTransportControlEnvelope,
} from "./transport-control.js";
import {
	type VoiceHostConnectionBinding,
	type VoiceHostEnrollmentRecord,
	type VoiceHostPairingPayload,
	type VoiceHostSessionResolver,
	type VoiceHostTrustClock,
	VoiceHostTrustCore,
	type VoiceHostTrustResult,
} from "./trust-core.js";

export const TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL =
	"twin-voice-host.transport.v1" as const;

export type VoiceHostGatewayBind = {
	readonly host: string;
	readonly port: number;
};

export type VoiceHostGatewayListeningAddress = {
	readonly host: string;
	readonly port: number;
};

export type VoiceHostGatewayChannel = {
	readonly hostId: string;
	readonly connectionId: string;
	readonly sessionId: string;
	readonly capabilities: readonly ConversationAdapterCapability[];
	send(message: VoiceHostProtocolMessage): void;
};

export type VoiceHostGatewayProtocolHandler = (
	channel: VoiceHostGatewayChannel,
	message: VoiceHostProtocolMessage,
) => void | Promise<void>;

export type VoiceHostWebSocketServerOptions = {
	readonly identityProvider: VoiceHostGatewayIdentityProvider;
	readonly bind: VoiceHostGatewayBind;
	readonly sessionResolver: VoiceHostSessionResolver;
	readonly onProtocolMessage: VoiceHostGatewayProtocolHandler;
	readonly gatewayCapabilities?: readonly ConversationAdapterCapability[];
	readonly clock?: VoiceHostTrustClock;
	readonly auditLog?: VoiceHostAuditLog;
	readonly rateLimiter?: VoiceHostFixedWindowRateLimiter;
	readonly limits?: VoiceHostGatewayLimits;
	readonly random?: (byteLength: number) => Uint8Array;
	readonly onServerError?: (error: Error) => void;
};

export type VoiceHostWebSocketServerSnapshot = {
	readonly identity: VoiceHostGatewayPublicIdentity;
	readonly listening: VoiceHostGatewayListeningAddress | undefined;
	readonly socketCount: number;
	readonly authenticatedSocketCount: number;
	readonly trust: ReturnType<VoiceHostTrustCore["snapshot"]>;
};

type AuthenticationWait = {
	readonly hostId: string;
	readonly challengeId: string;
};

type BoundChannelState = {
	readonly binding: VoiceHostConnectionBinding;
	readonly capabilities: readonly ConversationAdapterCapability[];
	lastInboundSenderSeq: number;
	lastOutboundSenderSeq: number;
	readonly inboundMessageIds: BoundedMessageIdSet;
	readonly outboundMessageIds: BoundedMessageIdSet;
	readonly rateBucket: VoiceHostProtocolRateBucket;
};

type ConnectionPhase =
	| { readonly kind: "pre-authentication" }
	| {
			readonly kind: "awaiting-authentication-response";
			readonly auth: AuthenticationWait;
	  }
	| {
			readonly kind: "awaiting-protocol-connect";
			readonly binding: VoiceHostConnectionBinding;
	  }
	| { readonly kind: "operational"; readonly channel: BoundChannelState }
	| { readonly kind: "closing" };

type QueuedFrame = {
	readonly payload: Buffer;
	readonly isBinary: boolean;
	readonly byteLength: number;
};

type QueuedText = {
	readonly text: string;
	readonly byteLength: number;
};

type DeferredClose = {
	readonly code: number;
	readonly reason: string;
};

type ManagedConnection = {
	readonly webSocket: WebSocket;
	readonly remoteAddress: string;
	phase: ConnectionPhase;
	binding: VoiceHostConnectionBinding | undefined;
	deadline: NodeJS.Timeout | undefined;
	readonly inboundQueue: QueuedFrame[];
	inboundQueueBytes: number;
	processingInbound: boolean;
	readonly outboundQueue: QueuedText[];
	outboundQueueBytes: number;
	outboundSending: boolean;
	deferredClose: DeferredClose | undefined;
	closeReasonCode: string | undefined;
	closed: boolean;
};

class SystemVoiceHostGatewayClock implements VoiceHostTrustClock {
	now(): Date {
		return new Date();
	}
}

class BoundedMessageIdSet {
	readonly #limit: number;
	readonly #set = new Set<string>();
	readonly #order: string[] = [];

	constructor(limit: number) {
		this.#limit = limit;
	}

	has(value: string): boolean {
		return this.#set.has(value);
	}

	add(value: string): void {
		if (this.#set.has(value)) return;
		this.#set.add(value);
		this.#order.push(value);
		while (this.#order.length > this.#limit) {
			const retired = this.#order.shift();
			if (retired !== undefined) this.#set.delete(retired);
		}
	}
}

class VoiceHostProtocolRateBucket {
	#tokens: number;
	#lastRefillMs: number;
	readonly #ratePerSecond: number;
	readonly #burst: number;

	constructor(input: {
		readonly nowMs: number;
		readonly ratePerSecond: number;
		readonly burst: number;
	}) {
		this.#tokens = input.burst;
		this.#lastRefillMs = input.nowMs;
		this.#ratePerSecond = input.ratePerSecond;
		this.#burst = input.burst;
	}

	take(nowMs: number): boolean {
		const elapsedMs = Math.max(0, nowMs - this.#lastRefillMs);
		this.#tokens = Math.min(
			this.#burst,
			this.#tokens + (elapsedMs / 1000) * this.#ratePerSecond,
		);
		this.#lastRefillMs = nowMs;
		if (this.#tokens < 1) return false;
		this.#tokens -= 1;
		return true;
	}
}

const closeCode = {
	normalServerShutdown: 1001,
	protocolError: 1002,
	policyViolation: 1008,
	messageTooLarge: 1009,
	internalError: 1011,
	backpressure: 1013,
	authenticationFailed: 4001,
	replaced: 4002,
	revoked: 4003,
} as const;

const isPrivateIPv4 = (host: string): boolean => {
	const octets = host.split(".").map(Number);
	if (octets.length !== 4 || octets.some((value) => !Number.isInteger(value))) {
		return false;
	}
	const [first = -1, second = -1] = octets;
	return (
		first === 10 ||
		first === 127 ||
		(first === 172 && second >= 16 && second <= 31) ||
		(first === 192 && second === 168) ||
		(first === 169 && second === 254)
	);
};

const isPrivateIPv6 = (host: string): boolean => {
	const normalized = host.toLowerCase();
	if (normalized === "::1") return true;
	const firstGroup = normalized.split(":", 1)[0];
	if (firstGroup === undefined || firstGroup.length === 0) return false;
	const first = Number.parseInt(firstGroup, 16);
	return (
		Number.isInteger(first) &&
		((first >= 0xfc00 && first <= 0xfdff) ||
			(first >= 0xfe80 && first <= 0xfebf))
	);
};

export const validateVoiceHostGatewayBind = (
	bind: VoiceHostGatewayBind,
): void => {
	const family = isIP(bind.host);
	if (
		(family !== 4 && family !== 6) ||
		(family === 4 && !isPrivateIPv4(bind.host)) ||
		(family === 6 && !isPrivateIPv6(bind.host))
	) {
		throw new TypeError(
			"Voice host gateway bind host must be an explicit private, loopback, or link-local IP address.",
		);
	}
	if (!Number.isInteger(bind.port) || bind.port < 1 || bind.port > 65_535) {
		throw new RangeError(
			"Voice host gateway bind port must be an explicit non-zero TCP port.",
		);
	}
};

const bufferFromRawData = (data: RawData): Buffer => {
	if (Array.isArray(data)) return Buffer.concat(data);
	if (data instanceof ArrayBuffer) return Buffer.from(new Uint8Array(data));
	return Buffer.from(data);
};

const requiredCapabilities = (
	body: VoiceHostProtocolBody,
): readonly ConversationAdapterCapability[] => {
	switch (body.kind) {
		case "command.host.connect":
		case "command.host.disconnect":
		case "event.host.connected":
		case "event.protocol.error":
			return [];
		case "command.voice.interrupt":
		case "command.voice.playback.stop":
		case "event.voice.interrupt.acknowledged":
			return ["interruptions"];
		case "command.session.replay":
		case "event.session.replay.chunk":
			return ["session-replay"];
		case "event.host.lifecycle.changed":
			return ["event-subscription"];
		case "command.voice.playback.start":
		case "event.voice.playback.started":
		case "event.voice.playback.completed":
		case "event.voice.playback.interrupted":
		case "event.voice.playback.failed":
			return ["audio-output"];
	}
};

const hasCapabilities = (
	actual: readonly ConversationAdapterCapability[],
	required: readonly ConversationAdapterCapability[],
): boolean => {
	const actualSet = new Set(actual);
	return required.every((capability) => actualSet.has(capability));
};

const hasValidMessageId = (messageId: string): boolean =>
	messageId.length >= 1 &&
	messageId.length <= 128 &&
	/^[A-Za-z0-9._:-]+$/.test(messageId);

const createControlEnvelope = <
	TType extends VoiceHostTransportControlEnvelope["type"],
>(input: {
	readonly type: TType;
	readonly requestId: string;
	readonly body: Extract<
		VoiceHostTransportControlEnvelope,
		{ readonly type: TType }
	>["body"];
}): Extract<VoiceHostTransportControlEnvelope, { readonly type: TType }> =>
	({
		family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
		version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
		type: input.type,
		requestId: input.requestId,
		body: input.body,
	}) as Extract<VoiceHostTransportControlEnvelope, { readonly type: TType }>;

const rejectUpgrade = (
	socket: Duplex,
	status: number,
	message: string,
): void => {
	if (socket.destroyed) return;
	const body = `${message}\n`;
	socket.end(
		`HTTP/1.1 ${status} ${message}\r\n` +
			"Connection: close\r\n" +
			"Content-Type: text/plain; charset=utf-8\r\n" +
			`Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`,
	);
};

const endpointPort = (endpoint: string): number => {
	const parsed = new URL(endpoint);
	return parsed.port === "" ? 443 : Number(parsed.port);
};

export class VoiceHostWebSocketServer {
	readonly #identity: VoiceHostGatewayPublicIdentity;
	readonly #bind: VoiceHostGatewayBind;
	readonly #clock: VoiceHostTrustClock;
	readonly #trustCore: VoiceHostTrustCore;
	readonly #onProtocolMessage: VoiceHostGatewayProtocolHandler;
	readonly #onServerError: ((error: Error) => void) | undefined;
	readonly #httpsServer: HttpsServer;
	readonly #webSocketServer: WebSocketServer;
	readonly #connections = new Set<ManagedConnection>();
	readonly #connectionsByHost = new Map<string, ManagedConnection>();
	#listening: VoiceHostGatewayListeningAddress | undefined;
	#startPromise: Promise<VoiceHostGatewayListeningAddress> | undefined;
	#stopPromise: Promise<void> | undefined;
	#stopping = false;

	private constructor(input: {
		readonly identity: Awaited<
			ReturnType<typeof resolveVoiceHostGatewayIdentity>
		>;
		readonly options: VoiceHostWebSocketServerOptions;
		readonly clock: VoiceHostTrustClock;
		readonly trustCore: VoiceHostTrustCore;
	}) {
		this.#identity = input.identity.publicIdentity;
		this.#bind = input.options.bind;
		this.#clock = input.clock;
		this.#trustCore = input.trustCore;
		this.#onProtocolMessage = input.options.onProtocolMessage;
		this.#onServerError = input.options.onServerError;
		this.#httpsServer = createServer({
			cert: input.identity.certificatePem,
			key: input.identity.privateKeyPem,
			minVersion: "TLSv1.3",
			requestCert: false,
		});
		this.#httpsServer.on("request", (_request, response) => {
			response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
			response.end("Not found.\n");
		});
		this.#httpsServer.on("error", (error) => {
			this.#handleRuntimeServerError(error);
		});
		this.#webSocketServer = new WebSocketServer({
			noServer: true,
			perMessageDeflate: false,
			maxPayload: this.#trustCore.limits.protocolFrameBytes,
			handleProtocols: (protocols) =>
				protocols.has(TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL)
					? TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL
					: false,
		});
		this.#httpsServer.on("upgrade", (request, socket, head) => {
			this.#handleUpgrade(request, socket, head);
		});
		this.#webSocketServer.on("connection", (webSocket, request) => {
			this.#acceptConnection(webSocket, request);
		});
		this.#webSocketServer.on("error", (error) => {
			this.#handleRuntimeServerError(error);
		});
	}

	static async create(
		options: VoiceHostWebSocketServerOptions,
	): Promise<VoiceHostWebSocketServer> {
		validateVoiceHostGatewayBind(options.bind);
		const clock = options.clock ?? new SystemVoiceHostGatewayClock();
		const identity = await resolveVoiceHostGatewayIdentity({
			provider: options.identityProvider,
			now: clock.now(),
		});
		if (endpointPort(identity.publicIdentity.endpoint) !== options.bind.port) {
			throw new RangeError(
				"Voice host gateway endpoint port must match the configured bind port.",
			);
		}
		const trustCore = new VoiceHostTrustCore({
			gatewayId: identity.publicIdentity.gatewayId,
			endpoint: identity.publicIdentity.endpoint,
			gatewayCertificateSha256: identity.publicIdentity.certificateSha256,
			sessionResolver: options.sessionResolver,
			...(options.gatewayCapabilities === undefined
				? {}
				: { gatewayCapabilities: options.gatewayCapabilities }),
			clock,
			...(options.auditLog === undefined ? {} : { auditLog: options.auditLog }),
			...(options.rateLimiter === undefined
				? {}
				: { rateLimiter: options.rateLimiter }),
			...(options.limits === undefined ? {} : { limits: options.limits }),
			...(options.random === undefined ? {} : { random: options.random }),
		});
		return new VoiceHostWebSocketServer({
			identity,
			options,
			clock,
			trustCore,
		});
	}

	start(): Promise<VoiceHostGatewayListeningAddress> {
		if (this.#listening !== undefined) {
			return Promise.resolve(this.#listening);
		}
		if (this.#startPromise !== undefined) return this.#startPromise;
		if (this.#stopping) {
			return Promise.reject(
				new Error("Voice host gateway server is stopping."),
			);
		}
		const started = this.#start();
		this.#startPromise = started;
		const clearStartPromise = (): void => {
			if (this.#startPromise === started) this.#startPromise = undefined;
		};
		void started.then(clearStartPromise, clearStartPromise);
		return started;
	}

	stop(): Promise<void> {
		if (this.#stopPromise !== undefined) return this.#stopPromise;
		const stopped = this.#stop();
		this.#stopPromise = stopped;
		return stopped;
	}

	async #start(): Promise<VoiceHostGatewayListeningAddress> {
		await new Promise<void>((resolve, reject) => {
			const onError = (error: Error): void => {
				this.#httpsServer.off("listening", onListening);
				reject(error);
			};
			const onListening = (): void => {
				this.#httpsServer.off("error", onError);
				resolve();
			};
			this.#httpsServer.once("error", onError);
			this.#httpsServer.once("listening", onListening);
			this.#httpsServer.listen(this.#bind.port, this.#bind.host);
		});
		const address = this.#httpsServer.address();
		if (address === null || typeof address === "string") {
			throw new Error(
				"Voice host gateway did not expose an IP listening address.",
			);
		}
		this.#listening = { host: this.#bind.host, port: address.port };
		return this.#listening;
	}

	async #stop(): Promise<void> {
		this.#stopping = true;
		const starting = this.#startPromise;
		if (starting !== undefined) {
			try {
				await starting;
			} catch {
				// A failed start has no listening HTTPS server to drain.
			}
		}
		for (const connection of this.#connections) {
			this.#close(
				connection,
				closeCode.normalServerShutdown,
				"server-shutdown",
			);
		}
		await new Promise<void>((resolve) => {
			this.#webSocketServer.close(() => resolve());
			for (const connection of this.#connections) {
				connection.webSocket.terminate();
			}
		});
		if (this.#httpsServer.listening) {
			await new Promise<void>((resolve, reject) => {
				this.#httpsServer.close((error) =>
					error === undefined ? resolve() : reject(error),
				);
			});
		}
		this.#listening = undefined;
	}

	openEnrollment(input: {
		readonly hostKind: "desktop" | "mobile";
		readonly allowedCapabilities?: readonly ConversationAdapterCapability[];
	}): VoiceHostPairingPayload {
		return this.#trustCore.openEnrollment(input);
	}

	cancelEnrollment(): boolean {
		return this.#trustCore.cancelEnrollment();
	}

	revokeHost(input: {
		readonly hostId: string;
		readonly reason: string;
	}): VoiceHostTrustResult<VoiceHostEnrollmentRecord> {
		const result = this.#trustCore.revokeHost(input);
		if (result.ok) {
			const connection = this.#connectionsByHost.get(input.hostId);
			if (connection !== undefined) {
				this.#close(connection, closeCode.revoked, "host-revoked");
			}
		}
		return result;
	}

	snapshot(): VoiceHostWebSocketServerSnapshot {
		return {
			identity: { ...this.#identity },
			listening:
				this.#listening === undefined ? undefined : { ...this.#listening },
			socketCount: this.#connections.size,
			authenticatedSocketCount: this.#connectionsByHost.size,
			trust: this.#trustCore.snapshot(),
		};
	}

	#handleRuntimeServerError(error: Error): void {
		this.#onServerError?.(error);
		if (this.#listening === undefined || this.#stopping) return;
		void this.stop().catch((stopError: unknown) => {
			this.#onServerError?.(
				stopError instanceof Error
					? stopError
					: new Error(
							"Voice host gateway failed to stop after a server error.",
						),
			);
		});
	}

	#handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
		if (this.#stopping) {
			rejectUpgrade(socket, 503, "Service Unavailable");
			return;
		}
		if (this.#connections.size >= this.#trustCore.limits.totalConnections) {
			this.#trustCore.recordTransportAudit({
				action: "rate.limit",
				outcome: "failure",
				reasonCode: "CONNECTION_LIMIT",
				gatewayId: this.#identity.gatewayId,
			});
			rejectUpgrade(socket, 503, "Connection Limit Reached");
			return;
		}
		if (request.headers.origin !== undefined) {
			rejectUpgrade(socket, 403, "Browser Origins Are Not Accepted");
			return;
		}
		const endpoint = new URL(this.#identity.endpoint);
		let requestUrl: URL;
		try {
			requestUrl = new URL(request.url ?? "/", "https://voice-host.local");
		} catch {
			rejectUpgrade(socket, 400, "Invalid Request Target");
			return;
		}
		if (requestUrl.pathname !== endpoint.pathname || requestUrl.search !== "") {
			rejectUpgrade(socket, 404, "Not Found");
			return;
		}
		const protocols = (request.headers["sec-websocket-protocol"] ?? "")
			.split(",")
			.map((value) => value.trim())
			.filter((value) => value.length > 0);
		if (!protocols.includes(TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL)) {
			rejectUpgrade(socket, 426, "Required WebSocket Subprotocol Missing");
			return;
		}
		this.#webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
			this.#webSocketServer.emit("connection", webSocket, request);
		});
	}

	#acceptConnection(webSocket: WebSocket, request: IncomingMessage): void {
		const connection: ManagedConnection = {
			webSocket,
			remoteAddress: request.socket.remoteAddress ?? "unknown",
			phase: { kind: "pre-authentication" },
			binding: undefined,
			deadline: undefined,
			inboundQueue: [],
			inboundQueueBytes: 0,
			processingInbound: false,
			outboundQueue: [],
			outboundQueueBytes: 0,
			outboundSending: false,
			deferredClose: undefined,
			closeReasonCode: undefined,
			closed: false,
		};
		this.#connections.add(connection);
		this.#trustCore.recordTransportAudit({
			action: "connection.opened",
			outcome: "success",
			gatewayId: this.#identity.gatewayId,
		});
		this.#armDeadline(
			connection,
			this.#trustCore.limits.authenticationDeadlineMs,
		);
		webSocket.on("message", (data, isBinary) => {
			this.#queueInbound(connection, data, isBinary);
		});
		webSocket.on("error", () => {
			this.#close(connection, closeCode.internalError, "socket-error");
		});
		webSocket.on("close", () => {
			this.#didClose(connection);
		});
	}

	#queueInbound(
		connection: ManagedConnection,
		data: RawData,
		isBinary: boolean,
	): void {
		if (connection.closed || connection.phase.kind === "closing") return;
		const payload = bufferFromRawData(data);
		const byteLength = payload.byteLength;
		const maximumFrameBytes =
			connection.phase.kind === "operational" ||
			connection.phase.kind === "awaiting-protocol-connect"
				? this.#trustCore.limits.protocolFrameBytes
				: this.#trustCore.limits.preAuthFrameBytes;
		if (isBinary) {
			this.#close(connection, closeCode.protocolError, "binary-frame-rejected");
			return;
		}
		if (byteLength > maximumFrameBytes) {
			if (
				connection.phase.kind === "pre-authentication" ||
				connection.phase.kind === "awaiting-authentication-response"
			) {
				this.#failControlAndClose(
					connection,
					"transport:error",
					"FRAME_TOO_LARGE",
					"Voice host frame exceeded the configured byte limit.",
					closeCode.messageTooLarge,
					"frame-too-large",
				);
			} else {
				this.#close(connection, closeCode.messageTooLarge, "frame-too-large");
			}
			return;
		}
		if (
			connection.inboundQueue.length + 1 >
				this.#trustCore.limits.inboundQueueMessages ||
			connection.inboundQueueBytes + byteLength >
				this.#trustCore.limits.inboundQueueBytes
		) {
			this.#auditBackpressure(connection, byteLength);
			this.#close(connection, closeCode.backpressure, "inbound-backpressure");
			return;
		}
		connection.inboundQueue.push({ payload, isBinary, byteLength });
		connection.inboundQueueBytes += byteLength;
		this.#drainInbound(connection);
	}

	#drainInbound(connection: ManagedConnection): void {
		if (connection.processingInbound || connection.closed) return;
		const frame = connection.inboundQueue.shift();
		if (frame === undefined) return;
		connection.processingInbound = true;
		void this.#processFrame(connection, frame)
			.catch(() => {
				this.#close(connection, closeCode.internalError, "handler-failed");
			})
			.finally(() => {
				connection.inboundQueueBytes -= frame.byteLength;
				connection.processingInbound = false;
				this.#drainInbound(connection);
			});
	}

	async #processFrame(
		connection: ManagedConnection,
		frame: QueuedFrame,
	): Promise<void> {
		if (frame.isBinary || connection.phase.kind === "closing") return;
		let parsed: unknown;
		try {
			parsed = JSON.parse(frame.payload.toString("utf8"));
		} catch {
			if (
				connection.phase.kind === "pre-authentication" ||
				connection.phase.kind === "awaiting-authentication-response"
			) {
				this.#failControlAndClose(
					connection,
					"transport:error",
					"AUTHENTICATION_REQUIRED",
					"Voice host frame was not valid JSON.",
					closeCode.protocolError,
					"malformed-json",
				);
			} else {
				this.#close(connection, closeCode.protocolError, "malformed-json");
			}
			return;
		}
		if (
			connection.phase.kind === "pre-authentication" ||
			connection.phase.kind === "awaiting-authentication-response"
		) {
			this.#processControlFrame(connection, parsed);
			return;
		}
		const accepted = this.#processProtocolFrame(connection, parsed);
		if (accepted !== undefined) {
			await this.#deliver(connection, accepted);
		}
	}

	#processControlFrame(connection: ManagedConnection, parsed: unknown): void {
		const validation = validateVoiceHostTransportControlEnvelope(parsed);
		if (validation.ok === false) {
			this.#failControlAndClose(
				connection,
				"transport:error",
				validation.issue.code === "UNSUPPORTED_TRANSPORT"
					? "UNSUPPORTED_TRANSPORT_VERSION"
					: "AUTHENTICATION_REQUIRED",
				"Voice host transport-control frame was rejected.",
				closeCode.protocolError,
				"control-frame-rejected",
			);
			return;
		}
		const envelope = validation.envelope;
		switch (envelope.type) {
			case "transport.enrollment.request": {
				if (connection.phase.kind !== "pre-authentication") {
					this.#rejectUnexpectedControl(connection, envelope.requestId);
					return;
				}
				const result = this.#trustCore.completeEnrollment(envelope.body);
				if (result.ok === false) {
					this.#failTrust(connection, envelope.requestId, result.error);
					return;
				}
				this.#sendControlAndClose(
					connection,
					createControlEnvelope({
						type: "transport.enrollment.accepted",
						requestId: envelope.requestId,
						body: result.value,
					}),
					closeCode.normalServerShutdown,
					"enrollment-complete",
				);
				return;
			}
			case "transport.authentication.begin": {
				if (connection.phase.kind !== "pre-authentication") {
					this.#rejectUnexpectedControl(connection, envelope.requestId);
					return;
				}
				const result = this.#trustCore.beginAuthentication(
					envelope.body,
					connection.remoteAddress,
				);
				if (result.ok === false) {
					this.#failTrust(connection, envelope.requestId, result.error);
					return;
				}
				connection.phase = {
					kind: "awaiting-authentication-response",
					auth: {
						hostId: envelope.body.hostId,
						challengeId: result.value.challengeId,
					},
				};
				this.#armDeadline(
					connection,
					this.#trustCore.limits.authenticationDeadlineMs,
				);
				this.#enqueueControl(
					connection,
					createControlEnvelope({
						type: "transport.authentication.challenge",
						requestId: envelope.requestId,
						body: result.value,
					}),
				);
				return;
			}
			case "transport.authentication.response": {
				if (
					connection.phase.kind !== "awaiting-authentication-response" ||
					envelope.body.hostId !== connection.phase.auth.hostId ||
					envelope.body.challengeId !== connection.phase.auth.challengeId
				) {
					this.#rejectUnexpectedControl(connection, envelope.requestId);
					return;
				}
				const result = this.#trustCore.completeAuthentication(envelope.body);
				if (result.ok === false) {
					this.#failTrust(connection, envelope.requestId, result.error);
					return;
				}
				const authenticatedBinding = this.#trustCore
					.snapshot()
					.activeBindings.find(
						(binding) => binding.connectionId === result.value.connectionId,
					);
				if (authenticatedBinding === undefined) {
					this.#close(
						connection,
						closeCode.internalError,
						"authenticated-binding-missing",
					);
					return;
				}
				const replaced = this.#connectionsByHost.get(result.value.hostId);
				connection.binding = authenticatedBinding;
				connection.phase = {
					kind: "awaiting-protocol-connect",
					binding: authenticatedBinding,
				};
				this.#connectionsByHost.set(result.value.hostId, connection);
				if (replaced !== undefined && replaced !== connection) {
					this.#close(replaced, closeCode.replaced, "connection-replaced");
				}
				this.#armDeadline(
					connection,
					this.#trustCore.limits.authenticationDeadlineMs,
				);
				this.#enqueueControl(
					connection,
					createControlEnvelope({
						type: "transport.authentication.accepted",
						requestId: envelope.requestId,
						body: result.value,
					}),
				);
				return;
			}
			case "transport.enrollment.accepted":
			case "transport.authentication.challenge":
			case "transport.authentication.accepted":
			case "transport.error":
				this.#rejectUnexpectedControl(connection, envelope.requestId);
		}
	}

	#processProtocolFrame(
		connection: ManagedConnection,
		parsed: unknown,
	): VoiceHostProtocolMessage | undefined {
		const validation = validateVoiceHostProtocolMessage(parsed);
		if (!validation.ok) {
			this.#close(
				connection,
				closeCode.protocolError,
				"protocol-frame-rejected",
			);
			return;
		}
		const message = validation.message;
		if (!hasValidMessageId(message.messageId)) {
			this.#close(connection, closeCode.policyViolation, "message-id-rejected");
			return;
		}
		if (connection.phase.kind === "awaiting-protocol-connect") {
			const binding = connection.phase.binding;
			if (
				message.body.kind !== "command.host.connect" ||
				message.senderSeq !== 1 ||
				!this.#bindingMatches(binding, message)
			) {
				this.#close(
					connection,
					closeCode.policyViolation,
					"connect-gate-rejected",
				);
				return;
			}
			const activeBinding = this.#trustCore.validateBinding({
				hostId: binding.hostId,
				connectionId: binding.connectionId,
				sessionId: binding.sessionId,
			});
			const host = this.#trustCore.getHost(binding.hostId);
			if (
				!activeBinding.ok ||
				host === undefined ||
				message.body.hostKind !== host.hostKind ||
				message.body.capabilities.length === 0 ||
				!hasCapabilities(binding.allowedCapabilities, message.body.capabilities)
			) {
				this.#close(
					connection,
					closeCode.policyViolation,
					"connect-capabilities-rejected",
				);
				return;
			}
			const state: BoundChannelState = {
				binding,
				capabilities: [...message.body.capabilities],
				lastInboundSenderSeq: 1,
				lastOutboundSenderSeq: 0,
				inboundMessageIds: new BoundedMessageIdSet(
					this.#trustCore.limits.idempotencyMessageIds,
				),
				outboundMessageIds: new BoundedMessageIdSet(
					this.#trustCore.limits.idempotencyMessageIds,
				),
				rateBucket: new VoiceHostProtocolRateBucket({
					nowMs: this.#clock.now().getTime(),
					ratePerSecond: this.#trustCore.limits.protocolMessagesPerSecond,
					burst: this.#trustCore.limits.protocolMessageBurst,
				}),
			};
			state.inboundMessageIds.add(message.messageId);
			connection.phase = { kind: "operational", channel: state };
			this.#clearDeadline(connection);
			return message;
		}
		if (connection.phase.kind !== "operational") {
			this.#close(
				connection,
				closeCode.policyViolation,
				"protocol-before-auth",
			);
			return;
		}
		const channel = connection.phase.channel;
		if (!channel.rateBucket.take(this.#clock.now().getTime())) {
			this.#trustCore.recordTransportAudit({
				action: "rate.limit",
				outcome: "failure",
				reasonCode: "PROTOCOL_MESSAGE_RATE",
				gatewayId: this.#identity.gatewayId,
				hostId: channel.binding.hostId,
				connectionId: channel.binding.connectionId,
				sessionId: channel.binding.sessionId,
			});
			this.#close(connection, closeCode.backpressure, "message-rate-exceeded");
			return;
		}
		const required = requiredCapabilities(message.body);
		const binding = this.#trustCore.validateBinding({
			hostId: message.hostId,
			connectionId: message.connectionId,
			sessionId: message.sessionId,
			...(required[0] === undefined ? {} : { requiredCapability: required[0] }),
		});
		if (
			!binding.ok ||
			!this.#bindingMatches(channel.binding, message) ||
			!hasCapabilities(channel.capabilities, required)
		) {
			this.#close(connection, closeCode.policyViolation, "binding-rejected");
			return;
		}
		const sequence = evaluateVoiceHostProtocolSequence({
			lastAcceptedSenderSeq: channel.lastInboundSenderSeq,
			incomingSenderSeq: message.senderSeq,
			messageIdSeen: channel.inboundMessageIds.has(message.messageId),
		});
		if (sequence.status === "duplicate") return;
		if (sequence.status !== "accept") {
			this.#close(connection, closeCode.policyViolation, "sequence-rejected");
			return;
		}
		channel.lastInboundSenderSeq = sequence.nextSenderSeq;
		channel.inboundMessageIds.add(message.messageId);
		return message;
	}

	async #deliver(
		connection: ManagedConnection,
		message: VoiceHostProtocolMessage,
	): Promise<void> {
		if (connection.phase.kind !== "operational") return;
		const channel = connection.phase.channel;
		const publicChannel: VoiceHostGatewayChannel = {
			hostId: channel.binding.hostId,
			connectionId: channel.binding.connectionId,
			sessionId: channel.binding.sessionId,
			capabilities: [...channel.capabilities],
			send: (outbound) => this.#sendProtocol(connection, outbound),
		};
		await this.#onProtocolMessage(publicChannel, message);
	}

	#sendProtocol(
		connection: ManagedConnection,
		message: VoiceHostProtocolMessage,
	): void {
		if (connection.phase.kind !== "operational") {
			throw new Error("Voice host channel is not operational.");
		}
		const validation = validateVoiceHostProtocolMessage(message);
		if (!validation.ok || validation.message.sender !== "kernel") {
			throw new TypeError("Outbound Voice Host Protocol message is invalid.");
		}
		const channel = connection.phase.channel;
		const required = requiredCapabilities(validation.message.body);
		if (
			!this.#bindingMatches(channel.binding, validation.message) ||
			!hasCapabilities(channel.capabilities, required) ||
			!hasValidMessageId(validation.message.messageId)
		) {
			throw new TypeError(
				"Outbound Voice Host Protocol message violates its channel binding.",
			);
		}
		const sequence = evaluateVoiceHostProtocolSequence({
			lastAcceptedSenderSeq: channel.lastOutboundSenderSeq,
			incomingSenderSeq: validation.message.senderSeq,
			messageIdSeen: channel.outboundMessageIds.has(
				validation.message.messageId,
			),
		});
		if (sequence.status === "duplicate") return;
		if (sequence.status !== "accept") {
			throw new RangeError(
				"Outbound Voice Host Protocol message sequence is not contiguous.",
			);
		}
		const text = JSON.stringify(validation.message);
		const byteLength = Buffer.byteLength(text, "utf8");
		if (byteLength > this.#trustCore.limits.protocolFrameBytes) {
			throw new RangeError("Outbound Voice Host Protocol frame is oversized.");
		}
		channel.lastOutboundSenderSeq = sequence.nextSenderSeq;
		channel.outboundMessageIds.add(validation.message.messageId);
		this.#enqueueText(connection, { text, byteLength });
	}

	#bindingMatches(
		binding: VoiceHostConnectionBinding,
		message: VoiceHostProtocolMessage,
	): boolean {
		return (
			message.hostId === binding.hostId &&
			message.connectionId === binding.connectionId &&
			message.sessionId === binding.sessionId
		);
	}

	#rejectUnexpectedControl(
		connection: ManagedConnection,
		requestId: string,
	): void {
		if (connection.phase.kind === "awaiting-authentication-response") {
			this.#abandonSocketChallenge(connection, "CONTROL_STATE_MISMATCH");
		}
		this.#failControlAndClose(
			connection,
			requestId,
			"AUTHENTICATION_REJECTED",
			"Voice host transport-control state was rejected.",
			closeCode.authenticationFailed,
			"control-state-rejected",
		);
	}

	#failTrust(
		connection: ManagedConnection,
		requestId: string,
		error: {
			readonly code: VoiceHostTransportPublicErrorCode;
			readonly message: string;
			readonly retryable: boolean;
		},
	): void {
		this.#failControlAndClose(
			connection,
			requestId,
			error.code,
			error.message,
			closeCode.authenticationFailed,
			"trust-rejected",
			error.retryable,
		);
	}

	#failControlAndClose(
		connection: ManagedConnection,
		requestId: string,
		code: VoiceHostTransportPublicErrorCode,
		message: string,
		webSocketCode: number,
		reason: string,
		retryable = false,
	): void {
		this.#sendControlAndClose(
			connection,
			createControlEnvelope({
				type: "transport.error",
				requestId,
				body: { code, message, retryable },
			}),
			webSocketCode,
			reason,
		);
	}

	#enqueueControl(
		connection: ManagedConnection,
		envelope: VoiceHostTransportControlEnvelope,
	): void {
		const text = JSON.stringify(envelope);
		this.#enqueueText(connection, {
			text,
			byteLength: Buffer.byteLength(text, "utf8"),
		});
	}

	#sendControlAndClose(
		connection: ManagedConnection,
		envelope: VoiceHostTransportControlEnvelope,
		code: number,
		reason: string,
	): void {
		this.#enqueueControl(connection, envelope);
		connection.deferredClose = { code, reason };
		this.#drainOutbound(connection);
	}

	#enqueueText(connection: ManagedConnection, text: QueuedText): void {
		if (connection.closed || connection.phase.kind === "closing") {
			throw new Error(
				"Cannot enqueue data for a closed voice host connection.",
			);
		}
		if (
			connection.outboundQueue.length +
				(connection.outboundSending ? 1 : 0) +
				1 >
				this.#trustCore.limits.outboundQueueMessages ||
			connection.outboundQueueBytes + text.byteLength >
				this.#trustCore.limits.outboundQueueBytes
		) {
			this.#auditBackpressure(connection, text.byteLength);
			this.#close(connection, closeCode.backpressure, "outbound-backpressure");
			return;
		}
		connection.outboundQueue.push(text);
		connection.outboundQueueBytes += text.byteLength;
		this.#drainOutbound(connection);
	}

	#drainOutbound(connection: ManagedConnection): void {
		if (
			connection.outboundSending ||
			connection.closed ||
			connection.webSocket.readyState !== WebSocket.OPEN
		) {
			return;
		}
		const queued = connection.outboundQueue.shift();
		if (queued === undefined) {
			const deferred = connection.deferredClose;
			if (deferred !== undefined) {
				connection.deferredClose = undefined;
				this.#close(connection, deferred.code, deferred.reason);
			}
			return;
		}
		connection.outboundSending = true;
		connection.webSocket.send(
			queued.text,
			{ binary: false, compress: false },
			(error) => {
				connection.outboundSending = false;
				connection.outboundQueueBytes -= queued.byteLength;
				if (error instanceof Error) {
					this.#close(connection, closeCode.internalError, "send-failed");
					return;
				}
				this.#drainOutbound(connection);
			},
		);
	}

	#auditBackpressure(
		connection: ManagedConnection,
		frameByteCount: number,
	): void {
		const binding = connection.binding;
		this.#trustCore.recordTransportAudit({
			action: "backpressure",
			outcome: "failure",
			reasonCode: "QUEUE_LIMIT",
			gatewayId: this.#identity.gatewayId,
			...(binding === undefined
				? {}
				: {
						hostId: binding.hostId,
						connectionId: binding.connectionId,
						sessionId: binding.sessionId,
					}),
			frameByteCount,
			queueDepth:
				connection.inboundQueue.length + connection.outboundQueue.length,
		});
	}

	#armDeadline(connection: ManagedConnection, delayMs: number): void {
		this.#clearDeadline(connection);
		connection.deadline = setTimeout(() => {
			if (connection.phase.kind === "awaiting-authentication-response") {
				this.#abandonSocketChallenge(connection, "AUTHENTICATION_TIMEOUT");
			} else if (connection.phase.kind === "awaiting-protocol-connect") {
				this.#trustCore.releaseConnection(
					connection.phase.binding.connectionId,
				);
			}
			this.#close(
				connection,
				closeCode.authenticationFailed,
				"authentication-timeout",
			);
		}, delayMs);
		connection.deadline.unref();
	}

	#clearDeadline(connection: ManagedConnection): void {
		if (connection.deadline !== undefined) {
			clearTimeout(connection.deadline);
			connection.deadline = undefined;
		}
	}

	#abandonSocketChallenge(
		connection: ManagedConnection,
		reasonCode: string,
	): void {
		if (connection.phase.kind !== "awaiting-authentication-response") return;
		this.#trustCore.abandonAuthentication({
			hostId: connection.phase.auth.hostId,
			challengeId: connection.phase.auth.challengeId,
			reasonCode,
		});
	}

	#close(connection: ManagedConnection, code: number, reason: string): void {
		if (connection.closed || connection.phase.kind === "closing") return;
		if (connection.phase.kind === "awaiting-authentication-response") {
			this.#abandonSocketChallenge(connection, "CONNECTION_CLOSED");
		}
		connection.closeReasonCode = reason;
		connection.phase = { kind: "closing" };
		this.#clearDeadline(connection);
		if (
			connection.webSocket.readyState === WebSocket.OPEN ||
			connection.webSocket.readyState === WebSocket.CONNECTING
		) {
			connection.webSocket.close(code, reason);
		} else {
			connection.webSocket.terminate();
		}
	}

	#didClose(connection: ManagedConnection): void {
		if (connection.closed) return;
		if (connection.phase.kind === "awaiting-authentication-response") {
			this.#abandonSocketChallenge(connection, "CONNECTION_CLOSED");
		}
		connection.closed = true;
		this.#clearDeadline(connection);
		this.#connections.delete(connection);
		const binding = connection.binding;
		if (binding !== undefined) {
			this.#trustCore.releaseConnection(binding.connectionId);
			if (this.#connectionsByHost.get(binding.hostId) === connection) {
				this.#connectionsByHost.delete(binding.hostId);
			}
		}
		connection.phase = { kind: "closing" };
		this.#trustCore.recordTransportAudit({
			action: "connection.closed",
			outcome: "success",
			reasonCode: connection.closeReasonCode ?? "SOCKET_CLOSED",
			gatewayId: this.#identity.gatewayId,
			...(binding === undefined
				? {}
				: {
						hostId: binding.hostId,
						connectionId: binding.connectionId,
						sessionId: binding.sessionId,
					}),
		});
	}
}
