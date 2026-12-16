import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {proteinModel,ribbon} from '../chemflow/web/protein.js';
import {contacts} from '../chemflow/web/pocket.js';
import {renderScale} from '../chemflow/web/viewer.js';
import {tailDiagram} from '../chemflow/web/studies.js';

const read=name=>JSON.parse(readFileSync(new URL('../chemflow/web/'+name+'.json',import.meta.url),'utf8'));

test('pixel density stays high on laptops, high DPI screens and large monitors',()=>{
  assert.equal(renderScale(870,640,1),2);
  assert.equal(renderScale(800,700,2.5),2.5);
  assert.ok(renderScale(3840,2160,1)>=1);
});

test('cartoons break on chain, numbering and spatial gaps',()=>{
  const data={ranges:[],rows:[['A',1,1],['A',2,4],['A',3,12],['A',5,15],['B',6,16],['B',7,19]]
    .map(([chain,n,x])=>[chain,n,'NCCO',...[(x-1),0,0,x,0,0,x+1,0,0,x+1,1,0].map(v=>v*1000)])};
  const model=proteinModel(data);
  assert.deepEqual(model.chains.map(r=>r.length),[2,2]);
  const strip=ribbon(model.chains[0],8);
  assert.equal(strip.length,9);
  assert.ok(strip.every(s=>s.center[0]>=1&&s.center[0]<=4));
});

test('8P0T display uses deposited secondary structure, excludes X5C and matches every CA',()=>{
  const display=read('protein-display')['8p0t'],report=read('tv-results');
  assert.equal(display.sha256,report.sha256);
  assert.equal(display.ranges.filter(r=>r[3]==='H').length,160);
  assert.equal(display.ranges.filter(r=>r[3]==='E').length,318);
  const {chains,atoms}=proteinModel(display);
  assert.equal(new Set(chains.map(a=>a[0].chain)).size,28);
  assert.equal(atoms.length,47550);
  assert.deepEqual(chains.flatMap(c=>c.map(r=>[r.chain,r.number,r.CA])),report.backbone);
  for(const chain of chains){
    const strip=ribbon(chain,3);
    assert.ok(strip.every(s=>s.left.concat(s.right,s.normal).every(Number.isFinite)));
    assert.ok(strip.every(s=>s.half>0));
  }
});

test('five fixed terminal edits and reference have traceable scores and intact coordinates',()=>{
  const tv=read('tv-results'),deposition=read('tv20s');
  assert.equal(tv.sha256,deposition.sha256);
  assert.deepEqual([tv.entry,tv.chain,tv.reference],['8P0T','L','DA']);
  const da=deposition.sites.find(s=>s.component==='DA');
  const ref=tv.scaffold.map(name=>da.xyz[deposition.names.indexOf(name)]);
  assert.equal(ref.length,44);
  assert.equal(new Set(tv.scaffold).size,44);
  const variants=tv.variants;
  for(const [key,n] of Object.entries({parent:50,plusC:51,minusC:49,plusF:51,plusO:51})){
    const v=variants[key];
    assert.equal(v.atoms.length,n);
    assert.equal(v.atoms[0],{plusO:'O',plusF:'F'}[key]||'C');
    assert.ok(tailDiagram(key).includes('svg'));
    for(const bond of v.bonds)assert.ok(bond.every(i=>i>=0&&i<n));
    assert.deepEqual(v.runs.map(r=>r.seed).sort(),[17001,17002,17003]);
    for(const run of v.runs){
      assert.ok(v.runs[0].score<=run.score);
      assert.equal(run.xyz.length,n);
      const xyz=run.xyz.slice(n===51?1:0,n-6);
      const scaffold=ref.slice(n===49?1:0);
      const flipped=scaffold.slice(0,-5).concat(scaffold.slice(-5).reverse());
      const distance=pts=>Math.sqrt(pts.reduce((sum,p,i)=>sum+p.reduce((s,x,j)=>s+(x-xyz[i][j])**2,0),0)/pts.length);
      assert.ok(Math.abs(Math.min(distance(scaffold),distance(flipped))-run.rmsd)<.000051);
      assert.ok(contacts(tv.residues,run.xyz).length>0);
    }
  }
  assert.ok(variants.parent.runs.every(r=>r.rmsd>2));
  assert.equal(variants.parent.runs[0].seed,17003);
  assert.equal(tv.backbone.length,6130);
});
