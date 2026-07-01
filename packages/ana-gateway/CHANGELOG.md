# Changelog

## [Unreleased]

### Added

- Added the initial Ana gateway package with a framework-agnostic in-memory gateway and route contract skeleton.
- Added an explicit append-only event store boundary with an in-memory implementation.
- Added a source-reader boundary for context admission and read-status materialization.
- Added risk-gated task execution so high-risk tasks cannot enter running state without approved ledgered approval.
- Added notification intent derivation for approval requests, source-read failures, clarification, and task terminal states.
- Added device registration, token hashing, authorization, and revocation boundaries for personal mobile access.
- Added in-memory rate limiting and structured redacted audit logging boundaries for mobile security events.
- Added a framework-agnostic HTTP adapter that binds device auth, validation, rate limiting, and Gateway dispatch to the `/v1/mobile` route contract.
