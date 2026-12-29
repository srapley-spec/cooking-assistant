#!/usr/bin/env bash
# Signs an archive of the app and uploads it to TestFlight. Run by the release-app workflow.
#
#   bash tools/deploy/upload-app.sh <the .xcarchive>
#
# Apple holds the certificate and signs with it, so no certificate or profile is kept here. It lives
# in tools/deploy, not app/, because it handles a key: only Sam merges a change to this folder.
set -euo pipefail
archive=${1:?"Say which archive to upload"}
: "${APP_STORE_CONNECT_KEY:?}" "${APP_STORE_CONNECT_KEY_ID:?}" "${APP_STORE_CONNECT_ISSUER_ID:?}"
: "${APPLE_TEAM_ID:?}"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(umask 077 && printf '%s\n' "$APP_STORE_CONNECT_KEY" >"$work/key.p8")
unset APP_STORE_CONNECT_KEY

cp "$(dirname "$0")/app-upload.plist" "$work/options.plist"
plutil -insert teamID -string "$APPLE_TEAM_ID" "$work/options.plist"

xcodebuild -exportArchive \
  -archivePath "$archive" -exportPath "$work/export" -exportOptionsPlist "$work/options.plist" \
  -allowProvisioningUpdates \
  -authenticationKeyPath "$work/key.p8" \
  -authenticationKeyID "$APP_STORE_CONNECT_KEY_ID" \
  -authenticationKeyIssuerID "$APP_STORE_CONNECT_ISSUER_ID"
