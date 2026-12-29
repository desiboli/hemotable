#!/bin/sh
# Checks, tests and builds the spike engine, then hands it to the benchmark. Run from anywhere.
set -eu
cd "$(dirname "$0")/.."
. toolchain/env.sh
cd spike/engine
blood check .
blood test
BLOOD_CC="$WASM_CC" blood build hemospike.root -o hemo.wasm --cdylib --target wasm32-unknown-unknown --opt 3
cp hemo.wasm ../bench/src/blood/hemo.wasm
ls -l hemo.wasm
cd ../probes && blood check . && BLOOD_CC="$WASM_CC" blood build probes.root -o probes.wasm --cdylib --target wasm32-unknown-unknown --opt 3
cd text && blood check . && BLOOD_CC="$WASM_CC" blood build probetext.root -o text.wasm --cdylib --target wasm32-unknown-unknown --opt 3
cd ../engine && blood check . && BLOOD_CC="$WASM_CC" blood build hemotable.root -o engine.wasm --cdylib --target wasm32-unknown-unknown --opt s --lto full
