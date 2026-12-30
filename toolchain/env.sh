# Source from the project root: . toolchain/env.sh
# Two C compilers are involved. Native builds and `blood test` use the system clang (Xcode Command Line Tools).
# Builds for WebAssembly must set BLOOD_CC="$WASM_CC", because Apple's clang cannot target it.
# Clang 23.1.6, which wasi-sdk 35 bundles, has a known -O2/-O3 bug that 23.1.8 fixes, so Homebrew's LLVM goes first.
[ -f toolchain/env.sh ] || { echo "Run this from the project root." >&2; return 1; }
# Blood refuses a cache inside a git checkout, so it lives in the user's cache folder.
export BLOOD_CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/blood-table"
export BLOOD_WASM_LD="$PWD/.toolchain/wasi/bin/wasm-ld"
if [ -x /opt/homebrew/opt/llvm/bin/clang ]; then export WASM_CC=/opt/homebrew/opt/llvm/bin/clang
else export WASM_CC="$PWD/.toolchain/wasi/bin/clang"; echo "Using wasi-sdk's Clang 23.1.6. For a release build, run: brew install llvm" >&2; fi
export PATH="$PWD/.toolchain/blood:$PATH"
