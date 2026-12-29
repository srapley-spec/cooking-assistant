#!/usr/bin/env bash
# Builds the app for a real iPhone or iPad, as a release does, and checks that every part of it
# still asks Apple for what it needs. Needs a Mac with Xcode, and no secret or account.
#
#   bash app/archive.sh <where to put the .xcarchive> [SETTING=value ...]
#
# The settings are those in Config/Shared.xcconfig. Without them the placeholders are used, which is
# enough to find out whether a release would build.
set -euo pipefail
archive=${1:?"Say where to put the archive"}
shift
[[ "$archive" == /* ]] || archive="$PWD/$archive"
cd "$(dirname "$0")"

# Signed with no identity ("-"). A real one would make Xcode create a new development certificate
# on every fresh machine, until Apple's limit. An archive with no signature at all would lose its
# entitlements, because the upload takes them from here when it signs for real.
xcodebuild archive \
  -project CookingAssistant.xcodeproj -scheme CookingAssistant -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES \
  "$@"

entitlements() { codesign --display --entitlements - --xml "$1" 2>/dev/null; }
keys() { plutil -convert json -o - "$1" | jq -r 'keys[]'; }

# Each bundle carries every entitlement its own file in Config asks for.
carries() {
  local bundle=$1 asked=$2 signed missing
  signed=$(mktemp)
  entitlements "$bundle" >"$signed"
  if [[ ! -s "$signed" ]]; then
    echo "$bundle was archived with no entitlements." >&2
    return 1
  fi
  missing=$(comm -23 <(keys "$asked" | sort) <(keys "$signed" | sort))
  if [[ -n "$missing" ]]; then
    echo "$bundle was archived without: $missing" >&2
    return 1
  fi
}

app="$archive/Products/Applications/CookingAssistant.app"
carries "$app" Config/App.entitlements
# ShareExtension.appex asks for what is in Share.entitlements, and so on for any other extension.
for extension in "$app"/PlugIns/*.appex; do
  [[ -e "$extension" ]] || continue
  carries "$extension" "Config/$(basename "$extension" Extension.appex).entitlements"
done
echo "Archived $archive"
