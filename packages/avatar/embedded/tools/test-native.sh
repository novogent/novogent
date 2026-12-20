#!/usr/bin/env bash
# Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
# Builds the engine for this computer with the address and undefined-behavior checks and tests it.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
output="$(mktemp -d)"
trap 'rm -rf "$output"' EXIT
"${CXX:-g++}" -std=c++11 -Wall -Wextra -Werror -pedantic \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I "$root/lib/NovogentEyes/src" \
  "$root/lib/NovogentEyes/src/NovogentEyes.cpp" "$root/tests/eyes_test.cpp" \
  -o "$output/eyes-test"
"$output/eyes-test"

