#!/usr/bin/env bash
# Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
# Compile one case of settings-cases.txt: writes the case's eyes_settings.h next
# to main.cpp, builds its environment, then removes the file again.
# Usage: bash packages/avatar/embedded/tools/build-with-settings.sh <case name>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
project="$here/.."
line="$(grep -E "^$1 \|" "$here/settings-cases.txt" || true)"
[ -n "$line" ] || { echo "No case named $1" >&2; exit 2; }
env="$(echo "$line" | cut -d'|' -f2 | xargs)"
settings="$project/examples/arduino/eyes_settings.h"
[ ! -e "$settings" ] || { echo "$settings exists; move it away first" >&2; exit 2; }
trap 'rm -f "$settings"' EXIT
{
  echo "// Test case $1 (tools/settings-cases.txt)"
  echo "#pragma once"
  echo "$line" | cut -d'|' -f3 | tr ';' '\n' | sed 's/^ *//; s/ *$//' | grep -v '^$' | sed 's/^/#define /'
} > "$settings"
cat "$settings"
pio run --project-dir "$project" --environment "$env"
