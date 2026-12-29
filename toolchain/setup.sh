#!/bin/sh
# Puts the pinned Blood compiler, the wasm linker and TanStack Table's source in .toolchain/. Nothing is installed system-wide.
# Usage: sh toolchain/setup.sh    (macOS on Apple Silicon; needs about 1.1 GB, or 800 MB with .toolchain/dl removed)
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dl="$root/.toolchain/dl"
mkdir -p "$dl"

fetch() { # name url sha256 target strip
  file="$dl/$1.tgz"
  [ -f "$file" ] || { curl -fL --retry 3 -o "$file.part" "$2" && mv "$file.part" "$file"; }
  echo "$3  $file" | shasum -a 256 -c - >/dev/null || { echo "Checksum of $file is wrong. Delete it and run this again." >&2; exit 1; }
  [ -d "$4" ] && { echo "$1: already in place"; return; }
  mkdir -p "$4.part" && tar xzf "$file" -C "$4.part" --strip-components "$5" && mv "$4.part" "$4"
  echo "$1: unpacked"
}

fetch blood https://github.com/anomalyco/blood/releases/download/v0.0.26/blood-0.0.26-macos-arm64.tar.gz \
  d057a989731a975d68da322a5cee546b72dff5a0553ae9a7df0bf3cdbe2bf028 "$root/.toolchain/blood" 0
fetch wasi https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-35/wasi-sdk-35.0-arm64-macos.tar.gz \
  257b6c4cf1fa06006418c59e7c53a5ccf7d7020a8f18698ddef5550c17db3109 "$root/.toolchain/wasi" 1

# The reference that table/ is checked against and translated from.
tanstack="$root/.toolchain/tanstack"
commit=fd32d8eaf8140fc2c1eba45fa923d50c171a0cf4
if [ "$(git -C "$tanstack" rev-parse HEAD 2>/dev/null)" = "$commit" ]; then echo "tanstack: already in place"
else
  git init -q "$tanstack"
  git -C "$tanstack" fetch -q --depth 1 https://github.com/TanStack/table "$commit"
  git -C "$tanstack" checkout -q --detach "$commit"
  echo "tanstack: fetched"
fi
