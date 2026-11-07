# Counter-wire nested tuple accessor hardening

The production host encoder previously destructured caller-supplied
`[opcode, operand]` arrays. While it rejected getters on the OUTER
operations array, it evaluated getter properties inside INNER tuples.
An untrusted tuple could therefore execute its code inside the encoder
while it was processing an ostensibly data-only UI command.

The encoder now requires a native two-element Array with exactly two
own data properties plus its `length`. It reads descriptors instead
of using destructuring and refuses inner accessors, sparse slots,
extended properties, and exotic prototypes. Tests prove that hostile
getters never execute, including an invalid second command after a
valid prefix. An exact-head workflow mutates the real encoder source to
restore accessor access and requires a named counterexample.

Evidence: real JS host encoder only. Not an official .atto compiler,
native UI renderer, or actor authority enforcement.

## Proxy trap admission and randomized wire corpus

Ordinary descriptor validation can still invoke malicious Proxy traps while
checking array length, prototypes, ownKeys, or property descriptors. The
Node-only host encoder now uses `node:util.types.isProxy` to deny both
outer operation lists and inner two-cell tuples before touching properties.
Tests verify that four trap types and revoked proxies never execute guest
code. A real-source mutation removing the outer Proxy gate must cause a
named observed trap counterexample. A deterministic 256-seed corpus checks
mixed ADD/SET/RESET operations, their native five-byte encoding, exact
expected values, replay denial and atomic rejection of a corrupted final
operation. These are HOST-only checks; Node Proxy introspection is not a
portable .atto runtime contract or an actor isolation proof.
