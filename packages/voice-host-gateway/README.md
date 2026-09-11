# `@twin-sparrow/voice-host-gateway`

Authenticated local trust and transport boundary for native Twin Voice Hosts.

M3.8 Slices 1–2 are implemented here:

- one-use HMAC-bound enrollment;
- per-installation P-256 challenge-response;
- injected TLS gateway identity and exact leaf-certificate SHA-256 pin derivation;
- bounded TLS 1.3 WebSocket server using `twin-voice-host.transport.v1`;
- gateway-issued connection/session binding;
- Protocol v1 direction, witness, capability, sequence, idempotency, rate, frame, and queue gates;
- immediate active-connection closure on replacement or revocation;
- allowlisted, secret-free, bounded in-memory audit evidence.

The Conversation Kernel remains free of TLS, WebSocket, certificate, enrollment, and host-key custody concepts.

## Boundary

Runtime TLS material must be supplied by a `VoiceHostGatewayIdentityProvider`. The provider is responsible for loading credential material from an appropriately protected machine-local source. The gateway validates:

- a credential-free `wss:` endpoint;
- certificate validity at server creation;
- certificate coverage of the advertised endpoint host;
- private-key/certificate correspondence;
- exact advertised endpoint-port and explicit private/loopback/link-local bind agreement.

The public server snapshot contains the gateway ID, endpoint, leaf pin, and certificate validity only. It does not expose private-key material.

```ts
import { VoiceHostWebSocketServer } from "@twin-sparrow/voice-host-gateway";

const gateway = await VoiceHostWebSocketServer.create({
  identityProvider,
  bind: { host: "127.0.0.1", port: 7443 },
  sessionResolver: (host) => authorizeKernelSession(host),
  onProtocolMessage: async (channel, message) => {
    await deliverAuthenticatedHostMessage(channel, message);
  },
  onServerError: reportGatewayFailure,
});

await gateway.start();
const pairingPayload = gateway.openEnrollment({ hostKind: "mobile" });
```

`onProtocolMessage` is invoked only after transport authentication and Protocol v1 channel admission. Duplicate messages are suppressed before callback delivery. The callback may send only contiguous, kernel-direction messages whose witnesses and required capabilities agree with the authenticated channel.

## Not implemented here

- Apple URLSession certificate-pin handling;
- Keychain or Secure Enclave custody;
- native reconnect and connection actors;
- `VoiceHostStore` networking;
- durable gateway identity or host-registry persistence;
- binary audio, microphone/STT, or TTS provider integration;
- public/WAN exposure or automatic certificate rotation.

## Verify

```bash
npm run typecheck --workspace @twin-sparrow/voice-host-gateway
npm run build --workspace @twin-sparrow/voice-host-gateway
npm test --workspace @twin-sparrow/voice-host-gateway
npm audit --omit=dev --workspace @twin-sparrow/voice-host-gateway
```

The committed PEM key under `test/fixtures/` is intentionally public test material. It is excluded from the published package and must never be used as a runtime gateway identity.
