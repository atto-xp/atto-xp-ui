// Run exact single-guard production mutations, not syntax-error witnesses.
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const path='lib/scene_transaction.mjs';
const original=readFileSync(path,'utf8');
const apply="  apply(request) {\n    if (this.#closed || this.#actorTerminated) fail('closed');";
const gate='return !this.#closed && !this.#actorTerminated &&';
const cases=[
  ['apply_close',apply,"  apply(request) {\n    if (this.#actorTerminated) fail('closed');",'rejected create-root-direct'],
  ['apply_termination',apply,"  apply(request) {\n    if (this.#closed) fail('closed');",'rejected create-root-direct'],
  ['event_close',gate,'return !this.#actorTerminated &&','queued event admission'],
  ['event_termination',gate,'return !this.#closed &&','queued event admission'],
  ['event_grant',"field(fields,'actorCapability')===true &&",'true &&','queued event admission'],
  ['event_revision',"field(fields,'revision')===this.#revision;",'true;','queued event admission'],
];
try {
  for (const [name,needle,replacement,witness] of cases) {
    assert.equal(original.split(needle).length,2,'nonunique mutation anchor '+name);
    writeFileSync(path,original.replace(needle,()=>replacement));
    const run=spawnSync(process.execPath,['--test','tests/scene_production_refinement.test.mjs'],
      {encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024});
    assert.equal(run.error,undefined,'mutation process error '+name);
    const out=run.stdout+'\n'+run.stderr;
    if (run.status!==1||!(out.includes('not ok 1 - 38416 length-four real scene transactions')||
        out.includes('✖ 38416 length-four real scene transactions'))||
        !out.includes('ERR_ASSERTION')||!out.includes(witness)){
      console.error(out);
      throw Error('missing executed refinement counterexample '+name);
    }
    console.log('KILLED '+name);
  }
} finally {
  writeFileSync(path,original);
}
assert.equal(readFileSync(path,'utf8'),original);
