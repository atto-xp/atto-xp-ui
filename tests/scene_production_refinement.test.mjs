/* Exhaustively compare real HOST SceneTransaction against a small independent
 * 2-node reference state machine. 14^4=38416 ordered sequences, including wire
 * admission, atomic rollback and close. Not a native renderer/AttoLang guest.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneTransaction} from '../lib/scene_transaction.mjs';

const events = ['create-root','create-child','update-root','delete-child',
  'delete-root','invalid-tail','stale','wrong-actor','close','terminate',
  'queued-current','queued-stale','queued-denied','create-root-direct'];
const op=(kind,id,parent=null,text='')=>({kind,id,parent,text});
const req=(revision,ops,extra={})=>({scene:9,actor:2,revision,bytes:4096,ops,...extra});
const initial=()=>({revision:0,closed:false,terminated:false,nodes:new Map()});
function represented(s) {
  return [...s.nodes.entries()].map(([id,node])=>({id,parent:node.parent,text:node.text}));
}
function assert_state(native,s) {
  assert.deepEqual(native.snapshot(),{
    scene:9,revision:s.revision,closed:s.closed,nodes:represented(s)
  });
}
function step(native,s,event,step_no) {
  const old=native.snapshot();
  if(event==='close'){
    native.close();
    s.closed=true;
    s.nodes.clear();
    assert_state(native,s);
    return;
  }
  if(event==='terminate'){
    const accepted=!s.closed&&!s.terminated;
    assert.equal(native.terminateActor(2),accepted,'termination acceptance');
    if(accepted)s.terminated=true;
    assert_state(native,s);
    return;
  }
  if(event.startsWith('queued-')){
    const current=event!=='queued-stale',granted=event!=='queued-denied';
    const actual=native.admitEvent({scene:9,actor:2,
      revision:current?s.revision:s.revision+1,actorCapability:granted});
    assert.equal(actual,!s.closed&&!s.terminated&&current&&granted,
      'queued event admission '+event+' at trace step '+step_no);
    assert.deepEqual(native.snapshot(),old,'queued event must be read-only');
    return;
  }
  let ops,valid=false,wire=false,changes={};
  switch(event){
    case 'create-root':
      valid=!s.nodes.has(1);
      ops=[op('create',1,null,'root')]; wire=true;
      break;
    case 'create-root-direct':
      valid=!s.nodes.has(1);
      ops=[op('create',1,null,'root')]; break;
    case 'create-child':
      valid=s.nodes.has(1) && !s.nodes.has(2);
      ops=[op('create',2,1,'child')]; break;
    case 'update-root':
      valid=s.nodes.has(1);
      ops=[op('update',1,null,'edited')]; break;
    case 'delete-child':
      valid=s.nodes.has(2);
      ops=[op('delete',2)]; break;
    case 'delete-root':
      valid=s.nodes.has(1) && !s.nodes.has(2);
      ops=[op('delete',1)]; break;
    case 'invalid-tail':
      ops=[op('create',3,null,'temporary'),op('delete',999)];
      break;
    case 'stale':
      ops=[op('create',3,null,'stale')];
      changes={revision:s.revision+1};
      break;
    case 'wrong-actor':
      ops=[op('create',3,null,'wrong')];
      changes={actor:99};
      break;
    default: throw Error(event);
  }
  valid &&= !s.closed && !s.terminated;
  const command=req(s.revision,ops,changes);
  const invoke=()=>{
    if(wire){
      const bytes=Buffer.from(JSON.stringify({revision:s.revision,ops}),'utf8');
      return native.applyWire(bytes);
    }
    return native.apply(command);
  };
  if(!valid){
    assert.throws(invoke,undefined,'rejected '+event+' at trace step '+step_no);
    assert.deepEqual(native.snapshot(),old,'rejected batch must rollback');
  } else {
    const result=invoke();
    if(event==='create-root'||event==='create-root-direct')s.nodes.set(1,{parent:null,text:'root'});
    else if(event==='create-child')s.nodes.set(2,{parent:1,text:'child'});
    else if(event==='update-root')s.nodes.set(1,{parent:null,text:'edited'});
    else if(event==='delete-child')s.nodes.delete(2);
    else if(event==='delete-root')s.nodes.delete(1);
    s.revision++;
    assert.deepEqual(result,{revision:s.revision,nodeCount:s.nodes.size});
  }
  assert_state(native,s);
}

test('38416 length-four real scene transactions refine independent host model',()=>{
  const total=events.length**4;
  assert.equal(total,38416);
  let commits=0,denials=0,closed=0;
  for(let trace=0;trace<total;trace++){
    let cursor=trace;
    const actual=new SceneTransaction(9,2);
    const model=initial();
    for(let step_no=0;step_no<4;step_no++){
      const event=events[cursor%events.length];
      cursor=Math.floor(cursor/events.length);
      const prev=model.revision;
      step(actual,model,event,step_no);
      if(model.revision!==prev)commits++;
      else if(event==='close')closed++;
      else denials++;
    }
  }
  assert.ok(commits>200 && denials>200 && closed>0);
  console.log('SCENE_HOST_REFINEMENT_PASS traces='+total+' transitions='+total*4);
});
