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