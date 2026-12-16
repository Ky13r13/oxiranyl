import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {concentration, observations, evidenceMarkdown} from '../chemflow/web/lab.js';

test('solubility keeps reports separate and never substitutes a nearby temperature',()=>{
  const rows=[{solvent:'water',temperature_K:298.15},{solvent:'ethanol',temperature_K:298.15},
    {solvent:'ethanol',temperature_K:298.15},{solvent:'ethanol',temperature_K:298.2}];
  assert.equal(observations(rows,'ethanol','298.15').length,2);
  assert.equal(observations(rows,'','298.15').length,3);
  assert.equal(observations(rows,'water','298.2').length,0);
  assert.equal(observations(rows,'','').length,4);
});

test('mass uses grams per mole and the source solvent-volume basis, with missing values preserved',()=>{
  const row={mole_fraction:0.01,mol_per_L_solvent:0.25};
  assert.equal(concentration(row,'fraction',120),0.01);
  assert.equal(concentration(row,'molar',120),0.25);
  assert.equal(concentration(row,'mass',120),30);
  assert.equal(concentration({...row,mol_per_L_solvent:null},'mass',120),null);
});

test('the downloadable snapshot and the project report agree',()=>{
  const report=readFileSync(new URL('../docs/validation-summary.md',import.meta.url),'utf8');
  assert.equal(evidenceMarkdown(),report.replaceAll('\r\n','\n'));
  assert.match(report,/Pose recovery failed/);
  assert.match(report,/Independent review pending/);
});
