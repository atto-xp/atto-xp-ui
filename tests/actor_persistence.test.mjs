import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  encodeActorSnapshot, decodeActorSnapshot, restoreActorState,
  writeActorSnapshotAtomic, readActorSnapshotFile,
  ACTOR_PERSISTENCE_FORMAT, ACTOR_PERSISTENCE_VERSION,
} from '../lib/actor_persistence.mjs';

const snapshot = {actorId: 'counter-1', revision: 3, data: {value: 42, label: 'hi'}};

test('round-trip is canonical, versioned and checksummed', () => {
  const text = encodeActorSnapshot(snapshot);
  const parsed = JSON.parse(text);
  assert.equal(parsed.format, ACTOR_PERSISTENCE_FORMAT);
  assert.equal(parsed.version, ACTOR_PERSISTENCE_VERSION);
  assert.equal(parsed.actorId, 'counter-1');
  assert.equal(parsed.revision, 3);
  assert.deepEqual(parsed.data, {value: 42, label: 'hi'});
  // Re-encoding a decoded snapshot must reproduce the exact bytes.
  assert.equal(encodeActorSnapshot(decodeActorSnapshot(text)), text);
  assert.match(parsed.checksum, /^[0-9a-f]{64}$/);
  assert.deepEqual(decodeActorSnapshot(text), snapshot);
  assert.deepEqual(decodeActorSnapshot(Buffer.from(text)), snapshot);
  assert.deepEqual(decodeActorSnapshot(new Uint8Array(Buffer.from(text))), snapshot);
  assert.ok(Object.isFrozen(decodeActorSnapshot(text).data));
});

test('key order in data does not change the encoding', () => {
  assert.equal(
    encodeActorSnapshot({actorId: 'a', revision: 1, data: {b: 1, a: 2}}),
    encodeActorSnapshot({actorId: 'a', revision: 1, data: {a: 2, b: 1}}));
});

test('tampered data, checksum, version or extra keys are rejected', () => {
  const text = encodeActorSnapshot(snapshot);
  assert.throws(() => decodeActorSnapshot(text.replace('"value":42', '"value":43')), /checksum|canonical/);
  const parsed = JSON.parse(text);
  parsed.checksum = '0'.repeat(64);
  assert.throws(() => decodeActorSnapshot(JSON.stringify(parsed)), /checksum/);
  parsed.checksum = 'f'.repeat(64);
  assert.throws(() => decodeActorSnapshot(JSON.stringify(parsed)), /checksum/);
  assert.throws(() => decodeActorSnapshot(text + ' '), /canonical/);
  assert.throws(() => decodeActorSnapshot('{"version":1}'), /exactly/);
  assert.throws(() => decodeActorSnapshot('not json'), /JSON/);
  assert.throws(() => decodeActorSnapshot(42), /string, Buffer/);
  assert.throws(() => decodeActorSnapshot(new Proxy(Buffer.from(text), {})), /proxy/);
});

test('non-canonical whitespace or key order is rejected even with a valid checksum', () => {
  const text = encodeActorSnapshot(snapshot);
  const parsed = JSON.parse(text);
  // Re-sign the payload in a different key order: checksum still matches
  // the payload, but the envelope bytes are not the canonical encoding.
  const reordered = JSON.stringify({
    version: parsed.version, revision: parsed.revision, format: parsed.format,
    data: parsed.data, checksum: parsed.checksum, actorId: parsed.actorId,
  });
  assert.throws(() => decodeActorSnapshot(reordered), /canonical/);
  assert.throws(() => decodeActorSnapshot(JSON.stringify(parsed, null, 2)), /canonical/);
});

test('authority fields are never persisted, at any depth', () => {
  for (const key of ['handle', 'token', 'capabilities', 'generation', 'owner', 'scene', 'window']) {
    assert.throws(() => encodeActorSnapshot(
      {actorId: 'a', revision: 1, data: {[key]: 1}}), /authority/);
    assert.throws(() => encodeActorSnapshot(
      {actorId: 'a', revision: 1, data: {nested: {[key]: 1}}}), /authority/);
  }
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {Token: 1}}), /authority/);
});

test('proxies, accessors, symbols, holes, non-finite numbers and -0 are rejected', () => {
  let traps = 0;
  const trap = {get() { traps++; throw Error('trap'); },
    getPrototypeOf() { traps++; throw Error('trap'); },
    ownKeys() { traps++; throw Error('trap'); }};
  assert.throws(() => encodeActorSnapshot(new Proxy(snapshot, trap)), /plain object/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: new Proxy({}, trap)}), /proxy/);
  assert.equal(traps, 0);
  let called = 0;
  const accessor = {value: 1};
  Object.defineProperty(accessor, 'value', {enumerable: true, configurable: true,
    get() { called++; return 1; }});
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: accessor}), /accessor/);
  assert.equal(called, 0);
  const sym = {value: 1}; sym[Symbol('x')] = 2;
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: sym}), /symbol/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {list: new Array(2)}}), /sparse/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {n: Number.NaN}}), /non-finite/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {n: -0}}), /non-finite/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {n: Infinity}}), /non-finite/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {fn: () => 1}}), /unsupported/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {extra: undefined}}), /unsupported/);
});

test('snapshot shape, actorId and revision are strictly validated', () => {
  assert.throws(() => encodeActorSnapshot({actorId: 'a', revision: 1}), /exactly/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {}, extra: 1}), /exactly/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'bad id!', revision: 1, data: {}}), /actorId/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: '', revision: 1, data: {}}), /actorId/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: -1, data: {}}), /revision/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1.5, data: {}}), /revision/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: [1]}), /plain object/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: Object.create(null)}), /non-plain/);
});

test('depth, array, key and byte quotas are enforced', () => {
  let deep = {leaf: 1};
  for (let i = 0; i < 12; i++) deep = {next: deep};
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: deep}), /depth/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {list: Array.from({length: 300}, () => 1)}}),
    /array/);
  const manyKeys = Object.fromEntries(Array.from({length: 100}, (_, i) => ['k' + i, i]));
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: manyKeys}), /key/);
  assert.throws(() => encodeActorSnapshot(
    {actorId: 'a', revision: 1, data: {s: 'x'.repeat(5000)}}), /string/);
  assert.throws(() => decodeActorSnapshot('x'.repeat(70000)), /byte/);
});

test('restore requires a strictly newer revision for the same actor and never mutates current', () => {
  const current = {actorId: 'counter-1', revision: 3, data: {value: 42}};
  const decoded = decodeActorSnapshot(encodeActorSnapshot(
    {actorId: 'counter-1', revision: 4, data: {value: 43}}));
  const restored = restoreActorState(current, decoded);
  assert.deepEqual(restored, {actorId: 'counter-1', revision: 4, data: {value: 43}});
  assert.deepEqual(current, {actorId: 'counter-1', revision: 3, data: {value: 42}});
  assert.throws(() => restoreActorState(current, decodeActorSnapshot(
    encodeActorSnapshot({actorId: 'counter-1', revision: 3, data: {value: 1}}))), /stale/);
  assert.throws(() => restoreActorState(current, decodeActorSnapshot(
    encodeActorSnapshot({actorId: 'other', revision: 9, data: {}}))), /stale/);
  assert.throws(() => restoreActorState(current, {actorId: 'counter-1', revision: 9}), /shape/);
});

test('atomic file write round-trips and leaves no temp file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'actor-persistence-'));
  const file = path.join(dir, 'counter-1.json');
  writeActorSnapshotAtomic(file, snapshot);
  assert.deepEqual(readActorSnapshotFile(file), snapshot);
  assert.deepEqual(fs.readdirSync(dir), ['counter-1.json']);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  writeActorSnapshotAtomic(file, {actorId: 'counter-1', revision: 4, data: {value: 43}});
  assert.equal(readActorSnapshotFile(file).revision, 4);
});

test('symlinked snapshot files are refused and corrupt files are rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'actor-persistence-'));
  const target = path.join(dir, 'real.json');
  writeActorSnapshotAtomic(target, snapshot);
  const link = path.join(dir, 'link.json');
  fs.symlinkSync(target, link);
  assert.throws(() => readActorSnapshotFile(link), /ELOOP|symlink|invalid/);
  fs.writeFileSync(target, '{"tampered":true}');
  assert.throws(() => readActorSnapshotFile(target), /exactly|JSON/);
  assert.throws(() => readActorSnapshotFile(path.join(dir, 'missing.json')), /ENOENT/);
});
