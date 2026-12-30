# hemotable

[![Version](https://img.shields.io/github/package-json/v/desiboli/hemotable?filename=table%2Fpackage.json&label=version)](CHANGELOG.md)

A rebuild of [TanStack Table](https://tanstack.com/table/latest) with its data engine in [Blood](https://blood-lang.org/), compiled to WebAssembly.

**Status: step 1 of 5 is built.** A table opens, sorts, filters, searches and pages with TanStack 9.3.8's answers. Grouping, nested rows, selection, column features, headers and React are not there yet.

```sh
npm install hemotable
```

- [How to use it, and how it differs from TanStack](table/README.md)
- [How fast it is, with the cases that we lose](bench/out/step-1/README.md)
- [What is new in each version](CHANGELOG.md)
- [The design](docs/superpowers/specs/2026-12-29-blood-table-design.md) and [the plan for step 1](docs/superpowers/plans/2026-12-29-blood-table-step-1.md)

| Folder | What is in it |
|---|---|
| `table/` | The npm package in TypeScript, with the compiled engine in `src/engine/wasm.ts` |
| `engine/` | The engine in Blood, and its native tests |
| `bench/` | TanStack's benchmarks run on both libraries, our own page tasks, and the results |
| `toolchain/` | Fetches the pinned compiler, builds the engine and embeds it |
| `spike/` | The prototype behind the design. The speed gate still measures against it |
| `docs/` | The design and the plan |

## Setup

macOS 15 or later on Apple Silicon, with Node 24.2 or later and the Xcode Command Line Tools.

```sh
sh toolchain/setup.sh      # downloads Blood 0.0.26, the wasm linker and TanStack's source into .toolchain/
brew install llvm          # Clang 23.1.8 or later, to build the engine for a release
(cd table && npm ci)
(cd bench && npm ci && npx playwright install chromium)
```

Nothing is installed system-wide except LLVM and Playwright's Chromium. Blood's build cache goes in `~/.cache/blood-table`, because Blood refuses a cache inside a git checkout. `.toolchain/` is about 1.2 GB; `.toolchain/dl` (300 MB of archives) can be deleted afterwards.

## Check

```sh
sh check.sh
```

Runs every test and type check, builds the package, and checks that the committed engine matches its source and that the download stays under 33 KB. It takes about 12 seconds, prints the output of what fails, and then exits with 1.

Speed is separate, because it needs an idle machine:

```sh
cd bench
node src/gate.ts           # fails if we take more than 1.2 times as long as the prototype
npm run measure            # measures everything again and writes the results page
```

## Change the engine

Edit `engine/src/`, then run `sh toolchain/build-engine.sh`. It writes `table/src/engine/wasm.ts`, which is committed, so nobody needs Blood to use the package.

To try the package as a user gets it, run `npm pack` in `table/`.

## Versions

hemotable uses [semantic versioning](https://semver.org/). Until 1.0.0, a new minor version may break code that uses it, and a patch only fixes things.

| Version | What it brings |
|---|---|
| **0.1.0** | Step 1: open, sort, filter, search and page |
| 0.2.0 | Step 2: groups, totals, facets, nested rows, expanding and row selection |
| 0.3.0 | Step 3: headers, and hiding, ordering, pinning and sizing columns |
| 0.4.0 | Step 4: React |
| 1.0.0 | Step 5: all 71 of TanStack's benchmarks, in three browsers |

An app can show the version it runs with `import { version } from 'hemotable'`.

To release a version:

1. Write what is new under "Unreleased" in [`CHANGELOG.md`](CHANGELOG.md), in the pull request that brings it.
2. Run `node release.mts minor`, or `patch` or `major`, and commit. It writes the new version into the changelog, the package and its `version`, and a test checks that they agree. Update the table above and the status at the top yourself.
3. Once that is merged, run `node release.mts publish` on `main`. It runs `check.sh`, then makes the tag and the release on GitHub with that part of the changelog. It needs the [setup](#setup) and [`gh`](https://cli.github.com/), logged in.
4. Run `npm login` once, then `node release.mts npm`. It publishes exactly what was tagged on GitHub, and npm asks for your second factor.

## License

[MIT](LICENSE). `bench/` and `spike/bench/` are copies of TanStack's benchmarks with our additions, under [TanStack's MIT license](bench/LICENSE). [`table/README.md`](table/README.md#license) says what the package contains from others.
