/* A deterministic HOST reference, never a native renderer or guest compiler. */
import {types} from 'node:util';
function fail(message) { throw new TypeError(message); }
function plain(value, fields) {
  if (!value || typeof value !== 'object' || types.isProxy(value) || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype) fail('object required');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.some(key => typeof key !== 'string')) fail('wrong fields');
  const names = keys.sort();
  const wanted = [...fields].sort();
  if (names.length !== wanted.length ||
      names.some((name, i) => name !== wanted[i])) fail('wrong fields');
  for (const name of names) {
    const descriptor = descriptors[name];
    if (!Object.hasOwn(descriptor, 'value') || !descriptor.enumerable)
      fail('accessor or hidden field forbidden');
  }
  return descriptors;
}
function field(descriptors, name) { return descriptors[name].value; }
function validUnicode(value) {
  for(let i=0;i<value.length;i++) {
    const c=value.charCodeAt(i);
    // No embedded NUL or terminal-control escapes in native UI text.
    if(c===0 || c===0x1b || (c<0x20 && c!==0x09 && c!==0x0a))
      return false;
    if(c>=0xd800 && c<=0xdbff) {
      if(++i>=value.length) return false;
      const low=value.charCodeAt(i);
      if(low<0xdc00 || low>0xdfff) return false;
    } else if(c>=0xdc00 && c<=0xdfff) return false;
  }
  return true;
}
function denseValueArray(arr) {
  if (types.isProxy(arr) || !Array.isArray(arr) ||
      Object.getPrototypeOf(arr) !== Array.prototype)
    fail('array prototype forbidden');
  const descriptors = Object.getOwnPropertyDescriptors(arr);
  for (let i = 0; i < arr.length; i++) {
    const cell = descriptors[i];
    if (!cell || !Object.hasOwn(cell, 'value') || !cell.enumerable)
      fail('array accessor or hole');
  }
  const names = Reflect.ownKeys(descriptors);
  if (names.some(name => typeof name !== 'string') ||
      names.length !== arr.length + 1 ||
      !Object.hasOwn(descriptors, 'length') ||
      !Object.hasOwn(descriptors.length, 'value'))
    fail('unexpected array properties');
  return descriptors;
}
/* JSON.stringify invokes inherited toJSON before field serialization.
 * Refuse prototype hooks that could execute guest code or under-report
 * transaction byte quotas. Use own property descriptors; never invoke hooks. */
function forbidInheritedJSONHooks() {
  for(const proto of [Object.prototype,Array.prototype,String.prototype,Number.prototype]) {
    if(Object.getOwnPropertyDescriptor(proto,'toJSON'))
      fail('inherited JSON hooks forbidden');
  }
}
const WIRE_TYPED_ARRAYS = new Set([Buffer.prototype, Uint8Array.prototype]);
/* Snapshot only exact built-in byte views with no shadowed own properties.
 * Reject proxies/subclasses before reading any properties or copying bytes. */
function ownedBytes(value, max) {
  if (types.isProxy(value) || !ArrayBuffer.isView(value) ||
      !WIRE_TYPED_ARRAYS.has(Object.getPrototypeOf(value)))
    fail('wire quota');
  /* Derive the intrinsic byte length from the indexed own descriptors so an
   * own shadowed byteLength/accessor is rejected before it can execute. */
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const names = Reflect.ownKeys(descriptors);
  const length = names.length;
  if (length === 0 || length > max ||
      names.some(name => typeof name !== 'string' ||
        !/^(0|[1-9][0-9]*)$/.test(name) || Number(name) >= length))
    fail('wire quota');
  for (let i = 0; i < length; i++) {
    const cell = descriptors[i];
    if (!cell || !Object.hasOwn(cell, 'value') || !cell.enumerable)
      fail('wire quota');
  }
  const owned = Buffer.alloc(length);
  owned.set(new Uint8Array(value.buffer, value.byteOffset, length));
  return owned;
}
function positiveInt(x) { return Number.isSafeInteger(x) && x > 0; }
// Keep the host reference in sync with src/transaction_policy.atto.
export const MAX_SCENE_REVISION = 2147483646;
export function can_advance_scene_revision(revision) {
  return Number.isSafeInteger(revision) && revision >= 0 &&
    revision < MAX_SCENE_REVISION;
}
export class SceneTransaction {
  #scene; #actor; #revision=0; #nodes=new Map(); #closed=false; #actorTerminated=false;
  constructor(scene, actor) {
    if (!positiveInt(scene) || !positiveInt(actor)) fail('invalid owner');
    this.#scene=scene; this.#actor=actor;
  }
  /* A byte-oriented admission path: scene/actor are host-owned and cannot
   * be forged in a serialized command. Reject invalid UTF-8, duplicate keys,
   * over-budget inputs, exotic object prototypes and noncanonical JSON. */
  applyWire(bytes) {
    if (this.#closed || this.#actorTerminated) fail('closed');
    forbidInheritedJSONHooks();
    const owned=ownedBytes(bytes,65536);
    const decoded=new TextDecoder('utf-8',{fatal:true}).decode(owned);
    const parsed=JSON.parse(decoded);
    plain(parsed,['revision','ops']);
    if (JSON.stringify(parsed)!==decoded) fail('noncanonical wire');
    return this.apply({scene:this.#scene,actor:this.#actor,
      revision:parsed.revision,bytes:owned.length,ops:parsed.ops});
  }
  apply(request) {
    if (this.#closed || this.#actorTerminated) fail('closed');
    forbidInheritedJSONHooks();
    const req=plain(request, ['scene','actor','revision','bytes','ops']);
    if (field(req,'scene')!==this.#scene || field(req,'actor')!==this.#actor)
      fail('wrong scene/owner');
    if (!Number.isSafeInteger(field(req,'revision')) ||
        field(req,'revision')!==this.#revision) fail('stale revision');
    if (!positiveInt(field(req,'bytes')) || field(req,'bytes')>65536) fail('byte quota');
    const operations=field(req,'ops');
    if (types.isProxy(operations) || !Array.isArray(operations) ||
        operations.length===0 ||
        operations.length>256) fail('op quota');
    const operationDescriptors=denseValueArray(operations);
    /* Stage every operation; no live state changes until final validation. */
    const stage=new Map(this.#nodes);
    const touched=new Set();
    for (let index=0; index<operations.length; index++) {
      const op=plain(operationDescriptors[index].value,
        ['kind','id','parent','text']);
      const kind=field(op,'kind'), id=field(op,'id'),
        parent=field(op,'parent'), text=field(op,'text');
      if (!positiveInt(id) || touched.has(id)) fail('duplicate node id');
      touched.add(id);
      if (!['create','update','delete'].includes(kind)) fail('unknown op');
      if (kind==='create') {
        if (stage.has(id)) fail('existing node');
        if (parent!==null && !positiveInt(parent)) fail('invalid parent');
        if (typeof text!=='string' ||
            !validUnicode(text) || Buffer.byteLength(text,'utf8')>4096) fail('text quota');
        stage.set(id,{parent,text});
      } else if (kind==='update') {
        if (!stage.has(id)) fail('missing node');
        const prior=stage.get(id);
        if (parent!==prior.parent || typeof text!=='string' ||
            !validUnicode(text) || Buffer.byteLength(text,'utf8')>4096) fail('invalid update');
        stage.set(id,{parent,text});
      } else {
        if (!stage.has(id) || parent!==null || text!=='')
          fail('invalid delete');
        stage.delete(id);
      }
    }
    /* Never let a guest under-report serialized bytes to bypass quota. */
    if(Buffer.byteLength(JSON.stringify(operations),'utf8')>field(req,'bytes'))
      fail('under-reported transaction bytes');
    if (stage.size>1024) fail('node quota');
    for (const [id,node] of stage) {
      const seen=new Set([id]);
      let cursor=node.parent;
      while (cursor!==null) {
        if (seen.has(cursor)) fail('cyclic tree');
        seen.add(cursor);
        if (!stage.has(cursor)) fail('dangling parent');
        cursor=stage.get(cursor).parent;
        if (seen.size>1024) fail('tree depth');
      }
    }
    if (!can_advance_scene_revision(this.#revision)) fail('revision overflow');
    this.#nodes=stage; this.#revision++;
    return Object.freeze({revision:this.#revision,nodeCount:stage.size});
  }
  /** Read-only admission of host-owned queued events. Never mutate UI here. */
  admitEvent(event) {
    const fields=plain(event,['scene','actor','revision','actorCapability']);
    return !this.#closed && !this.#actorTerminated &&
      field(fields,'actorCapability')===true &&
      field(fields,'scene')===this.#scene && field(fields,'actor')===this.#actor &&
      Number.isSafeInteger(field(fields,'revision')) &&
      field(fields,'revision')===this.#revision;
  }
  /** Trusted HOST supervisor operation; the reference object is not a guest
   * capability. Termination fences new events/commits without closing a scene. */
  terminateActor(actor) {
    if (!positiveInt(actor) || actor!==this.#actor) fail('wrong actor');
    if (this.#closed || this.#actorTerminated) return false;
    this.#actorTerminated=true;
    return true;
  }
  snapshot() {
    return Object.freeze({scene:this.#scene,revision:this.#revision,
      closed:this.#closed,
      nodes:Object.freeze([...this.#nodes].map(([id,v])=>
        Object.freeze({id,parent:v.parent,text:v.text})))});
  }
  close() { this.#closed=true; this.#nodes.clear(); }
}
