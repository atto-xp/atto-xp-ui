; Abstract AttoXP scene-transaction safety obligations.
; This is independent reference logic. It does NOT compile ui.atto or prove C/JS
; production code unless paired with the executable source-bound refinement job.
(set-logic QF_BV)
(declare-fun oldRevision () (_ BitVec 8))
(declare-fun newRevision () (_ BitVec 8))
(declare-fun ownerOk () Bool)
(declare-fun revisionMatches () Bool)
(declare-fun sceneClosed () Bool)
(declare-fun operationsValid () Bool)
(declare-fun beforeTree () Bool)
(declare-fun afterTree () Bool)
(define-fun admitted () Bool
  (and ownerOk revisionMatches (not sceneClosed) operationsValid
       (bvult oldRevision #xff)))
(assert (= newRevision (ite admitted (bvadd oldRevision #x01) oldRevision)))
; Small tree-bit abstraction: commit may change it, reject must preserve it.
(assert (= afterTree (ite admitted (not beforeTree) beforeTree)))

; Property 1: invalid batch cannot increase revision.
(push 1)
(assert (not admitted))
(assert (distinct newRevision oldRevision))
(check-sat)
(pop 1)
; Property 2: closed scene cannot commit.
(push 1)
(assert sceneClosed)
(assert admitted)
(check-sat)
(pop 1)
; Property 3: wrong-owner batch cannot commit.
(push 1)
(assert (not ownerOk))
(assert admitted)
(check-sat)
(pop 1)
; Property 4: rejected batch cannot change tree.
(push 1)
(assert (not admitted))
(assert (distinct beforeTree afterTree))
(check-sat)
(pop 1)

; Deliberately weakened policy ignores owner: find a counterexample.
(define-fun withoutOwnerFence () Bool
 (and revisionMatches (not sceneClosed) operationsValid
      (bvult oldRevision #xff)))
(push 1)
(assert (not ownerOk))
(assert revisionMatches)
(assert (not sceneClosed))
(assert operationsValid)
(assert (= oldRevision #x05))
(assert withoutOwnerFence)
(check-sat)
(pop 1)

; Positive admission witness to avoid vacuity.
(push 1)
(assert ownerOk)
(assert revisionMatches)
(assert (not sceneClosed))
(assert operationsValid)
(assert (= oldRevision #x05))
(assert admitted)
(check-sat)
(pop 1)
