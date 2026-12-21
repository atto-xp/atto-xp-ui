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
