# Ana iOS

Native SwiftUI shell for Ana, the iPhone command-and-approval edge for Twin-Sparrow/Aurelian.

## Boundary

This app owns:

- command capture
- source/context presentation
- synthesis preview
- ledger presentation
- approval review UI
- device auth storage via Keychain
- local cached/offline shell state

It does not own long-running reasoning, source extraction, tool execution, or approval enforcement. Those remain Gateway/Runtime responsibilities.

## Current phase

Phase 10 has started security hardening. The app still launches cached/offline when no Gateway is reachable, but Gateway calls now have an HTTPS-only client boundary and can attach Keychain-backed device credentials. Native capture remains review-only: it preloads command/context state and never executes an action directly.

```txt
command
context
source state
synthesis
task ledger
approval
result
```

## Build verification

```sh
xcodebuild -project apps/ana-ios/Ana.xcodeproj \
  -scheme Ana \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO \
  build
```

## Gateway wiring

`AnaAPIClient` targets the `/v1/mobile` contract:

- `POST /devices/register`
- `POST /devices/:id/revoke`
- `POST /commands`
- `POST /context`
- `POST /context/:id/read`
- `POST /synthesis`
- `POST /tasks`
- `GET /events`
- `POST /approvals/:id/decision`
- `POST /tasks/:id/execute`
- `GET /notifications`

## Native capture

Ana supports these local entrypoints:

- `CaptureAnaCommandIntent` for Shortcuts/App Intents
- `DictateAnaCommandIntent` for Siri/voice-triggered drafts
- `ana://capture?text=...&url=...&mode=share_extension` URL intake for shared text/URL handoff
- `AnaShareExtension` for Share Sheet capture of text, URLs, images, PDFs, and documents

All native capture paths load a draft into Ana for review. They do not approve, execute, or mutate task state by themselves.

## Attachment storage

The app and Share Extension share this app group:

```txt
group.com.twin-sparrow.ana
```

The Share Extension copies selected text, images, PDFs, and documents into the app-group `Attachments/` directory, then opens Ana with attachment metadata. Ana resolves the attachment and marks the local context as attached before Gateway submission.

Remaining production debt: Gateway upload/source reading for local attachments and real provisioning of the app-group entitlement under Chief's Apple Developer team.

## Security hardening

Ana stores device credentials in Keychain as a device id + token pair. `AnaAPIClient` rejects non-HTTPS Gateway URLs and sends authenticated requests with:

```txt
Authorization: Bearer <device-token>
X-Ana-Device-ID: <device-id>
```

Registration is the only unauthenticated Gateway call; revocation deletes the local Keychain credential after the Gateway accepts the revoke request.

Gateway hardening now includes framework-agnostic device authorization, token hashing, revocation, rate limiting, structured redacted audit events, and an HTTP adapter that applies authorization to protected `/v1/mobile` routes. Registration remains the only unauthenticated route.

## Install readiness

Physical iPhone/TestFlight readiness is tracked in:

```txt
apps/ana-ios/INSTALL_READINESS.md
```

Current blocker: `DEVELOPMENT_TEAM` is empty and the detected iPhone is unavailable, so simulator and unsigned device builds can be verified here, but signed local install/TestFlight requires Chief's Apple Developer Team provisioning.
