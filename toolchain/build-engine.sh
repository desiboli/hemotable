#!/bin/sh
# Builds the engine to WebAssembly and embeds it in table/src/engine/wasm.ts. Run from anywhere.
# Usage: sh toolchain/build-engine.sh [--check]    (--check writes nothing; it fails if wasm.ts is out of date)
set -eu
case "${1-}" in ''|--check) ;; *) echo "Usage: sh toolchain/build-engine.sh [--check]" >&2; exit 2 ;; esac
cd "$(dirname "$0")/.."
. toolchain/env.sh
committed=table/src/engine/wasm.ts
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
