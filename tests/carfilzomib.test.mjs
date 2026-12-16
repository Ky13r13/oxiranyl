import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {carfilzomib,covalentGeometry} from '../chemflow/web/research.js';

const tv=JSON.parse(readFileSync(new URL('../chemflow/web/tv20s.json',import.meta.url)));
const run=carfilzomib;

test('saved carfilzomib run preserves the public identity, rank order and same-frame distances',()=>{
  assert.equal(createHash('sha256').update(run.input).digest('hex'),run.hashes['input.smi']);
  assert.equal(run.inchiKey,'BLMPQMFVWMYDKT-NZTKNTHTSA-N');
  assert.equal(run.formula,'C40H57N5O7');
  assert.equal(run.retained,12953);
  const {poses,deposited}=covalentGeometry(tv);
  assert.deepEqual(poses.map(p=>p.score),[-9.182,-9.134,-9.056,-8.966,-8.938]);
  assert.deepEqual(poses.map(p=>[p.ketoneToO47.toFixed(2),p.betaToN53.toFixed(2)]),
    [['11.96','14.43'],['2.45','0.26'],['15.96','17.24'],['13.19','15.34'],['16.35','18.47']]);
  assert.deepEqual(deposited.map(g=>g.distance.toFixed(2)),['1.38','1.48']);
  assert.ok(run.bonds.every(pair=>pair.every(i=>i>=0&&i<52)));
  assert.ok(run.poses.every(p=>p.atoms.length===52));
});

test('reject wrong reference, missing deposited ring edge and swapped epoxide mapping',()=>{
  assert.throws(()=>covalentGeometry({...tv,sha256:'unverified'}),/reference/);
  const bonds=tv.bonds.filter(pair=>!pair.includes(tv.names.indexOf('N53')));
  assert.throws(()=>covalentGeometry({...tv,bonds}),/connectivity/);
  const {alpha,beta}=run.warhead;
  assert.throws(()=>covalentGeometry(tv,{...run,warhead:{...run.warhead,alpha:beta,beta:alpha}}),/atom map/);
});
