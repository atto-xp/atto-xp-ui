# M1 UI transaction host reference

`lib/scene_transaction.mjs` provides a deterministic, single-owner reference
transaction engine. It validates complete data-only batches in a detached map
and refuses malformed nodes, dangling/cyclic ancestry, owner mismatch, quotas
and stale revision before publishing. It makes no native view mutation.

Security limits: this implementation is a Node host-reference model. The
caller-supplied `scene` and `actor` fields are NOT authority; real adapters
must authenticate actor identity and recheck handle generations and scene
revisions after scheduling onto the OS UI thread. Native commit errors may
require quarantine because UIKit/Android View operations cannot always roll
back atomically. Event dispatch must be bounded and asynchronous.

`node --test` is host-model evidence, not a `.atto` compiler test.

The M1 follow-up also checks dense data-only operation arrays before
reading elements, rejects unpaired Unicode surrogate strings and compares the
claimed byte budget against the actual JSON-encoded operation length. This
prevents under-reported guest byte quotas and accessor-triggered reentrancy
in the host model. Native adapters must use an independently parsed bounded
wire format rather than trusting these JavaScript objects.

### Data-only wire entrypoint

`SceneTransaction.applyWire(Uint8Array)` now actually parses UTF-8 bytes,
rejects duplicate/ambiguous JSON and forbidden fields, and derives scene
and actor authority from the trusted host-owned instance, never from
attacker-controlled wire fields. It then invokes the fully validating
transaction engine. It is still a single-threaded Node reference and not a
native view renderer or an actor authentication service.
