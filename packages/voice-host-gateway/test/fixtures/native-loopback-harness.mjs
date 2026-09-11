import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as createNetServer, isIP } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { VoiceHostWebSocketServer } from "../../dist/index.js";

const controlDirectory = process.argv[2];
if (controlDirectory === undefined) {
	throw new Error("A native transport control directory is required.");
}
const bindAddress = process.argv[3] ?? "127.0.0.1";
const advertisedHost = process.argv[4] ?? "localhost";
const enrollmentHostKind = process.argv[5] ?? "desktop";
if (enrollmentHostKind !== "desktop" && enrollmentHostKind !== "mobile") {
	throw new Error("Enrollment host kind must be desktop or mobile.");
}
const subjectAlternativeName =
	isIP(advertisedHost) === 0 ? `DNS:${advertisedHost}` : `IP:${advertisedHost}`;

const certificatePath = join(controlDirectory, "gateway-cert.pem");
const privateKeyPath = join(controlDirectory, "gateway-key.pem");
execFileSync(
	"openssl",
	[
		"req",
		"-x509",
		"-newkey",
		"ec",
		"-pkeyopt",
		"ec_paramgen_curve:P-256",
		"-sha256",
		"-nodes",
		"-days",
		"30",
		"-subj",
		`/CN=${advertisedHost}`,
		"-addext",
		"basicConstraints=critical,CA:FALSE",
		"-addext",
		"keyUsage=critical,digitalSignature",
		"-addext",
		"extendedKeyUsage=serverAuth",
		"-addext",
		`subjectAltName=${subjectAlternativeName}`,
		"-keyout",
		privateKeyPath,
		"-out",
		certificatePath,
	],
	{ stdio: "ignore" },
);
const certificatePem = readFileSync(certificatePath, "utf8");
const privateKeyPem = readFileSync(privateKeyPath, "utf8");
const eventsPath = join(controlDirectory, "events.ndjson");
const pairingPath = join(controlDirectory, "pairing.json");
const readyPath = join(controlDirectory, "ready.json");

const record = (event) => {
	appendFileSync(eventsPath, `${JSON.stringify(event)}\n`, "utf8");
};

const reservePort = async () =>
	new Promise((resolve, reject) => {
		const reservation = createNetServer();
		reservation.once("error", reject);
		reservation.listen(0, bindAddress, () => {
			const address = reservation.address();
			if (address === null || typeof address === "string") {
				reservation.close();
				reject(
					new Error(
						"Native transport port reservation returned no IP address.",
					),
				);
				return;
			}
			reservation.close((error) => {
				if (error !== undefined) reject(error);
				else resolve(address.port);
			});
		});
	});

const port = await reservePort();
const identityProvider = {
	load: () => ({
		gatewayId: "gateway:native-loopback",
		endpoint: `wss://${advertisedHost}:${port}/voice-host`,
		certificatePem,
		privateKeyPem,
	}),
};

let disconnectOnNextProtocolMessage = false;
let currentHostId;
let connectionCount = 0;

const server = await VoiceHostWebSocketServer.create({
	identityProvider,
	bind: { host: bindAddress, port },
	sessionResolver: () => "session:native-loopback",
	onProtocolMessage: async (channel, message) => {
		currentHostId = channel.hostId;
		record({
			event: "protocol",
			kind: message.body.kind,
			connectionId: message.connectionId,
			sessionId: message.sessionId,
			senderSeq: message.senderSeq,
		});
		if (
			disconnectOnNextProtocolMessage &&
			message.body.kind !== "command.host.connect"
		) {
			disconnectOnNextProtocolMessage = false;
			throw new Error("intentional-native-transport-disconnect");
		}
		if (message.body.kind !== "command.host.connect") return;

		connectionCount += 1;
		const sentAt = new Date().toISOString();
		channel.send({
			protocol: "twin-voice-host",
			version: 1,
			messageId: `kernel:connected:${connectionCount}`,
			sender: "kernel",
			hostId: channel.hostId,
			connectionId: channel.connectionId,
			sessionId: channel.sessionId,
			senderSeq: 1,
			sentAt,
			body: {
				kind: "event.host.connected",
				companionId: "atoman",
				acceptedCapabilities: [...channel.capabilities],
				currentEventSeq: 41,
				resumed: connectionCount > 1,
			},
		});
		if (connectionCount === 1) {
			channel.send({
				protocol: "twin-voice-host",
				version: 1,
				messageId: "kernel:playback:1",
				sender: "kernel",
				hostId: channel.hostId,
				connectionId: channel.connectionId,
				sessionId: channel.sessionId,
				senderSeq: 2,
				sentAt,
				body: {
					kind: "command.voice.playback.start",
					outputId: "output:native-loopback",
					turnIdx: 0,
					inferenceId: "inference:native-loopback",
					text: "Authenticated native playback remains locally truthful while the network route disappears. The host must reconnect with a fresh transport binding, preserve the authorized session, and return terminal evidence without inventing conversation state.",
					sourceEventSeq: [41],
					delivery: { mode: "local-synthesis" },
				},
			});
		}
	},
	onServerError: (error) => {
		record({ event: "server-error", type: error.constructor.name });
	},
});

await server.start();
const pairing = server.openEnrollment({ hostKind: enrollmentHostKind });
const endpoint = `wss://${advertisedHost}:${port}/voice-host`;
writeFileSync(pairingPath, JSON.stringify(pairing), { mode: 0o600 });
writeFileSync(readyPath, JSON.stringify({ port, endpoint }), { mode: 0o600 });
record({ event: "ready", port, endpoint });

const commands = createInterface({
	input: process.stdin,
	crlfDelay: Number.POSITIVE_INFINITY,
});
commands.on("line", async (line) => {
	let command;
	try {
		command = JSON.parse(line);
	} catch {
		record({ event: "command-rejected" });
		return;
	}
	switch (command.command) {
		case "disconnect-on-next":
			disconnectOnNextProtocolMessage = true;
			record({ event: "disconnect-armed" });
			break;
		case "revoke": {
			if (currentHostId === undefined) {
				record({ event: "revoke", ok: false, reason: "missing-host" });
				break;
			}
			const result = server.revokeHost({
				hostId: currentHostId,
				reason: "native-loopback-test",
			});
			record({ event: "revoke", ok: result.ok });
			break;
		}
		case "shutdown":
			await server.stop();
			record({ event: "stopped" });
			process.exit(0);
			return;
		default:
			record({ event: "command-rejected" });
	}
});

const shutdown = async () => {
	try {
		await server.stop();
	} finally {
		process.exit(0);
	}
};
process.once("SIGTERM", () => void shutdown());
process.once("SIGINT", () => void shutdown());
