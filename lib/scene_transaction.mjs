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
  for (const d of Object.values(descriptors))
    if (!Object.hasOwn(d, 'value')) fail('accessor forbidden');
}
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
  if (types.isProxy(arr) || Object.getPrototypeOf(arr) !== Array.prototype)
    fail('array prototype forbidden');
  const ds=Object.getOwnPropertyDescriptors(arr);
  for(let i=0;i<arr.length;i++) {
    if(!ds[i] || !Object.hasOwn(ds[i],'value')) fail('array accessor or hole');
  }
  if(Object.keys(ds).length!==arr.length+1) fail('unexpected array properties');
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
    if (types.isProxy(bytes) ||
        !(bytes instanceof Uint8Array) ||
        ![Buffer.prototype,Uint8Array.prototype].includes(Object.getPrototypeOf(bytes)) ||
        bytes.byteLength===0 ||
        bytes.byteLength>65536) fail('wire quota');
    const owned=Buffer.from(bytes);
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
    plain(request, ['scene','actor','revision','bytes','ops']);
    if (request.scene!==this.#scene || request.actor!==this.#actor)
      fail('wrong scene/owner');
    if (!Number.isSafeInteger(request.revision) ||
        request.revision!==this.#revision) fail('stale revision');
    if (!positiveInt(request.bytes) || request.bytes>65536) fail('byte quota');
    if (types.isProxy(request.ops) || !Array.isArray(request.ops) ||
        request.ops.length===0 ||
        request.ops.length>256) fail('op quota');
    denseValueArray(request.ops);
    /* Stage every operation; no live state changes until final validation. */
    const stage=new Map(this.#nodes);
    const touched=new Set();
    for (const op of request.ops) {
      plain(op,['kind','id','parent','text']);
      if (!positiveInt(op.id) || touched.has(op.id)) fail('duplicate node id');
      touched.add(op.id);
      if (!['create','update','delete'].includes(op.kind)) fail('unknown op');
      if (op.kind==='create') {
        if (stage.has(op.id)) fail('existing node');
        if (op.parent!==null && !positiveInt(op.parent)) fail('invalid parent');
        if (typeof op.text!=='string' ||
            !validUnicode(op.text) || Buffer.byteLength(op.text,'utf8')>4096) fail('text quota');
        stage.set(op.id,{parent:op.parent,text:op.text});
      } else if (op.kind==='update') {
        if (!stage.has(op.id)) fail('missing node');
        const prior=stage.get(op.id);
        if (op.parent!==prior.parent || typeof op.text!=='string' ||
            !validUnicode(op.text) || Buffer.byteLength(op.text,'utf8')>4096) fail('invalid update');
        stage.set(op.id,{parent:op.parent,text:op.text});
      } else {
        if (!stage.has(op.id) || op.parent!==null || op.text!=='')
          fail('invalid delete');
        stage.delete(op.id);
      }
    }
    /* Never let a guest under-report serialized bytes to bypass quota. */
    if(Buffer.byteLength(JSON.stringify(request.ops),'utf8')>request.bytes)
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
    plain(event,['scene','actor','revision','actorCapability']);
    return !this.#closed && !this.#actorTerminated &&
      event.actorCapability===true &&
      event.scene===this.#scene && event.actor===this.#actor &&
      Number.isSafeInteger(event.revision) &&
      event.revision===this.#revision;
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
