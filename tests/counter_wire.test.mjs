import test from 'node:test';
import assert from 'node:assert/strict';
import {CounterWire,encodeCounterOps} from '../lib/counter_wire.mjs';
test('ABI wire (LE int32 5 bytes) runs ADD 40 ADD 2 = 42',()=>{
 const data=encodeCounterOps([[1,40],[1,2]]);
 assert.deepEqual([...data],[1,40,0,0,0,1,2,0,0,0]);
 const model=new CounterWire();
 assert.deepEqual(model.submit(data,0,1),{
   value:42,revision:1,lastRequest:1,closed:false
 });
});
test('SET and RESET use the same native opcode contract',()=>{
 const m=new CounterWire();
 assert.equal(m.submit(encodeCounterOps([[2,100],[1,-58]]),0,1).value,42);
 assert.equal(m.submit(encodeCounterOps([[3,0],[1,42]]),1,2).value,42);
});
test('invalid final command never commits valid prefix nor revision',()=>{
 const m=new CounterWire();
 m.submit(encodeCounterOps([[1,42]]),0,1);
 const prior=m.snapshot();
 const ops=encodeCounterOps(Array.from({length:256},()=>[1,1]));
 ops[255*5]=99;
 assert.throws(()=>m.submit(ops,1,2),/opcode/);
 assert.deepEqual(m.snapshot(),prior);
});
test('quota, replay, malformed, signed overflow and close denied',()=>{
 const m=new CounterWire();
 assert.throws(()=>m.submit(new Uint8Array([1,1]),0,1),/quota/);
 assert.throws(()=>m.submit(encodeCounterOps([[1,1000001]]),0,1),/quota/);
 assert.equal(m.snapshot().revision,0);
 m.submit(encodeCounterOps([[1,42]]),0,1);
 assert.throws(()=>m.submit(encodeCounterOps([[1,0]]),1,1),/replay/);
 assert.throws(()=>m.submit(encodeCounterOps([[1,0]]),0,2),/revision/);
 assert.throws(()=>encodeCounterOps([[3,7]]),/opcode/);
 m.close();
 assert.throws(()=>m.submit(encodeCounterOps([[1,1]]),1,2),/closed/);
});
test('dense data-only operation array rejects getter and sparse input',()=>{
 const ops=[[1,40]];let invoked=0;
 Object.defineProperty(ops,0,{enumerable:true,configurable:true,
   get(){invoked++;return [1,40];}});
 assert.throws(()=>encodeCounterOps(ops),/operation/);
 assert.equal(invoked,0);
 assert.throws(()=>encodeCounterOps(new Array(1)),/operation/);
});

test('operation encoder rejects proxy tuples, accessors, extras and hidden symbols',()=>{
  let traps=0;
  const trap={get(){traps++;throw Error('get trap');},
    getPrototypeOf(){traps++;throw Error('prototype trap');},
    ownKeys(){traps++;throw Error('ownKeys trap');}};
  assert.throws(()=>encodeCounterOps(new Proxy([[1,1]],trap)),/operation/);
  assert.throws(()=>encodeCounterOps([new Proxy([1,1],trap)]),/operation/);
  assert.equal(traps,0);
  let called=0;const accessor=[[1,1]];
  Object.defineProperty(accessor[0],0,{enumerable:true,configurable:true,
    get(){called++;return 1;}});
  assert.throws(()=>encodeCounterOps(accessor),/operation/);
  assert.equal(called,0);
  const extra=[[1,1]];extra[0].extra=true;
  assert.throws(()=>encodeCounterOps(extra),/operation/);
  const hidden=[[1,1]];hidden[Symbol('hidden')]=1;
  assert.throws(()=>encodeCounterOps(hidden),/operation/);
});

test('submit rejects subclass, expando and shadowed byte views without traps',()=>{
  const m=new CounterWire();
  class Bytes extends Uint8Array {}
  assert.throws(()=>m.submit(new Bytes(encodeCounterOps([[1,1]])),0,1),/invalid byte/);
  let calls=0;const shadow=encodeCounterOps([[1,1]]);
  Object.defineProperty(shadow,'byteLength',{enumerable:false,configurable:true,
    get(){calls++;return 5;}});
  assert.throws(()=>m.submit(shadow,0,1),/invalid byte/);
  assert.equal(calls,0);
  const extended=encodeCounterOps([[1,1]]);extended.extra=1;
  assert.throws(()=>m.submit(extended,0,1),/invalid byte/);
  let traps=0;
  const proxied=new Proxy(encodeCounterOps([[1,1]]),{
    get(){traps++;throw Error('get trap');},
    getPrototypeOf(){traps++;throw Error('prototype trap');},
    ownKeys(){traps++;throw Error('ownKeys trap');}
  });
  assert.throws(()=>m.submit(proxied,0,1),/invalid byte/);
  assert.equal(traps,0);
  assert.equal(m.snapshot().revision,0);
  assert.equal(m.submit(encodeCounterOps([[1,1]]),0,1).value,1);
});

test('non-enumerable wire operation entries and tuple operands are rejected',()=>{
  const hidden=[ [1,1] ];
  Object.defineProperty(hidden,0,{value:hidden[0],enumerable:false,
    writable:true,configurable:true});
  assert.throws(()=>encodeCounterOps(hidden),/sparse\/extended|operation/);
  const tuple=[1,1];
  Object.defineProperty(tuple,1,{value:1,enumerable:false,writable:true,configurable:true});
  assert.throws(()=>encodeCounterOps([tuple]),/operation/);
  assert.deepEqual(encodeCounterOps([[1,1]]), Buffer.from([1,1,0,0,0]));
});

test('outer and nested proxy traps are rejected without any trap invocation',()=>{
  for(const trap of ['get','ownKeys','getOwnPropertyDescriptor','getPrototypeOf']){
    let hits=0;
    const handler={
      [trap](){hits++;throw new Error('UNTRUSTED_PROXY_TRAP_EXECUTED');}
    };
    const outer=new Proxy([[1,42]],handler);
    const nested=new Proxy([1,42],handler);
    assert.throws(()=>encodeCounterOps(outer),/proxy operation list denied/);
    assert.throws(()=>encodeCounterOps([nested]),/operation must be/);
    assert.equal(hits,0,'proxy '+trap+' triggered during validation');
  }
  for(const input of [
    Proxy.revocable([[1,42]],{}),
    Proxy.revocable([1,42],{})
  ]) {
    input.revoke();
    if(input===undefined) throw Error('invalid test fixture');
    // A revoked Proxy must fail closed without touching its properties.
    assert.throws(()=>encodeCounterOps(input.proxy),/proxy operation list denied/);
    assert.throws(()=>encodeCounterOps([input.proxy]),/operation must be/);
  }
});

test('deterministic 256-seed bounded wire differential and last-op rollback corpus',()=>{
  let state=0x9e3779b9;
  const rnd=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};
  for(let seed=0;seed<256;seed++){
    const len=1+(rnd()%256), ops=[];
    let expected=0;
    for(let i=0;i<len;i++){
      const value=(rnd()%2001)-1000;
      const op=1+(rnd()%3);
      const operand=op===3?0:value;
      ops.push([op,operand]);
      if(op===1)expected+=operand;
      else if(op===2)expected=operand;
      else expected=0;
    }
    const model=new CounterWire();
    const valid=encodeCounterOps(ops);
    assert.equal(valid.byteLength,5*len);
    assert.equal(model.submit(valid,0,1).value,expected);
    const before=model.snapshot();
    const invalid=Buffer.from(valid);
    invalid[invalid.length-5]=255;
    assert.throws(()=>model.submit(invalid,1,2),/unknown opcode/);
    assert.deepEqual(model.snapshot(),before);
    assert.throws(()=>model.submit(valid,1,1),/replayed request/);
    assert.deepEqual(model.snapshot(),before);
  }
});

test('counter wire submits direct typed arrays without reading hostile accessors',()=>{
  const bytes=new Uint8Array(encodeCounterOps([[1,42]]));
  let reads=0;
  for(const key of ['byteLength','buffer','byteOffset',Symbol.iterator]){
    Object.defineProperty(bytes,key,{configurable:true,get(){
      reads++; throw Error('INTRINSIC_BYTE_ACCESSOR_BYPASSED');
    }});
  }
  const model=new CounterWire();
  assert.equal(model.submit(bytes,0,1).value,42);
  assert.equal(reads,0,'caller accessor ran during wire validation');
});

test('counter wire rejects proxies and revoked buffers before property traps',()=>{
  const data=encodeCounterOps([[1,42]]);
  for(const trap of ['getPrototypeOf','get','getOwnPropertyDescriptor']){
    let hits=0;
    const proxy=new Proxy(new Uint8Array(data),{[trap](){hits++;throw Error('PROXY_BYTE_TRAP');}});
    const m=new CounterWire();
    assert.throws(()=>m.submit(proxy,0,1),/proxy byte input denied/);
    assert.equal(hits,0);
    assert.equal(m.snapshot().revision,0);
  }
  const revoked=Proxy.revocable(new Uint8Array(data),{});
  revoked.revoke();
  assert.throws(()=>new CounterWire().submit(revoked.proxy,0,1),/proxy byte input denied/);
});

test('rejects foreign typed-array kinds, subclasses and shared input storage',()=>{
  const bytes=encodeCounterOps([[1,42]]);
  assert.throws(()=>new CounterWire().submit(new Int8Array(bytes),0,1),/unsupported typed-array subclass/);
  class GuestBytes extends Uint8Array {}
  assert.throws(()=>new CounterWire().submit(new GuestBytes(bytes),0,1),/unsupported typed-array subclass/);
  if(typeof SharedArrayBuffer!=='undefined'){
    const mem=new SharedArrayBuffer(bytes.length);
    new Uint8Array(mem).set(bytes);
    assert.throws(()=>new CounterWire().submit(new Uint8Array(mem),0,1),/shared byte storage denied/);
  }
  const padded=new Uint8Array(bytes.length+6);
  padded.set(bytes,3);
  assert.equal(new CounterWire().submit(padded.subarray(3,3+bytes.length),0,1).value,42);
});
