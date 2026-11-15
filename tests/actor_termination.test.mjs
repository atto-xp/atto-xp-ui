import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneTransaction} from '../lib/scene_transaction.mjs';

const make=()=>new SceneTransaction(5,7);
const add=(revision=0)=>({scene:5,actor:7,revision,bytes:128,
  ops:[{kind:'create',id:1,parent:null,text:'ready'}]});
const event=revision=>({scene:5,actor:7,revision,actorCapability:true});

test('trusted actor termination fences queued callbacks without closing a scene',()=>{
  const ui=make();
  assert.equal(ui.admitEvent(event(0)),true);
  assert.deepEqual(ui.apply(add()),{revision:1,nodeCount:1});
  assert.equal(ui.admitEvent(event(1)),true);
  const before=ui.snapshot();
  assert.equal(ui.terminateActor(7),true);
  assert.equal(ui.terminateActor(7),false);
  assert.equal(ui.admitEvent(event(1)),false);
  assert.equal(ui.admitEvent(event(0)),false);
  assert.throws(()=>ui.apply({...add(),revision:1}),/closed/);
  assert.throws(()=>ui.applyWire(Buffer.from(
    JSON.stringify({revision:1,ops:[]}))),/closed/);
  // Supervisor revocation does not fabricate scene deletion or commits.
  assert.deepEqual(ui.snapshot(),before);
  ui.close();
  assert.equal(ui.snapshot().closed,true);
  assert.equal(ui.snapshot().nodes.length,0);
});

test('no first grant or initial commit is needed for termination',()=>{
  const ui=make();
  assert.equal(ui.terminateActor(7),true);
  assert.equal(ui.admitEvent(event(0)),false);
  assert.throws(()=>ui.apply(add()),/closed/);
  assert.equal(ui.snapshot().revision,0);
  assert.equal(ui.snapshot().nodes.length,0);
});

test('wrong supervisor actor ID cannot terminate another actor',()=>{
  const ui=make();
  for(const id of [0,-1,3,1.5,Number.MAX_SAFE_INTEGER+1])
    assert.throws(()=>ui.terminateActor(id),/wrong actor/);
  assert.equal(ui.admitEvent(event(0)),true);
  assert.equal(ui.terminateActor(7),true);
});

test('host-managed termination affects only that instance and scene',()=>{
  const first=new SceneTransaction(5,7);
  const peer=new SceneTransaction(5,8);
  const other=new SceneTransaction(6,7);
  assert.equal(first.terminateActor(7),true);
  assert.equal(first.admitEvent(event(0)),false);
  assert.equal(peer.admitEvent({scene:5,actor:8,revision:0,
    actorCapability:true}),true);
  assert.equal(other.admitEvent({scene:6,actor:7,revision:0,
    actorCapability:true}),true);
  assert.equal(peer.apply({scene:5,actor:8,revision:0,bytes:128,
    ops:[{kind:'create',id:1,parent:null,text:'peer'}]}).revision,1);
});

test('no forged actor capability or reentrant queued event can revive termination',()=>{
  const ui=make();
  assert.equal(ui.terminateActor(7),true);
  for(const eventValue of [
    event(0),{...event(0),actorCapability:false},
    {...event(0),actorCapability:1},
    {...event(0),revision:1}
  ]) assert.equal(ui.admitEvent(eventValue),false);
  const forged=event(0);let executed=0;
  Object.defineProperty(forged,'actorCapability',{enumerable:true,
    get(){executed++;return true;}});
  assert.throws(()=>ui.admitEvent(forged),/accessor/);
  assert.equal(executed,0);
});
