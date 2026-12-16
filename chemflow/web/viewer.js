// Read only the coordinate and bond columns already checked by the Python parser.
export function geometry(lines, record) {
  const start = record.first_line + 3;
  const atoms = lines.slice(start, start + record.atoms).map((line, index) => ({
    id: index + 1, symbol: line.slice(31,34).trim(),
    point: [0,10,20].map(i => Number(line.slice(i,i+10)))
  }));
  const bonds = lines.slice(start + atoms.length, start + atoms.length + record.bonds)
    .map((line, index) => ({id:index+1, a:+line.slice(0,3), b:+line.slice(3,6), type:+line.slice(6,9)}));
  return {atoms, bonds};
}

const colors = {
  C:['Carbon','#929eb2',[115,130,155]], H:['Hydrogen','#edf2fa',[237,244,255]],
  O:['Oxygen','#ff646b',[250,61,68]], N:['Nitrogen','#568cff',[54,116,255]],
  S:['Sulfur','#ffcf52',[255,193,39]], P:['Phosphorus','#ff9857',[251,138,52]],
  Cl:['Chlorine','#70dc90',[100,209,100]], F:['Fluorine','#85e4c3',[97,221,172]],
  Br:['Bromine','#c96d4a',[191,82,56]], I:['Iodine','#be87fb',[161,103,218]]
};
export const element = s => Object.hasOwn(colors,s) ? colors[s] : [s,'#cda7dd',[188,143,204]];

const $ = id => document.getElementById(id);
const identity = () => [[1,0,0],[0,1,0],[0,0,1]];
export function turn([x,y,z], a, b) {
  const u = x*Math.cos(a)+z*Math.sin(a), v = z*Math.cos(a)-x*Math.sin(a);
  return [u,y*Math.cos(b)-v*Math.sin(b),v*Math.cos(b)+y*Math.sin(b)];
}

// Orthographic software renderer. A common depth buffer keeps intersecting
// sticks and spheres correctly ordered, including on machines without WebGL.
export function renderScale(width,height,dpr=globalThis.devicePixelRatio||1) {
  // Keep the same backing store during wheel, drag and idle. Bound very large displays.
  return Math.max(1,Math.min(Math.max(2,dpr),Math.sqrt(12000000/(width*height))));
}

export function raster(ctx, width, height) {
  const frame = ctx.createImageData(width,height);
  const depth = new Float32Array(width*height).fill(-Infinity);
  const pixels = frame.data;
  function shade(index,z,nx,ny,nz,color,occlusion) {
    if (depth[index] >= z) return;
    depth[index] = z;
    const light = Math.max(0, -.43*nx - .72*ny + .55*nz);
    const spec = Math.max(0, -.26*nx - .44*ny + .858*nz);
    const edge = (1-nz)**3;
    const strength = (.34 + .78*light + .16*edge)*occlusion;
    const s2=spec*spec,s4=s2*s2,s8=s4*s4,s16=s8*s8,s32=s16*s16;
    const gloss = (84*s32*s32*spec + 35*s8*s2*spec + 18*edge)*occlusion;
    const i=index*4;
    pixels[i]=color[0]*strength+gloss;
    pixels[i+1]=color[1]*strength+gloss+edge*9;
    pixels[i+2]=color[2]*strength+gloss+edge*17;
    pixels[i+3]=255;
  }
  function sphere({x,y,z,r,color}) {
    const xmax=Math.min(width,x+r), ymax=Math.min(height,y+r);
    for(let j=Math.max(0,Math.ceil(y-r));j<ymax;j++){
      const ny=(j-y)/r;
      for(let i=Math.max(0,Math.ceil(x-r));i<xmax;i++){
        const nx=(i-x)/r, d=1-nx*nx-ny*ny;
        if(d<0) continue;
        const nz=Math.sqrt(d);
        shade(j*width+i,z+nz*r,nx,ny,nz,color,1);
      }
    }
  }
  function stick(a,b,r,offset,dash,tube=false) {
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    const len=Math.hypot(dx,dy);
    if(!len)return;
    const ux=dx/len,uy=dy/len, distance=Math.hypot(len,dz),slope=dz/distance;
    const ax=a.x-uy*offset,ay=a.y+ux*offset;
    const xmax=Math.min(width,ax+Math.max(0,dx)+r), ymax=Math.min(height,ay+Math.max(0,dy)+r);
    for(let j=Math.max(0,Math.ceil(ay+Math.min(0,dy)-r));j<ymax;j++){
      for(let i=Math.max(0,Math.ceil(ax+Math.min(0,dx)-r));i<xmax;i++){
        const normal=((j-ay)*ux-(i-ax)*uy)/r;
        if(Math.abs(normal)>1)continue;
        const t=((i-ax)*ux+(j-ay)*uy)/len;
        const n=Math.sqrt(1-normal*normal);
        // For a continuous tube, intersect the tilted cylinder, including
        // the projected end ellipses. Spherical joints fill only the gaps.
        const axial=t+(tube?slope*n*r/len:0);
        if(axial<0||axial>1||(dash&&(t*7)%1<.42))continue;
        const occlusion=tube?1:.68+.32*Math.min(1,Math.min(t,1-t)*2.7);
        shade(j*width+i,a.z+t*dz+n*r*(tube?distance/len:1),-uy*normal-ux*slope*n,ux*normal-uy*slope*n,
          n*Math.sqrt(1-slope*slope),t<.5?a.color:b.color,occlusion);
      }
    }
  }
  // Two-sided cartoon faces share the molecular depth buffer.
  function triangle(a,b,c,color,limit=Infinity){
    const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<1e-7)return;
    const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
    const right=Math.min(width-1,Math.floor(Math.max(a.x,b.x,c.x)));
    const top=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)));
    const bottom=Math.min(height-1,Math.floor(Math.max(a.y,b.y,c.y)));
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const u=((x-a.x)*cy-(y-a.y)*cx)/det;
      const v=((y-a.y)*bx-(x-a.x)*by)/det;
      if(u<0||v<0||u+v>1)continue;
      const index=y*width+x,z=a.z+u*(b.z-a.z)+v*(c.z-a.z);
      if(z>limit||depth[index]>=z)continue;
      depth[index]=z;
      const light=a.light+u*(b.light-a.light)+v*(c.light-a.light);
      const i=index*4;
      if(color){
        pixels[i]=color[0]*light;
        pixels[i+1]=color[1]*light;
        pixels[i+2]=color[2]*light;
      }else{
        const shine=a.shine+u*(b.shine-a.shine)+v*(c.shine-a.shine);
        for(let k=0;k<3;k++){
          const base=a.rgb[k];
          pixels[i+k]=(base+u*(b.rgb[k]-base)+v*(c.rgb[k]-base))*light+shine;
        }
      }
      pixels[i+3]=255;
    }
  }
  return {sphere,stick,triangle,depth,pixels,finish:()=>ctx.putImageData(frame,0,0)};
}

export function viewer(onPick) {
  const canvas=$('scene'), ctx=canvas.getContext('2d');
  let points=[], links=[], projected=[], basis=identity(), zoom=1, unit=1, fit=1;
  let selected=[], hover=null, dragging=null, spinning=false, labels=false, hydrogen=true, axes=true;
  let pending=false,last=0;
  const request=()=>{if(!pending){pending=true;requestAnimationFrame(draw)}};
  function rotate(a,b) {
    basis=basis.map(v=>turn(v,a,b));
    request();
  }
  function spin(active) {
    spinning=active;
    $('spin').classList.toggle('active',active);
    $('spin').title=active?'Pause rotation':'Start rotation';
    $('spin').setAttribute('aria-label',$('spin').title);
    $('spin').querySelector('i').dataset.i=active?'pause':'play';
    request();
  }
  function reset() {
    basis=identity(); zoom=1; spin(false); request();
  }
  function setZoom(next) {
    zoom=Math.min(5,Math.max(.2,next));
    request();
  }
  function setData({atoms,bonds}) {
    const bounds=[0,1,2].map(k=>atoms.map(a=>a.point[k]));
    const center=bounds.map(v=>(Math.max(...v)+Math.min(...v))/2);
    points=atoms.map(a=>({...a,color:element(a.symbol)[2],p:a.point.map((n,i)=>n-center[i])}));
    links=bonds;
    const lengths=bonds.map(({a,b})=>Math.hypot(...points[a-1].p.map((v,i)=>v-points[b-1].p[i])))
      .filter(n=>n>0).sort((a,b)=>a-b);
    const spans=bounds.map(v=>Math.max(...v)-Math.min(...v));
    unit=lengths[Math.floor(lengths.length/2)] || Math.max(...spans)/5 || 1;
    fit=[Math.max(spans[0],spans[2]*.65,unit*3),Math.max(spans[1],spans[2]*.5,unit*2)];
    selected=[];hover=null;$('tooltip').hidden=true;reset();
  }
  function axis(x,y) {
    ctx.lineWidth=1.6;ctx.font='bold 10px Segoe UI, sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    basis.forEach(([u,v,w],i)=>{
      const dx=u-.48*w,dy=-v+.54*w;
      ctx.fillStyle=ctx.strokeStyle=['#cc3040','#008550','#0066cc'][i];
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx*21,y+dy*21);ctx.stroke();
      ctx.fillText('XYZ'[i],x+dx*32,y+dy*32);
    });
    ctx.fillStyle='#9daebc';ctx.beginPath();ctx.arc(x,y,3,0,7);ctx.fill();
  }
  function draw(now) {
    pending=false;
    if (canvas.hidden || !points.length) return;
    if(spinning){
      rotate(Math.min(now-last,50)*.00045,0);
      last=now;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const d=renderScale(w,h);
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    const scale=zoom*Math.min(w*(w<500?.91:.83)/(fit[0]+.65*unit),(h-134)/(fit[1]+.92*unit));
    const mode=$('mode').selectedIndex;
    const size=unit*scale, radius=mode===1?.66:mode===2?.085:.328;
    projected=points.map(atom=>{
      const [x,y,z]=[0,1,2].map(k=>atom.p.reduce((s,v,i)=>s+v*basis[i][k],0)*scale);
      const r=size*radius*({H:.67,O:.96,S:1.15}[atom.symbol]||1);
      return {...atom,x:(w/2+x)*d,y:(h/2-y)*d,z:z*d,r:Math.max(1.6,r*d),visible:hydrogen||atom.symbol!=='H'};
    });
    const image=raster(ctx,canvas.width,canvas.height);
    if(mode!==1)for(const {a,b,type} of links){
      const start=projected[a-1],end=projected[b-1];
      if(!start.visible||!end.visible)continue;
      const count=type===4?2:type;
      const r=Math.max(.85*d,size*d*(mode===2?.027:count===1?.105:count===2?.063:.05));
      for(let i=0;i<count;i++)image.stick(start,end,r,(i-(count-1)/2)*2.75*r,type===4&&i===1);
    }
    for(const atom of projected)if(atom.visible)image.sphere(atom);
    image.finish();
    ctx.scale(d,d);
    projected.sort((a,b)=>a.z-b.z);
    for(const {x,y,r,id,symbol,visible} of projected){
      if(!visible)continue;
      if(selected.includes(id)||hover===id){
        ctx.strokeStyle='#0071e3';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(x/d,y/d,r/d+4,0,7);ctx.stroke();
      }
      if(labels){
        ctx.font='600 12px Segoe UI, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.lineWidth=3;ctx.strokeStyle='#09131ccc';ctx.fillStyle='white';
        ctx.strokeText(symbol+id,x/d,y/d);ctx.fillText(symbol+id,x/d,y/d);
      }
    }
    if(axes)axis(w>500?46:26,h-47);
    $('zoom').value=Math.round(zoom*100)+'%';
  }
  function hit(e) {
    const d=canvas.width/canvas.clientWidth;
    return projected.findLast(a=>a.visible&&Math.hypot(a.x-e.offsetX*d,a.y-e.offsetY*d)<Math.max(a.r,6*d));
  }
  function clearHover(){if(hover){hover=null;request()}$('tooltip').hidden=true}
  canvas.onpointerdown=e=>{
    clearHover();spin(false);canvas.setPointerCapture(e.pointerId);
    dragging={x:e.clientX,y:e.clientY,moved:false};
  };
  canvas.onpointermove=e=>{
    if(dragging){
      const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
      if(!dragging.moved&&Math.hypot(dx,dy)<3)return;
      rotate(dx*.009,-dy*.009);dragging={x:e.clientX,y:e.clientY,moved:true};
    }else if(!spinning){
      const a=hit(e);
      if(!a)return clearHover();
      if(hover!==a.id){hover=a.id;request()}
      const tip=$('tooltip');tip.hidden=false;tip.textContent=element(a.symbol)[0]+' · '+a.id;
      tip.style.left=Math.min(canvas.clientWidth-tip.offsetWidth,e.offsetX+15)+'px';
      tip.style.top=Math.max(0,e.offsetY-40)+'px';
    }
  };
  canvas.onpointerleave=clearHover;
  canvas.onpointerup=e=>{
    if(dragging&&!dragging.moved)onPick(hit(e)?.id);
    dragging=null;request();
  };
  canvas.onpointercancel=()=>{dragging=null;request()};
  canvas.onwheel=e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.001))};
  canvas.onkeydown=e=>{
    const keys={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]};
    if(keys[e.key]){e.preventDefault();rotate(...keys[e.key])}
    if(['+','=','-'].includes(e.key))setZoom(zoom*(e.key==='-'?1/1.15:1.15));
  };
  $('plus').onclick=()=>setZoom(zoom*1.15);
  $('minus').onclick=()=>setZoom(zoom/1.15);
  $('reset').onclick=reset;
  $('spin').onclick=()=>spin(!spinning);
  $('labels').onclick=()=>{$('labels').classList.toggle('active',labels=!labels);request()};
  $('mode').onchange=request;
  new ResizeObserver(request).observe(canvas);
  return {setData,request,spin,select(ids){selected=ids;request()},
    settings(){return {hydrogen,axes}},
    configure(h,a){hydrogen=h;axes=a;request()}};
}
