import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneTransaction,MAX_SCENE_REVISION,can_advance_scene_revision} from '../lib/scene_transaction.mjs';
import {readFileSync} from 'node:fs';
const op=(kind,id,parent=null,text='')=>({kind,id,parent,text});
const req=(revision,ops, extra={})=>({scene:9,actor:2,revision,bytes:128,ops,...extra});
test('valid create and update increment one revision per complete batch',()=>{
  const m=new SceneTransaction(9,2);
  assert.deepEqual(m.apply(req(0,[op('create',1,null,'hello')])),
    {revision:1,nodeCount:1});
  assert.deepEqual(m.apply(req(1,[op('update',1,null,'goodbye')])),
    {revision:2,nodeCount:1});
});
test('invalid final operation rolls back all earlier operations',()=>{
  const m=new SceneTransaction(9,2);
  const before=m.snapshot();
  assert.throws(()=>m.apply(req(0,[op('create',1),op('delete',42)])));
  assert.deepEqual(m.snapshot(),before);
});
test('reject cross-scene, cross-actor, stale revision, quotas and duplicate ids',()=>{
  for(const changes of [
    {scene:10},{actor:3},{revision:1},{bytes:65537},{bytes:0},
  ]) assert.throws(()=>new SceneTransaction(9,2).apply(req(0,[op('create',1)],changes)));
  assert.throws(()=>new SceneTransaction(9,2).apply(
    req(0,[op('create',1),op('create',1)])));
  assert.throws(()=>new SceneTransaction(9,2).apply(req(0,[])));
  assert.throws(()=>new SceneTransaction(9,2).apply(
    req(0,Array.from({length:257},(_,i)=>op('create',i+1)))));
});
test('reject cyclic ancestry, dangling parents and invalid deletes',()=>{
  assert.throws(()=>new SceneTransaction(9,2).apply(
    req(0,[op('create',1,2),op('create',2,1)])));
  assert.throws(()=>new SceneTransaction(9,2).apply(req(0,[op('create',1,4)])));
  const m=new SceneTransaction(9,2);
  m.apply(req(0,[op('create',1)]));
  assert.throws(()=>m.apply(req(1,[op('delete',1,null,'bad')])));
});
test('queued events are fenced by trusted owner, current revision and closure',()=>{
  const m=new SceneTransaction(9,2);
  const event={scene:9,actor:2,revision:0,actorCapability:true};
  assert.equal(m.admitEvent(event),true);
  assert.equal(m.admitEvent({...event,actorCapability:false}),false);
  assert.equal(m.admitEvent({...event,actor:3}),false);
  assert.equal(m.admitEvent({...event,scene:8}),false);
  assert.equal(m.admitEvent({...event,revision:-1}),false);
  m.apply(req(0,[op('create',1)]));
  assert.equal(m.admitEvent(event),false);
  assert.equal(m.admitEvent({...event,revision:1}),true);
  let evaluated=0;
  const forged={...event,revision:1};
  Object.defineProperty(forged,'actorCapability',{enumerable:true,
    get(){evaluated++;return true;}});
  assert.throws(()=>m.admitEvent(forged),/accessor/);
  assert.equal(evaluated,0);
  const proxy=new Proxy(event,{ownKeys(){evaluated++;throw Error('trap');}});
  assert.throws(()=>m.admitEvent(proxy),/object required/);
  const hidden={...event,revision:1,[Symbol('hidden')]:true};
  assert.throws(()=>m.admitEvent(hidden),/wrong fields/);
  assert.equal(evaluated,0);
  m.close();
  assert.equal(m.admitEvent({...event,revision:1}),false);
});
test('closed scenes deny all further commits',()=>{
  const m=new SceneTransaction(9,2);
  m.close();
  assert.throws(()=>m.apply(req(0,[op('create',1)])),/closed/);
});
test('accessors and inherited fields cannot make authorization decisions',()=>{
  const m=new SceneTransaction(9,2); let calls=0;
  const q=req(0,[op('create',1)]);
  Object.defineProperty(q,'actor',{enumerable:true,get(){calls++;return 2;}});
  assert.throws(()=>m.apply(q),/accessor/);
  assert.equal(calls,0);
  assert.throws(()=>m.apply(Object.create(req(0,[op('create',1)]))));
});

test('under-reported encoded bytes and invalid surrogate strings rejected',()=>{
  const m=new SceneTransaction(9,2);
  assert.throws(()=>m.apply(req(0,[op('create',1,null,'hello')],{bytes:1})),
    /under-reported/);
  assert.throws(()=>m.apply(req(0,[op('create',1,null,'\uD800')])),/text quota/);
  assert.equal(m.snapshot().revision,0);
});
test('operation-array getters or holes are denied before evaluation',()=>{
  const m=new SceneTransaction(9,2);
  const ops=[op('create',1)]; let invoked=0;
  Object.defineProperty(ops,0,{enumerable:true,configurable:true,
    get(){invoked++;return op('create',1);}});
  assert.throws(()=>m.apply(req(0,ops)),/array accessor/);
  assert.equal(invoked,0);
  assert.throws(()=>m.apply(req(0,new Array(1))),/array accessor or hole/);
});

test('canonical byte wire commits real transactions with trusted actor identity',()=>{
  const m=new SceneTransaction(9,2);
  const wire=Buffer.from(JSON.stringify({revision:0,
    ops:[op('create',1,null,'hello')]}),'utf8');
  assert.deepEqual(m.applyWire(wire),{revision:1,nodeCount:1});
  assert.equal(m.snapshot().nodes[0].text,'hello');
});
test('wire rejects spoofed owner, duplicate keys and malformed UTF-8',()=>{
  const m=new SceneTransaction(9,2);
  const cases=[
    Buffer.from('{"revision":0,"ops":[],"scene":999}'),
    Buffer.from('{"revision":0,"revision":1,"ops":[]}'),
    Buffer.from(' {"revision":0,"ops":[]}'),
    Buffer.from([0xc3,0x28]),
    Buffer.alloc(65537),
    Buffer.from('{"revision":0,"ops":[]}\n')
  ];
  for(const bytes of cases) {
    assert.throws(()=>m.applyWire(bytes));
    assert.equal(m.snapshot().revision,0);
  }
});

test('NUL, ESC and data-only field-name delimiter tricks fail closed',()=>{
  const m=new SceneTransaction(9,2);
  const before=m.snapshot();
  assert.throws(()=>m.apply(req(0,[op('create',1,null,'hi'+String.fromCharCode(0)+'evil')])),/text quota/);
  assert.throws(()=>m.apply(req(0,[op('create',1,null,String.fromCharCode(27)+'[31m')])),/text quota/);
  // Joining property names with separators is not a safe exact-key check.
  const evil={['id|kind']:1,parent:null,text:'a'};
  assert.throws(()=>m.apply(req(0,[evil])),/wrong fields/);
  assert.deepEqual(m.snapshot(),before);
});

test('256 deterministic mutation/rejection cycles preserve all-or-nothing revisions',()=>{
  const m=new SceneTransaction(9,2);
  for(let index=0;index<256;index++){
    const id=index+1;
    const before=m.snapshot();
    const doomed=[op('create',id,null,'v'+id),op('delete',1000000)];
    assert.throws(()=>m.apply(req(index,doomed,{bytes:1024})),/invalid delete/);
    assert.deepEqual(m.snapshot(),before);
    const result=m.apply(req(index,[op('create',id,null,'v'+id)],{bytes:1024}));
    assert.deepEqual(result,{revision:index+1,nodeCount:index+1});
    assert.equal(m.snapshot().nodes.at(-1).text,'v'+id);
  }
  assert.equal(m.snapshot().revision,256);
  assert.equal(m.snapshot().nodes.length,256);
});

test('inherited toJSON hooks cannot forge byte-size admission or execute getters',()=>{
  const m=new SceneTransaction(9,2);
  const prior=m.snapshot();
  const cases=[Object.prototype,Array.prototype,String.prototype,Number.prototype];
  for(const proto of cases) {
    const previous=Object.getOwnPropertyDescriptor(proto,'toJSON');
    let evaluated=0;
    Object.defineProperty(proto,'toJSON',{configurable:true,get(){
      evaluated++;
      return ()=>[];
    }});
    try {
      assert.throws(()=>m.apply(req(0,[op('create',1,null,'valid')],{bytes:1})),
        /inherited JSON hooks forbidden/);
      assert.throws(()=>m.applyWire(Buffer.from('{"revision":0,"ops":[]}')),
        /inherited JSON hooks forbidden/);
      assert.equal(evaluated,0);
      assert.deepEqual(m.snapshot(),prior);
    } finally {
      if(previous) Object.defineProperty(proto,'toJSON',previous);
      else delete proto.toJSON;
    }
  }
});


test('host revision ceiling agrees with AttoLang policy source',()=>{
  const policy=readFileSync(new URL('../src/transaction_policy.atto',import.meta.url),'utf8');
  assert.match(policy,/revision < 2147483646/);
  assert.equal(MAX_SCENE_REVISION,2147483646);
  assert.equal(can_advance_scene_revision(MAX_SCENE_REVISION-1),true);
  for(const n of [-1,MAX_SCENE_REVISION,MAX_SCENE_REVISION+1,Number.MAX_SAFE_INTEGER])
    assert.equal(can_advance_scene_revision(n),false);
});

test('array subclass toJSON hooks cannot run during transaction byte admission',()=>{
  let called=0;
  class MutantArray extends Array {
    get toJSON() { called++; return ()=>[]; }
  }
  const ops=new MutantArray();
  ops.push(op('create',1,null,'hello'));
  const m=new SceneTransaction(9,2);
  assert.throws(()=>m.apply(req(0,ops)),/array prototype forbidden/);
  assert.equal(called,0);
  assert.equal(m.snapshot().revision,0);
});

test('request/operation and byte buffer proxies fail before their traps run',()=>{
  const m=new SceneTransaction(9,2);
  let invoked=0;
  const trap={get(){invoked++;throw Error('executed');},
    getPrototypeOf(){invoked++;throw Error('executed');},
    ownKeys(){invoked++;throw Error('executed');}};
  const q=new Proxy(req(0,[op('create',1)]),trap);
  assert.throws(()=>m.apply(q),/object required/);
  const mutated=req(0,[new Proxy(op('create',1),trap)]);
  assert.throws(()=>m.apply(mutated),/object required/);
  const forgedWire=new Proxy(Buffer.from('{}'),trap);
  assert.throws(()=>m.applyWire(forgedWire),/wire quota/);
  assert.equal(invoked,0);
  assert.equal(m.snapshot().revision,0);
});


test('proxied operation arrays fail before any length or iterator trap',()=>{
  const m=new SceneTransaction(9,2);
  let called=0;
  const operations=new Proxy([op('create',1)],{
    get(){called++;throw Error('trap evaluated');},
    getPrototypeOf(){called++;throw Error('trap evaluated');}
  });
  assert.throws(()=>m.apply(req(0,operations)),/op quota/);
  assert.equal(called,0);
  assert.equal(m.snapshot().revision,0);
});

test('operation lists with hidden symbols or extended fields reject before custom iterators',()=>{
  const m=new SceneTransaction(9,2);let invoked=0;
  const ops=[op('create',1)];
  ops[Symbol.iterator]=function*(){invoked++;yield op('create',1);};
  assert.throws(()=>m.apply(req(0,ops)),/unexpected array properties/);
  assert.equal(invoked,0);
  const extended=[op('create',1)];extended.secret=true;
  assert.throws(()=>m.apply(req(0,extended)),/unexpected array properties/);
  const hidden=op('create',1);hidden[Symbol('hidden')]=true;
  assert.throws(()=>m.apply(req(0,[hidden])),/wrong fields/);
  assert.equal(m.snapshot().revision,0);
});

test('wire byte views reject subclasses, expandos and shadowed length before getters',()=>{
  const m=new SceneTransaction(9,2);
  const valid=()=>Buffer.from(JSON.stringify({revision:0,
    ops:[op('create',1,null,'ok')]}),'utf8');
  class Bytes extends Uint8Array {}
  assert.throws(()=>m.applyWire(new Bytes(valid())),/wire quota/);
  let calls=0;const shadow=valid();
  Object.defineProperty(shadow,'byteLength',{enumerable:false,configurable:true,
    get(){calls++;return 1;}});
  assert.throws(()=>m.applyWire(shadow),/wire quota/);
  assert.equal(calls,0);
  const extended=valid();extended.extra=1;
  assert.throws(()=>m.applyWire(extended),/wire quota/);
  assert.equal(m.snapshot().revision,0);
  assert.deepEqual(m.applyWire(valid()),{revision:1,nodeCount:1});
});

test('non-enumerable operation entries and fields cannot bypass serialized byte quota',()=>{
  const m=new SceneTransaction(9,2);
  const hiddenOps=[op('create',1,null,'payload')];
  Object.defineProperty(hiddenOps,0,{value:hiddenOps[0],enumerable:false,
    writable:true,configurable:true});
  assert.throws(()=>m.apply(req(0,hiddenOps,{bytes:1024})),/hidden entry|accessor/);
  const hiddenField=op('create',1,null,'payload');
  Object.defineProperty(hiddenField,'text',{value:'payload',enumerable:false});
  assert.throws(()=>m.apply(req(0,[hiddenField],{bytes:1024})),
    /accessor or hidden field/);
  assert.equal(m.snapshot().revision,0);
  assert.equal(m.apply(req(0,[op('create',1,null,'ok')],{bytes:1024})).revision,1);
});
