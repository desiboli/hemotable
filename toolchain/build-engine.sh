#!/bin/sh
# Builds the engine to WebAssembly and embeds it in table/src/engine/wasm.ts. Run from anywhere.
# Usage: sh toolchain/build-engine.sh [--check]    (--check writes nothing; it fails if wasm.ts is out of date)
set -eu
case "${1-}" in ''|--check) ;; *) echo "Usage: sh toolchain/build-engine.sh [--check]" >&2; exit 2 ;; esac
cd "$(dirname "$0")/.."
. toolchain/env.sh
committed=table/src/engine/wasm.ts
if [ "${1-}" != --check ]; then
  clang=$("$WASM_CC" -dumpversion)
  [ "$(printf '23.1.8\n%s\n' "${clang%%[!0-9.]*}" | sort -V | head -n 1)" = 23.1.8 ] ||
    { echo "Not writing $committed: $WASM_CC is Clang $clang, and 23.1.8 or later is required. Run: brew install llvm" >&2; exit 1; }
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
(cd engine && BLOOD_CC="$WASM_CC" blood build hemotable.root -o "$tmp/engine.wasm" --cdylib --target wasm32-unknown-unknown --opt s --lto full)
node toolchain/embed.mjs "$tmp/engine.wasm" "$tmp/wasm.ts"
if [ "${1-}" = --check ]; then
  cmp -s "$tmp/wasm.ts" "$committed" || { echo "The committed engine does not match its source. Run toolchain/build-engine.sh." >&2; exit 1; }
else
  mkdir -p "$(dirname "$committed")"
  cp "$tmp/wasm.ts" "$committed"
fi
