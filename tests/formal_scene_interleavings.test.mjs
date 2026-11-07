// Bounded refinement of actual SceneTransaction HOST implementation.
// Does not execute an AttoLang guest or a platform renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneTransaction} from '../lib/scene_transaction.mjs';

const events = ['create', 'update', 'delete', 'invalid-tail',
  'stale-revision', 'wrong-actor', 'wrong-scene', 'close'];
const initial = Object.freeze({revision: 0, exists: false, text: null, closed: false});
const op = (kind, id, text = '') => ({kind, id, parent: null, text});
function snapshot_matches(guest, state) {
  const value = guest.snapshot();
  assert.equal(value.scene, 9);
  assert.equal(value.revision, state.revision);
  assert.equal(value.closed, state.closed);
  assert.deepEqual(value.nodes, state.exists
    ? [{id: 1, parent: null, text: state.text}] : []);
}
function step(guest, state, event) {
  const prior = guest.snapshot();
  if (event === 'close') {
    guest.close();
    const next = {...state, closed: true, exists: false, text: null};
    snapshot_matches(guest, next);
    return next;
  }
  const allowed = !state.closed &&
    ((event === 'create' && !state.exists) ||
     (event === 'update' && state.exists) ||
     (event === 'delete' && state.exists));
  const ops = event === 'invalid-tail'
    ? [op('create', 2, 'temporary'), op('delete', 999)]
    : event === 'update' ? [op('update', 1, 'b')]
    : event === 'delete' ? [op('delete', 1)]
    : [op('create', 1, 'a')];
  const input = {
    scene: event === 'wrong-scene' ? 10 : 9,
    actor: event === 'wrong-actor' ? 3 : 2,
    revision: event === 'stale-revision' ? state.revision + 1 : state.revision,
    bytes: 4096, ops
  };
  if (!allowed) {
    assert.throws(() => guest.apply(input), undefined, 'must reject ' + event);
    assert.deepEqual(guest.snapshot(), prior, 'atomic rollback for ' + event);
    snapshot_matches(guest, state);
    return state;
  }
  const result = guest.apply(input);
  const next = {
    revision: state.revision + 1,
    exists: event !== 'delete',
    text: event === 'create' ? 'a' : event === 'update' ? 'b' : null,
    closed: false
  };
  assert.equal(result.revision, next.revision);
  assert.equal(result.nodeCount, next.exists ? 1 : 0);
  snapshot_matches(guest, next);
  return next;
}

test('bounded breadth-first sequences refine atomic scene revision model', () => {
  const seen = new Set([JSON.stringify(initial)]);
  let frontier = [{state: initial, history: []}];
  let edges = 0, rejections = 0, commits = 0;
  for (let depth = 0; depth < 7 && frontier.length; depth++) {
    const next_frontier = [];
    for (const {state, history} of frontier) {
      for (const event of events) {
        const actual = new SceneTransaction(9, 2);
        let replay = initial;
        for (const prior of history) replay = step(actual, replay, prior);
        assert.deepEqual(replay, state);
        const next = step(actual, state, event);
        edges++;
        if (event !== 'close' && next === state) rejections++;
        if (next.revision > state.revision) commits++;
        const key = JSON.stringify(next);
        if (!seen.has(key)) {
          seen.add(key);
          next_frontier.push({state: next, history: [...history, event]});
        }
      }
    }
    frontier = next_frontier;
  }
  assert.ok(seen.size >= 18, 'non-vacuous reachable state coverage');
  assert.ok(edges >= 60 && rejections > 0 && commits > 0);
});

test('stale-write mutant is rejected and invalid final operation cannot partially commit', () => {
  const actual = new SceneTransaction(9, 2);
  const committed = step(actual, initial, 'create');
  const before = actual.snapshot();
  // An unsafe implementation ignoring revision would overwrite this node.
  assert.throws(() => actual.apply({
    scene: 9, actor: 2, revision: 0, bytes: 4096,
    ops: [op('update', 1, 'forged')]
  }), /stale revision/);
  assert.deepEqual(actual.snapshot(), before);
  step(actual, committed, 'invalid-tail');
  assert.deepEqual(actual.snapshot(), before);
});
