; AttoXP UI atomic batch model. Abstract specification, not proof of JS/native implementation.
; Z3 expected: four UNSAT safety counterexample searches, then one SAT mutant witness.
(set-logic QF_LIA)
(declare-const revision Int)
(declare-const expected_revision Int)
(declare-const counter Int)
(declare-const requested_counter Int)
(declare-const scene_active Bool)
(declare-const same_scene Bool)
(declare-const same_actor Bool)
(declare-const fully_validated Bool)
(declare-const bytes Int)
(declare-const operations Int)
(assert (and (<= 0 revision) (<= revision 3)))
(assert (and (<= (- 2) counter) (<= counter 2)))
(assert (and (<= (- 2) requested_counter) (<= requested_counter 2)))
(assert (and (<= 0 bytes) (<= bytes 65537)))
(assert (and (<= 0 operations) (<= operations 257)))
(define-fun authorized () Bool
  (and scene_active same_scene same_actor fully_validated
       (= expected_revision revision) (> bytes 0) (<= bytes 65536)
       (> operations 0) (<= operations 256)))
(define-fun next_revision () Int (ite authorized (+ revision 1) revision))
(define-fun next_counter () Int (ite authorized requested_counter counter))

; Invalid final operation cannot modify state, even if prefix succeeded.
(push 1)
(assert (not fully_validated))
(assert (or (not (= next_revision revision)) (not (= next_counter counter))))
(check-sat)
(pop 1)
; Outdated revision cannot commit.
(push 1)
(assert (not (= expected_revision revision)))
(assert (not (= next_revision revision)))
(check-sat)
(pop 1)
; Wrong actor/scene cannot modify state.
(push 1)
(assert (or (not same_actor) (not same_scene)))
(assert (not (= next_counter counter)))
(check-sat)
(pop 1)
; Any admitted transaction increments revision once, not twice.
(push 1)
(assert authorized)
(assert (not (= next_revision (+ revision 1))))
(check-sat)
(pop 1)
; Deliberately broken model ignoring full validation admits an invalid commit.
(define-fun mutant_authorized () Bool
  (and scene_active same_scene same_actor
       (= expected_revision revision) (> bytes 0) (<= bytes 65536)
       (> operations 0) (<= operations 256)))
(push 1)
(assert mutant_authorized)
(assert (not fully_validated))
(assert (not (= counter requested_counter)))
(check-sat)
(pop 1)
