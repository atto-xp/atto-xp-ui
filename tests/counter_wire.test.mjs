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
