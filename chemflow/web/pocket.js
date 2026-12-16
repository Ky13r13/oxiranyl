// Orthographic molecule, receptor and Vina field in one world coordinate system.
// Nothing here changes the saved pose. All positions and distances use angstroms.
import {raster,turn,renderScale} from './viewer.js';
import {displayData,proteinModel,proteinLayer} from './protein.js';

const dist2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const diff=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const label=r=>(r.chain?r.chain+'·':'')+r.code+r.number;
const css=c=>'rgb('+c.join(',')+')';
const colors={C:[240,155,33],N:[43,101,234],O:[239,53,57],S:[248,208,67],F:[59,190,106]};
const muted={C:[165,183,202],N:[89,123,202],O:[211,106,122],S:[216,177,98]};

export function contacts(residues,xyz){
  const rows=[];
  for(const residue of residues){
    let nearest=Infinity,atom,index;
    for(const [name,pt] of Object.entries(residue.atoms)){
      for(let i=0;i<xyz.length;i++){
        const d=dist2(pt,xyz[i]);
        if(d<nearest){nearest=d;atom=name;index=i}
      }
    }
    if(nearest<=16)rows.push({residue,atom,index,distance:Math.sqrt(nearest)});
  }
  return rows.sort((a,b)=>a.distance-b.distance);
}

// Display connectivity only. Never create a receptor-ligand bond or bridge a chain gap.
export function proteinGeometry(residues){
  const atoms=[],edges=[],chains=[];
  let previous=null;
  for(const r of residues){
    const group={};
    for(const [name,point] of Object.entries(r.atoms)){
      const a={point,name,residue:r};
      for(const b of Object.values(group)){
        const d=dist2(point,b.point),max=name[0]==='S'||b.name[0]==='S'?2.05:1.92;
        if(d>.9**2&&d<=max*max)edges.push([a,b]);
      }
      group[name]=a;
      atoms.push(a);
    }
    if(previous&&r.chain===previous.CA.residue.chain&&r.number===previous.CA.residue.number+1&&previous.C&&group.N&&
        dist2(previous.C.point,group.N.point)<1.8**2&&dist2(previous.CA.point,group.CA.point)<4.4**2){
      edges.push([previous.C,group.N]);
    }else chains.push([]);
    chains.at(-1).push(group.CA);
    previous=group;
  }
  return {atoms,edges,traces:interpolateTrace(chains)};
}

function interpolateTrace(chains){
  // Catmull-Rom interpolation passes through the actual alpha carbons.
  const traces=chains.map(chain=>{
    const points=[];
    for(let i=0;i<chain.length-1;i++){
      const [a,b,c,d]=[-1,0,1,2].map(k=>chain[clamp(i+k,0,chain.length-1)].point);
      for(let j=0;j<8;j++){
        const t=j/8;
        const point=b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k]))));
        points.push({point,residue:chain[i].residue});
      }
    }
    points.push(chain.at(-1));
    return points;
  });
  return traces;
}

// Vina writes X fastest. Interpolate the scalar before mapping it to color.
export function sample(grid,n,x,y,z){
  const m=n-1;
  if(x<0||x>m||y<0||y>m||z<0||z>m)return NaN;
  const a=Math.min(m-1,x|0),b=Math.min(m-1,y|0),c=Math.min(m-1,z|0);
  const i=(c*n+b)*n+a,j=i+n*n;
  x-=a;y-=b;z-=c;
  return (1-z)*((1-y)*((1-x)*grid[i]+x*grid[i+1])+y*((1-x)*grid[i+n]+x*grid[i+n+1]))+
          z*((1-y)*((1-x)*grid[j]+x*grid[j+1])+y*((1-x)*grid[j+n]+x*grid[j+n+1]));
}

export function camera(basis,center,scale,width,height){
  const axes=[0,1,2].map(k=>basis.map(v=>v[k]));
  return {axes,project(point){
    const p=diff(point,center);
    return {x:width/2+scale*dot(p,axes[0]),y:height/2-scale*dot(p,axes[1]),z:scale*dot(p,axes[2])};
  }};
}

// A visual kernel, not a probability distribution. Use the nearest atom per
// pose so that neighboring atoms in a ring cannot count as different poses.
export function poseDensity(poses,scale){
  const sigma=.8,cut=3*sigma,points=poses.flatMap(p=>p.xyz);
  const bounds=[0,1,2].map(k=>{
    const values=points.map(p=>p[k]);
    return [Math.min(...values),Math.max(...values)];
  });
  const grid_center=bounds.map(([lo,hi])=>(lo+hi)/2);
  const side=Math.max(...bounds.map(([lo,hi])=>hi-lo))+2*cut;
  const n=Math.min(81,2*Math.ceil(side/.8)+1),spacing=side/(n-1),mid=(n-1)/2;
  const density=new Float32Array(n**3),weighted=new Float32Array(n**3);
  const nearest=new Float32Array(n**3),touched=[];
  const reach=cut/spacing,falloff=.5*(spacing/sigma)**2;
  for(const pose of poses){
    const score=scale.high===scale.low?0:(pose.score-scale.low)/(scale.high-scale.low);
    for(const pt of pose.xyz){
      const [a,b,c]=pt.map((x,k)=>(x-grid_center[k])/spacing+mid);
      for(let z=Math.max(0,Math.ceil(c-reach));z<=Math.min(n-1,c+reach);z++)
        for(let y=Math.max(0,Math.ceil(b-reach));y<=Math.min(n-1,b+reach);y++)
          for(let x=Math.max(0,Math.ceil(a-reach));x<=Math.min(n-1,a+reach);x++){
            const r2=(x-a)**2+(y-b)**2+(z-c)**2;
            if(r2>reach*reach)continue;
            const i=(z*n+y)*n+x;
            if(!nearest[i])touched.push(i);
            nearest[i]=Math.max(nearest[i],Math.exp(-r2*falloff));
          }
    }
    for(const i of touched){
      density[i]+=nearest[i];weighted[i]+=nearest[i]*score;nearest[i]=0;
    }
    touched.length=0;
  }
  const table=Array.from({length:257},(_,i)=>scale.channels(scale.low+(scale.high-scale.low)*i/256)).flat();
  return {grid_center,grid_size:n,spacing,density,weighted,table,count:poses.length};
}

// Cast parallel rays through the rotated cube. Stop at the nearest solid
// surface and integrate from back to front with a step-corrected opacity.
export function composite(image,w,h,view,scale,d,grid,table,opts){
  const {pixels,depth}=image,[right,up,front]=view.axes;
  const n=d.grid_size,m=n-1,cell=d.spacing*scale;
  const center=view.project(d.grid_center);
  const radius=.5*m*Math.sqrt(3);
  const left=Math.max(0,Math.floor(center.x-radius*cell)),rightEdge=Math.min(w,Math.ceil(center.x+radius*cell));
  const top=Math.max(0,Math.floor(center.y-radius*cell)),bottom=Math.min(h,Math.ceil(center.y+radius*cell));
  const cloud=opts.mode==='poses',slice=opts.mode==='slice',step=opts.fast?1.25:.65;
  const opacity=opts.opacity,limit=opts.limit;
  const [fx,fy,fz]=front;
  if(!opacity||(slice&&Math.abs(fx)<.00001))return;
  const sliceT=slice?1/fx:0;
  // Only undersample empty space while moving. Never rescale the molecular image.
  const stride=opts.fast&&!cloud?Math.max(1,Math.ceil(Math.sqrt(w*h/145000))):1;
  for(let row=top;row<bottom;row+=stride){
    const dy=(center.y-row)/cell;
    const bx=m/2+dy*up[0],by=m/2+dy*up[1],bz=m/2+dy*up[2];
    for(let col=left;col<rightEdge;col+=stride){
      const index=row*w+col,offset=4*index,dx=(col-center.x)/cell;
      const x=bx+dx*right[0],y=by+dx*right[1],z=bz+dx*right[2];
      const solid=(depth[index]-center.z)/cell;
      if(stride>1&&Number.isFinite(solid))continue;
      let near=radius,far=Math.max(-radius,solid);
      if(slice){
        const t=(opts.slice-x)*sliceT;
        if(t<solid||Math.abs(t)>radius)continue;
        near=far=t;
      }else{
        // Clip to the three pairs of cube faces.
        for(let k=0;k<3;k++){
          const v=k===0?x:k===1?y:z,dir=front[k];
          if(Math.abs(dir)<1e-8){
            if(v<0||v>m){far=Infinity;break}
          }else{
            const start=-v/dir,end=(m-v)/dir;
            near=Math.min(near,Math.max(start,end));
            far=Math.max(far,Math.min(start,end));
          }
        }
        if(far>near)continue;
      }
      let alpha=0,r=0,g=0,b=0;
      for(let t=far;t<=near;t+=step){
        const u=slice?opts.slice:x+t*fx,v=y+t*fy,q=z+t*fz;
        const value=sample(grid,n,u,v,q);
        let a,pos;
        if(cloud){
          if(!(value>.005*d.count))continue;
          const fraction=sample(d.weighted,n,u,v,q)/value;
          pos=3*clamp(Math.round(fraction*256),0,256);
          a=1-Math.exp(-opacity*step*d.spacing*value/d.count);
        }else{
          if(!Number.isFinite(value)||(!slice&&value>limit))continue;
          a=slice?opacity:1-Math.exp(-opacity*step*d.spacing*(.32+2.6*(limit-value)));
          pos=3*clamp(Math.round((value+1.2)*1000),0,table.length/3-1);
        }
        r=r*(1-a)+table[pos]*a;g=g*(1-a)+table[pos+1]*a;b=b*(1-a)+table[pos+2]*a;
        alpha+=a*(1-alpha);
      }
      if(!alpha)continue;
      if(stride>1){
        for(let j=row;j<Math.min(row+stride,bottom);j++){
          for(let i=col;i<Math.min(col+stride,rightEdge);i++){
            const p=j*w+i;
            if(Number.isFinite(depth[p]))continue;
            pixels[p*4]=r/alpha;pixels[p*4+1]=g/alpha;pixels[p*4+2]=b/alpha;pixels[p*4+3]=255*alpha;
          }
        }
        continue;
      }
      // Keep the geometry readable through dense favorable volumes.
      const weight=Number.isFinite(solid)&&!slice ? .36:1;
      const back=pixels[offset+3]/255*(1-weight*alpha),total=alpha*weight+back;
      pixels[offset]=(r*weight+pixels[offset]*back)/total;
      pixels[offset+1]=(g*weight+pixels[offset+1]*back)/total;
      pixels[offset+2]=(b*weight+pixels[offset+2]*back)/total;
      pixels[offset+3]=255*total;
    }
  }
}

const sceneHTML=`
  <div class="pocketScene">
    <canvas title="Drag to rotate · Shift-drag to pan · Scroll to zoom" id="complex3d" tabindex="0" aria-label="3D protein and ligand. Drag or use arrow keys to rotate, scroll or use plus and minus to zoom. Home resets the camera."></canvas>
    <div class="viewTools">
      <button id="fitPocket" title="Center on ligand">Pocket</button>
      <button id="fitChain" title="Fit the full receptor">Full chain</button>
      <button id="closer" aria-label="Zoom in">+</button><button id="farther" aria-label="Zoom out">−</button>
      <button id="homeCamera" title="Reset rotation and zoom">Reset</button>
      <button id="expandPocket" aria-pressed="false" title="Expand 3D scene">Expand</button>
    </div>
    <div id="pickInfo"></div>
  </div>
  <div id="fieldAdjust">
    <label for="depth3d" id="depthLabel">Cutoff</label>
    <input id="depth3d" type="range"><output id="depthValue" for="depth3d"></output>
    <label for="opacity3d">Opacity</label><input id="opacity3d" type="range" min="0" max="100" value="42">
  </div>`;
const controlsHTML=`
  <div class="pocketChoices">
    <label>Protein<select id="proteinStyle"><option value="site">Pocket sticks</option>
      <option value="ribbon">Ribbons</option><option value="combo">Ribbons + sticks</option><option value="surface">Surface</option><option value="all">All heavy atoms</option><option value="none">Hidden</option></select></label>
    <label>Energy layer<select id="energyStyle"><option value="cloud">Favorable volume</option>
      <option value="slice">Gradient slice</option><option value="stretch">Bond stretch</option><option value="off">Off</option></select></label>
  </div>
  <details class="visControls"><summary>Visibility</summary>
    <label class="proteinFade">Protein opacity<input type="range" id="proteinOpacity" min="10" max="100" value="76"></label>
    <div id="surfaceOptions" hidden>
    <label class="proteinFade">Surface color<select id="surfaceColor"><option value="element">Element</option><option value="chain">Chain</option><option value="neutral">Neutral</option></select></label>
    <label class="proteinFade">Pocket cutaway<input type="range" id="surfaceClip" min="-8" max="18" value="3.5" step=".5"></label>
    <p class="caption">Colors follow the nearest protein atom. O is red, N blue, C gray and S gold. This view does not measure charge or energy.</p>
  </div>
  <div class="layerGrid">
      <label><input id="ligand3d" type="checkbox" checked> Ligand</label>
      <label><input id="reference3d" type="checkbox"> Crystal overlay</label>
      <label><input id="showDistance" type="checkbox" checked> Distance</label>
      <label><input id="axes3d" type="checkbox"> Axes</label>
      <label><input id="selectedOnly" type="checkbox"> Selected residue only</label>
      <button id="restoreLayers">Restore defaults</button>
    </div>
  </details>
  <div class="contactPanel">
    <div class="contactHeading"><h2>Contacts</h2><span id="contactCount"></span></div>
    <div id="neighbors" aria-label="Contacting residues"></div>
    <div id="contactInfo" role="status"></div>
    <details id="recovery"><summary>Contact recovery</summary><p></p></details>
  </div>
  <details class="pocketNotes"><summary>How to read this view</summary>
    <p>Gold sticks show ligand carbon atoms. Pink sticks show the deposited reference when enabled. Use the overlay with a lower-ranked pose to see differences. Blue-gray sticks show nearby residues. Ribbons follow deposited helix and sheet assignments. Surface approximates the solvent-excluded boundary of protein heavy atoms with a 1.4 Å probe. The full view uses a coarser mesh. The pocket is cut away to keep the ligand visible. All heavy atoms shows the entire docking receptor. Stick connectivity is inferred for display.</p>
    <p>Drag to rotate the scene, Shift-drag to pan and scroll to zoom. Click a pocket atom or a residue row to inspect its closest heavy-atom pair. Dashed lines mark distances only. They do not establish hydrogen bonds.</p>
    <p>The volume shows Vina samples at or below the chosen cutoff. Color represents probe energy. Opacity accumulates with depth. Gradient slice shows a YZ cross-section at the chosen X. Rotate if the plane is edge-on.</p>
    <p>Bond stretch colors ligand bonds by the MMFF94 length penalty. Use the Bond stretch tab for the equation. These layers do not measure binding free energy.</p>
  </details>`;

const initialBasis=()=>[[0,0,1],[1,0,0],[0,1,0]].map(v=>{
  const [x,y,z]=turn(v,-.34,.22),a=.17;
  return [x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a),z];
});
const fit=points=>{
  const center=[0,1,2].map(k=>{
    const values=points.map(p=>p[k]);
    return (Math.max(...values)+Math.min(...values))/2;
  });
  return {center,radius:Math.max(...points.map(p=>Math.sqrt(dist2(p,center))))};
};

// Same starting rotation as the PyMOL overlay. Leave all coordinates unchanged.
const tvBasis=()=>[[.32249609,-.46714932,-.82326657],[-.15286188,.8326177,-.53233564],[.9341464,.29752222,.1971066]];

// Side view of the four rings, tilted slightly towards the central channel.
const assemblyBasis=()=>[[-.49563568,-.79652023,-.34626693],[.65295889,-.60461187,.45616792],
  [-.57270407,-.00000497,.81976219]].map(p=>turn(p,-.16,.20));

export function pocketView(d,runId,panel,controls,legend,tools){
  panel.innerHTML=sceneHTML;controls.innerHTML=controlsHTML;
  const get=id=>panel.querySelector('#'+id)||controls.querySelector('#'+id);
  const canvas=get('complex3d'),ctx=canvas.getContext('2d');
  const style=get('proteinStyle'),mode=get('energyStyle'),depth=get('depth3d'),opacity=get('opacity3d');
  const frame=panel.closest('.studyGrid'),info=get('pickInfo'),distances=get('showDistance');
  const experimental=!!tools.site;
  const visible=get('ligand3d'),overlay=get('reference3d'),only=get('selectedOnly'),axes=get('axes3d');
  if(tools.snapshot){
    mode.value='off';style.value='none';overlay.checked=true;
    get('fitChain').hidden=true;get('fitPocket').textContent='Ligand';
    canvas.setAttribute('aria-label','3D pose comparison colored by Vina score. Drag or use arrow keys to rotate.');
  }
  if(experimental){
    mode.value='off';
    mode.parentElement.hidden=overlay.parentElement.hidden=get('fitChain').hidden=true;
    get('recovery').hidden=true;
    style.replaceChildren(new Option('Pocket sticks','site'),new Option('Hidden','none'));
    controls.querySelector('.pocketNotes').hidden=true;
  }
  const tv=tools.tv;
  const startRotation=tv?tvBasis:initialBasis;
  if(tv){
    get('fitChain').hidden=false;
    get('fitChain').textContent='Full 20S';
    get('fitChain').title='Fit all 28 subunits';
    style.replaceChildren(new Option('Ribbons','ribbon'),new Option('Surface','surface'),
      new Option('Ribbons + sticks','combo'),new Option('Pocket sticks','site'),new Option('Hidden','none'));
    distances.checked=false;
    overlay.parentElement.hidden=!tv.predicted;
    overlay.checked=!!tv.predicted;
    overlay.parentElement.lastChild.textContent=' Overlay';
  }
  const proteinOpacity=get('proteinOpacity'),surfaceColor=get('surfaceColor'),surfaceClip=get('surfaceClip');
  let layer,pose,grid,geometry,rows=[],active=null,full=false,enabled=false,picks=[];
  let basis=startRotation(),zoom=1,pan=[0,0],drag=null,timer,pending=0,fast=false;
  let cutoff=-.28,slice=experimental?0:(d.grid_size-1)/2,proteinError='',fieldStatus='',ligandFit,proteinFit;
  const proteinVisible=()=>style.value!=='none'&&geometry;
  const setInfo=()=>{info.textContent=proteinError||(usesGrid()&&!grid?fieldStatus:
    ensemble?.volume?'Cyan · lower mean score     Gold · higher     Opacity · overlap':'')};
  let ensemble=null;
  const usesGrid=()=>!ensemble&&(mode.value==='cloud'||mode.value==='slice');
  function updateCaption(){
    if(!enabled||experimental)return;
    if(ensemble){
      tools.caption.textContent=(ensemble.volume?
        'Cloud color shows the local mean Vina score. Opacity shows the fraction of displayed poses nearby, smoothed over 0.8 Å per pose. Overlap does not measure binding probability.':
        'Cyan marks lower Vina scores and gold marks higher scores. Poses share the original receptor frame. Overlap shows spatial agreement, not binding probability.')+
        (ensemble.crystal?' Pink sticks mark the crystal ligand.':'');
      return;
    }
    const text={
      cloud:'Teal marks regions favorable to the selected probe. Lower Vina scores indicate more favorable predicted poses.',
      slice:'The plane cuts through the probe grid at the selected X coordinate. Teal indicates favorable regions and warmer colors indicate penalties.',
      stretch:'Bond colors show MMFF94 stretch penalties within imatinib. Receptor interactions are excluded.',
      off:'The saved imatinib pose is fixed as the camera rotates.'
    };
    tools.caption.textContent=text[mode.value]+(overlay.checked?' Pink sticks mark the crystal reference.':'')+(visible.checked&&proteinVisible()&&active&&distances.checked?
      ' The dashed line marks the closest heavy-atom pair for '+label(active.residue)+'.':'');
  }
  function updateLegend(){
    const cloud=mode.value==='cloud',stretch=mode.value==='stretch';
    updateCaption();
    const stops=stretch?tools.stretchStops:cloud?tools.fieldStops.filter(s=>s[0]<=0):tools.fieldStops;
    const positions=val=>stretch?val/3:cloud?(val+1.2)/1.2:tools.legendPosition(val,false);
    const ticks=stretch?[0,.75,1.5,2.25,3]:cloud?[-1.2,-.9,-.6,-.3,0]:[-1.2,-.6,0,9,18,30];
    const title=stretch?'MMFF94 stretch penalty':cloud?'Favorable probe energy':'Probe energy · YZ plane';
    const colors=stops.map(([v,c])=>css(c)+' '+positions(v)*100+'%');
    legend.hidden=!!ensemble||mode.value==='off';
    legend.innerHTML='<div class="scaleTitle"><span>'+title+'</span><span>kcal/mol</span></div>'+
      '<div class="ramp" style="background:linear-gradient(90deg,'+colors.join(',')+')">'+
      (cloud?'<b class="cutoffPin"></b>':'')+'</div><div class="ticks">'+ticks.map((v,i)=>
        '<span style="left:'+positions(v)*100+'%">'+(i===0&&!stretch?'≤':i===ticks.length-1&&!cloud?'≥':'')+String(v).replace('-','−')+'</span>').join('')+'</div>';
    get('fieldAdjust').hidden=!usesGrid();
    tools.probe.hidden=!usesGrid();
    if(!usesGrid()){setInfo();return}
    get('depthLabel').textContent=cloud?'Cutoff':'X slice';
    depth.min=cloud?-1:0;depth.max=cloud?0:d.grid_size-1;
    depth.step=cloud ? .01:1;depth.value=cloud?cutoff:slice;
    updateDepth();setInfo();
  }
  function updateDepth(){
    const cloud=mode.value==='cloud';
    if(cloud){
      cutoff=Number(depth.value);
      legend.querySelector('.cutoffPin').style.left=100*(cutoff+1.2)/1.2+'%';
    }else if(mode.value==='slice')slice=Number(depth.value);
    get('depthValue').textContent=cloud?cutoff.toFixed(2)+' kcal/mol':
      (d.grid_center[0]+(slice-(d.grid_size-1)/2)*d.spacing).toFixed(3)+' Å';
    depth.setAttribute('aria-valuetext',get('depthValue').textContent);
  }
  function select(row){
    active=row;updateCaption();
    for(const button of get('neighbors').children)button.setAttribute('aria-pressed',String(button.row===active));
    const pair=row&&(experimental?d.names[row.index]:d.atoms[row.index]+(row.index+1));
    get('contactInfo').textContent=row?label(row.residue)+' '+row.atom+'  ·  '+pair+'  ·  '+row.distance.toFixed(2)+' Å':'No contacts within 4 Å';
    request();
  }
  function refreshContacts(){
    if(!geometry||!pose)return;
    rows=contacts(geometry.residues,pose.xyz);
    if(!experimental){
      const seen=rows.map(r=>label(r.residue));
      const missing=d.reference_contacts.filter(r=>!seen.includes(r));
      const extra=seen.filter(r=>!d.reference_contacts.includes(r));
      const count=d.reference_contacts.length;
      get('recovery').querySelector('summary').textContent='Reference contacts · '+(count-missing.length)+' / '+count;
      get('recovery').querySelector('p').textContent='Missing · '+(missing.join(', ')||'none')+
        '. Additional · '+(extra.join(', ')||'none')+'. Heavy-atom pairs below 2 Å · '+pose.close_pairs+'.';
    }
    get('contactCount').textContent=rows.length+' within 4 Å';
    const list=get('neighbors');
    list.replaceChildren(...rows.map(row=>{
      const button=document.createElement('button');
      const value=document.createElement('span');
      button.row=row;button.textContent=label(row.residue);
      value.textContent=row.distance.toFixed(2)+' Å';
      button.append(value);button.onclick=()=>select(row);
      return button;
    }));
    list.scrollTop=0;
    select(rows.find(r=>r.residue===active?.residue)||rows[0]||null);
  }
  async function fetchProtein(){
    try{
      if(tools.snapshot){
        const response=await fetch('/studies/docking/snapshot-pocket');
        if(!response.ok)throw Error('Pocket unavailable. Showing ligand data only.');
        const packed=await response.json();
        const display=await displayData();
        layer=proteinLayer(proteinModel({...packed,ranges:display['1iep'].ranges}),fit(d.reference).center,'A');
        request();return;
      }
      const res=await fetch('/studies/docking/protein/'+runId);
      if(!res.ok)throw Error('Protein unavailable. Verify the public 1IEP input.');
      const {residues,sha256,chain}=await res.json();
      if(chain!=='A'||sha256!==tools.receptorHash)throw Error('Receptor mismatch. Reopen Docking.');
      const display=await displayData();
      const model=proteinModel(display['1iep'],residues);
      layer=proteinLayer(model,fit(d.reference).center,'A');
      geometry={residues,...proteinGeometry(residues)};
      proteinFit=fit(geometry.atoms.map(a=>a.point));
      refreshContacts();request();
    }catch(error){
      proteinError=error.message;
      style.disabled=get('fitChain').disabled=true;
      get('contactInfo').textContent=proteinError;
      setInfo();
    }
  }
  function request(moving=false){
    if(!enabled||!canvas.isConnected)return;
    fast=moving;
    clearTimeout(timer);
    if(moving&&(usesGrid()||ensemble?.volume))timer=setTimeout(()=>request(),130);
    if(!pending) pending=requestAnimationFrame(draw);
  }

  function draw(){
    pending=0;
    if(!enabled||!canvas.isConnected||!pose)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const ratio=ensemble?.volume?Math.min(fast ? .65 : 1.4,Math.sqrt((fast?120000:850000)/(width*height))):renderScale(width,height);
    const w=canvas.width=Math.round(width*ratio),h=canvas.height=Math.round(height*ratio);
    const fitView=full&&proteinFit?proteinFit:ligandFit;
    const scale=zoom*Math.min(w*.46,h*(full ? .46:.49))/(fitView.radius+(full?1:1.2));
    const center=fitView.center.map((v,i)=>v-ratio*(pan[0]*basis[i][0]-pan[1]*basis[i][1])/scale);
    const view=camera(basis,center,scale,w,h);
    get('surfaceOptions').hidden=style.value!=='surface';
    surfaceClip.parentElement.hidden=full;
    get('surfaceOptions').querySelector('p').hidden=surfaceColor.value!=='element';
    const image=raster(ctx,w,h),project=view.project;
    const site=new Set(rows.map(row=>row.residue));
    const chosen=proteinVisible()&&active?.residue;
    picks=[];
    if(ensemble){
      if(layer&&ensemble.pocket)layer(image,view,scale,false,'surface',.42,'neutral',2);
    }else if(proteinVisible()){
      if(!only.checked&&layer&&['ribbon','combo','surface'].includes(style.value)){
        layer(image,view,scale,full,style.value,proteinOpacity.value/100,surfaceColor.value,+surfaceClip.value);
      }
      const projected=new Map();
      for(const a of geometry.atoms){
        if((only.checked||style.value==='ribbon'||style.value==='surface')&&a.residue!==chosen)continue;
        if(style.value!=='all'&&!site.has(a.residue))continue;
        const selected=a.residue===chosen,symbol=a.name[0];
        const color=selected&&symbol==='C'?[26,190,161]:muted[symbol]||muted.C;
        const p={...project(a.point),r:scale*(selected ? .205:.14),color,residue:a.residue,
          name:(experimental?'':'A · ')+label(a.residue)+' · '+a.name};
        projected.set(a,p);picks.push(p);
      }
      for(const [a,b] of geometry.edges){
        if(!projected.has(a)||!projected.has(b))continue;
        image.stick(projected.get(a),projected.get(b),scale*(a.residue===chosen ? .14:.084),0,false);
      }
      projected.forEach(p=>image.sphere(p));
    }
    const stretch=!ensemble&&mode.value==='stretch';
    if(ensemble&&!ensemble.volume){
      for(const {xyz,color} of ensemble.traces){
        const trace=xyz.map(pt=>({...project(pt),color,r:scale*.065}));
        for(const [a,b] of d.bonds)image.stick(trace[a],trace[b],scale*.055,0,false);
        trace.forEach(p=>image.sphere(p));
      }
    }
    if(ensemble?ensemble.crystal:overlay.checked){
      const ref=(tv?.reference.xyz||d.reference).map(pt=>({...project(pt),color:tv?.reference.color||[215,76,162],r:scale*.139}));
      for(const [a,b] of (tv?.reference.bonds||d.bonds))image.stick(ref[a],ref[b],scale*.112,0,false);
      ref.forEach(p=>image.sphere(p));
    }
    const ligand=pose.xyz.map((pt,i)=>({...project(pt),ligandIndex:i,r:scale*(tv&&full ? .85:stretch ? .21:tv?.predicted ? .218:.29),
      color:ensemble?ensemble.color:stretch?[218,231,249]:colors[d.atoms[i]]||colors.C,name:tv?.predicted?tv.name+' · '+d.atoms[i]+(i+1):experimental?'X5C · '+d.names[i]:'Imatinib · '+d.atoms[i]+(i+1)}));
    const showLigand=ensemble?ensemble.showSelected:visible.checked;
    if(showLigand)for(const bond of d.bonds){
      const [a,b]=bond;
      if(stretch){
        const color=tools.rgb(tools.penalty(bond),tools.stretchStops);
        image.stick({...ligand[a],color},{...ligand[b],color},scale*.19,0,false);
      }else image.stick(ligand[a],ligand[b],scale*(tv&&full ? .66:.17),0,false);
    }
    if(showLigand){ligand.forEach(p=>image.sphere(p));picks.push(...ligand)}
    picks.sort((a,b)=>b.z-a.z);
    if(ensemble?.volume){
      const volume=ensemble.volume;
      composite(image,w,h,view,scale,volume,volume.density,volume.table,
        {mode:'poses',fast,opacity:ensemble.opacity});
    }else if(usesGrid()&&grid){
      composite(image,w,h,view,scale,d,grid,tools.colorTable,
        {mode:mode.value,fast,opacity:opacity.value/100,limit:cutoff,slice});
    }
    image.finish();
    ctx.scale(ratio,ratio);
    if(!ensemble&&visible.checked&&chosen&&distances.checked){
      const a=project(chosen.atoms[active.atom]),b=ligand[active.index];
      ctx.beginPath();ctx.moveTo(a.x/ratio,a.y/ratio);ctx.lineTo(b.x/ratio,b.y/ratio);
      ctx.setLineDash([4,3]);ctx.strokeStyle='#101621';ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle='#fff5a8';ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
      const text=label(chosen)+'  '+active.distance.toFixed(2)+' Å';
      ctx.font='600 12px Segoe UI, sans-serif';
      const tw=ctx.measureText(text).width;
      const x=clamp(a.x/ratio+(a.x>b.x?16:-tw-16),12,width-tw-12);
      const y=clamp(a.y/ratio+(a.y>b.y?28:-22),60,height-42);
      ctx.beginPath();ctx.moveTo(a.x/ratio,a.y/ratio);ctx.lineTo(x+tw/2,y-4);
      ctx.lineWidth=1;ctx.strokeStyle='#22897b';ctx.stroke();
      ctx.fillStyle='#ffffffee';ctx.fillRect(x-7,y-16,tw+14,22);
      ctx.fillStyle='#0a665d';ctx.fillText(text,x,y);
    }
    if(!axes.checked)return;
    const ox=width-44,oy=height-45;
    ctx.font='bold 11px Segoe UI, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    for(let i=0;i<3;i++){
      const [x,y]=basis[i];
      ctx.strokeStyle=ctx.fillStyle=['#cc3040','#008550','#0066cc'][i];
      ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(ox+22*x,oy-22*y);ctx.lineWidth=1.6;ctx.stroke();
      ctx.fillText('XYZ'[i],ox+31*x,oy-31*y);
    }
  }
  function rotate(a,b){
    basis=basis.map(p=>turn(p,a,b));
    request(true);
  }
  function magnify(factor){
    zoom=clamp(zoom*factor,.35,8);
    request(true);
  }
  function fitMode(chain,reset=false){
    if(chain)only.checked=false;
    if(chain&&(style.value==='none'||style.value==='site'))style.value='ribbon';
    if(!tv&&!chain&&full&&style.value==='all')style.value='site';
    if(reset||(tv&&chain!==full))basis=tv&&chain?assemblyBasis():startRotation();
    full=chain;zoom=1;pan=[0,0];
    distances.disabled=!visible.checked||!proteinVisible();updateCaption();
    get('fitChain').setAttribute('aria-pressed',String(full));
    get('fitPocket').setAttribute('aria-pressed',String(!full));
    request();
  }
  function hit(e){
    const ratio=canvas.width/canvas.clientWidth;
    return picks.find(p=>Math.hypot(e.offsetX*ratio-p.x,e.offsetY*ratio-p.y)<Math.max(p.r,6*ratio));
  }
  canvas.onpointerdown=e=>{
    if(drag)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    canvas.setPointerCapture(e.pointerId);canvas.classList.add('rotating');
  };
  canvas.onpointermove=e=>{
    if(!drag){
      const p=hit(e);
      if(p)info.textContent=p.name;else setInfo();
      return;
    }
    if(drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<3)return;
    drag.x=e.clientX;drag.y=e.clientY;drag.moved=true;
    if(e.shiftKey){pan[0]+=dx;pan[1]+=dy;request(true)}
    else rotate(dx*.009,dy*.009);
  };
  canvas.onpointerleave=setInfo;
  canvas.onpointerup=canvas.onpointercancel=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved&&e.type==='pointerup'){
      const atom=hit(e);
      const row=rows.find(r=>r.residue===atom?.residue);
      if(row){
        select(row);
        const item=get('neighbors').children[rows.indexOf(row)];
        get('neighbors').scrollTop=item.offsetTop;
      }
      if(atom)info.textContent=atom.name;
      if(tv?.predicted&&atom?.ligandIndex===0)tv.edit();
    }
    drag=null;canvas.classList.remove('rotating');request();
  };
  canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))};
  canvas.onkeydown=e=>{
    const step={ArrowUp:[0,-.14],ArrowDown:[0,.14],ArrowLeft:[-.14,0],ArrowRight:[.14,0]}[e.key];
    if(step)rotate(...step);
    else if(['+','=','-'].includes(e.key))magnify(e.key==='-'?1/1.2:1.2);
    else if(e.key==='Home')fitMode(full,true);
    else return;
    e.preventDefault();
  };
  const expand=()=>{
    const open=frame.classList.toggle('expanded3d');
    get('expandPocket').textContent=open?'Close':'Expand';
    get('expandPocket').setAttribute('aria-pressed',String(open));
    request();
  };
  const escape=e=>{if(e.key==='Escape'&&frame.classList.contains('expanded3d'))expand()};
  document.addEventListener('keydown',escape);
  get('expandPocket').onclick=expand;
  get('closer').onclick=()=>magnify(1.2);
  get('farther').onclick=()=>magnify(1/1.2);
  get('homeCamera').onclick=()=>fitMode(full,true);
  get('fitPocket').onclick=()=>fitMode(false);
  get('fitChain').onclick=()=>fitMode(true);
  style.onchange=()=>{
    only.checked=false;
    if(style.value==='all'||(full&&style.value==='site'))fitMode(style.value==='all');
    else{distances.disabled=!visible.checked||!proteinVisible();updateCaption();request()}
  };
  mode.onchange=()=>{updateLegend();request()};
  for(const layer of [visible,overlay,distances,axes,only])layer.onchange=()=>{
    if(layer===only&&only.checked){
      style.value='site';fitMode(false);
    }
    distances.disabled=!visible.checked||!proteinVisible();
    updateCaption();request();
  };
  get('restoreLayers').onclick=()=>{
    visible.checked=distances.checked=true;
    overlay.checked=axes.checked=only.checked=false;
    style.value='site';mode.value=experimental?'off':'cloud';
    proteinOpacity.value=76;surfaceColor.value='element';surfaceClip.value=3.5;
    if(tv){style.value='ribbon';distances.checked=false;overlay.checked=!!tv.predicted}
    opacity.value=42;cutoff=-.28;slice=experimental?0:(d.grid_size-1)/2;
    fitMode(false,true);updateLegend();
  };
  surfaceColor.onchange=surfaceClip.oninput=proteinOpacity.oninput=opacity.oninput=()=>request(true);
  depth.oninput=()=>{updateDepth();request(true)};
  const resize=new ResizeObserver(()=>request());
  resize.observe(canvas);
  get('fitPocket').setAttribute('aria-pressed','true');
  if(experimental){
    if(tv){
      layer=proteinLayer(tv.protein,fit(tv.frame).center,tv.chain);
      proteinFit=fit(tv.protein.chains.flatMap(chain=>chain.map(r=>r.CA)));
    }
    geometry={residues:tools.site.residues,...proteinGeometry(tools.site.residues)};
  }else fetchProtein();
  return {
    show(next,data,status,comparison=null){
      const changedFrame=!!comparison!==!!ensemble;
      ensemble=comparison;
      enabled=true;grid=data;fieldStatus=status;
      if(next!==pose||changedFrame){
        pose=next;ligandFit=fit(ensemble?[...ensemble.points,...d.reference]:tv?.frame||d.reference||pose.xyz);
        refreshContacts();
      }
      updateLegend();request();
    },
    changeLigand(next,meta){
      d=next;Object.assign(tv,meta);overlay.checked=true;pose=null;
    },
    updateReference(reference,show=true){
      tv.reference=reference;
      if(show)overlay.checked=true;
      request();
    },
    hide(){
      enabled=false;
      frame.classList.remove('expanded3d');
      get('expandPocket').textContent='Expand';
      get('expandPocket').setAttribute('aria-pressed','false');
    },
    destroy(){
      enabled=false;clearTimeout(timer);cancelAnimationFrame(pending);
      resize.disconnect();document.removeEventListener('keydown',escape);
      frame.classList.remove('expanded3d');
    }
  };
}
