------------------------- MODULE SceneAtomicity -------------------------
EXTENDS Naturals, TLC

\* Finite state model of host-side UI transactions; no native adapter claim.
VARIABLES revision, present, closed, lastResult, beforeRevision, beforePresent
vars == <<revision, present, closed, lastResult, beforeRevision, beforePresent>>

Init ==
  /\ revision = 0
  /\ present = FALSE
  /\ closed = FALSE
  /\ lastResult = "init"
  /\ beforeRevision = 0
  /\ beforePresent = FALSE

Create ==
  /\ ~closed
  /\ ~present
  /\ revision < 2
  /\ beforeRevision' = revision
  /\ beforePresent' = present
  /\ revision' = revision + 1
  /\ present' = TRUE
  /\ lastResult' = "commit"
  /\ UNCHANGED closed

Delete ==
  /\ ~closed
  /\ present
  /\ revision < 2
  /\ beforeRevision' = revision
  /\ beforePresent' = present
  /\ revision' = revision + 1
  /\ present' = FALSE
  /\ lastResult' = "commit"
  /\ UNCHANGED closed

Reject ==
  /\ beforeRevision' = revision
  /\ beforePresent' = present
  /\ lastResult' = "reject"
  /\ UNCHANGED <<revision, present, closed>>

Close ==
  /\ ~closed
  /\ beforeRevision' = revision
  /\ beforePresent' = present
  /\ closed' = TRUE
  /\ present' = FALSE
  /\ lastResult' = "closed"
  /\ UNCHANGED revision

Next == Create \/ Delete \/ Reject \/ Close
Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ revision \in 0..2
  /\ present \in BOOLEAN
  /\ closed \in BOOLEAN
  /\ lastResult \in {"init", "commit", "reject", "closed"}
  /\ beforeRevision \in 0..2
  /\ beforePresent \in BOOLEAN

RejectedAtomic == (lastResult = "reject") =>
  (revision = beforeRevision /\ present = beforePresent)
NoCommitAfterClose == closed => lastResult # "commit"
MonotonicRevision == revision >= beforeRevision
=============================================================================
