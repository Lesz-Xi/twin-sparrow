# Voice Host Gateway Test Fixtures

These files are public, test-only cryptographic fixtures. They are intentionally committed so the Node/Swift and loopback-WSS tests remain offline and repeatable.

- `cross-runtime.json` contains the fixed P-256 enrollment/authentication interoperability material used by TypeScript and CryptoKit tests.
- `gateway-test-cert.pem` and `gateway-test-key.pem` form a self-signed P-256 localhost TLS identity used only by the bounded Node loopback WebSocket tests. The leaf is `CA:FALSE`, carries the `serverAuth` extended-key usage, covers `localhost` and `127.0.0.1`, and is valid from 2026-09-01 through 2027-09-01.
- `native-loopback-harness.mjs` launches the real gateway for macOS URLSession integration tests. It generates a fresh 30-day P-256 `CA:FALSE`/`serverAuth` localhost leaf inside a mode-0700 temporary directory so Apple trust policy is exercised without committing a long-lived native TLS leaf.

The PEM private key is **not a secret** and must never be used as a real Twin-Sparrow gateway identity. Runtime gateway identity material must come from an injected provider and remain outside source control, protocol frames, audit output, and companion memory.
