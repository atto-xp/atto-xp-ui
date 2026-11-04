# AttoXP UI

AttoLang declarative UI state and transaction model.

**Status:** `src/ui.atto` is the vocabulary real apps import, tested in compiled form with `make test`. The other sources here remain reference models.


## Scope

Immutable view state and data-only intents; scene revision ordering; validation of bounded batches; platform-neutral semantic widgets.

## First AttoLang source

`src/transaction_policy.atto` — Pure batch/revision admission predicates, not a renderer.

## First acceptance milestone

Build a smallest counter view with full batch validation, cross-scene denial, rollback/quarantine behavior and real target receipts.

## Project conventions

- Language: **AttoLang**, source extension `.atto`. Legacy `.ores` and older repository naming remain compatibility concerns outside this seed.
- Status per target, and what is not done: [STATUS.md](https://github.com/atto-xp/atto-xp-docs/blob/main/docs/STATUS.md). `.atto` files under `src/` are still pure policy references unless stated otherwise.
- Every native mutation must execute on the platform UI thread, after fresh lifecycle/ownership and relevant permission checks. Messages carry serializable values only, never native views or functions.
- Evidence classes are separate: source/host reference, ABI link, compiler-produced guest, simulator/emulator, and physical device. Zero-step CI is `NOT_EXECUTED`.

## Tracking and dependencies

See [M0 security and evidence gates](https://github.com/ores-truffle-oreslang/oreslang-platform-conformance/issues/329) and its [draft conformance contract](https://github.com/ores-truffle-oreslang/oreslang-platform-conformance/pull/330). Native and compiler work depends on existing AttoLang LLVM, Java/GraalVM, Wasm, .NET and Forge repositories; this repository does not fork a compiler. Cross-organization copying of private code is not authorized merely by linking these resources.
