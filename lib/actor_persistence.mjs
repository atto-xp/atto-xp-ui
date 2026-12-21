/* Host-reference actor disk persistence.
 *
 * Actors may persist *data only* so a host (iOS/Android) can restart an
 * actor after process death. Handles, tokens, generations, capabilities
 * and other authority are never persisted: they are re-issued by the host
 * after restore. Decoding verifies the envelope (exact shape, canonical
 * form, SHA-256 checksum) before any caller applies state, and file
 * writes are atomic (temp file + fsync + rename) while reads refuse
 * symlinks (O_NOFOLLOW). This is a host model, not a native store. */
import {createHash, randomBytes} from 'node:crypto';
import * as fs from 'node:fs';
import {types} from 'node:util';

export const ACTOR_PERSISTENCE_FORMAT = 'atto-xp/actor-persistence';
export const ACTOR_PERSISTENCE_VERSION = 1;
export const MAX_PERSISTENCE_BYTES = 65536;
export const MAX_PERSISTENCE_DEPTH = 8;
export const MAX_PERSISTENCE_KEYS = 64;
export const MAX_PERSISTENCE_ARRAY = 256;
export const MAX_PERSISTENCE_NODES = 1024;
export const MAX_PERSISTENCE_STRING = 4096;
export const MAX_ACTOR_ID_LENGTH = 128;

const ACTOR_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
/* Authority / identity fields that must never be persisted as data. */
const FORBIDDEN_KEYS = new Set([
  'handle', 'handles', 'token', 'tokens', 'capability', 'capabilities',
  'generation', 'owner', 'app', 'scene', 'window', 'pointer', 'function',
  'callback', 'jni', 'view', 'revision', 'requestid', 'lastrequest',
]);
const ENVELOPE_KEYS = ['actorId', 'checksum', 'data', 'format', 'revision', 'version'];

function fail(reason) { throw new TypeError('actor-persistence: ' + reason); }

function isForbiddenKey(key) { return FORBIDDEN_KEYS.has(key.toLowerCase()); }

function checkActorId(actorId) {
  if (typeof actorId !== 'string' || actorId.length === 0 ||
      actorId.length > MAX_ACTOR_ID_LENGTH || !ACTOR_ID.test(actorId))
    fail('invalid actorId');
}
function checkRevision(revision) {
  if (!Number.isSafeInteger(revision) || revision < 0) fail('invalid revision');
}

/* Validate a JSON-shaped value by descriptor snapshot only: no proxy,
 * accessor, symbol, hole, extra property, or non-finite number may be
 * observed, and getters are never invoked. Returns a deep plain clone. */
function cloneJsonValue(value, depth, budget) {
  if (depth > MAX_PERSISTENCE_DEPTH) fail('depth quota');
  if (++budget.nodes > MAX_PERSISTENCE_NODES) fail('node quota');
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.length > MAX_PERSISTENCE_STRING) fail('string quota');
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Object.is(value, -0)) fail('non-finite number');
    return value;
  }
  if (types.isProxy(value)) fail('proxy value');
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) fail('non-plain array');
    if (value.length > MAX_PERSISTENCE_ARRAY) fail('array quota');
    const ds = Object.getOwnPropertyDescriptors(value);
    const names = Reflect.ownKeys(ds);
    if (names.some((n) => typeof n !== 'string') ||
        names.length !== value.length + 1 ||
        !Object.hasOwn(ds, 'length') || !Object.hasOwn(ds.length, 'value'))
      fail('sparse or extended array');
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      const cell = ds[i];
      if (!cell || !Object.hasOwn(cell, 'value') || !cell.enumerable)
        fail('sparse or extended array');
      out[i] = cloneJsonValue(cell.value, depth + 1, budget);
    }
    return out;
  }
  if (typeof value === 'object') {
    if (Object.getPrototypeOf(value) !== Object.prototype) fail('non-plain object');
    const ds = Object.getOwnPropertyDescriptors(value);
    const names = Reflect.ownKeys(ds);
    if (names.some((n) => typeof n !== 'string')) fail('symbol key');
    if (names.length > MAX_PERSISTENCE_KEYS) fail('key quota');
    const out = {};
    for (const key of names) {
      if (isForbiddenKey(key)) fail('authority field must not be persisted: ' + key);
      const cell = ds[key];
      if (!Object.hasOwn(cell, 'value') || !cell.enumerable)
        fail('accessor or non-enumerable property');
      out[key] = cloneJsonValue(cell.value, depth + 1, budget);
    }
    return out;
  }
  fail('unsupported value type');
}

function canonicalJson(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'number')
    return JSON.stringify(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}

function checksumOf(payload) {
  return createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex');
}

function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

/* Validate an {actorId, revision, data} snapshot object by descriptor
 * snapshot (no getters, proxies, symbols or extra keys) and return a
 * deep plain clone. */
function validateSnapshotInput(input) {
  if (types.isProxy(input) || typeof input !== 'object' || input === null ||
      Array.isArray(input) || Object.getPrototypeOf(input) !== Object.prototype)
    fail('snapshot must be a plain object');
  const ds = Object.getOwnPropertyDescriptors(input);
  const names = Reflect.ownKeys(ds);
  if (names.some((n) => typeof n !== 'string') ||
      names.length !== 3 || !Object.hasOwn(ds, 'actorId') ||
      !Object.hasOwn(ds, 'revision') || !Object.hasOwn(ds, 'data'))
    fail('snapshot must have exactly actorId, revision and data');
  for (const key of ['actorId', 'revision', 'data']) {
    const cell = ds[key];
    if (!Object.hasOwn(cell, 'value') || !cell.enumerable)
      fail('accessor or non-enumerable snapshot field');
  }
  checkActorId(ds.actorId.value);
  checkRevision(ds.revision.value);
  if (typeof ds.data.value !== 'object' || ds.data.value === null ||
      Array.isArray(ds.data.value))
    fail('data must be a plain object');
  const data = cloneJsonValue(ds.data.value, 0, {nodes: 0});
  return {actorId: ds.actorId.value, revision: ds.revision.value, data};
}

export function encodeActorSnapshot(input) {
  const {actorId, revision, data} = validateSnapshotInput(input);
  const payload = {format: ACTOR_PERSISTENCE_FORMAT, version: ACTOR_PERSISTENCE_VERSION,
    actorId, revision, data};
  const envelope = {...payload, checksum: checksumOf(payload)};
  const text = canonicalJson(envelope);
  if (Buffer.byteLength(text, 'utf8') > MAX_PERSISTENCE_BYTES) fail('byte quota');
  return text;
}

function toText(input) {
  if (typeof input === 'string') {
    if (Buffer.byteLength(input, 'utf8') > MAX_PERSISTENCE_BYTES) fail('byte quota');
    return input;
  }
  if (types.isProxy(input)) fail('proxy input');
  if (Buffer.isBuffer(input)) {
    if (input.length > MAX_PERSISTENCE_BYTES) fail('byte quota');
    return input.toString('utf8');
  }
  if (input instanceof Uint8Array && Object.getPrototypeOf(input) === Uint8Array.prototype) {
    if (input.byteLength > MAX_PERSISTENCE_BYTES) fail('byte quota');
    return Buffer.from(input.buffer, input.byteOffset, input.byteLength).toString('utf8');
  }
  fail('input must be a string, Buffer or Uint8Array');
}

export function decodeActorSnapshot(input) {
  const text = toText(input);
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(
      Buffer.from(text, 'utf8')));
  } catch {
    fail('invalid UTF-8 or JSON');
  }
  if (types.isProxy(parsed) || typeof parsed !== 'object' || parsed === null ||
      Array.isArray(parsed) || Object.getPrototypeOf(parsed) !== Object.prototype)
    fail('envelope must be a plain object');
  const keys = Object.keys(parsed).sort();
  if (keys.length !== ENVELOPE_KEYS.length ||
      keys.some((k, i) => k !== ENVELOPE_KEYS[i]))
    fail('envelope must have exactly the versioned keys');
  if (parsed.format !== ACTOR_PERSISTENCE_FORMAT ||
      parsed.version !== ACTOR_PERSISTENCE_VERSION)
    fail('unsupported format or version');
  checkActorId(parsed.actorId);
  checkRevision(parsed.revision);
  if (typeof parsed.checksum !== 'string' || !/^[0-9a-f]{64}$/.test(parsed.checksum))
    fail('invalid checksum');
  if (typeof parsed.data !== 'object' || parsed.data === null || Array.isArray(parsed.data))
    fail('data must be a plain object');
  /* Verify before any state is exposed: checksum, then canonical form. */
  const payload = {format: parsed.format, version: parsed.version,
    actorId: parsed.actorId, revision: parsed.revision, data: parsed.data};
  if (checksumOf(payload) !== parsed.checksum) fail('checksum mismatch');
  if (canonicalJson({...payload, checksum: parsed.checksum}) !== text)
    fail('non-canonical encoding');
  const data = cloneJsonValue(parsed.data, 0, {nodes: 0});
  return deepFreeze({actorId: parsed.actorId, revision: parsed.revision, data});
}

/* Restore only after decode has verified. Returns a new frozen state;
 * the current state is never mutated. Revisions must strictly increase
 * so a stale or replayed snapshot cannot roll an actor backwards. */
export function restoreActorState(current, decoded) {
  if (types.isProxy(current) || typeof current !== 'object' || current === null ||
      Array.isArray(current) || Object.getPrototypeOf(current) !== Object.prototype)
    fail('current state must be a plain object');
  const ds = Object.getOwnPropertyDescriptors(current);
  if (Reflect.ownKeys(ds).some((n) => typeof n !== 'string') ||
      Object.keys(ds).length !== 3 || !Object.hasOwn(ds, 'actorId') ||
      !Object.hasOwn(ds, 'revision') || !Object.hasOwn(ds, 'data'))
    fail('current state must have exactly actorId, revision and data');
  for (const key of ['actorId', 'revision', 'data']) {
    if (!Object.hasOwn(ds[key], 'value') || !ds[key].enumerable)
      fail('accessor or non-enumerable current state field');
  }
  checkActorId(ds.actorId.value);
  checkRevision(ds.revision.value);
  if (types.isProxy(decoded) || typeof decoded !== 'object' || decoded === null ||
      Array.isArray(decoded) || Object.getPrototypeOf(decoded) !== Object.prototype ||
      Reflect.ownKeys(Object.getOwnPropertyDescriptors(decoded)).length !== 3 ||
      !Object.hasOwn(decoded, 'actorId') || !Object.hasOwn(decoded, 'revision') ||
      !Object.hasOwn(decoded, 'data') || typeof decoded.data !== 'object' ||
      decoded.data === null || Array.isArray(decoded.data))
    fail('decoded snapshot has invalid shape');
  checkActorId(decoded.actorId);
  checkRevision(decoded.revision);
  if (decoded.actorId !== ds.actorId.value || decoded.revision <= ds.revision.value)
    fail('stale or mismatched snapshot');
  return deepFreeze({actorId: decoded.actorId, revision: decoded.revision,
    data: cloneJsonValue(decoded.data, 0, {nodes: 0})});
}

function checkPath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.includes('\0'))
    fail('invalid path');
}

/* Atomic write: temp file in the same directory, fsync, rename, then
 * fsync the directory. A crash leaves either the old or the new file. */
export function writeActorSnapshotAtomic(path, input) {
  checkPath(path);
  const text = encodeActorSnapshot(input);
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) || '/' : '.';
  const tmp = path + '.tmp-' + process.pid + '-' + randomBytes(8).toString('hex');
  const fd = fs.openSync(tmp, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try {
    fs.writeFileSync(fd, text, 'utf8');
    fs.fsyncSync(fd);
  } catch (error) {
    try { fs.closeSync(fd); } catch { /* already closed */ }
    try { fs.unlinkSync(tmp); } catch { /* best effort */ }
    throw error;
  }
  fs.closeSync(fd);
  fs.renameSync(tmp, path);
  const dirFd = fs.openSync(dir, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY);
  try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
  return text;
}

/* Read refusing symlinks (O_NOFOLLOW) and non-regular files, bounded
 * by the byte quota, then decode-and-verify. */
export function readActorSnapshotFile(path) {
  checkPath(path);
  const fd = fs.openSync(path, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_PERSISTENCE_BYTES) fail('invalid snapshot file');
    return decodeActorSnapshot(fs.readFileSync(fd));
  } finally {
    fs.closeSync(fd);
  }
}
