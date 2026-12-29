# Blood table (working name: hemotable)

A rebuild of [TanStack Table](https://tanstack.com/table/latest) with its data engine in [Blood](https://blood-lang.org/). Status: the design is approved and the plan for step 1 is written. The real table has not been built yet.

- [The design](docs/superpowers/specs/2026-12-29-blood-table-design.md)
- [The build plan for step 1](docs/superpowers/plans/2026-12-29-blood-table-step-1.md): open, sort, filter, search and page
- [The measurements behind it](spike/README.md): a throwaway engine, compared and timed against TanStack 9.3.8

## Setup

macOS 15 or later on Apple Silicon, with Node 24 or later and the Xcode Command Line Tools.

```sh
sh toolchain/setup.sh      # downloads Blood 0.0.26, the wasm linker and TanStack's source into .toolchain/
brew install llvm          # Clang 23.1.8 or later, for release builds
sh spike/build.sh          # checks, tests and builds the throwaway engine
```

Nothing is installed system-wide except LLVM. Blood's build cache goes in `~/.cache/blood-table`, because Blood refuses a cache inside a git checkout. `.toolchain/` is about 1.2 GB; `.toolchain/dl` (300 MB of archives) can be deleted afterwards.
