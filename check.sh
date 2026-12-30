#!/bin/sh
# Checks everything but speed, all at the same time: the engine, the table, its package, the benchmarks' output and the download
# size. Run from anywhere: sh check.sh
# The speed gate needs an idle machine, so it is on its own: cd bench && node src/gate.ts
set -eu
cd "$(dirname "$0")"

ready=yes
need() { [ -e "$1" ] || { echo "$1 is missing. Run: $2" >&2; ready=no; }; }
need .toolchain/blood/blood "sh toolchain/setup.sh"
need .toolchain/wasi/bin/wasm-ld "sh toolchain/setup.sh"
need table/node_modules "(cd table && npm ci)"
need bench/node_modules "(cd bench && npm ci)"
[ $ready = yes ] || exit 1
. toolchain/env.sh

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
started=
check() { # name folder command
  (cd "$2" && shift 2 && "$@") >"$out/$1" 2>&1 &
  started="$started $1=$!"
}
check engine-tests engine blood test
check engine-build . sh toolchain/build-engine.sh --check
check table-types table npm run types
check table-tests table npm test
check table-package table npm run test:package
check bench-types bench npm run test:types
check bench-tests bench npm test
check download-size bench node src/size.ts

failed=0
for each in $started; do
  name=${each%=*}
  if wait "${each#*=}"; then echo "ok      $name"
  else
    failed=1
    echo "FAILED  $name"
    sed 's/^/        /' "$out/$name"
  fi
done
exit $failed
