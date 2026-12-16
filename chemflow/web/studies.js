import {sarView,studySetup,sessionReview,carfilzomibView} from './research.js';
import {renderWorksheet,worksheetCSV} from './stoichiometry.js';
import {renderEvidence,evidenceMarkdown} from './lab.js';
import {pocketView,poseDensity} from './pocket.js';
import {displayData,proteinModel} from './protein.js';

const $ = id => document.getElementById(id);
const f = (x,n=3) => Number(x).toFixed(n);
const percent = x => f(100*x,1)+'%';
const labels = {carfilzomib:'Carfilzomib in the Tv20S proteasome',sar:'Structure–activity relationships',custom:'New study',stoichiometry:'Stoichiometry',validation:'Validation',tv20s:'CP-17 in the Tv20S proteasome',docking:'Imatinib in the ABL kinase pocket',bbb:'Blood–brain barrier classification'};
// Each interval interpolates in sRGB. The field legend expands the favorable
// range separately so that the zero crossing is visible on small screens.
const fieldStops=[[-1.2,[206,255,222]],[-.86,[72,254,209]],[-.5,[8,185,190]],[-.18,[6,98,140]],[0,[10,25,49]],[1,[27,33,72]],[3,[62,51,119]],[6,[116,65,143]],[10,[179,72,124]],[15,[235,100,94]],[21,[255,163,96]],[30,[255,233,159]]];
export const stretchStops=[[0,[85,251,208]],[.75,[68,183,254]],[1.5,[169,137,255]],[2.25,[255,117,125]],[3,[255,210,106]]];
export const energy=(k,x)=>.5*143.9325*k*x*x*(1-2*x+7*x*x/3);
// Rigid orthographic views only. Maximize the nearest projected atom
// separation after fitting, so end-on bonds keep their color visible.
export function separatedView(points){
  let best=-1,view;
  const count=512;
  for(let i=0;i<count;i++){
    const z=i/count, r=Math.sqrt(1-z*z),angle=i*Math.PI*(3-Math.sqrt(5));
    const c=Math.cos(angle),s=Math.sin(angle);
    const xy=points.map(([x,y,h])=>[c*y-s*x,z*(c*x+s*y)-r*h]);
    let minDist2=Infinity;
    for(let a=0;a<xy.length;a++){
      for(let b=0;b<a;b++){
        const x=xy[a][0]-xy[b][0],y=xy[a][1]-xy[b][1];
        minDist2=Math.min(minDist2,x*x+y*y);
      }
    }
    for(let j=0;j<12;j++){
      const cos=Math.cos(j*Math.PI/24),sin=Math.sin(j*Math.PI/24);
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
      for(const [a,b] of xy){
        const x=a*cos-b*sin,y=b*cos+a*sin;
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      const span=Math.max(right-left,bottom-top);
      if(!span)continue;
      const scale=858/span,score=minDist2*scale*scale;
      if(score>best){
        best=score;
        view=xy.map(([a,b])=>[500+scale*(a*cos-b*sin-(left+right)/2),
                              500+scale*(b*cos+a*sin-(top+bottom)/2)]);
      }
    }
  }
  return view;
}
export function fieldPlane(grid,N,slice,size){
  const point=(y,z)=>grid[(z*N+y)*N+slice];
  const plane=new Float64Array(size*size);
  for(let j=0;j<size;j++){
    const z=(size-1-j)*(N-1)/(size-1), k=Math.min(N-2,Math.floor(z)), b=z-k;
    for(let i=0;i<size;i++){
      const t=i*(N-1)/(size-1),y=Math.min(N-2,Math.floor(t)),a=t-y;
      plane[j*size+i]=(1-b)*((1-a)*point(y,k)+a*point(y+1,k))+b*((1-a)*point(y,k+1)+a*point(y+1,k+1));
    }
  }
  return plane;
}
export function rgb(n,stops=fieldStops){
  const i=stops.findIndex(([a])=>a>=n);
  if(i<1)return stops[i<0?stops.length-1:0][1];
  const [a,c]=stops[i-1],[b,e]=stops[i];
  return c.map((x,j)=>x+(e[j]-x)*(n-a)/(b-a));
}
export function fieldPixels(plane,size,contours=true){
  const pixels=new Uint8ClampedArray(size*size*4);
  for(let i=0;i<plane.length;i++){
    const v=plane[i],p=4*i;
    const j=Math.max(0,Math.min(colorTable.length-3,3*Math.round((v+1.2)*1000)));
    let opacity=0;
    if(contours){
      const x=i%size;
      const dy=plane[i+size<plane.length?i+size:i]-plane[i>=size?i-size:i];
      const dx=plane[x<size-1?i+1:i]-plane[x?i-1:i];
      const slope=Math.sqrt(dx*dx+dy*dy)*.5;
      if(slope>1e-6){
        // Nearest contour in energy units. Divide by the local slope for a consistent line width.
        const level=v<-.25 ? -.5 : v<1.5 ? 0 : v<6 ? 3 : v<13.5 ? 9 : v<21 ? 18 : 24;
        const distance=Math.abs(v-level)/slope;
        const width=(level===0 ? .00155 : .001)*size;
        opacity=(level===0 ? .65 : .31)*Math.max(0,Math.min(1,width+.5-distance));
      }
    }
    for(let k=0;k<3;k++){
      const base=colorTable[j+k];
      pixels[p+k]=base+(255-base)*opacity;
    }
    pixels[p+3]=255;
  }
  return pixels;
}
// Lookup precision is 0.001 kcal/mol. Numeric readouts always use the source samples.
const colorTable=new Uint8ClampedArray(31201*3);
for(let i=0;i<=31200;i++)colorTable.set(rgb(i/1000-1.2,fieldStops),3*i);
const cssColor=channels=>'rgb('+channels.join(',')+')';
export function legendPosition(value,stretch){
  const position=stretch?value/3:value<0 ? .32*(1+value/1.2) : .32+.68*value/30;
  return Math.max(0,Math.min(1,position));
}
function legend(stretch){
  const stops=stretch?stretchStops:fieldStops;
  const position=n=>100*legendPosition(n,stretch)+'%';
  const colors=stops.map(([n,c])=>cssColor(c)+' '+position(n));
  const ticks=stretch?[0,.75,1.5,2.25,3]:[-1.2,-.6,0,9,18,30];
  const labels=ticks.map((n,i)=>{
    const label=i===ticks.length-1?'≥'+n:n===-1.2?'≤−1.2':String(n).replace('-','−');
    return '<span style="left:'+position(n)+'">'+label+'</span>';
  });
  return '<div class="scaleTitle"><span>'+(stretch?'Stretch penalty':'Probe energy · YZ plane')+'</span><span id="gridValue" role="status"></span></div>'+
    '<div class="ramp" style="background:linear-gradient(90deg,'+colors.join(',')+')"><b id="scalePoint" hidden></b></div>'+
    '<div class="ticks">'+labels.join('')+'</div>';
}
function markScale(value,stretch,description){
  const pin=$('scalePoint');
  pin.hidden=false;
  pin.style.left=100*legendPosition(value,stretch)+'%';
  const color=rgb(value,stretch?stretchStops:fieldStops);
  const output=$('gridValue');
  const reading=document.createElement('strong');
  reading.textContent=f(value,4)+' kcal/mol';
  reading.style.color=cssColor(color.map(c=>Math.round(110+.57*c)));
  output.replaceChildren(description,reading);
}
const input = (title,id) => '<label>'+title+'<select id="'+id+'"></select></label>';
const options = (id,rows) => $(id).replaceChildren(...rows.map(([text,value])=>new Option(text,value)));
const pair = (title,value) => '<dt>'+title+'</dt><dd>'+value+'</dd>';
const metric = (name,value,unit='') => '<div><span>'+name+'</span><strong>'+value+' <small>'+unit+'</small></strong></div>';
const table = (headers,rows) => '<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
async function get(url,opts) {
  const response=await fetch(url,opts);
  if(!response.ok)throw Error(await response.text());
  return response;
}

export function studies(pause,modal,choice,currentCompound) {
  let active, report, poll, epoch=0, dispose;
  const recent=new Map();
  function clearStudy(){
    dispose?.();dispose=null;
    $('results').replaceChildren();
  }
  function message(text) {
    $('progress').hidden=!text;
    $('progress').textContent=text;
  }
  function leave(){
    clearTimeout(poll);epoch++;active=null;clearStudy();
    $('study').hidden=true;$('inspector').hidden=false;
    for(const id of ['docking','bbb','sar','validation','stoichiometry'])$(id).classList.remove('active');
    $('settings').hidden=false;
    if(location.hash)history.replaceState(null,'',location.pathname);
  }
  async function refresh(token) {
    if(epoch!==token)return;
    const path='/studies/'+active;
    try{
      const status=await (await get(path+'/status')).json();
      if(epoch!==token)return;
      $('studyRun').disabled=!!status.running||!status.available;
      const running=status.running, preview=status.preview;
      message(status.error||(!status.available?'The isolated environment is missing. See the benchmark setup.':
        preview?'Live · '+preview.runs.length+' / '+preview.total+' trials complete. Only completed searches are shown.':
        running?'Running '+labels[running]+' locally. '+(status.run?'The last completed run stays visible.':'This can take several minutes.'):
        !status.run?'No completed run yet. Start the public benchmark to populate this view.':''));
      if(preview&&!status.run){
        const latest=preview.runs.at(-1).poses[0];
        message('Live · '+preview.runs.length+' / '+preview.total+' searches complete. Latest score '+f(latest.score)+' kcal/mol. The first 3D view loads when the reference files are verified.');
      }
      if(active==='docking'&&!status.run&&!running&&!report){
        const saved=await (await get(path+'/snapshot')).json();
        if(epoch!==token)return;
        report={...saved,study:'docking',snapshot:true};
        $('studyMeta').textContent='PDB 1IEP · Bundled poses · Imatinib redocking';
        message(status.error||'');
        dispose=docking(saved.results,saved.run,null,true);
      }
      if(status.run&&(report?.snapshot||report?.run!==status.run)){
        const data=await (await get(path+'/report')).json();
        if(epoch!==token)return;
        report=data;
        $('studySave').disabled=false;
        $('studyMeta').textContent=active==='bbb'?
          'B3DB · '+report.results.evaluation.included.toLocaleString()+' compounds · Binary BBB labels':
          'PDB 1IEP · Chain A · AutoDock Vina redocking';
        $('studySave').title='Export run from '+new Date(report.finished).toLocaleString();
        clearStudy();
        if(active==='docking')dispose=docking(report.results,report.run,report.inputs['1iep_receptor.pdbqt'].sha256);
        else bbb(report.results);
      }
      if(active==='docking'){
        $('studySave').disabled=!report||!!preview;
        dispose?.preview?.(preview);
      }
      if(running)poll=setTimeout(()=>refresh(token),1500);
    }catch(e){if(epoch===token)message('Benchmark unavailable. '+e.message)}
  }
  function open(id,kind='dock') {
    pause();clearTimeout(poll);active=id;report=null;
    $('inspector').hidden=true;$('study').hidden=false;$('settings').hidden=true;
    const tv=id==='tv20s'||id==='carfilzomib',special=['sar','custom'].includes(id);
    $('newStudy').hidden=!['tv20s','carfilzomib','docking','bbb','sar'].includes(id);
    $('systemChoice').hidden=special||['bbb','validation','stoichiometry'].includes(id);
    $('systemChoice').value=id;
    $('studyRun').hidden=special||tv||id==='validation'||id==='stoichiometry';
    $('studySave').lastChild.textContent=id==='stoichiometry'?'Export CSV':id==='validation'?'Save summary':'Export results';
    $('studySave').removeAttribute('title');
    $('studyTitle').textContent=labels[id];
    $('studyMeta').textContent='Public benchmark';
    $('studySave').disabled=true;$('studyRun').disabled=true;
    clearStudy();message('Loading results…');
    for(const button of document.querySelectorAll('nav button'))button.classList.toggle('active',button.id===(id==='custom'?(kind==='dock'?'docking':kind):tv?'docking':id));
    history.replaceState(null,'','#'+id);window.scrollTo(0,0);
    if(special){
      const current=++epoch;message('');
      if(id==='sar'){
        $('studyMeta').textContent='Published assays · β5 inhibition, selectivity and host-cell viability';
        report=sarView($('results'));$('studySave').disabled=false;
      }else{
        $('studyMeta').textContent='Public or synthetic inputs · Session results stay separate from benchmarks';
        dispose=studySetup($('results'),kind,r=>{
          if(epoch!==current)return;
          report=r?{study:r.action,run:'session',results:r}:null;
          $('studySave').disabled=!report;
          if(r&&r.action!=='structure')recent.set(r.action,r);
        },mode=>{
          for(const b of document.querySelectorAll('nav button'))b.classList.toggle('active',b.id===(mode==='dock'?'docking':mode));
        },currentCompound());
      }
      return;
    }
    if(id==='stoichiometry'){
      epoch++;message('');
      $('studyMeta').textContent='Import a scheme or build a table from individual structures.';
      $('studySave').disabled=false;
      renderWorksheet($('results'),currentCompound());return;
    }
    if(id==='validation'){
      epoch++;message('');
      $('studyMeta').textContent='Evidence snapshot · 15 December 2026 · Independent review pending';
      $('studySave').disabled=false;
      renderEvidence($('results'));sessionReview($('results'),recent);return;
    }
    if(id==='carfilzomib'){
      const token=++epoch;
      Promise.all([get('/tv20s.json').then(r=>r.json()),displayData()]).then(([tvData,display])=>{
        if(epoch!==token)return;
        const study=carfilzomibView($('results'),tvData,display['8p0t']);
        dispose=study.close;
        report={study:id,run:'cfz-1',results:study.results};
        $('studyMeta').textContent='Trichomonas vaginalis · β5 · 8P0T · Exploratory noncovalent docking';
        $('studySave').disabled=false;
        message('');
      }).catch(e=>{if(epoch===token)message('Study unavailable. '+e.message)});
      return;
    }
    if(tv){
      const token=++epoch;
      Promise.all([get('/tv20s.json').then(r=>r.json()),get('/tv-results.json').then(r=>r.json()),displayData()]).then(([data,pilot,display])=>{
        if(data.sha256!==display['8p0t'].sha256||data.sha256!==pilot.sha256||pilot.entry!=='8P0T'||pilot.chain!=='L')throw Error('Tv20S reference mismatch.');
        data.pilot=pilot;
        if(epoch!==token)return;
        report={study:'tv20s',run:'8P0T',results:data};
        $('studyMeta').textContent='Trichomonas vaginalis · 8P0T · Cryo-EM '+data.resolution+' Å · Exploratory redocking';
        $('studySave').disabled=false;$('studySave').title='Export the experimental coordinates and all Tv20S search leaders';
        message('');dispose=tv20s(data,proteinModel(display['8p0t']));
      }).catch(e=>{if(epoch===token)message('Structure unavailable. '+e.message)});
    }else refresh(++epoch);
  }
  $('systemChoice').onchange=()=>open($('systemChoice').value);
  $('stoichiometry').onclick=()=>open('stoichiometry');
  $('sar').onclick=()=>open('sar');
  $('newStudy').onclick=()=>open('custom',['sar','bbb'].includes(active)?active:'dock');
  $('validation').onclick=()=>open('validation');
  $('docking').onclick=()=>open('tv20s');$('bbb').onclick=()=>open('bbb');
  $('studyRun').onclick=()=>{
    const name=active;
    modal('Run public benchmark');
    $('content').append(Object.assign(document.createElement('p'),{textContent:name==='docking'?
      'Run six fixed 1IEP redocking trials on four CPU threads. Allow several minutes.':
      'Evaluate ADMET-AI and two baselines on the locked public B3DB sample using the CPU.'}));
    choice('Run '+labels[name],'Store new results locally. No uploaded structures are used.','play',async()=>{
      $('studyRun').disabled=true;
      try{
        await get('/studies/'+name+'/run',{method:'POST',headers:{'X-Public-Benchmark':name}});
        if(active===name)refresh(++epoch);
      }catch(e){message(e.message);$('studyRun').disabled=false}
    });
  };
  $('studySave').onclick=()=>{
    const summary=active==='validation',sheet=active==='stoichiometry';
    if(!summary&&!sheet&&!report)return;
    const a=document.createElement('a');
    const file=sheet?new Blob([worksheetCSV()],{type:'text/csv;charset=utf-8'}):summary?new Blob([evidenceMarkdown()],{type:'text/markdown'}):
      new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    a.href=URL.createObjectURL(file);
    a.download=sheet?'Oxiranyl-stoichiometry.csv':summary?'Oxiranyl-validation.md':'oxiranyl-'+active+'-'+report.run+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  return {leave, open};
}

export function bestTrial(runs,through){
  let best=0;
  for(let i=1;i<=through;i++)if(runs[i].poses[0].score<runs[best].poses[0].score)best=i;
  return best;
}

// Standard state 1 mol/L. Scores never enter the equilibrium calculation.
export function bindingG(kdNM,kelvin){
  if(!Number.isFinite(kdNM)||kdNM<=0||!Number.isFinite(kelvin)||kelvin<=0)return null;
  return .00198720425864*kelvin*(Math.log(kdNM)-Math.log(1e9));
}
const thermalStops=[[0,[95,240,232]],[.25,[110,176,255]],[.5,[194,149,255]],[.75,[255,132,137]],[1,[255,209,101]]];
export function poseScale(runs){
  const scores=runs.flatMap(r=>r.poses.map(p=>p.score));
  const low=Math.min(...scores),high=Math.max(...scores);
  const channels=score=>rgb(high===low?0:(score-low)/(high-low),thermalStops);
  return {low,high,channels,color:score=>cssColor(channels(score))};
}
export function includedPoses(runs,selected,mode,cloud=false){
  if(mode==='single')return [selected];
  if(mode==='leaders'){
    const leaders=runs.map(r=>r.poses[0]);
    return cloud||leaders.includes(selected)?leaders:[...leaders,selected];
  }
  return runs.flatMap(r=>r.poses);
}
export function poseOverlay(runs,selected,mode,scale){
  const all=runs.flatMap(r=>r.poses);
  const others=includedPoses(runs,selected,mode);
  return {
    color:scale.channels(selected.score),
    traces:others.filter(p=>p!==selected).map(p=>({xyz:p.xyz,color:scale.channels(p.score)})),
    // Hold the camera frame fixed when switching filters or inspecting an outlier.
    points:all.flatMap(p=>p.xyz)
  };
}
function orientationPanel(){
  return `<section id="orientations" hidden>
    <h2>Vina scores · kcal/mol</h2>
    <p>Choose a pose to inspect it in 3D. Columns show rank within each run.</p>
    <div id="poseMatrix"></div>
    <div id="heatKey"><span></span><i></i><span></span></div>
    <output id="scoreGap"></output>
    <p>The lowest score only ranks sampled poses. Compare RMSD and contact recall to check crystal agreement.</p>
    <div class="equilibrium"><h2>Binding free energy</h2>
    <p>Independent example · ΔG° = RT ln(Kd / 1 M). The poses have no measured Kd.</p>
    <label>Kd (nM)<input id="kdNM" type="number" min="0" step="any" value="100"></label>
    <label>Temperature (K)<input id="kelvin" type="number" min="0" step="any" value="298.15"></label>
    <output id="bindingG"></output></div></section>`;
}
function docking(d,runId,receptorHash,snapshot=false) {
  $('results').innerHTML='<div class="studyGrid"><section class="panel plot">'+
    '<div class="plotHead"><div class="tabs"><button id="view3d" class="active">3D pocket</button><button id="thermal">Pose heatmap</button><button id="field">Affinity field</button><button id="stretch">Bond stretch</button></div>'+
    '<select aria-label="Probe type" id="probe"></select>'+
    '<select aria-label="Bond projection" id="projection" hidden><option value="auto">Separate atoms</option><option value="yz">Original YZ plane</option></select></div>'+
    '<div id="overlayTools" hidden><label>View <select id="poseStyle"><option value="cloud">Density cloud</option><option value="sticks">Pose sticks</option></select></label>'+
    '<label>Show <select id="poseScope"><option value="all">All poses</option><option value="leaders">Run leaders + selection</option><option value="single">Selection only</option></select></label>'+
    '<span id="overlayCount" role="status"></span>'+
    '<label><input type="checkbox" id="heatPocket" checked> Pocket</label><label><input type="checkbox" id="heatCrystal"> Crystal ligand</label>'+
    '<label id="selectedLabel"><input type="checkbox" id="heatSelected" checked> Selected pose</label>'+
    '<label id="cloudLabel">Opacity <input type="range" id="cloudOpacity" min="0" max="100" value="58"></label></div>'+
    '<div id="pocketPanel"></div><div id="pocketLegend"></div>'+
    '<div class="mapFrame" id="flatPanel"><canvas id="map" tabindex="0" width="1000" height="1000" aria-label="Vina field in the YZ plane. Arrow keys select grid points."></canvas>'+
    '</div>'+
    '<div id="scale"></div><div class="mapControls" id="mapOptions"><div id="sliceBar"><label for="slice">X slice</label><input id="slice" type="range" min="0" max="54" value="27"><output id="sliceOut"></output></div>'+
    '<label><input type="checkbox" id="contours" checked>Contours</label><label><input type="checkbox" id="poseVisible" checked><span class="poseKey">Pose</span></label><label><input type="checkbox" id="native" checked><span class="refKey">Reference</span></label></div></section>'+
    '<div class="panel readout"><div class="controls">'+input('Search / seed','trial')+input('Pose','pose')+'</div>'+
    '<div id="measures" class="metrics"></div>'+orientationPanel()+'<div id="trialPlayer"><div class="trialLine"><button id="playTrials">Play trials</button><span id="trialStep"></span><button id="bestTrial">Best so far</button></div><div id="steps"></div><div id="trialBest"></div></div><div id="pocketSettings"></div><div id="model"></div></div></div>'+
    '<p class="caption"><strong>Figure 1.</strong> <span id="dockCaption"></span></p>'+
    '<details class="studyTable"><summary>Redocking trials and recovery criteria</summary><p id="signal"></p><div id="runTable"></div>'+
    '<p>RMSD compares the 37 ligand heavy atoms with the crystal structure, accounting for symmetry without refitting. Recall counts reference contacts recovered within 4 Å. Each row reports the top pose and the lowest RMSD among all returned poses. The receptor was rigid and the search started from the bound conformation in a known pocket.</p></details>';
  let runs=d.runs, playing, live=false,through=0,total=d.runs.length;
  function stop(){
    clearInterval(playing);playing=null;
    $('playTrials').textContent='Play trials';
  }
  let thermal=snapshot,scale;
  if(snapshot){
    for(const id of ['view3d','field','stretch'])$(id).hidden=true;
  }
  function equilibrium(){
    const g=bindingG($('kdNM').valueAsNumber,$('kelvin').valueAsNumber);
    $('bindingG').textContent=Number.isFinite(g)?'ΔG°  '+g.toFixed(3)+' kcal/mol':'Enter positive, finite values.';
  }
  $('kdNM').oninput=$('kelvin').oninput=equilibrium;
  equilibrium();
  function setRuns(next){
    runs=next;
    scale=poseScale(runs);
    const key=$('heatKey');
    key.firstElementChild.textContent=scale.low.toFixed(3);
    key.lastElementChild.textContent=scale.high.toFixed(3);
    key.querySelector('i').style.background=scale.low===scale.high?scale.color(scale.low):
      'linear-gradient(90deg,'+thermalStops.map(([,c])=>cssColor(c)).join(',')+')';
    const matrix=$('poseMatrix'),cols=Math.max(...runs.map(r=>r.poses.length));
    matrix.style.gridTemplateColumns='auto repeat('+cols+',minmax(48px,1fr))';
    matrix.replaceChildren();
    function label(text){
      const el=document.createElement('span');el.textContent=text;matrix.append(el);
    }
    label('Run');
    for(let j=1;j<=cols;j++)label('#'+j);
    runs.forEach((r,i)=>{
      label(i+1);
      r.poses.forEach((p,j)=>{
        const b=document.createElement('button');
        b.textContent=p.score.toFixed(2);
        b.style.background=scale.color(p.score);
        b.title='Run '+(i+1)+', rank '+(j+1)+', '+p.score+' kcal/mol, RMSD '+f(p.rmsd)+' Å';
        b.setAttribute('aria-label',b.title);
        b.onclick=()=>{stop();$('trial').value=i;through=live?runs.length-1:i;trial(j)};
        matrix.append(b);
      });
      for(let j=r.poses.length;j<cols;j++)label('–');
    });
    options('trial',runs.map((r,i)=>['E'+r.effort+'  /  '+r.seed,i]));
    $('steps').replaceChildren(...runs.map((r,i)=>{
      const b=document.createElement('button');
      b.textContent=i+1;
      b.title='Seed '+r.seed+' · '+f(r.poses[0].score)+' kcal/mol';
      b.setAttribute('aria-label','Trial '+(i+1));
      b.onclick=()=>{stop();step(i)};
      return b;
    }));
  }
  function step(i,keep=false){
    $('trial').value=i;
    through=live?runs.length-1:keep?through:i;
    trial();
  }
  function sync(){
    const i=+$('trial').value, best=bestTrial(runs,through);
    $('trialStep').textContent=(live?'Live ':'Trial ')+(i+1)+' / '+total;
    $('trialBest').textContent='Best through '+(through+1)+' · '+f(runs[best].poses[0].score)+' kcal/mol · Trial '+(best+1);
    Array.from($('steps').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  }
  $('bestTrial').onclick=()=>{stop();step(bestTrial(runs,through),true)};
  $('playTrials').onclick=()=>{
    if(playing){stop();return}
    if(through===runs.length-1||through!==+$('trial').value)step(0);
    else if(+$('pose').value!==0)step(through);
    $('playTrials').textContent='Pause';
    playing=setInterval(()=>{
      if(through+1<runs.length)step(through+1);
      if(through===runs.length-1)stop();
    },1700);
  };
  setRuns(runs);
  const names={C_H:'Hydrophobic carbon',C_P:'Polar carbon',N_A:'Nitrogen acceptor',N_D:'Nitrogen donor',O_A:'Oxygen acceptor'};
  options('probe',(d.probes||[]).map(k=>[names[k],k]));
  $('runTable').innerHTML=table(['Search effort','Seed','Modes','Score (kcal/mol)','Top RMSD','Best RMSD','Recall','Pairs <2 Å'],
    d.runs.map(r=>[r.effort,r.seed,r.poses.length,f(r.poses[0].score),f(r.poses[0].rmsd)+' Å',f(r.best_rmsd)+' Å',
      percent(r.poses[0].recall),r.poses[0].close_pairs]));
  $('signal').textContent=d.runs.filter(r=>r.poses[0].recovered).length+' of '+d.runs.length+
    ' top poses met both pilot thresholds, RMSD ≤2 Å and contact recall ≥70%.';
  let pose, bondMode=false, selected=0, grid=null, u=27,v=27, ticket=0;
  const canvas=$('map'),ctx=canvas.getContext('2d');
  const N=d.grid_size, mid=(N-1)/2, z=() => +$('slice').value;
  const at=(axis,i)=>d.grid_center[axis]+(i-mid)*d.spacing;
  const xy=pt=>[500+(pt[1]-d.grid_center[1])*1000/((N-1)*d.spacing),500-(pt[2]-d.grid_center[2])*1000/((N-1)*d.spacing)];
  let separated;
  const autoView=()=>bondMode&&$('projection').value==='auto';
  const position=i=>autoView()?separated[i]:xy(pose.xyz[i]);
  const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  const lengths=([a,b,k,r0])=>energy(k,dist(pose.xyz[a],pose.xyz[b])-r0);
  const atom=i=>d.atoms[i]+(i+1);
  let sliceImage=null,fieldStatus='Loading field…',in3D=true;
  const pocket=pocketView(d,runId,$('pocketPanel'),$('pocketSettings'),$('pocketLegend'),
    {probe:$('probe'),caption:$('dockCaption'),receptorHash,snapshot,penalty:lengths,fieldStops,stretchStops,rgb,legendPosition,colorTable});
  function plane(){
    sliceImage=null;
    if(!grid)return;
    const layer=document.createElement('canvas');
    const size=756;
    layer.width=layer.height=size;
    const samples=fieldPlane(grid,N,z(),size);
    const pixels=fieldPixels(samples,size,$('contours').checked);
    layer.getContext('2d').putImageData(new ImageData(pixels,size,size),0,0);
    sliceImage=layer;
  }
  let cachedVolume;
  for(const id of ['poseScope','poseStyle','heatCrystal','heatSelected','heatPocket'])$(id).onchange=()=>renderMap();
  $('cloudOpacity').oninput=()=>renderMap();
  function renderMap(){
    if(in3D){
      const layer=thermal?poseOverlay(runs,pose,$('poseScope').value,scale):null;
      if(layer){
        layer.crystal=$('heatCrystal').checked;
        layer.pocket=$('heatPocket').checked;
        const cloud=$('poseStyle').value==='cloud';
        $('poseScope').options[1].textContent=cloud?'Run leaders':'Run leaders + selection';
        $('cloudLabel').hidden=$('selectedLabel').hidden=!cloud;
        layer.showSelected=!cloud||$('heatSelected').checked;
        let count=layer.traces.length+1,extra=cloud?'':' · Thick sticks show selection';
        if(cloud){
          const poses=includedPoses(runs,pose,$('poseScope').value,true);
          count=poses.length;
          if(!poses.includes(pose))extra=' · Selection outside cloud';
          if(cachedVolume?.scale!==scale||cachedVolume.poses.length!==poses.length||
              poses.some((p,i)=>p!==cachedVolume.poses[i])){
            cachedVolume={scale,poses,volume:poseDensity(poses,scale)};
          }
          layer.volume=cachedVolume.volume;
          layer.opacity=+$('cloudOpacity').value/100;
        }
        $('overlayCount').textContent=count+(count===1?' pose':' poses')+extra;
      }
      pocket.show(pose,grid,fieldStatus,layer);return;
    }
    ctx.clearRect(0,0,1000,1000);
    if(!bondMode&&sliceImage)ctx.drawImage(sliceImage,0,0,1000,1000);
    ctx.lineCap='round';
    function line([x,y],[X,Y],width,color) {
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    function ligand(){
      if(!bondMode&&$('native').checked){
        ctx.setLineDash([9,9]);
        for(const [a,b] of d.bonds)line(xy(d.reference[a]),xy(d.reference[b]),9,'#082037a8');
        for(const [a,b] of d.bonds)line(xy(d.reference[a]),xy(d.reference[b]),5,'#80ffdc');
        ctx.setLineDash([]);
      }
      if(!bondMode&&!$('poseVisible').checked)return;
      if(bondMode){
        ctx.save();
        ctx.globalAlpha=.45;
        ctx.filter='blur(12px)';
        for(const bond of d.bonds){
          const [a,b]=bond;
          line(position(a),position(b),26,cssColor(rgb(lengths(bond),stretchStops)));
        }
        ctx.restore();
      }
      for(const [a,b] of d.bonds)line(position(a),position(b),bondMode?22:12,'#0a1022c9');
      d.bonds.forEach((bond,i)=>{
        const [a,b]=bond, color=bondMode?'rgb('+rgb(lengths(bond),stretchStops).join(',')+')':'#f7fbff';
        line(position(a),position(b),bondMode?15:5,color);
        if(bondMode&&i===selected)line(position(a),position(b),4,'white');
      });
      pose.xyz.forEach((_,i)=>{
        const [x,y]=position(i);
        ctx.beginPath();ctx.arc(x,y,bondMode?13:9,0,Math.PI*2);
        ctx.strokeStyle='#101629';ctx.lineWidth=4;
        ctx.fillStyle=({O:'#ff785d',N:'#70b1ff'})[d.atoms[i]]||'#f6f9ff';ctx.fill();ctx.stroke();
      });
    }
    ligand();
    if(bondMode){
      for(const a of d.bonds[selected].slice(0,2)){
        const [x,y]=position(a);ctx.beginPath();ctx.arc(x,y,22,0,Math.PI*2);
        ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();
      }
      const [a,b]=d.bonds[selected];
      markScale(lengths(d.bonds[selected]),true,atom(a)+' – '+atom(b));
      return;
    }
    $('sliceOut').textContent=f(at(0,z()),3)+' Å';
    if(!grid){
      $('scalePoint').hidden=true;
      $('gridValue').textContent=fieldStatus;
    }
    if(grid){
      const x=1000*u/(N-1),y=1000*(1-v/(N-1));
      ctx.setLineDash([6,7]);
      for(const [width,ink] of [[4,'#07111c4d'],[1.8,'#ffffffbd']]){
        line([x,0],[x,1000],width,ink);
        line([0,y],[1000,y],width,ink);
      }
      ctx.setLineDash([]);
      ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);
      ctx.lineWidth=6;ctx.strokeStyle='#091220';ctx.stroke();
      ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();
      markScale(grid[(v*N+u)*N+z()],false,'Y '+f(at(1,u),2)+' · Z '+f(at(2,v),2)+' Å');
    }
  }
  async function loadGrid(){
    const id=++ticket;
    grid=null;sliceImage=null;fieldStatus='Loading field…';renderMap();
    try{
      const data=await (await get('/studies/docking/grid/'+$('probe').value+'/'+runId)).json();
      if(id!==ticket||!canvas.isConnected)return;
      grid=data;if(!in3D)plane();renderMap();
    }catch(e){
      if(id!==ticket||!canvas.isConnected)return;
      fieldStatus=e.message;grid=null;renderMap();
    }
  }
  function stretchPlot(){
    const [a,b,k,r0]=d.bonds[selected], actual=dist(pose.xyz[a],pose.xyz[b]);
    const dx=Math.max(.12,Math.abs(actual-r0)*1.2),max=energy(k,-dx);
    const y=x=>132-110*energy(k,x)/max;
    const track=Array.from({length:99},(_,i)=>{
      const delta=dx*(i-49)/50;
      return cssColor(rgb(energy(k,delta),stretchStops));
    });
    const curve=Array.from({length:101},(_,i)=>[i*3,y(dx*(i/50-1))].join(',')).join(' ');
    const stops=stretchStops.filter(([n])=>n<max).concat([[max,rgb(max,stretchStops)]]);
    const ink=stops.map(([n,c])=>'<stop offset="'+n/max+'" stop-color="'+cssColor(c)+'"/>').join('');
    $('curve').innerHTML='<svg viewBox="-8 -4 316 164" role="img" aria-label="MMFF94 potential well with pose marker">'+
      '<defs><linearGradient id="well" gradientUnits="userSpaceOnUse" x1="0" y1="132" x2="0" y2="22">'+ink+'</linearGradient></defs>'+
      '<polygon points="0,132 '+curve+' 300,132" fill="url(#well)" opacity=".13"/>'+
      '<path d="M0 132H300M150 0V132" stroke="#768598" stroke-dasharray="4 5"/><polyline points="'+curve+'" fill="none" stroke="url(#well)" stroke-width="3"/>'+
      '<circle cx="'+(150+150*(actual-r0)/dx)+'" cy="'+y(actual-r0)+'" r="4.5" fill="#fff" stroke="#09121e" stroke-width="1.5"/>'+
      '<circle id="testMarker" r="8" fill="none" stroke-width="3"/>'+
      '<g fill="#b0bdcc" font-size="12"><text x="0" y="12">'+f(max,2)+' kcal/mol</text><text x="0" y="151">'+f(r0-dx)+'</text><text x="150" y="151" text-anchor="middle">'+f(r0)+' Å</text><text x="300" y="151" text-anchor="end">'+f(r0+dx)+'</text></g></svg>'+
      '<div class="stretchTest"><div class="curveKey"><span>Pose</span><label for="testLength">Explore length</label></div><input type="range" id="testLength" min="-98" max="98" value="0"><output id="testResult" for="testLength"></output></div>'+
      '<dl>'+pair('Pose length',f(actual,4)+' Å')+pair('Equilibrium length',f(r0)+' Å')+pair('Force constant',f(k)+' mdyn/Å')+'</dl>';
    $('testLength').style.setProperty('--energy-track','linear-gradient(90deg,'+track.join(',')+')');
    const explore=()=>{
      const delta=dx*Number($('testLength').value)/100;
      $('testMarker').setAttribute('cx',150+150*delta/dx);
      $('testMarker').setAttribute('cy',y(delta));
      const penalty=energy(k,delta),color=cssColor(rgb(penalty,stretchStops));
      $('testMarker').setAttribute('stroke',color);
      $('testResult').parentElement.style.setProperty('--handle',color);
      $('testResult').textContent=f(r0+delta,4)+' Å  /  '+f(penalty,4)+' kcal/mol';
    };
    $('testLength').oninput=explore;explore();
    $('bondChoice').value=selected;
    renderMap();
  }
  function redraw(){
    $('orientations').hidden=!thermal;
    $('overlayTools').hidden=!thermal;
    $('trialPlayer').hidden=thermal;
    $('thermal').classList.toggle('active',thermal);
    $('thermal').setAttribute('aria-pressed',String(thermal));
    if(thermal){
      const buttons=$('poseMatrix').querySelectorAll('button');
      runs.flatMap(r=>r.poses).forEach((p,i)=>buttons[i].setAttribute('aria-pressed',String(p===pose)));
      $('scoreGap').textContent='+'+(pose.score-scale.low).toFixed(3)+' kcal/mol above minimum · '+percent(pose.recall)+' recall';
    }
    $('flatPanel').hidden=$('scale').hidden=$('model').hidden=in3D;
    $('pocketPanel').hidden=$('pocketSettings').hidden=$('pocketLegend').hidden=!in3D;
    $('pocketSettings').hidden=!in3D||thermal;
    $('mapOptions').hidden=bondMode||in3D;
    $('probe').hidden=bondMode;
    $('projection').hidden=!bondMode;
    canvas.classList.toggle('bondMap',bondMode);
    $('scale').innerHTML=legend(bondMode);
    $('view3d').setAttribute('aria-pressed',String(in3D&&!thermal));
    $('view3d').classList.toggle('active',in3D&&!thermal);
    $('field').setAttribute('aria-pressed',String(!bondMode&&!in3D));
    $('stretch').setAttribute('aria-pressed',String(bondMode));
    $('field').classList.toggle('active',!bondMode&&!in3D);$('stretch').classList.toggle('active',bondMode);
    $('measures').innerHTML=metric('Vina score',f(pose.score),'kcal/mol')+metric('Pose RMSD',f(pose.rmsd),'Å');
    if(!in3D)$('dockCaption').textContent=bondMode?'MMFF94 estimates the energy cost of stretching a ligand bond. This value excludes receptor interactions.':
      'The docked pose (white) and crystal structure (dashed) are projected onto the probe map. Teal indicates favorable regions and warm colors indicate penalties.';
    if(in3D){renderMap();return}
    pocket.hide();
    if(bondMode){
      $('model').innerHTML=input('Ligand bond · MMFF94','bondChoice')+'<div id="curve"></div>'+
        '<details><summary>How stretch is modeled</summary><p>Click a bond to see its stretch penalty. The white dot marks its length in the pose. The ring follows the slider. Colors saturate at 3 kcal/mol.</p><p>Separate atoms chooses a viewing angle for each pose to reduce overlap. Only the display rotates. Both projections use the original 3D coordinates for every calculation.</p><p>Δ = pose length − equilibrium length, in Å. E = ½ × 143.9325 × k × Δ² × (1 − 2Δ + 7Δ²/3). Parameters come from RDKit MMFF94. The reference stretch sum was checked against RDKit.</p><p>This isolated intramolecular term excludes angles, torsions, solvent and receptor interactions. It cannot estimate bond breaking or binding free energy.</p></details>';
      options('bondChoice',d.bonds.map(([a,b],i)=>[atom(a)+' – '+atom(b),i]));
      $('bondChoice').onchange=()=>{selected=+$('bondChoice').value;stretchPlot()};
      canvas.setAttribute('aria-label','Bond stretch projection. Use left and right arrows to change bonds.');
      stretchPlot();
    }else{
      canvas.setAttribute('aria-label','Probe map at a fixed X. Arrow keys select Y and Z.');
      $('model').innerHTML='<h2>Interaction model</h2><dl>'+pair('Intermolecular',f(pose.inter)+' kcal/mol')+
        pair('Internal',f(pose.intra)+' kcal/mol')+pair('Unbound term',f(pose.unbound)+' kcal/mol')+
        pair('Contact recall',percent(pose.recall))+pair('Pairs below 2 Å',pose.close_pairs)+'</dl>'+
        '<p>The bright contour marks zero. Use the pointer or arrow keys to read probe energy at a grid point.</p>'+
        '<details><summary>How Vina scores a pose</summary><p>Vina scores a flexible ligand against a rigid receptor. It combines two distance-based Gaussian terms, repulsion, hydrophobic contact and hydrogen bonding with a flexibility adjustment. The final score includes reference-state and torsion corrections. The displayed terms alone do not sum to the score.</p><p>Maps use a 0.375 Å grid. Colors interpolate samples, saturating outside the legend. The crosshair reads the nearest raw point. Contour levels are −0.5, 0, 3, 9, 18 and 24 kcal/mol. The grid is distinct from the MMFF94 bond-stretch model.</p></details>';
      renderMap();
    }
  }
  function choose(){
    pose=runs[+$('trial').value].poses[+$('pose').value];
    sync();
    separated=separatedView(pose.xyz);
    redraw();
  }
  function trial(rank=0){
    options('pose',runs[+$('trial').value].poses.map(p=>['Rank '+p.rank,p.rank-1]));
    $('pose').value=rank;choose();
  }
  const clamp=x=>Math.min(N-1,Math.max(0,x));
  canvas.onpointermove=e=>{
    if(bondMode)return;
    const nextU=clamp(Math.round(e.offsetX/canvas.clientWidth*(N-1)));
    const nextV=clamp(Math.round((1-e.offsetY/canvas.clientHeight)*(N-1)));
    if(nextU===u&&nextV===v)return;
    u=nextU;v=nextV;renderMap();
  };
  canvas.onclick=e=>{
    if(!bondMode)return;
    const x=e.offsetX*1000/canvas.clientWidth,y=e.offsetY*1000/canvas.clientHeight;
    const distances=d.bonds.map(([a,b])=>{
      const [i,j]=position(a),[l,m]=position(b);
      const dx=l-i,dy=m-j,t=Math.min(1,Math.max(0,((x-i)*dx+(y-j)*dy)/(dx*dx+dy*dy||1)));
      return Math.hypot(x-i-t*dx,y-j-t*dy);
    });
    const nearest=Math.min(...distances);
    if(nearest>Math.max(24,14000/canvas.clientWidth))return;
    selected=distances.indexOf(nearest);stretchPlot();
  };
  canvas.onkeydown=e=>{
    const step={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!step)return;
    e.preventDefault();
    if(bondMode){selected=(selected+step[0]+step[1]+d.bonds.length)%d.bonds.length;stretchPlot()}
    else{u=clamp(u+step[0]);v=clamp(v+step[1]);renderMap()}
  };
  $('trial').onchange=()=>{stop();step(+$('trial').value)};
  $('pose').onchange=()=>{stop();choose()};
  for(const id of ['view3d','thermal','field','stretch'])$(id).onclick=()=>{
    thermal=id==='thermal';in3D=thermal||id==='view3d';bondMode=id==='stretch';
    if(thermal)stop();
    if(id==='field')plane();
    redraw();
  };
  $('projection').onchange=()=>stretchPlot();
  let frame;
  $('slice').oninput=$('contours').onchange=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(canvas.isConnected){plane();renderMap()}});
  };
  $('poseVisible').onchange=renderMap;
  $('native').onchange=renderMap;$('probe').onchange=loadGrid;
  trial();
  if(!snapshot)loadGrid();
  const cleanup=()=>{stop();cancelAnimationFrame(frame);pocket.destroy()};
  cleanup.preview=preview=>{
    if(!preview&&!live)return;
    if(preview&&JSON.stringify(preview.reference)!==JSON.stringify(d.reference)){
      throw Error('Reference mismatch. Live overlay unavailable.');
    }
    if(preview&&live&&runs.length===preview.runs.length)return;
    stop();live=!!preview;total=preview?.total||d.runs.length;
    $('playTrials').disabled=live;
    $('runTable').closest('details').hidden=live;
    setRuns(preview?.runs||d.runs);
    step(live?runs.length-1:0);
  };
  return cleanup;
}

const edits={parent:'CP-17',minusC:'Remove C',plusC:'Add C',plusO:'Add O',plusF:'Add F'};
const variantNames={parent:'CP-17',minusC:'CP-17 − C',plusC:'CP-17 + C',plusO:'CP-17 + O',plusF:'CP-17 + F'};

export function tailDiagram(key){
  const extra=key.startsWith('plus'),short=key==='minusC';
  const points=['138,27','116,40','94,27','72,40','50,27','28,40'];
  const tail=short?4:5;
  const [x,y]=points[tail].split(',').map(Number);
  return '<svg viewBox="0 0 235 63" role="img" aria-label="'+edits[key]+' · acyl tail">'+
    '<g stroke="#414855" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
    '<polyline points="'+points.slice(0,tail+1).join(' ')+'"/><path d="M136 26V15 M140 26V15 M138 27L151 35 M169 35L183 27"/>'+
    (extra?'<path d="M28 40L15 32" stroke="#06c"/>':'')+'</g>'+
    '<g font-size="12" text-anchor="middle" font-weight="600"><text x="138" y="12" fill="#c53044">O</text>'+
    '<text x="160" y="43" fill="#06c">N</text><text x="160" y="55" fill="#06c">H</text>'+
    '<text x="207" y="31" fill="#667085">Core</text>'+
    (extra?'<text x="9" y="31" fill="#06c">'+(key==='plusO'?'HO':key.at(-1))+'</text>':
      '<circle cx="'+x+'" cy="'+y+'" r="4" fill="#06c"/>')+'</g></svg>';
}

function tv20s(data,protein){
  const pilot=data.pilot,variants=pilot.variants,parent=variants.parent;
  const site5=data.sites.find(s=>s.component==='DA');
  const frame=[...site5.xyz,...parent.runs[0].xyz];
  $('results').innerHTML=`
    <div class="studyGrid tvGrid">
      <section class="panel plot">
        <div class="plotHead"><h2 id="tvTitle">Pose comparison</h2><select id="site" aria-label="Tv20S view"></select></div>
        <div id="pocketPanel"></div><div id="pocketLegend"></div>
        <div id="tvKey"></div>
      </section>
      <div class="panel readout">
        <div id="siteInfo"></div>
        <div id="editControls">
          <div class="tvLine"><label for="tvSeed">Search</label><select id="tvSeed"></select></div>
          <div class="tvLine"><label for="tvReference">Compare with</label><select id="tvReference">
            <option value="bound">8P0T · bound</option><option value="parent">Original CP-17</option></select></div>
          <details id="editTail"><summary>Edit molecule</summary>
            <div class="tailRow"><div id="draft"></div><strong id="formula"></strong></div>
            <div id="atomsEdit"></div>
            <div class="tvLine"><button id="revertEdit">Restore CP-17</button><button id="acceptEdit" class="btn primary">Accept edit</button></div>
            <p id="draftStatus" role="status"></p>
          </details>
        </div>
        <div id="pocketSettings"></div>
      </div>
    </div>
    <p class="caption" id="tvNote"></p>
    <details class="studyTable" id="tvTable"><summary>Search results and atom mapping</summary><div id="seedTable"></div>
      <p>Each entry is the top pose from a separate Vina 1.2.7 search. The lowest score determines the default pose. RMSD compares the shared scaffold with X5C in the original protein frame, allowing a phenyl flip. The reactive group is excluded. The CP-17 criterion was ≤2 Å with no pairs below 2 Å in at least two searches. No search passed.</p>
      <p>Edits replace the terminal group of the original hexanoyl tail, one at a time. Hydrogens adjust implicitly. All five molecules were prepared and docked in advance. Accepting a change loads those coordinates. Score differences also reflect search variability.</p>
    </details>
    <details class="studyTable"><summary>Structure and method</summary>
      <p id="copyResult"></p><p>Silhan et al. (2024), DOI 10.1038/s41467-024-53022-w. The deposited component X5C includes the reacted group. Following the noncovalent approximation described by Miyamoto et al. (2025), DOI 10.1128/aac.00893-25, the β5 model omits the catalytic Thr incorporated in X5C and retains author Thr2. Chain N Lys103 was incomplete and excluded outside the box. The search uses an experimental site and a rigid receptor.</p>
      <p>Ribbons use the helices and β-strands annotated in 8P0T. Arrows follow the strand direction. Surface approximates the solvent-excluded boundary of protein heavy atoms with a 1.4 Å probe. The full view uses a coarser mesh. Pocket cuts away the front of the protein. Full 20S shows the assembly. Ligands and selected sticks stay in front in both views. Pocket sticks show residues within 4 Å of the active molecule. Labels use mmCIF sequence IDs. Click a residue to inspect the nearest pair. Shift-drag to pan.</p>
    </details>`;
  options('site',[['β5 · Prediction','model'],...data.sites.map((s,i)=>[s.subunit+' · 8P0T '+s.chain+' / '+s.component,i])]);
  let view,applied='parent',draft='parent',model;
  function stage(key){
    draft=key;
    $('draft').innerHTML=tailDiagram(key);
    $('formula').textContent=variants[key].formula;
    $('acceptEdit').disabled=key===applied;
    $('revertEdit').disabled=key==='parent'&&applied==='parent';
    $('draftStatus').textContent=key===applied?'One terminal edit at a time. Each uses three saved searches.':
      'Preview only. Accept to load the saved poses for '+variantNames[key]+'.';
    for(const b of $('atomsEdit').children)b.setAttribute('aria-pressed',String(key===b.value));
  }
  for(const [key,text] of Object.entries(edits)){
    const button=document.createElement('button');
    button.textContent=text;button.value=key;button.onclick=()=>stage(key);
    $('atomsEdit').append(button);
  }
  const reference=()=>$('tvReference').value==='parent'?
    {xyz:parent.runs.find(r=>r.seed===variants[applied].runs[+$('tvSeed').value].seed).xyz,bonds:parent.bonds,color:[0,153,158]}:{xyz:site5.xyz,bonds:data.bonds};
  function keyLine(){
    const original=$('tvReference').value==='parent';
    $('tvKey').innerHTML='<span>'+variantNames[applied]+' · predicted</span><span class="'+(original?'mint':'pink')+'">'+
      (original?'Original CP-17 · same seed':'8P0T · bound X5C')+'</span>';
  }
  function showRun(){
    const value=variants[applied],run=value.runs[+$('tvSeed').value];
    const paired=parent.runs.find(r=>r.seed===run.seed);
    const delta=run.score-paired.score;
    $('siteInfo').innerHTML='<div class="metrics">'+metric('Vina score',f(run.score,2),'kcal/mol')+
      metric('Scaffold RMSD',f(run.rmsd,2),'Å')+'</div>'+
      '<p class="tvDelta">'+(applied==='parent'?'Outside the 2 Å recovery criterion':
      'Score change vs CP-17 · '+(delta>0?'+':'')+f(delta,2)+' kcal/mol · same seed')+'</p>';
    $('tvTitle').textContent=variantNames[applied];
    $('tvNote').textContent='Known-site, noncovalent redocking. RMSD uses '+value.mapped+
      ' shared heavy atoms against 8P0T. Scores do not establish affinity or covalent binding.';
    $('seedTable').innerHTML=table(['Seed','Vina (kcal/mol)','RMSD (Å)','Pairs <2 Å'],value.runs.map(r=>[r.seed,f(r.score),f(r.rmsd,2),r.clashes]));
    view.updateReference(reference(),false);keyLine();view.show(run,null,'');
  }
  function apply(key){
    applied=key;stage(key);
    const value=variants[key];
    options('tvSeed',value.runs.map((r,i)=>[(i===0?'Best · ':'Seed ')+r.seed,i]));
    $('tvReference').querySelector('[value=parent]').disabled=key==='parent';
    $('tvReference').value=key==='parent'?'bound':'parent';
    if(!model)show();
    else{
      view.changeLigand({...value,names:value.atoms.map((e,i)=>e+(i+1))},{name:variantNames[key],reference:reference()});
      showRun();
    }
  }
  function show(){
    view?.destroy();
    model=$('site').value==='model';
    const site=model?site5:data.sites[+$('site').value],pairData=data.pairs.find(r=>r.chains.includes(site.chain));
    $('editControls').hidden=$('tvTable').hidden=!model;
    $('copyResult').textContent='Chains '+pairData.chains.join(' and ')+' align on '+pairData.matched_ca+
      ' Cα atoms. X5C copy RMSD is '+pairData.component_rmsd.toFixed(5)+' Å. The copies belong to the same experimental model.';
    const tv={protein,chain:site.chain,predicted:model,name:variantNames[applied],reference:reference(),
      frame:model?frame:site.xyz,edit:()=>{$('editTail').open=true;$('atomsEdit').firstChild.focus()}};
    const value=variants[applied];
    view=pocketView(model?{...value,names:value.atoms.map((e,i)=>e+(i+1))}:data,null,$('pocketPanel'),$('pocketSettings'),$('pocketLegend'),
      {tv,site:model?{residues:pilot.residues}:site,probe:{},fieldStops,stretchStops,legendPosition});
    if(model){showRun();return}
    $('tvTitle').textContent='Bound CP-17';
    $('siteInfo').innerHTML='<dl>'+pair('Subunit',site.subunit+' · '+site.accession)+
      pair('Protein / X5C',site.chain+' / '+site.component)+pair('Deposited link',site.link.length.toFixed(3)+' Å')+'</dl>';
    $('tvKey').innerHTML='<span>Experimental X5C · '+site.component+'</span>';
    $('tvNote').textContent='Deposited 8P0T coordinates. Distances include the linked residue.';
    view.show(site,null,'');
  }
  $('site').onchange=show;$('tvSeed').onchange=showRun;
  $('tvReference').onchange=()=>{view.updateReference(reference());keyLine()};
  $('acceptEdit').onclick=()=>apply(draft);$('revertEdit').onclick=()=>apply('parent');
  apply('parent');
  return ()=>view.destroy();
}

function bbb(d){
  const names=['ADMET-AI','Random forest','Prevalence'];
  const c=d.evaluation,sub=d.peptide[names[0]];
  $('results').innerHTML='<div class="studyGrid bbbGrid"><section class="panel plot">'+
    '<div class="plotHead"><h2>Probability calibration</h2><select id="algorithm" aria-label="Classifier"></select></div>'+
    '<div id="calibration"></div></section>'+
    '<div class="panel readout"><h2>Classification performance</h2><div class="metrics" id="bbbMetrics"></div><div id="matrix"></div>'+
    '<p id="errorRate"></p><p class="warning">BBB+ denotes compounds labeled as crossing the blood–brain barrier. The label gives no concentration. Overlap with the original ADMET-AI training data remains unresolved.</p></div></div>'+
    '<p class="caption"><strong>Figure 1.</strong> Each point compares predicted probability with the fraction labeled BBB+. Points below the diagonal indicate overprediction. Larger points represent more compounds.</p>'+
    '<section class="panel studyTable"><h2>Model comparison <span>95% scaffold bootstrap intervals · 500 draws</span></h2><div id="compare"></div></section>'+
    '<details class="studyTable"><summary>Dataset and model methods</summary><div class="method"><section><h2>Evaluation cohort</h2><dl>'+
    pair('Public B3DB rows',c.source)+pair('Invalid or mixed',c.invalid+c.mixtures)+pair('Conflicting parent labels',c.conflicting_rows)+
    pair('Repeat parent structures',c.duplicates)+pair('Shared with Martins',c.shared_parents)+pair('Shared scaffold rows',c.shared_scaffolds)+
    pair('Retained',c.included)+'</dl><p>Parent grouping ignores stereochemistry for overlap checks. The peptide-like subset contained '+sub.positive+' positive and '+sub.negative+' negative examples. '+(sub.coverage==='insufficient counts'?'Too few examples to assess subgroup performance.':'Subgroup results are exploratory.')+'</p></section>'+
    '<section><h2>What the model predicts</h2><p>ADMET-AI combines five message-passing classifiers for the Martins binary label. The comparison uses a Morgan fingerprint random forest and a constant positive rate trained on '+d.training.included+' Martins parents.</p>'+
    '<p>Higher ROC area and average precision are better. Lower Brier loss is better.</p></section></div></details>'+
    '<details class="panel studyTable"><summary>Calibration data</summary><div id="binTable"></div></details>';
  options('algorithm',names.map(n=>[n,n]));
  const pretty=x=>x?f(x.value)+(x.interval?'  ('+x.interval.map(v=>f(v)).join('–')+')':''):'Insufficient';
  $('compare').innerHTML=table(['Model','ROC area','Average precision','Brier loss'],names.map(name=>{
    const m=d.models[name];return [name,pretty(m.roc_auc),pretty(m.average_precision),pretty(m.brier)];
  }));
  function draw(){
    const name=$('algorithm').value,m=d.models[name];
    if(!m.confusion){
      $('calibration').textContent='Insufficient observations for evaluation.';
      for(const id of ['matrix','errorRate','bbbMetrics','binTable'])$(id).replaceChildren();
      return;
    }
    const {tp,tn,fp,fn}=m.confusion;
    $('bbbMetrics').innerHTML=metric('ROC area',f(m.roc_auc.value))+metric('Average precision',f(m.average_precision.value));
    $('matrix').innerHTML='<h2>At a 0.50 threshold</h2>'+table(['Actual','Predicted +','Predicted −'],[['BBB+',tp,fn],['BBB−',fp,tn]]);
    $('errorRate').textContent='Sensitivity '+percent(tp/(tp+fn))+' · Specificity '+percent(tn/(tn+fp));
    const x=n=>80+450*n,y=n=>385-350*n;
    const grid=Array.from({length:6},(_,i)=>{
      const n=i/5;
      return '<path stroke="#dfe5eb" d="M80 '+y(n)+'H530 M'+x(n)+' 35V385"/><text x="65" y="'+(y(n)+4)+'" text-anchor="end">'+percent(n).replace('.0','')+'</text><text x="'+x(n)+'" y="410" text-anchor="middle">'+f(n,1)+'</text>';
    }).join('');
    const points=m.calibration.map(b=>[x(b.predicted),y(b.observed)].join(',')).join(' ');
    const dots=m.calibration.map(b=>'<circle tabindex="0" cx="'+x(b.predicted)+'" cy="'+y(b.observed)+'" r="'+(4+Math.sqrt(b.n/m.n)*8)+'" fill="#0066cc" stroke="#fff" stroke-width="2"><title>'+b.n+' records · '+percent(b.predicted)+' predicted · '+percent(b.observed)+' observed</title></circle>').join('');
    $('calibration').innerHTML='<svg viewBox="20 0 570 450" role="img" aria-label="Observed positive rate against predicted probability. See calibration data below.">'+
      '<g fill="#56565e" font-size="14">'+grid+'<text x="305" y="442" text-anchor="middle">Mean predicted probability</text><text x="80" y="20">Observed BBB+</text></g>'+
      '<path d="M80 385L530 35" stroke="#97979f" stroke-dasharray="6 5" stroke-width="2"/>'+
      '<polyline points="'+points+'" stroke="#0066cc" stroke-width="3" fill="none"/>'+dots+'</svg>';
    $('binTable').innerHTML=table(['Score bin','Records','Mean prediction','Observed BBB+'],
      m.calibration.map(b=>[f(b.bin/10,1)+'–'+f((b.bin+1)/10,1),b.n,percent(b.predicted),percent(b.observed)]));
  }
  $('algorithm').onchange=draw;draw();
}
