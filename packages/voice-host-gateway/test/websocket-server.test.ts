import { createHash, createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer as createNetServer } from "node:net";
import { TLSSocket } from "node:tls";
import {
	type ConversationAdapterCapability,
	toSessionId,
	type VoiceHostProtocolBody,
	type VoiceHostProtocolMessage,
} from "@twin-sparrow/conversation-kernel";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import {
	createVoiceHostAuthenticationTranscript,
	createVoiceHostEnrollmentProof,
	createVoiceHostEnrollmentTranscript,
	DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
	decodeVoiceHostBase64Url,
	InMemoryVoiceHostAuditLog,
	TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL,
	type VoiceHostAuthenticationAcceptedBody,
	type VoiceHostAuthenticationChallengeBody,
	type VoiceHostEnrollmentRequestBody,
	type VoiceHostGatewayIdentityMaterial,
	type VoiceHostGatewayIdentityProvider,
	type VoiceHostGatewayLimits,
	type VoiceHostGatewayProtocolHandler,
	type VoiceHostPairingPayload,
	type VoiceHostTrustClock,
	VoiceHostWebSocketServer,
	validateVoiceHostTransportControlEnvelope,
} from "../src/index.js";
import fixture from "./fixtures/cross-runtime.json" with { type: "json" };

const certificatePem = readFileSync(
	new URL("./fixtures/gateway-test-cert.pem", import.meta.url),
	"utf8",
);
const privateKeyPem = readFileSync(
	new URL("./fixtures/gateway-test-key.pem", import.meta.url),
	"utf8",
);

class StaticIdentityProvider implements VoiceHostGatewayIdentityProvider {
	readonly #port: number;

	constructor(port: number) {
		this.#port = port;
	}

	load(): VoiceHostGatewayIdentityMaterial {
		return {
			gatewayId: "gateway:test",
			endpoint: `wss://localhost:${this.#port}/voice-host`,
			certificatePem,
			privateKeyPem,
		};
	}
}

class FixedClock implements VoiceHostTrustClock {
	now(): Date {
		return new Date("2026-09-02T00:00:00.000Z");
	}
}

type RunningServer = {
	readonly server: VoiceHostWebSocketServer;
	readonly url: string;
	readonly auditLog: InMemoryVoiceHostAuditLog;
};

const runningServers = new Set<VoiceHostWebSocketServer>();

afterEach(async () => {
	await Promise.all([...runningServers].map((server) => server.stop()));
	runningServers.clear();
});

const reservePort = async (): Promise<number> =>
	new Promise((resolve, reject) => {
		const reservation = createNetServer();
		reservation.once("error", reject);
		reservation.listen(0, "127.0.0.1", () => {
			const address = reservation.address();
			if (address === null || typeof address === "string") {
				reservation.close();
				reject(
					new Error("Test port reservation did not return an IP address."),
				);
				return;
			}
			reservation.close((error) => {
				if (error !== undefined) reject(error);
				else resolve(address.port);
			});
		});
	});

const startServer = async (
	input: {
		readonly onProtocolMessage?: VoiceHostGatewayProtocolHandler;
		readonly limits?: VoiceHostGatewayLimits;
	} = {},
): Promise<RunningServer> => {
	const port = await reservePort();
	const auditLog = new InMemoryVoiceHostAuditLog();
	const server = await VoiceHostWebSocketServer.create({
		identityProvider: new StaticIdentityProvider(port),
		bind: { host: "127.0.0.1", port },
		sessionResolver: () => "session:voice-1",
		onProtocolMessage: input.onProtocolMessage ?? (() => undefined),
		clock: new FixedClock(),
		auditLog,
		...(input.limits === undefined ? {} : { limits: input.limits }),
	});
	runningServers.add(server);
	const listening = await server.start();
	return {
		server,
		url: `wss://127.0.0.1:${listening.port}/voice-host`,
		auditLog,
	};
};

const openSocket = async (
	url: string,
	protocols: readonly string[] = [TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL],
): Promise<WebSocket> =>
	new Promise((resolve, reject) => {
		const socket = new WebSocket(url, [...protocols], {
			ca: certificatePem,
			rejectUnauthorized: true,
			perMessageDeflate: false,
		});
		const onError = (error: Error): void => reject(error);
		socket.once("error", onError);
		socket.once("open", () => {
			socket.off("error", onError);
			resolve(socket);
		});
	});

const nextJson = (socket: WebSocket): Promise<unknown> =>
	new Promise((resolve, reject) => {
		const onClose = (): void =>
			reject(new Error("Socket closed before a message arrived."));
		socket.once("close", onClose);
		socket.once("message", (data, isBinary) => {
			socket.off("close", onClose);
			if (isBinary) {
				reject(new Error("Expected a text WebSocket message."));
				return;
			}
			try {
				resolve(JSON.parse(data.toString()));
			} catch (error) {
				reject(error);
			}
		});
	});

const waitForClose = (
	socket: WebSocket,
): Promise<{ readonly code: number; readonly reason: string }> =>
	new Promise((resolve) => {
		if (socket.readyState === WebSocket.CLOSED) {
			resolve({ code: 1006, reason: "already-closed" });
			return;
		}
		socket.once("close", (code, reason) => {
			resolve({ code, reason: reason.toString() });
		});
	});

const sendJson = (socket: WebSocket, value: unknown): void => {
	socket.send(JSON.stringify(value));
};

const controlEnvelope = (
	type: string,
	requestId: string,
	body: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> => ({
	family: "twin-voice-host-transport",
	version: 1,
	type,
	requestId,
	body,
});

const createEnrollmentRequest = (
	pairing: VoiceHostPairingPayload,
): VoiceHostEnrollmentRequestBody => {
	const enrollmentSecret = decodeVoiceHostBase64Url(pairing.enrollmentSecret, {
		minimumBytes: 32,
		maximumBytes: 32,
	});
	if (enrollmentSecret === undefined) {
		throw new Error("Test enrollment secret is invalid.");
	}
	const base = {
		enrollmentId: pairing.enrollmentId,
		gatewayId: pairing.gatewayId,
		gatewayCertificateSha256: pairing.gatewayCertificateSha256,
		clientNonce: fixture.clientNonce,
		hostLabel: "Chief iPhone",
		hostKind: "mobile" as const,
		requestedCapabilities: [
			"text-output",
			"audio-output",
			"interruptions",
			"event-subscription",
			"session-replay",
		] as const satisfies readonly ConversationAdapterCapability[],
		hostPublicKeySpki: fixture.publicKeySpki,
		expiresAt: pairing.expiresAt,
	};
	return {
		...base,
		proofHmacSha256: createVoiceHostEnrollmentProof({
			enrollmentSecret,
			transcript: createVoiceHostEnrollmentTranscript(base),
		}),
	};
};

const enroll = async (running: RunningServer): Promise<string> => {
	const pairing = running.server.openEnrollment({ hostKind: "mobile" });
	const socket = await openSocket(running.url);
	const responsePromise = nextJson(socket);
	const closePromise = waitForClose(socket);
	const request = createEnrollmentRequest(pairing);
	sendJson(
		socket,
		controlEnvelope(
			"transport.enrollment.request",
			"enrollment-request-1",
			request,
		),
	);
	const response = validateVoiceHostTransportControlEnvelope(
		await responsePromise,
	);
	if (
		!response.ok ||
		response.envelope.type !== "transport.enrollment.accepted"
	) {
		throw new Error("Test enrollment was not accepted.");
	}
	await closePromise;
	return response.envelope.body.hostId;
};

const authenticate = async (
	running: RunningServer,
	hostId: string,
): Promise<{
	readonly socket: WebSocket;
	readonly accepted: VoiceHostAuthenticationAcceptedBody;
}> => {
	const socket = await openSocket(running.url);
	const challengePromise = nextJson(socket);
	sendJson(
		socket,
		controlEnvelope("transport.authentication.begin", "auth-begin-1", {
			hostId,
			clientNonce: fixture.clientNonce,
		}),
	);
	const challengeEnvelope = validateVoiceHostTransportControlEnvelope(
		await challengePromise,
	);
	if (
		!challengeEnvelope.ok ||
		challengeEnvelope.envelope.type !== "transport.authentication.challenge"
	) {
		throw new Error("Test authentication challenge was not received.");
	}
	const challenge: VoiceHostAuthenticationChallengeBody =
		challengeEnvelope.envelope.body;
	const transcript = createVoiceHostAuthenticationTranscript({
		gatewayId: challenge.gatewayId,
		gatewayCertificateSha256: challenge.gatewayCertificateSha256,
		hostId,
		challengeId: challenge.challengeId,
		clientNonce: fixture.clientNonce,
		serverNonce: challenge.serverNonce,
		issuedAt: challenge.issuedAt,
		expiresAt: challenge.expiresAt,
	});
	const privateKey = createPrivateKey({
		key: Buffer.from(fixture.privateKeyPkcs8, "base64url"),
		format: "der",
		type: "pkcs8",
	});
	const acceptedPromise = nextJson(socket);
	sendJson(
		socket,
		controlEnvelope("transport.authentication.response", "auth-response-1", {
			hostId,
			challengeId: challenge.challengeId,
			clientNonce: fixture.clientNonce,
			signatureDer: sign("sha256", transcript, {
				key: privateKey,
				dsaEncoding: "der",
			}).toString("base64url"),
		}),
	);
	const acceptedEnvelope = validateVoiceHostTransportControlEnvelope(
		await acceptedPromise,
	);
	if (
		!acceptedEnvelope.ok ||
		acceptedEnvelope.envelope.type !== "transport.authentication.accepted"
	) {
		throw new Error("Test authentication was not accepted.");
	}
	return { socket, accepted: acceptedEnvelope.envelope.body };
};

const hostMessage = (input: {
	readonly accepted: VoiceHostAuthenticationAcceptedBody;
	readonly messageId: string;
	readonly senderSeq: number;
	readonly body: VoiceHostProtocolBody;
}): VoiceHostProtocolMessage => ({
	protocol: "twin-voice-host",
	version: 1,
	messageId: input.messageId,
	sender: "host",
	hostId: input.accepted.hostId,
	connectionId: input.accepted.connectionId,
	sessionId: toSessionId(input.accepted.sessionId),
	senderSeq: input.senderSeq,
	sentAt: "2026-09-02T00:00:00.000Z",
	body: input.body,
});

const connectMessage = (
	accepted: VoiceHostAuthenticationAcceptedBody,
	capabilities: readonly ConversationAdapterCapability[] = accepted.allowedCapabilities,
): VoiceHostProtocolMessage =>
	hostMessage({
		accepted,
		messageId: "host-connect-1",
		senderSeq: 1,
		body: {
			kind: "command.host.connect",
			hostKind: "mobile",
			capabilities,
		},
	});

describe("VoiceHostWebSocketServer", () => {
	it("requires the injected advertised endpoint port to equal the explicit bind", async () => {
		const port = await reservePort();
		await expect(
			VoiceHostWebSocketServer.create({
				identityProvider: new StaticIdentityProvider(port + 1),
				bind: { host: "127.0.0.1", port },
				sessionResolver: () => "session:voice-1",
				onProtocolMessage: () => undefined,
				clock: new FixedClock(),
			}),
		).rejects.toThrow("endpoint port");
	});

	it("shares concurrent start and stop operations without duplicating lifecycle effects", async () => {
		const port = await reservePort();
		const server = await VoiceHostWebSocketServer.create({
			identityProvider: new StaticIdentityProvider(port),
			bind: { host: "127.0.0.1", port },
			sessionResolver: () => "session:voice-1",
			onProtocolMessage: () => undefined,
			clock: new FixedClock(),
		});
		runningServers.add(server);
		const [first, second] = await Promise.all([server.start(), server.start()]);
		expect(first).toEqual(second);
		expect(first).toEqual({ host: "127.0.0.1", port });
		await Promise.all([server.stop(), server.stop()]);
		expect(server.snapshot().listening).toBeUndefined();
	});

	it("enrolls, authenticates, gates Protocol v1, suppresses duplicates, and sends bounded kernel output", async () => {
		const delivered: VoiceHostProtocolMessage[] = [];
		const running = await startServer({
			onProtocolMessage: (channel, message) => {
				delivered.push(message);
				if (message.body.kind === "command.host.connect") {
					channel.send({
						protocol: "twin-voice-host",
						version: 1,
						messageId: "kernel-protocol-1",
						sender: "kernel",
						hostId: channel.hostId,
						connectionId: channel.connectionId,
						sessionId: toSessionId(channel.sessionId),
						senderSeq: 1,
						sentAt: "2026-09-02T00:00:00.000Z",
						body: {
							kind: "event.protocol.error",
							code: "INTERNAL_ERROR",
							message: "deterministic-kernel-ack",
							retryable: false,
						},
					});
				}
			},
		});
		const hostId = await enroll(running);
		const { socket, accepted } = await authenticate(running, hostId);
		const outboundPromise = nextJson(socket);
		const connect = connectMessage(accepted);
		sendJson(socket, connect);
		const outbound = await outboundPromise;
		expect(outbound).toMatchObject({
			sender: "kernel",
			hostId,
			connectionId: accepted.connectionId,
			sessionId: accepted.sessionId,
			body: { message: "deterministic-kernel-ack" },
		});
		expect(delivered).toHaveLength(1);

		sendJson(socket, connect);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(delivered).toHaveLength(1);

		const lifecycle = hostMessage({
			accepted,
			messageId: "host-lifecycle-2",
			senderSeq: 2,
			body: {
				kind: "event.host.lifecycle.changed",
				lifecycleState: "foreground",
				audioRouteState: "ready",
			},
		});
		sendJson(socket, lifecycle);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(delivered).toHaveLength(2);
		sendJson(socket, lifecycle);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(delivered).toHaveLength(2);

		const closePromise = waitForClose(socket);
		sendJson(
			socket,
			hostMessage({
				accepted,
				messageId: "host-gap-4",
				senderSeq: 4,
				body: { kind: "command.host.disconnect", reason: "requested" },
			}),
		);
		expect(await closePromise).toMatchObject({ code: 1008 });
		expect(delivered).toHaveLength(2);
	});

	it("rejects wrong binding before kernel delivery", async () => {
		const delivered: VoiceHostProtocolMessage[] = [];
		const running = await startServer({
			onProtocolMessage: (_channel, message) => {
				delivered.push(message);
			},
		});
		const hostId = await enroll(running);
		const { socket, accepted } = await authenticate(running, hostId);
		sendJson(socket, connectMessage(accepted));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(delivered).toHaveLength(1);
		const closePromise = waitForClose(socket);
		sendJson(socket, {
			...hostMessage({
				accepted,
				messageId: "host-wrong-session-2",
				senderSeq: 2,
				body: { kind: "command.host.disconnect", reason: "requested" },
			}),
			sessionId: "session:other",
		});
		expect(await closePromise).toMatchObject({ code: 1008 });
		expect(delivered).toHaveLength(1);
	});

	it("enforces negotiated capabilities before kernel delivery", async () => {
		const delivered: VoiceHostProtocolMessage[] = [];
		const running = await startServer({
			onProtocolMessage: (_channel, message) => {
				delivered.push(message);
			},
		});
		const hostId = await enroll(running);
		const { socket, accepted } = await authenticate(running, hostId);
		sendJson(socket, connectMessage(accepted, ["audio-output"]));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(delivered).toHaveLength(1);
		const closePromise = waitForClose(socket);
		sendJson(
			socket,
			hostMessage({
				accepted,
				messageId: "host-unnegotiated-lifecycle-2",
				senderSeq: 2,
				body: {
					kind: "event.host.lifecycle.changed",
					lifecycleState: "foreground",
					audioRouteState: "ready",
				},
			}),
		);
		expect(await closePromise).toMatchObject({ code: 1008 });
		expect(delivered).toHaveLength(1);
	});

	it("never emits transport-control errors after the Protocol v1 gate opens", async () => {
		const running = await startServer();
		const hostId = await enroll(running);
		const { socket, accepted } = await authenticate(running, hostId);
		sendJson(socket, connectMessage(accepted));
		await new Promise((resolve) => setTimeout(resolve, 20));
		const received: unknown[] = [];
		socket.on("message", (data) => {
			received.push(JSON.parse(data.toString()));
		});
		const closePromise = waitForClose(socket);
		socket.send("{");
		expect(await closePromise).toMatchObject({ code: 1002 });
		expect(received).toEqual([]);
	});

	it("rejects missing subprotocol, browser origin, binary frames, and oversized pre-auth frames", async () => {
		const running = await startServer();
		await expect(openSocket(running.url, [])).rejects.toThrow("426");
		await expect(
			new Promise<void>((resolve, reject) => {
				const socket = new WebSocket(
					running.url,
					TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL,
					{
						ca: certificatePem,
						origin: "https://browser.example",
					},
				);
				socket.once("open", () => resolve());
				socket.once("error", reject);
			}),
		).rejects.toThrow("403");

		const binary = await openSocket(running.url);
		const binaryClose = waitForClose(binary);
		binary.send(Buffer.from([1, 2, 3]), { binary: true });
		expect(await binaryClose).toMatchObject({ code: 1002 });

		const oversized = await openSocket(running.url);
		const errorPromise = nextJson(oversized);
		const oversizedClose = waitForClose(oversized);
		oversized.send(`{"padding":"${"x".repeat(17 * 1024)}"}`);
		const errorEnvelope = validateVoiceHostTransportControlEnvelope(
			await errorPromise,
		);
		expect(errorEnvelope).toMatchObject({
			ok: true,
			envelope: {
				type: "transport.error",
				body: { code: "FRAME_TOO_LARGE" },
			},
		});
		expect(await oversizedClose).toMatchObject({ code: 1009 });
	});

	it("enforces authentication rate limits at the socket boundary", async () => {
		const running = await startServer({
			limits: {
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				authenticationAttemptsPerMinute: 1,
			},
		});
		const hostId = await enroll(running);
		const first = await openSocket(running.url);
		const firstChallenge = nextJson(first);
		sendJson(
			first,
			controlEnvelope("transport.authentication.begin", "auth-rate-1", {
				hostId,
				clientNonce: fixture.clientNonce,
			}),
		);
		await firstChallenge;
		const firstClose = waitForClose(first);
		first.close(1000, "test-disconnect");
		await firstClose;

		const second = await openSocket(running.url);
		const rateError = nextJson(second);
		const secondClose = waitForClose(second);
		sendJson(
			second,
			controlEnvelope("transport.authentication.begin", "auth-rate-2", {
				hostId,
				clientNonce: fixture.clientNonce,
			}),
		);
		expect(
			validateVoiceHostTransportControlEnvelope(await rateError),
		).toMatchObject({
			ok: true,
			envelope: {
				type: "transport.error",
				body: { code: "RATE_LIMITED", retryable: true },
			},
		});
		expect(await secondClose).toMatchObject({ code: 4001 });
		expect(running.auditLog.list()).toContainEqual(
			expect.objectContaining({
				action: "rate.limit",
				reasonCode: "AUTHENTICATION_RATE_LIMIT",
			}),
		);
	});

	it("rejects a challenge response replayed onto a different socket", async () => {
		const running = await startServer();
		const hostId = await enroll(running);
		const first = await openSocket(running.url);
		const firstChallengePromise = nextJson(first);
		sendJson(
			first,
			controlEnvelope("transport.authentication.begin", "auth-replay-1", {
				hostId,
				clientNonce: fixture.clientNonce,
			}),
		);
		const firstChallengeEnvelope = validateVoiceHostTransportControlEnvelope(
			await firstChallengePromise,
		);
		if (
			!firstChallengeEnvelope.ok ||
			firstChallengeEnvelope.envelope.type !==
				"transport.authentication.challenge"
		) {
			throw new Error("First replay-test challenge was not received.");
		}
		const firstClose = waitForClose(first);
		first.close(1000, "test-disconnect");
		await firstClose;

		const second = await openSocket(running.url);
		const secondChallengePromise = nextJson(second);
		sendJson(
			second,
			controlEnvelope("transport.authentication.begin", "auth-replay-2", {
				hostId,
				clientNonce: fixture.clientNonce,
			}),
		);
		await secondChallengePromise;
		const replayError = nextJson(second);
		const secondClose = waitForClose(second);
		sendJson(
			second,
			controlEnvelope("transport.authentication.response", "auth-replay", {
				hostId,
				challengeId: firstChallengeEnvelope.envelope.body.challengeId,
				clientNonce: fixture.clientNonce,
				signatureDer: fixture.signatureDer,
			}),
		);
		expect(
			validateVoiceHostTransportControlEnvelope(await replayError),
		).toMatchObject({
			ok: true,
			envelope: {
				type: "transport.error",
				body: { code: "AUTHENTICATION_REJECTED" },
			},
		});
		expect(await secondClose).toMatchObject({ code: 4001 });
		expect(running.server.snapshot().trust.pendingChallengeCount).toBe(0);
	});

	it("rejects sockets beyond the configured total connection bound", async () => {
		const running = await startServer({
			limits: {
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				totalConnections: 1,
			},
		});
		const first = await openSocket(running.url);
		await expect(openSocket(running.url)).rejects.toThrow("503");
		const closePromise = waitForClose(first);
		first.close(1000, "test-disconnect");
		await closePromise;
		expect(running.auditLog.list()).toContainEqual(
			expect.objectContaining({
				action: "rate.limit",
				reasonCode: "CONNECTION_LIMIT",
			}),
		);
	});

	it("consumes a socket-bound challenge on authentication timeout", async () => {
		const running = await startServer({
			limits: {
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				authenticationDeadlineMs: 80,
			},
		});
		const hostId = await enroll(running);
		const socket = await openSocket(running.url);
		const challengePromise = nextJson(socket);
		sendJson(
			socket,
			controlEnvelope("transport.authentication.begin", "auth-timeout", {
				hostId,
				clientNonce: fixture.clientNonce,
			}),
		);
		await challengePromise;
		const close = await waitForClose(socket);
		expect(close).toMatchObject({ code: 4001 });
		expect(running.server.snapshot().trust.pendingChallengeCount).toBe(0);

		const disconnected = await openSocket(running.url);
		const disconnectedChallenge = nextJson(disconnected);
		sendJson(
			disconnected,
			controlEnvelope("transport.authentication.begin", "auth-disconnect", {
				hostId,
				clientNonce: fixture.clientNonce,
			}),
		);
		await disconnectedChallenge;
		const disconnectedClose = waitForClose(disconnected);
		disconnected.close(1000, "test-disconnect");
		await disconnectedClose;
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(running.server.snapshot().trust.pendingChallengeCount).toBe(0);
	});

	it("replaces only after fresh authentication and closes immediately on revocation", async () => {
		const running = await startServer();
		const hostId = await enroll(running);
		const first = await authenticate(running, hostId);
		sendJson(first.socket, connectMessage(first.accepted));
		await new Promise((resolve) => setTimeout(resolve, 20));

		const firstClose = waitForClose(first.socket);
		const second = await authenticate(running, hostId);
		expect(await firstClose).toMatchObject({ code: 4002 });
		sendJson(second.socket, connectMessage(second.accepted));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(running.server.snapshot().authenticatedSocketCount).toBe(1);
		expect(running.server.snapshot().trust.activeBindings).toHaveLength(1);

		const secondClose = waitForClose(second.socket);
		expect(
			running.server.revokeHost({ hostId, reason: "operator-requested" }),
		).toMatchObject({ ok: true });
		expect(await secondClose).toMatchObject({ code: 4003 });
		expect(running.server.snapshot().trust.activeBindings).toHaveLength(0);
	});

	it("closes on bounded outbound backpressure without fabricating protocol evidence", async () => {
		const running = await startServer({
			limits: {
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				outboundQueueMessages: 2,
			},
			onProtocolMessage: (channel, message) => {
				if (message.body.kind !== "command.host.connect") return;
				for (let senderSeq = 1; senderSeq <= 3; senderSeq += 1) {
					channel.send({
						protocol: "twin-voice-host",
						version: 1,
						messageId: `kernel-backpressure-${senderSeq}`,
						sender: "kernel",
						hostId: channel.hostId,
						connectionId: channel.connectionId,
						sessionId: toSessionId(channel.sessionId),
						senderSeq,
						sentAt: "2026-09-02T00:00:00.000Z",
						body: {
							kind: "event.protocol.error",
							code: "TRANSPORT_BACKPRESSURE",
							message: "bounded-output",
							retryable: true,
						},
					});
				}
			},
		});
		const hostId = await enroll(running);
		const { socket, accepted } = await authenticate(running, hostId);
		const closePromise = waitForClose(socket);
		sendJson(socket, connectMessage(accepted));
		expect(await closePromise).toMatchObject({ code: 1013 });
		expect(running.auditLog.list()).toContainEqual(
			expect.objectContaining({
				action: "backpressure",
				outcome: "failure",
			}),
		);
	});

	it("a wrong expected certificate pin sends no enrollment or authentication frame", async () => {
		const running = await startServer();
		const expectedWrongPin = Buffer.alloc(32, 0).toString("base64url");
		await new Promise<void>((resolve) => {
			const socket = new WebSocket(
				running.url,
				TWIN_VOICE_HOST_WEBSOCKET_SUBPROTOCOL,
				{ rejectUnauthorized: false },
			);
			socket.once("upgrade", (response) => {
				if (!(response.socket instanceof TLSSocket)) {
					socket.terminate();
					return;
				}
				const raw = response.socket.getPeerCertificate().raw;
				const actualPin = createHash("sha256").update(raw).digest("base64url");
				if (actualPin !== expectedWrongPin) socket.terminate();
			});
			socket.once("close", () => resolve());
			socket.once("error", () => resolve());
		});
		await new Promise((resolve) => setTimeout(resolve, 20));
		const snapshot = running.server.snapshot();
		expect(snapshot.trust.enrolledHosts).toHaveLength(0);
		expect(snapshot.trust.pendingChallengeCount).toBe(0);
		expect(snapshot.trust.activeBindings).toHaveLength(0);
		const auditJson = JSON.stringify(running.auditLog.list());
		expect(auditJson).not.toContain(privateKeyPem);
		expect(auditJson).not.toContain(fixture.privateKeyRaw);
	});
});
