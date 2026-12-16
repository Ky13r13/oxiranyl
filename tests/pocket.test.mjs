import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contacts, proteinGeometry, sample, camera, composite, poseDensity} from '../chemflow/web/pocket.js';
import {bestTrial, includedPoses, poseScale} from '../chemflow/web/studies.js';
import {turn} from '../chemflow/web/viewer.js';

test('each pose contributes once and the selected outlier never changes the leader cloud',()=>{
  const a={score:-10,xyz:[[0,0,0],[0,0,0]]},b={score:-6,xyz:[[0,0,0]]};
  const runs=[{poses:[a,b]}],scale=poseScale(runs);
  const v=poseDensity([a,b],scale),center=(v.density.length-1)/2;
  assert.equal(v.density[center],2);
  assert.equal(v.weighted[center]/v.density[center],.5);
  assert.equal(v.density[0],0);
  assert.deepEqual(includedPoses(runs,b,'leaders',true),[a]);
  assert.deepEqual(includedPoses(runs,b,'single',true),[b]);
  const view=camera([[1,0,0],[0,1,0],[0,0,1]],[0,0,0],1,2,2);
  function draw(opacity){
    const image={pixels:new Uint8ClampedArray(16),depth:new Float32Array(4).fill(-Infinity)};
    composite(image,2,2,view,1,v,v.density,v.table,{mode:'poses',opacity});
    return [...image.pixels.slice(12)];
  }
  assert.deepEqual(draw(.4).slice(0,3),[194,149,255]);
  assert.equal(draw(0)[3],0);
  assert.ok(draw(.3)[3]<draw(.8)[3]&&draw(.8)[3]<255);
});

test('best so far is selected by score without looking ahead or choosing by RMSD',()=>{
  const runs=[-2,-1,-3,-3].map((score,i)=>({poses:[{score,rmsd:4-i}]}));
  assert.deepEqual(runs.map((_,i)=>bestTrial(runs,i)),[0,0,2,2]);
});

test('different chains are never joined by a peptide or backbone trace',()=>{
  const a={chain:'A',number:1,atoms:{CA:[0,0,0],C:[1.3,0,0]}};
  const b={chain:'B',number:2,atoms:{CA:[3.8,0,0],N:[2.5,0,0]}};
  const model=proteinGeometry([a,b]);
  assert.equal(model.traces.length,2);
  assert.equal(model.edges.length,2);
});

test('contacts choose one nearest heavy-atom pair per residue, inclusive at 4 Å',()=>{
  const rows=contacts([{atoms:{CA:[4,0,0]}},{atoms:{CA:[-4.001,0,0]}},
    {atoms:{CA:[0,3,0],O:[0,9,0]}}],[[0,0,0],[0,10,0]]);
  assert.deepEqual(rows.map(r=>[r.atom,r.index,r.distance]),[['O',1,1],['CA',0,4]]);
});

test('chain trace crosses consecutive alpha carbons and stops at a residue gap',()=>{
  const residue=(number,x)=>({number,atoms:{N:[x-1.3,0,0],CA:[x,0,0],C:[x+1.3,0,0]}});
  const {edges,traces}=proteinGeometry([residue(1,0),residue(2,3.8),residue(4,7.6)]);
  assert.deepEqual(traces.map(t=>t.length),[9,1]);
  assert.deepEqual(traces[0].at(-1).point,[3.8,0,0]);
  assert.equal(edges.length,7);
  assert.deepEqual(edges.filter(([a,b])=>a.residue!==b.residue).map(([a,b])=>[a.name,b.name]),[['C','N']]);
});

test('trilinear sampling uses X fastest, includes the last face and excludes the exterior',()=>{
  const grid=[-2,-1,8,9,98,99,108,109];
  assert.equal(sample(grid,2,0,0,0),-2);
  assert.equal(sample(grid,2,1,1,1),109);
  assert.equal(sample(grid,2,.25,.5,.75),78.25);
  assert.ok(Number.isNaN(sample(grid,2,.5,1.01,0)));
});

test('rotating camera reconstructs original world coordinates from its ray axes',()=>{
  const basis=[[1,0,0],[0,1,0],[0,0,1]].map(v=>turn(v,.7,-.2));
  const view=camera(basis,[4,5,6],10,240,170);
  const {x,y,z}=view.project([1,7,10]);
  const [u,v,w]=view.axes;
  for(const [i,d] of [-3,2,4].entries()){
    assert.ok(Math.abs((x-120)*u[i]+(85-y)*v[i]+z*w[i]-10*d)<1e-10);
  }
});

test('volume and slice respect foreground depth, cutoff and opacity',()=>{
  const view=camera([[0,0,1],[1,0,0],[0,1,0]],[0,0,0],1,2,2);
  const d={grid_size:3,spacing:1,grid_center:[0,0,0]};
  function draw(mode,z,limit=-.4,opacity=1){
    const image={pixels:new Uint8ClampedArray(16),depth:new Float32Array(4).fill(z)};
    composite(image,2,2,view,1,d,Array(27).fill(-.5),[10,40,80],{mode,opacity,limit,slice:1});
    return [...image.pixels.slice(12)];
  }
  for(const layer of ['cloud','slice']){
    assert.deepEqual(draw(layer,3),[0,0,0,0]);
    assert.deepEqual(draw(layer,-Infinity).slice(0,3),[10,40,80]);
    assert.equal(draw(layer,-Infinity,-.4,0)[3],0);
  }
  assert.equal(draw('cloud',-Infinity,-.6)[3],0);
  assert.equal(draw('slice',.5)[3],0);
  assert.equal(draw('slice',-.5)[3],255);
});
