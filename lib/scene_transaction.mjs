/* A deterministic HOST reference, never a native renderer or guest compiler. */
function fail(message) { throw new TypeError(message); }
function plain(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype) fail('object required');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const names = Object.keys(descriptors).sort();
  if (names.join('|') !== [...fields].sort().join('|')) fail('wrong fields');
  for (const d of Object.values(descriptors))
    if (!Object.hasOwn(d, 'value')) fail('accessor forbidden');
}
function positiveInt(x) { return Number.isSafeInteger(x) && x > 0; }
export class SceneTransaction {
  #scene; #actor; #revision=0; #nodes=new Map(); #closed=false;
  constructor(scene, actor) {
    if (!positiveInt(scene) || !positiveInt(actor)) fail('invalid owner');
    this.#scene=scene; this.#actor=actor;
  }
  apply(request) {
    plain(request, ['scene','actor','revision','bytes','ops']);
    if (this.#closed) fail('closed');
    if (request.scene!==this.#scene || request.actor!==this.#actor)
      fail('wrong scene/owner');
    if (!Number.isSafeInteger(request.revision) ||
        request.revision!==this.#revision) fail('stale revision');
    if (!positiveInt(request.bytes) || request.bytes>65536) fail('byte quota');
    if (!Array.isArray(request.ops) || request.ops.length===0 ||
        request.ops.length>256) fail('op quota');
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
            Buffer.byteLength(op.text,'utf8')>4096) fail('text quota');
        stage.set(op.id,{parent:op.parent,text:op.text});
      } else if (op.kind==='update') {
        if (!stage.has(op.id)) fail('missing node');
        const prior=stage.get(op.id);
        if (op.parent!==prior.parent || typeof op.text!=='string' ||
            Buffer.byteLength(op.text,'utf8')>4096) fail('invalid update');
        stage.set(op.id,{parent:op.parent,text:op.text});
      } else {
        if (!stage.has(op.id) || op.parent!==null || op.text!=='')
          fail('invalid delete');
        stage.delete(op.id);
      }
    }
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
    if (this.#revision===Number.MAX_SAFE_INTEGER) fail('revision overflow');
    this.#nodes=stage; this.#revision++;
    return Object.freeze({revision:this.#revision,nodeCount:stage.size});
  }
  snapshot() {
    return Object.freeze({scene:this.#scene,revision:this.#revision,
      closed:this.#closed,
      nodes:Object.freeze([...this.#nodes].map(([id,v])=>
        Object.freeze({id,parent:v.parent,text:v.text})))});
  }
  close() { this.#closed=true; this.#nodes.clear(); }
}
