import {addCompound} from './stoichiometry.js';
import {viewer, geometry, element} from './viewer.js';
import {studies} from './studies.js';
import {renderLab} from './lab.js';

const $ = id => document.getElementById(id);
const paths = {
  layers:'M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 18l10 5 10-5',
  chart:'M3 3v18h18M7 15l4-6 4 3 6-8',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  book:'M12 6C9 4 5 4 2 5v14q5-2 10 0 5-2 10 0V5q-5-1-10 1v13',
  settings:'M10 2h4l.7 2.5 2 .9 2.4-1.1 2 3.4-1.9 1.9.3 2.4-.3 2.3 1.9 2-2 3.4-2.5-1-2 .8L14 22h-4l-.7-2.5-2-.8-2.4 1-2-3.4 1.9-2-.3-2.3.3-2.4-1.9-1.9 2-3.4 2.4 1.1 2-.9zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  molecule:'M9 8 15 5m3 3v7m-3 3-6-3M9 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  folder:'M2 18V5q0-1 2-1h5l2 3h8q2 0 2 2v2M2 19l3-8h18l-3 9H2z',
  close:'M6 6l12 12M6 18 18 6',
  cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  code:'M7 6l-6 6 6 6m10-12 6 6-6 6M14 4l-4 16',
  balls:'M10 13 14 9M10 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0',
  down:'M6 9l6 6 6-6',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
  play:'M6 4v16l14-8z',pause:'M8 5v14m8-14v14',
  reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  tag:'M3 3h9L22 13l-9 9L3 12zM8 7a1 1 0 1 1 0 2 1 1 0 0 1 0-2',
  scan:'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M7 12l3 3 7-7',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
  atom:'M12 12h.1M15 9C5-1-3 3 8 15S27 21 15 9ZM9 9C19-1 27 3 16 15S-3 21 9 9Z',
  bond:'M8 16l8-8M9 18a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M22 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5'
};
function icon(el) {
  el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[el.dataset.i]+'"/></svg>';
}
document.querySelectorAll('[data-i]').forEach(icon);
new MutationObserver(changes=>changes.forEach(change=>icon(change.target)))
  .observe(document.body,{attributes:true,attributeFilter:['data-i'],subtree:true});

function node(tag,text='',className='') {
  const el=document.createElement(tag);
  el.textContent=text;el.className=className;
  return el;
}
function dot(symbol){
  const el=node('span','','dot');
  el.style.setProperty('--color',element(symbol)[1]);
  return el;
}
let timer;
function notify(message) {
  clearTimeout(timer);$('toast').textContent=message;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,2500);
}

const dialog=document.querySelector('dialog');
function modal(title) {
  dialog.querySelector('h2').textContent=title;
  $('content').replaceChildren();
  if(!dialog.open)dialog.showModal();
}
function choice(name,detail,graphic,run) {
  const button=node('button','','choice'), text=node('div',name), i=node('i');
  i.dataset.i=graphic;icon(i);
  text.append(node('small',detail));button.append(i,text);
  button.onclick=()=>{dialog.close();run()};
  $('content').append(button);
}
$('close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};

const scene=viewer(pick);
const pilot=studies(()=>scene.spin(false),modal,choice,currentCompound);
const session=[];
let current, record, shape, tab='Atoms', selected, sequence=0;
const size = n => n<1024?n+' B':(n/1024).toFixed(1)+' KiB';
async function request(file,target) {
  const response=await fetch('/'+target,{method:'POST',body:file,headers:{'X-Filename':encodeURIComponent(file.name)}});
  if(!response.ok)throw Error(await response.text());
  return response;
}
function error(message) {
  $('alert').hidden=false;
  $('alert').querySelector('span').textContent=message;
}
$('alert').querySelector('button').onclick=()=>$('alert').hidden=true;

async function load(input) {
  const seq=++sequence;
  try {
    const sample=typeof input==='string';
    const file=sample?new File([await (await fetch('/'+input)).blob()],input):input;
    if(file.size>8388608)throw Error('Choose a file up to 8 MiB.');
    const response=await request(file,'report.json');
    const json=await response.blob();
    const model=JSON.parse(await json.text());
    const entry={file,sample,model,json};
    if(seq!==sequence)return;
    const prev=session.findIndex(e=>e.model.sha256===model.sha256&&e.file.name===file.name);
    if(prev>=0)session.splice(prev,1);
    session.unshift(entry);
    session.length=Math.min(session.length,10);
    await show(entry);
    if(current===entry)return entry;
  }catch(err){
    if(seq===sequence)error(err.message+(current?' The previous file is still open.':''));
  }
}
async function show(entry) {
  pilot.leave();
  const seq=++sequence;
  const text=await entry.file.text();
  if(seq!==sequence)return;
  current=entry;
  const {model,file,sample}=current;
  $('alert').hidden=true;
  $('filename').textContent=file.name;
  $('filename').title=file.name;
  $('subtitle').textContent=[sample?(file.name==='Benzoic-acid.mol'?'Reference example · 2D':'Synthetic sample · V2000'):'V2000',size(file.size),model.records.length+' record'+(model.records.length>1?'s':'')].join('  ·  ');
  $('digest').textContent=model.sha256.slice(0,9)+'…'+model.sha256.slice(-7);
  $('digest').title=model.sha256;
  $('format').textContent=file.name.toLowerCase().endsWith('.mol')?'MOL · V2000':'SDF · V2000';
  $('source').textContent=text;
  $('records').textContent=model.records.length;
  $('chooser').hidden=model.records.length<2;
  $('record').replaceChildren(...model.records.map(r=>new Option(r.id+' · '+(r.fields.find(f=>f.name==='ID')?.value||r.title||'Untitled'),r.id)));
  $('status').hidden=false;$('export').disabled=false;
  $('properties').disabled=false;
  setProperties(false);
  chooseRecord(0);
}
function chooseRecord(index) {
  record=current.model.records[index];
  const lines=$('source').textContent.split(/\r\n?|\n/);
  shape=geometry(lines,record);
  $('atoms').textContent=record.atoms;$('bonds').textContent=record.bonds;
  $('lines').textContent=record.first_line+' – '+record.last_line;
  $('elements').replaceChildren();$('parts').replaceChildren();
  const counts=new Map();
  shape.atoms.forEach(a=>counts.set(a.symbol,(counts.get(a.symbol)||0)+1));
  for(const [s,count] of [...counts].sort((a,b)=>b[1]-a[1])){
    const [name,color]=element(s);
    const part=node('div');
    part.style.flex=count;part.style.background=color;
    $('parts').append(part);
    const row=node('div','','element'), label=node('span',name);
    if(name!==s)label.append(node('small',s));
    row.append(dot(s),label,node('span',count),node('span',(100*count/record.atoms).toFixed(1)+'%'));
    $('elements').append(row);
  }
  switchView(false);
  scene.setData(shape);changeTab('Atoms');
  if(!$('descriptors').hidden)renderProperties();
}
$('record').onchange=()=>chooseRecord($('record').selectedIndex);
$('copy').onclick=async()=>{
  if(!current)return;
  try{await navigator.clipboard.writeText(current.model.sha256);notify('SHA-256 copied')}
  catch{modal('SHA-256');$('content').append(node('code',current.model.sha256))}
};

function switchView(source) {
  $('view').classList.toggle('active',!source);$('code').classList.toggle('active',source);
  $('source').hidden=!source;
  for(const el of [$('scene'),$('tools'),$('labels'),document.querySelector('.style')])el.hidden=source;
  if(source){
    scene.spin(false);$('tooltip').hidden=true;
    $('source').scrollTop=(record.first_line-1)*parseFloat(getComputedStyle($('source')).lineHeight);
  }else scene.request();
}
$('view').onclick=()=>switchView(false);
$('code').onclick=()=>{if(record)switchView(true)};
$('expand').onclick=()=>{
  const full=$('viewer').classList.toggle('full');
  $('expand').querySelector('i').dataset.i=full?'shrink':'expand';
  $('expand').title=full?'Exit expanded view':'Expand view';
  $('expand').setAttribute('aria-label',$('expand').title);
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!dialog.open&&$('viewer').classList.contains('full'))$('expand').click();
});

function changeTab(name) {
  if(!current)return;
  tab=name;selected=undefined;scene.select([]);
  document.querySelectorAll('[data-table]').forEach(b=>b.classList.toggle('active',b.dataset.table===tab));
  $('search').value='';$('search').placeholder='Search '+tab.toLowerCase()+'…';
  renderRows();
}
function renderRows() {
  if(!current)return;
  let headers,rows;
  if(tab==='Atoms'){
    headers=['Index','Element','X (Å)','Y (Å)','Z (Å)','Bonds'];
    const degree=shape.atoms.map(()=>0);
    for(const {a,b} of shape.bonds){degree[a-1]++;degree[b-1]++}
    rows=shape.atoms.map(a=>[a.id,element(a.symbol)[0]+' ('+a.symbol+')',...a.point.map(n=>n.toFixed(4)),degree[a.id-1]]);
  }else if(tab==='Bonds'){
    headers=['Index','From atom','To atom','Bond type'];
    const atom=id=>shape.atoms[id-1].symbol+id;
    rows=shape.bonds.map(b=>[b.id,atom(b.a),atom(b.b),['','Single','Double','Triple','Aromatic'][b.type]]);
  }else if(tab==='Fields'){
    headers=['Index','Field name','Value'];
    rows=record.fields.map((f,i)=>[i+1,f.name,f.value]);
  }else{
    headers=['Scope','Check','Result'];
    rows=[['File','V2000 layout, counts and bond indices',current.model.validation],
      ['Structure','Chemical identity and stereochemistry','unassessed'],
      ...Object.entries(current.model.endpoints).map(([name,value])=>['Endpoint',name,value])];
  }
  const head=node('tr');
  headers.forEach(h=>head.append(node('th',h)));
  document.querySelector('thead').replaceChildren(head);
  const body=document.querySelector('tbody');body.replaceChildren();
  const term=$('search').value.trim().toLowerCase();
  rows.forEach(row=>{
    if(!row.join(' ').toLowerCase().includes(term))return;
    const tr=node('tr');
    row.forEach((text,i)=>{
      const cell=node('td',text);
      if(tab==='Atoms'&&i===1)cell.prepend(dot(shape.atoms[row[0]-1].symbol));
      if(tab==='Atoms'&&i>=2&&i<=4)cell.className='numeric';
      tr.append(cell);
    });
    if(tab==='Atoms'||tab==='Bonds'){
      tr.tabIndex=0;tr.dataset.id=row[0];
      tr.onclick=()=>select(row[0]);
      tr.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();tr.click()}};
      tr.classList.toggle('selected',selected===row[0]);
    }
    body.append(tr);
  });
  $('empty').hidden=!!body.children.length;
  $('empty').textContent=rows.length?'No matching rows.':'This record has no '+tab.toLowerCase()+'.';
  document.querySelector('.scroll').scrollTop=0;
}
function select(id) {
  selected=id===selected?undefined:id;
  const bond=shape.bonds[selected-1];
  const ids=!selected?[]:tab==='Atoms'?[selected]:[bond.a,bond.b];
  scene.select(ids);
  document.querySelectorAll('tr[data-id]').forEach(tr=>tr.classList.toggle('selected',+tr.dataset.id===selected));
  if(!$('source').hidden)switchView(false);
}
function pick(id) {
  if(tab!=='Atoms'||$('search').value)changeTab('Atoms');
  select(id);
  const tr=document.querySelector('tr.selected');
  if(tr)document.querySelector('.scroll').scrollTop=tr.offsetTop-document.querySelector('tbody').offsetTop;
}
$('search').oninput=renderRows;
document.querySelectorAll('[data-table]').forEach(b=>b.onclick=()=>changeTab(b.dataset.table));
$('status').onclick=()=>{changeTab('Checks');$('data').scrollIntoView({block:'nearest'})};

$('open').onclick=()=>{
  modal('Open a structure');
  choice('Choose local file','V2000 · MOL or SDF · up to 8 MiB','folder',()=>$('input').click());
  $('content').append(node('p','Or drag a file onto the workspace. Use synthetic or public development files only.'),node('h2','Synthetic samples'));
  choice('Aster-01.mol','Illustrative 3D coordinates · 1 record','molecule',()=>load('Aster-01.mol'));
  choice('pair.sdf','SDF field example · 2 records','stack',()=>load('pair.sdf'));
};
$('input').onchange=e=>{
  if(e.target.files.length)load(e.target.files[0]);
  e.target.value='';
};
window.ondragover=e=>{
  e.preventDefault();
  if(!dialog.open&&!document.querySelector('.researchGrid,.importer')&&e.dataTransfer.types.includes('Files'))$('drop').hidden=false;
};
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true};
window.ondrop=e=>{
  e.preventDefault();$('drop').hidden=true;
  if(!e.dataTransfer.files.length)return;
  if(document.querySelector('.researchGrid'))return;
  const importer=document.querySelector('.importer');
  if(importer)return importer.ondrop(e);
  dialog.close();
  if(e.dataTransfer.files.length!==1)return error('Choose one file at a time.');
  load(e.dataTransfer.files[0]);
};

async function save(target) {
  const {file,json}=current;
  try{
    const blob=target==='properties.json'?current.properties.blob:
      target==='report.json'?json:await (await request(file,target)).blob();
    const a=node('a');a.href=URL.createObjectURL(blob);
    a.download=file.name.replace(/\.[^.]+$/,'')+'-'+(target==='bundle'?'inspection.zip':target);
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }catch(err){notify('Export failed. '+err.message)}
}
$('export').onclick=()=>{
  modal('Export report');
  $('content').append(node('p',current.file.name+' · All records · Layout checks only'));
  choice('Inspection bundle','ZIP with original bytes, JSON and Markdown','stack',()=>save('bundle'));
  choice('JSON report','Structured inspection data','code',()=>save('report.json'));
  choice('Markdown report','Readable report with embedded JSON','book',()=>save('report.md'));
  if(current.properties)choice('Properties JSON','Separate RDKit results · all records','atom',()=>save('properties.json'));
};
function setProperties(open) {
  $('descriptors').hidden=!open;
  $('lab').hidden=true;
  $('workspace').classList.toggle('active',!open);
  $('properties').classList.toggle('active',open);
  if(open)renderProperties();
}
function currentCompound(){
  const report=current?.properties?.data,r=report?.records[record.id-1];
  if(r?.status!=='calculated')return null;
  const start=record.first_line-1,end=start+5+record.atoms+record.bonds;
  const source=$('source').textContent;
  const block=source.split(/\r\n?|\n/).slice(start,end).join('\n')+'\n';
  return {block,name:report.lab_references[r.lab_key]?.name||r.title||r.values.formula,mw:r.values.molar_mass_g_mol,
    async structure(){
      return (await request(new File([block],'record.mol'),'scheme.json')).json();
    }};
}
$('toWorksheet').onclick=async()=>{
  const item=currentCompound();
  if(!item)return;
  $('toWorksheet').disabled=true;
  try{await addCompound(item);pilot.open('stoichiometry')}
  catch(err){modal('Check this structure');$('content').append(node('p',err.message))}
  finally{$('toWorksheet').disabled=false}
};
function renderProperties() {
  $('lab').hidden=true;$('lab').replaceChildren();
  $('labExample').hidden=current.sample&&current.file.name==='Benzoic-acid.mol';
  const output=$('values');
  output.replaceChildren();
  const report=current.properties?.data;
  $('calculate').hidden=!!report;
  $('calculate').disabled=!!current.busy;
  $('calculate').textContent=current.busy?'Calculating…':'Calculate properties';
  $('propertyExport').hidden=!report;
  $('toWorksheet').hidden=!currentCompound();
  if(!report){
    output.append(node('p','Calculate descriptors for this file and check for reported solubility, boiling and melting points. Reference data requires a matching structure.','notice'));
    if(current.problem)output.append(node('small',current.problem));
    return;
  }
  const result=report.records[record.id-1];
  if(result.status==='rejected'){
    output.append(node('p','Record '+record.id+' rejected. '+result.reason,'notice'));
  }else{
    const v=result.values, list=node('dl');
    const fields=[
      ['Formula',v.formula],['Molar mass',v.molar_mass_g_mol.toFixed(3)+' g/mol'],
      ['Exact mass',result.exact_mass_Da.toFixed(5)+' Da'],
      ['cLogP',v.clogp.toFixed(3)],['TPSA (N/O)',v.tpsa_A2.toFixed(2)+' Å²'],
      ['H-bond donors',v.hbd],['H-bond acceptors',v.hba],
      ['Rotatable bonds',v.rotatable_bonds],['Formal charge',v.formal_charge]
    ];
    for(const [label,value] of fields)list.append(node('dt',label),node('dd',value));
    output.append(list);
    renderLab($('lab'),output,result,report);
  }
  const rejected=report.records.filter(r=>r.status==='rejected').length;
  output.append(node('small','RDKit '+report.rdkit+' · '+(report.records.length-rejected)+' calculated · '+rejected+' rejected'));
}
$('calculate').onclick=async()=>{
  const entry=current;
  entry.busy=true;entry.problem=null;renderProperties();
  try{
    const blob=await (await request(entry.file,'properties.json')).blob();
    const data=JSON.parse(await blob.text());
    if(data.sha256!==entry.model.sha256||data.records.length!==entry.model.records.length)
      throw Error('Results did not match the open file. Reopen it to retry.');
    entry.properties={blob,data};
  }catch(err){entry.problem=err.message}
  finally{entry.busy=false;if(current===entry&&!$('descriptors').hidden)renderProperties()}
};
$('labExample').onclick=async()=>{
  const entry=await load('Benzoic-acid.mol');
  if(!entry||entry!==current)return;
  setProperties(true);
  await $('calculate').onclick();
  if(current===entry&&!$('lab').hidden)$('lab').scrollIntoView({block:'nearest'});
};
$('propertyExport').onclick=()=>save('properties.json');
$('properties').onclick=()=>{
  pilot.leave();
  setProperties(true);
  if(matchMedia('(max-width:900px)').matches)$('descriptors').scrollIntoView({block:'nearest'});
};
$('workspace').onclick=()=>{pilot.leave();setProperties(false);window.scrollTo(0,0)};
$('history').onclick=()=>{
  modal('Session');
  $('content').append(node('p','The last 10 files stay in this tab’s memory until you reload or close it.'));
  session.forEach(entry=>choice(entry.file.name,size(entry.file.size)+' · '+entry.model.records.length+' record(s)',entry===current?'check':'cube',()=>show(entry)));
  if(session.length>1)choice('Clear other files','Keep the open structure only','close',()=>session.splice(0,session.length,current));
};
$('guide').onclick=()=>{
  modal('Oxiranyl guide');
  for(const [title,description] of [
    ['Laboratory properties','Open Properties and calculate or try benzoic acid. Filter solubility by solvent and temperature. Expand a source for measurement details. The library compares exact structures and leaves missing data unfilled.'],
    ['Stoichiometry','Save as ChemDraw CDXML or MDL RXN, or paste reaction SMILES. Review the structures and roles, choose a step, then add it to the worksheet. Confirm ratios, scale, physical form and purity. Export CSV before reload.'],
    ['Custom studies','Choose New study from Docking, SAR or BBB. Preview a protein by selecting a preset or a fitted PDB or mmCIF model. Docking requires a separately reviewed rigid PDBQT and box. BBB uses one ligand. SAR requires comparable measured outcomes. Export before leaving.'],
    ['Choose a system','Docking opens Tv20S β5. Compare the three CP-17 searches with 8P0T. Edit molecule previews single tail changes. Accept loads the saved searches. Use the system menu for imatinib or carfilzomib. In the carfilzomib study, switch between pose distances and the deposited CP-17 adduct.'],
    ['Read the binding pocket','Drag to rotate, Shift-drag to pan and scroll to zoom. Select a residue for the closest heavy-atom pair. Distances alone do not assign hydrogen bonds. Use Visibility to isolate a residue, hide the ligand or reset.'],
    ['Compare 1IEP poses','Choose a trial and pose. Turn on Crystal overlay and try Rank 2. Pink shows the experimental reference. Smaller RMSD means closer agreement. More negative Vina scores favor a pose under this model. Check missing and additional contacts separately.'],
    ['Watch trials','Play trials steps through the saved top poses in execution order. A rerun updates after each completed search. These frames are separate outcomes, never a physical trajectory. The best score may be reached early.'],
    ['Understand energy','Teal volume favors the chosen probe. Adjust cutoff and opacity or move a gradient slice through the pocket. MMFF94 colors internal stretching only. Neither layer measures affinity.'],
    ['Interpret CP-17','8P0T is one cryo-EM model. The two copies per subunit are related. Agreement checks consistency only. A linked product and a predicted free ligand require separate chemical review.'],
    ['Read BBB','Choose a classifier. Below the diagonal means predicted probabilities are too high in that bin. At the 0.50 cutoff, sensitivity counts positives recovered and specificity counts negatives correctly rejected. The labels give no brain concentration.'],
    ['Inspect a file','Choose Open file or drop a UTF-8 V2000 MOL or SDF onto the workspace. Use development files only. Switch SDF records in Inspection.'],
    ['Explore coordinates','Drag to rotate, scroll to zoom and click an atom or table row to highlight it. The viewer uses the supplied coordinates. Flat files remain flat. Radii and colors are illustrative.'],
    ['Molecular properties','Select Properties and calculate to use local RDKit. Save properties downloads a separate JSON report for all records, including any rejected records. The inspection ZIP is unchanged.'],
    ['Public benchmarks','Docking and BBB show the latest completed public runs. Rerun only with approval. The probe field, ligand stretch penalties and BBB scores measure different quantities. Use the model notes under each plot.'],
    ['Understand the checks','Layout passed means the file meets the supported text layout. Atom flags and stereochemistry are not interpreted. Chemical identity, biological effects and predictions are unassessed.'],
    ['Keep work local','Oxiranyl uses a Python process on this computer. Downloads include file metadata. The ZIP also contains your original file. Keep confidential data outside this development workspace.']
  ])$('content').append(node('h2',title),node('p',description));
  if(current)$('content').append(node('p','Oxiranyl '+current.model.chemflow+' · Python '+current.model.python+' · '+current.model.configuration));
};
$('settings').onclick=()=>{
  modal('Viewer settings');
  const {hydrogen,axes}=scene.settings();
  function toggle(name,checked,update){
    const label=node('label',name),box=node('input');
    box.type='checkbox';box.checked=checked;box.onchange=()=>update(box.checked);
    label.append(box);$('content').append(label);
  }
  toggle('Show hydrogen atoms',hydrogen,v=>scene.configure(v,scene.settings().axes));
  toggle('Show coordinate axes',axes,v=>scene.configure(scene.settings().hydrogen,v));
  toggle('Show dot grid',!$('viewer').classList.contains('flat'),v=>$('viewer').classList.toggle('flat',!v));
  $('content').append(node('p','Display changes leave counts, source bytes and exports unchanged.'));
};
const initialStudy=location.hash.slice(1)||'tv20s';
window.addEventListener('hashchange',()=>{
  const study=location.hash.slice(1);
  if(['docking','bbb','tv20s','carfilzomib','sar','custom','validation','stoichiometry'].includes(study))pilot.open(study);
  else if(!study)$('workspace').click();
});
load('Aster-01.mol').then(()=>{
  if(['docking','bbb','tv20s','carfilzomib','sar','custom','validation','stoichiometry'].includes(initialStudy))pilot.open(initialStudy);
});
