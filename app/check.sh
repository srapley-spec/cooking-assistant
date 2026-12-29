#!/usr/bin/env bash
# Every check of the app: the package's tests, then an unsigned simulator build and its tests,
# then an unsigned release build.
# Runs from anywhere on a Mac with Xcode, and needs no secret or account. Off a Mac, only the first
# part can run.
set -euo pipefail
cd "$(dirname "$0")"

swift test --package-path FrameKit

if [[ "$(uname)" != Darwin ]]; then
  echo "Not a Mac: the app itself was NOT built or tested." >&2
  exit 1
fi

simulator=$(xcrun simctl list devices available --json |
  jq -r '[.devices | to_entries[] | select(.key | contains("iOS")) | .value[]
          | select(.name | startswith("iPhone"))] | last | .udid // empty')
if [[ -z "$simulator" ]]; then
  echo "No iPhone simulator is installed." >&2
  exit 1
fi

# A test that hangs is stopped and named, rather than using up the whole run.
# Signed for this machine only ("-"), because the Keychain refuses an app with no signature at all.
xcodebuild test \
  -project CookingAssistant.xcodeproj -scheme CookingAssistant \
  -destination "platform=iOS Simulator,id=$simulator" \
  -test-timeouts-enabled YES -default-test-execution-time-allowance 180 \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM=

# A release is built for a real device and with other settings, so build one too.
releases=$(mktemp -d)
trap 'rm -rf "$releases"' EXIT
bash archive.sh "$releases/check.xcarchive"
