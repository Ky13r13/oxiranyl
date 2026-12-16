import {test} from 'node:test';
import assert from 'node:assert/strict';
import {energy, fieldPlane, fieldPixels, legendPosition, rgb, separatedView} from '../chemflow/web/studies.js';

test('rotated view resolves end-on bonds without changing the input coordinates', () => {
  const points=[[0,0,0],[1,0,0],[1,2,0],[0,1,3]];
  const original=structuredClone(points);
  const screen=separatedView(points);
  assert.deepEqual(points,original);
  assert.deepEqual(screen,separatedView(points));
  for(const [i,[x,y]] of screen.entries()){
    assert.ok(x>=70&&x<=930&&y>=70&&y<=930);
    for(const [a,b] of screen.slice(i+1))assert.ok(Math.hypot(a-x,b-y)>26);
  }
});

test('YZ slice holds X fixed and puts high Z at the top', () => {
  // Eight samples with value X + 10 Y + 100 Z.
  const grid=[0,1,10,11,100,101,110,111];
  assert.deepEqual([...fieldPlane(grid,2,0,2)], [100,110,0,10]);
  assert.deepEqual([...fieldPlane(grid,2,1,3)], [101,106,111,51,56,61,1,6,11]);
});

test('probe colors saturate at the printed limits and interpolate through zero', () => {
  assert.deepEqual(rgb(-10),rgb(-1.2));
  assert.deepEqual(rgb(40),rgb(30));
  assert.deepEqual(rgb(0),[10,25,49]);
  assert.deepEqual(rgb(2),[44.5,42,95.5]);
});

test('legend expands favorable energies and pins outliers at the endpoints', () => {
  for(const [v,expected] of [[-2,0],[-.6,.16],[0,.32],[15,.66],[30,1],[32,1]]){
    assert.ok(Math.abs(legendPosition(v,false)-expected)<1e-12);
  }
  assert.equal(legendPosition(1.5,true),.5);
  assert.equal(legendPosition(7,true),1);
});

test('zero contour highlights the crossing and leaves original samples intact', () => {
  const plane=Float64Array.from([-1,0,1,-1,0,1,-1,0,1]);
  const copy=plane.slice();
  const raw=fieldPixels(plane,3,false),lines=fieldPixels(plane,3,true);
  assert.deepEqual(plane,copy);
  assert.deepEqual([...raw.slice(16,20)],[...rgb(0),255]);
  assert.ok(lines[16]>raw[16]);
  const flat=new Float64Array(9);
  assert.deepEqual(fieldPixels(flat,3,true),fieldPixels(flat,3,false));
});

test('field raster uses the same saturated color mapping as the legend', () => {
  const values=[-2,-.86,-.5,0,3,10,15,21,34];
  const pixels=fieldPixels(values,3,false);
  assert.deepEqual(pixels,Uint8ClampedArray.from(values.flatMap(v=>[...rgb(v),255])));
});

test('MMFF94 stretch vanishes at equilibrium and penalizes compression more', () => {
  const k=4;
  assert.equal(energy(k,0),0);
  assert.ok(Math.abs(energy(k,.1)-.5*143.9325*4*.01*(1-.2+7/300))<1e-12);
  assert.ok(energy(k,-.1)>energy(k,.1));
  assert.equal(energy(k*2,.1),2*energy(k,.1));
});
