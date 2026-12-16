import {evidence as data} from './sar-data.js';
import {camera} from './pocket.js';
import {proteinLayer,proteinModel} from './protein.js';
import {raster,renderScale,turn} from './viewer.js';

const el=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const button=(text,onclick,cls='btn')=>Object.assign(el('button',text,cls),{onclick});
const link=(name,url)=>Object.assign(el('a',name),{href:url,target:'_blank',rel:'noreferrer noopener'});
const option=(values)=>{const sel=el('select');for(const [id,name] of values)sel.add(new Option(name,id));return sel};
function field(label,input){
  const wrap=el('label',label);wrap.append(input);return wrap;
}
function download(name,text){
  const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function table(columns,rows){
  const scroller=el('div','','scroll'),t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();
  for(const c of columns)head.append(el('th',c));
  for(const row of rows){
    const tr=body.insertRow();
    for(const v of row)tr.insertCell().append(v);
  }
  scroller.append(t);return scroller;
}
function metric(title,value,note){
  const wrap=el('div','','researchMetric');
  wrap.append(el('span',title),el('strong',value),el('small',note));return wrap;
}
export function sarView(target){
  const stats=el('section','','panel researchStats');
  const [tv,si,cc]=data.endpoints;
  stats.append(metric(tv.endpoint,tv.numeric,'Numeric measurements'),metric(si.endpoint,si.numeric,'Matched β5 pairs'),
    metric(cc.endpoint,cc.numeric,'Inhibitors · 48 h'),metric('Predictions','Withheld','No independent test series'));
  const block=el('section','','panel studyTable assayPanel'),top=el('div','','assayTop');
  const mode=option([['enzyme','Potency and selectivity'],['safety','Cell viability']]);
  mode.setAttribute('aria-label','Assay panel');
  const search=el('input');search.type='search';search.placeholder='Find a compound';search.setAttribute('aria-label','Find a compound');
  const note=el('p'),body=el('div'),caption=el('p'),source=el('p');
  top.append(mode,search);block.append(top,note,body,caption,source);
  const context=el('section','','panel studyTable');
  context.append(el('h2','What the measurements support'),
    el('p','Compounds 4 and 22 are a stereochemical comparison in Figure 3D. Their β5 IC50 values differ, but one pair cannot establish a general rule. Compound 104 has no numeric inhibition result.'),
    el('p','The numbered compounds belong to the publication. Compound 38 is carmaphycin B. CP-17 and the four docking edits have no matched records here.'),
    el('p','No verified structure set or independent series is bundled. Choose New study to assess a public panel with a specified target, endpoint and holdout. A receptor alone cannot supply assay labels.'));
  const refs=el('p');
  refs.append(link('CP-17 · separate enzyme assay','https://pmc.ncbi.nlm.nih.gov/articles/PMC11590128/'),'   ·   ',
    link('CP-17 · HeLa study','https://pmc.ncbi.nlm.nih.gov/articles/PMC6811414/'));
  context.append(refs);
  function refresh(){
    const enzyme=mode.value==='enzyme',src=data.sources[+!enzyme],q=search.value.toLowerCase().trim();
    const rows=(enzyme?data.panel:data.host).filter(r=>[r.name,r.id||''].join(' ').toLowerCase().includes(q));
    note.textContent=src.assay;
    const entry=(id)=>link(src.id+' · '+id,src.link);
    const measured=a=>a?a[0]+' ± '+a[1]:'No inhibition';
    body.replaceChildren(!rows.length?el('p','No matching record in this panel.'):enzyme?
      table(['Compound','Tv β5 · nM','pIC₅₀','Human β5 · nM','Human / Tv','log₁₀ ratio','Source'],
        rows.map(r=>[r.name,measured(r.tv),r.pIC50?.toFixed(2)??'—',measured(r.human),
          r.ratio==null?(r.published==='ND'?'—':r.published+'¹'):Number(r.ratio.toPrecision(4))+'×',
          r.logRatio?.toFixed(3)??'—',entry(r.id)])):
      table(['Compound','Role','CC₅₀ · µM','SD · µM','Source'],rows.map(r=>[r.name,r.control?'Control':'Inhibitor',
        (r.relation==='>'?'> ':'')+r.value,r.sd??'—',entry(r.name)])));
    caption.textContent=enzyme?'Ratios use human c20S β5 IC50 divided by Tv20S β5 IC50. Values above 1 favor Tv inhibition. ¹ Published lower bound only. No inhibition has no numeric value.':'Higher CC50 means more compound was required to reduce this readout by half. This does not establish a safe dose.';
    source.replaceChildren(link(src.author,src.link),' · '+src.table+' · '+src.license+'. '+src.limit);
  }
  mode.onchange=()=>{search.value='';refresh()};search.oninput=refresh;refresh();
  target.replaceChildren(stats,block,context);
  return {study:'sar',run:data.version,results:data};
}

function proteinCanvas(host,raw){
  const model=proteinModel(raw),canvas=el('canvas'),tools=el('div','','assayTop');
  const mode=option([['ribbon','Ribbons'],['surface','Surface']]);
  if(!raw.ranges.length)mode.value='surface';
  mode.setAttribute('aria-label','Representation');
  const colors=option([['chain','Chain'],['element','Element'],['neutral','Neutral']]);
  colors.setAttribute('aria-label','Surface color');
  const pose=el('select');pose.hidden=true;pose.setAttribute('aria-label','Docked pose');
  canvas.tabIndex=0;canvas.setAttribute('aria-label','Protein model. Drag or use arrow keys to rotate. Scroll to zoom.');
  const bounds=[0,1,2].map(k=>{
    let min=Infinity,max=-Infinity;
    for(const a of model.atoms){min=Math.min(min,a.point[k]);max=Math.max(max,a.point[k])}
    return [min,max];
  });
  const middle=bounds.map(([a,b])=>(a+b)/2),radius=Math.max(...bounds.map(([a,b])=>(b-a)/2));
  let basis=[[1,0,0],[0,1,0],[0,0,1]],zoom=1,drawId=0,drag,report,full=true,center=middle,layer=proteinLayer(model,middle);
  function draw(){
    drawId=0;
    if(!canvas.isConnected||!canvas.clientWidth)return;
    const factor=renderScale(canvas.clientWidth,canvas.clientHeight);
    const w=canvas.width=Math.round(factor*canvas.clientWidth),h=canvas.height=Math.round(factor*canvas.clientHeight);
    const scale=.43*Math.min(w,h)*zoom/(full?radius+2:report.size*.61);
    const image=raster(canvas.getContext('2d'),w,h),view=camera(basis,full?middle:center,scale,w,h);
    colors.hidden=mode.value!=='surface';
    if(mode.value==='surface'&&full&&bounds.reduce((v,[a,b])=>v*(b-a+16),1)>18000000){
      mode.value='ribbon';info.textContent='Surface extent too large. Use a smaller assembly.';
    }
    layer(image,view,scale,full,mode.value,.89,colors.value);
    if(report){
      const points=report.poses[+pose.value].atoms.map(([type,p])=>({...view.project(p),r:scale*.22,
        color:({N:[52,89,223],O:[219,44,51],S:[217,184,50]})[type[0]]||[213,135,35]}));
      for(const [i,j] of report.bonds)image.stick(points[i],points[j],scale*.16,0,false);
      for(const p of points)image.sphere(p);
    }
    image.finish();
  }
  const request=()=>{if(!drawId)drawId=requestAnimationFrame(draw)};
  const rotate=(a,b)=>{basis=basis.map(v=>turn(v,a,b));request()};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
  canvas.onpointermove=e=>{if(drag){rotate((e.clientX-drag[0])*.009,(e.clientY-drag[1])*.009);drag=[e.clientX,e.clientY]}};
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onwheel=e=>{e.preventDefault();zoom=Math.min(12,Math.max(.3,zoom*Math.exp(-e.deltaY*.001)));request()};
  canvas.onkeydown=e=>{
    if(e.key.startsWith('Arrow')){e.preventDefault();rotate(.12*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),.12*((e.key==='ArrowDown')-(e.key==='ArrowUp')))}
  };
  const fit=button('Assembly',()=>{full=true;zoom=1;request()});
  const pocket=button('Pocket',()=>{full=false;zoom=1;request()});pocket.hidden=true;
  pose.onchange=mode.onchange=colors.onchange=request;
  tools.append(mode,colors,fit,pocket,pose);
  const info=el('p',raw.chains+' chains · '+raw.residues.toLocaleString()+' residues · '+raw.heavyAtoms.toLocaleString()+' protein heavy atoms'+
    (raw.resolution?' · '+raw.resolution+' Å':'')+(!raw.ranges.length?' · No deposited helix or sheet ranges.':''));
  const excluded=Object.entries(raw.excluded).map(([k,n])=>k+' × '+n);
  host.replaceChildren(tools,canvas,info,el('p',excluded.length?'Excluded from protein display · '+excluded.join(', '):'No hetero records excluded.'));
  const observer=new ResizeObserver(request);observer.observe(canvas);request();
  return {close(){observer.disconnect();cancelAnimationFrame(drawId)},show(r){
    report=r;center=r.center;layer=proteinLayer(model,center);pocket.hidden=pose.hidden=false;
    pose.replaceChildren(...r.poses.map((p,i)=>new Option('Pose '+(i+1)+' · '+p.score+' kcal/mol',i)));
    mode.value='surface';colors.value='element';pocket.click();
  }};
}

export function sessionReview(target,recent){
  if(!recent.size)return;
  const box=el('section','','panel studyTable');
  box.append(el('h2','Latest session checks'),el('p','These exploratory runs are separate from the published evidence and saved summary. Cleared on reload.'));
  const rows=[];
  for(const [action,r] of recent){
    const caption=r.reason||(action==='dock'?r.poses.length+' poses · '+r.source.source+' · '+r.poses[0].score+' kcal/mol':
      action==='bbb'?'BBB+ score '+r.score.toFixed(3):r.endpoint+' · '+r.target+' · holdout MAE '+r.holdout.mae.toFixed(3));
    rows.push([action.toUpperCase(),r.formula,r.status,caption,
      button('Save JSON',()=>download('Oxiranyl-'+action+'-session.json',JSON.stringify(r,null,2)))]);
  }
  box.append(table(['Study','Ligand','Outcome','Result or reason','Report'],rows));
  target.prepend(box);
}

export function studySetup(target,type,onSave,changeTab,current){
  const grid=el('div','','researchGrid'),panel=el('section','','panel studyForm'),out=el('section','','panel customOutput');
  const form=el('div'),plot=el('div'),feedback=el('p'),results=el('div');
  feedback.setAttribute('role','status');
  const kind=option([['dock','Noncovalent docking'],['bbb','BBB classification'],['sar','SAR and selectivity']]);kind.value=type;
  const protein=option([['8p0t','Tv20S · 8P0T'],['9rkz','Human 20S · 9RKZ'],['upload','Import PDB or mmCIF'],['1iep','ABL · 1IEP control']]);
  const file=accept=>Object.assign(el('input'),{type:'file',accept});
  const coords=file('.pdb,.cif,.mmcif'),rigid=file('.pdbqt'),ligand=file('.mol,.sdf,.smi'),assays=file('.csv');
  const smiles=el('textarea');smiles.placeholder='Paste one isomeric SMILES';smiles.rows=2;smiles.spellcheck=false;
  const center=['X','Y','Z','Side'].map(k=>{const x=el('input');x.type='number';x.step='any';x.placeholder=k;if(k==='Side')x.value=20;return x});
  const box=el('div','','searchBox');center.forEach((x,i)=>box.append(field(['X','Y','Z','Side'][i]+' · Å',x)));
  const coordField=field('Protein coordinates',coords);
  const dockFields=el('div','','inputGroup'),modelFields=el('div','','inputGroup');
  const inspect=button('View protein',()=>send('structure')); // Coordinates only.
  dockFields.append(field('Protein',protein),coordField,inspect,
    field('Reviewed rigid receptor · PDBQT',rigid),box,
    el('p','The model supplies the coordinate frame. Verify protonation, omitted components and binding site before using a prepared receptor. No automatic adduct removal.'));
  const template=button('Download CSV template',()=>download('Oxiranyl-assay-template.csv',data.columns.join(',')+'\r\n'));
  const instructions=el('details');
  instructions.append(el('summary','Panel requirements'),el('p','One public protocol. IC50 for a target, SI for paired IC50s, or CC50 for one host cell line. Specify the target or cell line, time in hours, units, SD, publication DOI, series and independent replicate count. SI uses the countertarget over target.'),
    el('p','Use M, mM, µM or nM. Use =, < or > for relation. Define development and holdout in split. Provide a minimum of 60 + 20 structures and 6 + 3 independent series. CC0 or CC BY 4.0 only. Verify identities and replicate quality before import. Do not reuse the holdout for tuning.'));
  modelFields.append(field('Reviewed public assay panel · CSV',assays),template,instructions);
  const reviewed=Object.assign(el('input'),{type:'checkbox'}),agreement=el('label','','reviewAgreement');
  agreement.append(reviewed,'I reviewed the public or synthetic inputs and their intended use.');
  const run=button('Run study',()=>send(kind.value),'btn primary');
  const useCurrent=button('Use '+(current?.name||'workspace ligand'),()=>{
    ligand.value='';smiles.value=current.block;clear();
  });
  useCurrent.hidden=!current;
  form.append(field('Study',kind),dockFields,field('Ligand · MOL, SDF or SMILES',ligand),field('Or enter a structure',smiles),
    useCurrent,modelFields,agreement,run,feedback);
  panel.append(form);out.append(plot,results);grid.append(panel,out);target.replaceChildren(grid);
  let viewer,revision=0,busy=false;
  function clear(){
    revision++;onSave(null);feedback.textContent='';results.replaceChildren();reviewed.checked=false;
    viewer?.close();viewer=null;
    plot.replaceChildren(el('h2',kind.value==='dock'?'Structure preview':kind.value==='bbb'?'BBB classification':'Endpoint assessment'),
      el('p',kind.value==='dock'?'View a preset or import one protein coordinate model. Raw density maps need a fitted atomic model. Choose Surface or Ribbons after loading.':
        kind.value==='bbb'?'This study uses the ligand only. The BBB_Martins score does not estimate brain concentration.':
        'A ligand and matched measurements are required. The built-in evidence is too small for fitting. Cytotoxicity is assessed as a cell-specific safety liability.'));
    run.disabled=busy;
  }
  function update() {
    changeTab(kind.value);
    dockFields.hidden=kind.value!=='dock';modelFields.hidden=kind.value!=='sar';coordField.hidden=protein.value!=='upload';clear();
  }
  kind.onchange=update;
  protein.onchange=()=>{center.slice(0,3).forEach(x=>x.value='');update()};
  coords.onchange=update;
  for(const control of [rigid,ligand,smiles,assays,...center])control.oninput=()=>{
    if(results.childNodes.length||busy)clear();
    else feedback.textContent='';
    reviewed.checked=false;
  };
  update();
  async function read(input,max){
    const f=input.files[0];if(!f||f.size>max)throw Error('Choose a supported file within the size limit of '+max/1000000+' MB.');
    return f.text();
  }
  async function post(job){
    const res=await fetch('/custom-study',{method:'POST',headers:{'X-Oxiranyl-Study':'public'},body:JSON.stringify({...job,confirmed:true})});
    if(!res.ok)throw Error(await res.text());
    return res.json();
  }
  async function send(action){
    if(busy)return;
    if(action!=='structure'&&!reviewed.checked){feedback.textContent='Confirm the reviewed inputs before running.';return}
    const ticket=++revision;
    busy=inspect.disabled=run.disabled=true;feedback.textContent='Checking inputs…';onSave(null);results.replaceChildren();
    try{
      const job={action};
      if(action==='structure'||action==='dock'){
        job.protein=protein.value;
        if(job.protein==='upload'){
          job.coordinates=await read(coords,24000000);job.protein=/\.pdb$/i.test(coords.files[0].name)?'pdb':'cif';
        }
        const data=await post({...job,action:'structure'});
        if(ticket!==revision)return;
        viewer?.close();viewer=proteinCanvas(plot,data);job.coordinateSHA=data.sha256;
        if(action==='structure'){onSave(data);feedback.textContent='Protein coordinates loaded.';return}
        job.receptor=await read(rigid,12000000);
        if(center.some(x=>!x.value.trim()))throw Error('Set a search center and side length in Å.');
        job.center=center.slice(0,3).map(x=>+x.value);job.size=+center[3].value;
      }
      if(smiles.value.trim()&&ligand.files.length)throw Error('Choose either a file or a SMILES.');
      job.ligand=smiles.value.trim()||await read(ligand,300000);
      if(action==='sar'&&assays.files.length)job.panel=await read(assays,3000000);
      if(ticket!==revision)return;
      feedback.textContent='Running locally…';
      const r=await post(job);
      if(ticket!==revision)return;
      feedback.textContent='Study finished.';onSave(r);
      if(action!=='dock')plot.replaceChildren();
      results.append(el('h2',r.status+' · '+r.formula),el('p',r.smiles));
      if(action==='dock'){
        if(r.source.sha256!==job.coordinateSHA)throw Error('Coordinate mismatch.');
        viewer.show(r);
        results.append(button('Save poses',()=>download('Oxiranyl-poses.pdbqt',r.pdbqt)),el('p','Ligand stays in front. Selected pose scores are in kcal/mol.'));
      }
      if(r.score!=null)results.append(metric('BBB+ model score',r.score.toFixed(3),r.model+' · '+r.version));
      if(r.prediction!=null)results.append(metric(r.endpoint==='SI'?'log₁₀ ratio':r.endpoint==='CC50'?'pCC₅₀':'pIC₅₀',r.prediction.toFixed(3),'Empirical interval · '+r.interval.map(x=>x.toFixed(2)).join(' to ')));
      if(r.counts)results.append(el('p',r.target+' · '+r.protocol+' · '+r.time_h+' h · '+r.counts[0]+' development and '+r.counts[1]+' holdout records.'));
      for(const [title,m] of [['Grouped development',r.development],['Holdout',r.holdout]])if(m){
        results.append(el('h2',title),el('p',m.n+' records · '+m.groups+' groups · '+(m.abstention*100).toFixed(1)+'% withheld'));
        if(m.mae!=null)results.append(el('p','MAE '+m.mae.toFixed(3)+' · Median baseline '+m.medianMAE.toFixed(3)+' · RMSE '+m.rmse.toFixed(3)+' · Spearman '+m.spearman.toFixed(3)));
      }
      if(r.reason||r.limit)results.append(el('p',r.reason||r.limit));
      results.append(el('p','Latest result available in Validation for this session. Export to keep a copy.'));
    }catch(error){if(ticket===revision)feedback.textContent=error.message}
    finally{busy=inspect.disabled=run.disabled=false}
  }
  return ()=>{revision++;viewer?.close()};
}
