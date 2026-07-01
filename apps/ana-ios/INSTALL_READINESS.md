# Ana install readiness

This checklist captures what is required to move Ana from simulator verification to Chief's physical iPhone or TestFlight.

## Current local facts

Observed from `xcodebuild -showBuildSettings`:

```txt
PRODUCT_BUNDLE_IDENTIFIER = com.twin-sparrow.ana
CODE_SIGN_ENTITLEMENTS = Ana/Ana.entitlements
SUPPORTED_PLATFORMS = iphoneos iphonesimulator
TARGETED_DEVICE_FAMILY = 1
PROVISIONING_PROFILE_REQUIRED = YES
DEVELOPMENT_TEAM = ""
```

Observed from `xcrun devicectl list devices`:

```txt
Leszz — iPhone 14 — unavailable
```

## App identifiers

The Apple Developer account must provision these identifiers:

```txt
com.twin-sparrow.ana
com.twin-sparrow.ana.share
group.com.twin-sparrow.ana
```

Both the main app and Share Extension require the app group:

```txt
com.apple.security.application-groups = group.com.twin-sparrow.ana
```

## Required Apple-side setup

1. Choose Chief's Apple Developer Team ID.
2. Register App ID: `com.twin-sparrow.ana`.
3. Register App ID: `com.twin-sparrow.ana.share`.
4. Register App Group: `group.com.twin-sparrow.ana`.
5. Enable the app group for both App IDs.
6. Create or refresh development provisioning profiles for both targets.
7. Connect/unlock/trust Chief's iPhone so `devicectl` reports it as available.

## Local-device build command

Replace `<TEAM_ID>` with the actual Apple Developer Team ID:

```sh
xcodebuild -project apps/ana-ios/Ana.xcodeproj \
  -scheme Ana \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  DEVELOPMENT_TEAM=<TEAM_ID> \
  CODE_SIGN_STYLE=Automatic \
  build
```

For a connected device, replace the destination with the device id/name once available:

```sh
xcodebuild -project apps/ana-ios/Ana.xcodeproj \
  -scheme Ana \
  -destination 'platform=iOS,name=Leszz' \
  DEVELOPMENT_TEAM=<TEAM_ID> \
  CODE_SIGN_STYLE=Automatic \
  build
```

## TestFlight archive command

```sh
xcodebuild -project apps/ana-ios/Ana.xcodeproj \
  -scheme Ana \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  DEVELOPMENT_TEAM=<TEAM_ID> \
  CODE_SIGN_STYLE=Automatic \
  -archivePath build/Ana.xcarchive \
  archive
```

Export/upload should only happen after the archive signs successfully with the app-group entitlement on both targets.

## Verification gates

Before marking Phase 10 complete:

- `xcodebuild` simulator build passes.
- unsigned generic `iphoneos` build passes.
- signed local-device build passes with the real Team ID.
- app-group entitlement appears on both embedded binaries.
- Share Extension appears in the iOS Share Sheet.
- Keychain credential persists across app relaunch.
- Revoking the device blocks subsequent protected Gateway requests.
- TestFlight archive or local install completes.

## Current blocker

Phase 10 cannot be fully closed in this workspace yet because:

- `DEVELOPMENT_TEAM` is empty in the project.
- the detected physical iPhone is currently `unavailable`.
- Apple Developer app-group provisioning has not been verified locally.
