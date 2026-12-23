// Finite-state refinement check against the REAL host SceneTransaction class.
// This is not renderer, native ABI, or compiled AttoLang guest evidence.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SceneTransaction} from '../lib/scene_transaction.mjs';

const events=[
  'create-root','create-child','update-child','delete-child',
  'delete-root','missing-parent','duplicate-id','wrong-owner',
  'stale-revision','close','invalid-text'
];
const init=()=>({revision:0,closed:false,nodes:[]});
const mutationSource=readFileSync(new URL('../lib/scene_transaction.mjs',import.meta.url),'utf8');
function request(s,event) {
  const root={kind:'create',id:1,parent:null,text:'root'};
  const one={
    'create-root':[root],
    'create-child':[{kind:'create',id:2,parent:1,text:'child'}],
    'update-child':[{kind:'update',id:2,parent:1,text:'changed'}],
    'delete-child':[{kind:'delete',id:2,parent:null,text:''}],
    'delete-root':[{kind:'delete',id:1,parent:null,text:''}],
    'missing-parent':[{kind:'create',id:3,parent:9,text:'orphan'}],
    'duplicate-id':[root,{kind:'create',id:1,parent:null,text:'duplicate'}],
    'wrong-owner':[root],
    'stale-revision':[root],
    'invalid-text':[{kind:'create',id:4,parent:null,text:'\uD800'}]
  }[event];
  return {scene:event==='wrong-owner'?99:9,actor:2,
    revision:event==='stale-revision'?s.revision+1:s.revision,
    bytes:1024,ops:one};
}
// Independent value-based oracle: no SceneTransaction implementation reused.
function reference(s,event) {
  if(event==='close') return {accepted:true,next:{revision:s.revision,closed:true,nodes:[]}};
  const r=request(s,event);
  if(s.closed||r.scene!==9||r.actor!==2||r.revision!==s.revision)
    return {accepted:false,next:s};
  const stage=new Map(s.nodes.map(n=>[n.id,{parent:n.parent,text:n.text}]));
  const touched=new Set();
  for(const op of r.ops) {
    if(touched.has(op.id))return {accepted:false,next:s};
    touched.add(op.id);
    if(op.kind==='create') {
      if(stage.has(op.id)||!Number.isSafeInteger(op.id)||op.id<=0||
         (op.parent!==null&&(!Number.isSafeInteger(op.parent)||op.parent<=0))||
         op.text.includes('\uD800'))return {accepted:false,next:s};
      stage.set(op.id,{parent:op.parent,text:op.text});
    } else if(op.kind==='update') {
      const current=stage.get(op.id);
      if(!current||op.parent!==current.parent)return {accepted:false,next:s};
      stage.set(op.id,{parent:op.parent,text:op.text});
    } else if(op.kind==='delete') {
      if(!stage.has(op.id))return {accepted:false,next:s};
      stage.delete(op.id);
    }
  }
  for(const [id,node] of stage) {
    const visited=new Set([id]);
    let parent=node.parent;
    while(parent!==null) {
      if(visited.has(parent)||!stage.has(parent))return {accepted:false,next:s};
      visited.add(parent);
      parent=stage.get(parent).parent;
    }
  }
  return {accepted:true,next:{
    revision:s.revision+1,closed:false,
    nodes:[...stage].map(([id,node])=>({id,parent:node.parent,text:node.text}))
  }};
}
function verifyTrace(Ctor,sequence) {
  const actual=new Ctor(9,2);
  let state=init();
  for(const event of sequence) {
    const expected=reference(state,event);
    let accepted=true;
    try {
      if(event==='close')actual.close();
      else actual.apply(request(state,event));
    } catch(error) {
      if(!(error instanceof TypeError))throw error;
      accepted=false;
    }
    assert.equal(accepted,expected.accepted,
      'acceptance mismatch for '+sequence.join('/'));
    state=expected.next;
    const seen=actual.snapshot();
    assert.deepEqual({revision:seen.revision,closed:seen.closed,nodes:seen.nodes},
      state,'state mismatch for '+sequence.join('/'));
  }
}
function explore(Ctor,depth) {
  let checked=0;
  const recurse=path=>{
    verifyTrace(Ctor,path);
    checked++;
    if(path.length===depth)return;
    for(const event of events)recurse([...path,event]);
  };
  recurse([]);
  return checked;
}
// Every prefix of every length <=4 over 11 commands is checked.
// Exhaustive over the documented *bounded* alphabet, not arbitrary inputs.
const checked=explore(SceneTransaction,4);
assert.ok(checked>=16000,'insufficient bounded trace exploration');
async function expectMutantKilled(from,to,name,occurrences=1) {
  assert.equal(mutationSource.split(from).length,occurrences+1,
    'reviewed production guard must occur exactly '+occurrences+' times: '+name);
  const source=mutationSource.split(from).join(to);
  const url='data:text/javascript;base64,'+Buffer.from(source).toString('base64');
  const {SceneTransaction:Mutated}=await import(url);
  let killed=false;
  try {explore(Mutated,3);}
  catch(error) {
    if(error instanceof assert.AssertionError &&
       error.message.includes('mismatch')) killed=true;
    else throw error; // Parse/import/runtime failure is NOT a kill.
  }
  assert.ok(killed,'source mutation survived: '+name);
}
await expectMutantKilled("if (this.#closed || this.#actorTerminated) fail('closed');",
  "if (false) fail('closed');",'closed-scene-bypass',2);
await expectMutantKilled("field(req,'revision')!==this.#revision",
  'false','stale-revision-bypass');
console.log(JSON.stringify({classification:'HOST_SOURCE_REFINEMENT',
  traces:checked,realSourceMutantsKilled:2,
  attoGuest:'NOT_EXECUTED',renderer:'NOT_EXECUTED'}));
