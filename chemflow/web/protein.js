// Cartoon and heavy-atom envelope, in the deposited coordinate frame.
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
const unit=a=>{const n=Math.sqrt(dot(a,a))||1;return a.map(v=>v/n)};
const within=(a,b,r)=>{const v=sub(a,b);return dot(v,v)<r*r};
const at=(a,i)=>a[Math.max(0,Math.min(i,a.length-1))];
const palette=[[89,154,210],[67,178,173],[148,142,206],[112,182,205],[99,136,190],[104,174,155],[170,148,196]];
const radii={C:1.70,N:1.55,O:1.52,S:1.80};
let display;
export function displayData(){
  return display??=fetch('/protein-display.json').then(response=>{
    if(!response.ok)throw Error('Protein display data unavailable');
    return response.json();
  }).catch(error=>{display=null;throw error});
}

export function proteinModel(data,receptor){
  const annotations=new Map(),chains=[],atoms=[];
  for(const [chain,start,end,kind] of data.ranges){
    for(let i=start;i<=end;i++)annotations.set(chain+':'+i,kind);
  }
  let previous;
  function residue(chain,number,N,CA,C,O){
    if(!previous||chain!==previous.chain||number!==previous.number+1||
        !within(previous.C,N,1.8)||!within(previous.CA,CA,4.4))chains.push([]);
    const current={chain,number,CA,C,O,kind:annotations.get(chain+':'+number)||'L'};
    chains.at(-1).push(current);previous=current;
  }
  function atom(chain,symbol,point){
    atoms.push({chain,symbol,point,r:radii[symbol]||1.7});
  }
  if(receptor){
    for(const {number,atoms:group} of receptor){
      const {N,CA,C,O}=group;
      if(N&&CA&&C&&O)residue('A',number,N,CA,C,O);
      else previous=null;
      for(const [name,pt] of Object.entries(group))atom('A',name[0],pt);
    }
  }else for(const [chain,number,symbols,...raw] of data.rows){
    const point=i=>[raw[i]/1000,raw[i+1]/1000,raw[i+2]/1000];
    residue(chain,number,point(0),point(3),point(6),point(9));
    for(let i=0;i<symbols.length;i++)atom(chain,symbols[i],point(i*3));
  }
  return {chains:chains.filter(c=>c.length>1),atoms};
}

function spline(a,b,c,d,t){
  const s=1-t;
  return b.map((v,k)=>(s*s*s*a[k]+(4-6*t*t+3*t*t*t)*v+(4-6*s*s+3*s*s*s)*c[k]+t*t*t*d[k])/6);
}

// Sweep a ribbon along a smooth backbone. Carbonyls orient each strand,
// and a smoothed four-residue chord approximates the helical axis.
export function ribbon(chain,steps){
  const points=[],across=[],sections=[];
  for(let i=0;i<chain.length;i++){
    const {kind,CA,O,C}=chain[i],before=at(chain,i-1).CA,after=at(chain,i+1).CA;
    const mean=add(add(before,after).map(v=>v*.5),CA,-1);
    // Cubic B-splines smooth faceted turns. Compensate for radial shrinkage
    // inside helices. The original atoms remain untouched for all measurements.
    const inside=kind==='H'&&at(chain,i-1).kind==='H'&&at(chain,i+1).kind==='H';
    points.push(i===0||i===chain.length-1?CA:add(CA,mean,inside?-.44:kind==='E' ? .3:0));
    const axis=kind==='H'?add(sub(at(chain,i+2).CA,at(chain,i-2).CA),sub(after,before),.35):sub(O,C);
    let dir=unit(axis);
    if(i&&dot(dir,across.at(-1))<0)dir=dir.map(x=>-x);
    across.push(dir);
  }
  const sample=(rows,i,t)=>spline(at(rows,i-1),at(rows,i),at(rows,i+1),at(rows,i+2),t);
  const width={H:1.18,E:1.06,L:.15};
  for(let i=0;i<chain.length-1;i++){
    const {kind}=chain[i],next=chain[i+1].kind;
    const count=kind==='H'?Math.max(8,steps):steps;
    for(let j=0;j<count+(i===chain.length-2?1:0);j++){
      const t=j/count,center=sample(points,i,t);
      const tangent=unit(sub(sample(points,i,t+.015),sample(points,i,t-.015)));
      const axis=unit(sample(across,i,t));
      const normal=unit(cross(tangent,axis));
      const direction=kind==='H'&&next==='H'?axis:unit(cross(normal,tangent));
      let half=width[kind]+(width[next]-width[kind])*t*t*(3-2*t);
      if(kind==='E'&&next!=='E'){
        if(!j)sections.push({center,left:add(center,direction,-1.06),right:add(center,direction,1.06),normal,half:1.06,kind});
        half=.11+1.67*(1-t);
      }
      sections.push({center,left:add(center,direction,-half),right:add(center,direction,half),normal,half,kind});
    }
  }
  return sections;
}

// Sample the boundary accessible to a 1.4 Å probe center. Sweep the
// probe back from those crossings to approximate the excluded volume.
// This grid approximation includes internal cavities. It is for display.
export function molecularSurface(atoms,h=.55){
  if(!atoms.length)return {vertices:[],faces:[]};
  const probe=1.4,lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(const a of atoms)for(let j=0;j<3;j++){
    lo[j]=Math.min(lo[j],a.point[j]-a.r-probe-3*h);
    hi[j]=Math.max(hi[j],a.point[j]+a.r+probe+3*h);
  }
  const [nx,ny,nz]=hi.map((v,k)=>Math.ceil((v-lo[k])/h)+1);
  const plane=nx*ny,n=plane*nz,strides=[1,nx,plane];
  const field=new Float32Array(n).fill(100);
  const nearest=new Int32Array(n);
  for(const [id,a] of atoms.entries()){
    const [x,y,z]=a.point.map((v,i)=>(v-lo[i])/h),r=(a.r+probe)/h,margin=r+1;
    for(let k=Math.ceil(z-margin);k<=z+margin;k++)
      for(let j=Math.ceil(y-margin);j<=y+margin;j++){
        const d=(z-k)**2+(y-j)**2;
        for(let i=Math.ceil(x-margin);i<=x+margin;i++){
          const p=k*plane+j*nx+i;
          const delta=Math.sqrt(d+(x-i)**2)-r;
          if(delta<field[p]){field[p]=delta;nearest[p]=id}
        }
      }
  }
  const s=new Float32Array(n),r=probe/h;
  for(let p=0;p<n;p++)s[p]=field[p]>=0?-r:r+2;
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
    const p=z*plane+y*nx+x,a=field[p];
    if(a>1||a< -1)continue;
    for(let d=0;d<3;d++){
      const b=field[p+strides[d]];
      if((a<0)===(b<0))continue;
      const t=a/(a-b),cx=x+(d===0?t:0),cy=y+(d===1?t:0),cz=z+(d===2?t:0);
      for(let k=Math.ceil(cz-r-1);k<=cz+r+1;k++)
        for(let j=Math.ceil(cy-r-1);j<=cy+r+1;j++){
          const dyz=(k-cz)**2+(j-cy)**2;
          for(let i=Math.ceil(cx-r-1);i<=cx+r+1;i++){
            const q=k*plane+j*nx+i;
            if(field[q]<0)s[q]=Math.min(s[q],Math.sqrt(dyz+(i-cx)**2)-r);
          }
        }
    }
  }
  // Surface nets share one vertex per crossing cell. Every sign-changing
  // grid edge joins its four incident cells into a continuous quad.
  const vertices=[],faces=[],indices=new Int32Array(n).fill(-1);
  const offsets=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
  const edges=[];
  for(let i=0;i<8;i++)for(let d=0;d<3;d++)if(!(i&(1<<d)))edges.push([i,d]);
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
    const p=z*plane+y*nx+x,inside=s[p]>0;
    let mask=0;
    for(let j=1;j<8;j++)if((s[p+offsets[j]]>0)!==inside)mask|=1<<j;
    if(!mask)continue;
    const v=[0,0,0];
    let count=0;
    for(const [corner,d] of edges){
      const q=p+offsets[corner],a=s[q],b=s[q+strides[d]];
      if((a>0)===(b>0))continue;
      v[0]+=corner&1;v[1]+=(corner>>1)&1;v[2]+=(corner>>2)&1;
      v[d]+=a/(a-b);count++;
    }
    const id=vertices.length;
    indices[p]=id;
    const point=[x,y,z].map((c,i)=>lo[i]+h*(c+v[i]/count));
    let atom,best=Infinity;
    for(const offset of offsets){
      const candidate=atoms[nearest[p+offset]];
      if(candidate===atom)continue;
      const dx=point[0]-candidate.point[0],dy=point[1]-candidate.point[1],dz=point[2]-candidate.point[2];
      const gap=Math.sqrt(dx*dx+dy*dy+dz*dz)-candidate.r;
      if(gap<best){atom=candidate;best=gap}
    }
    vertices.push({atom,point,normal:[0,0,0],screen:{}});
    for(let d=0;d<3;d++)if(mask&(1<<(1<<d))){
      const u=strides[(d+1)%3],w=strides[(d+2)%3];
      const b=indices[p-u],c=indices[p-u-w],e=indices[p-w];
      if(Math.min(b,c,e)<0)continue;
      if(inside)faces.push(id,b,c,id,c,e);
      else faces.push(id,e,c,id,c,b);
    }
  }
  // Average adjacent triangles for smooth per-vertex lighting.
  for(let i=0;i<faces.length;i+=3){
    const a=vertices[faces[i]],b=vertices[faces[i+1]],c=vertices[faces[i+2]];
    const normal=cross(sub(b.point,a.point),sub(c.point,a.point));
    for(let k=0;k<3;k++){a.normal[k]+=normal[k];b.normal[k]+=normal[k];c.normal[k]+=normal[k]}
  }
  for(const v of vertices)v.normal=unit(v.normal);
  return {vertices,faces};
}

const elementColors={C:[195,196,201],O:[225,38,52],N:[37,99,232],S:[239,187,62]};
const neutral=[175,188,203];
function drawSurface(image,view,mesh,limit,colorMode,groups){
  const {axes,project}=view,{vertices,faces}=mesh;
  for(const v of vertices){
    const p=project(v.point),n=v.normal;
    const x=dot(n,axes[0]),y=-dot(n,axes[1]),z=dot(n,axes[2]);
    const facing=z<0?-1:1;
    const key=Math.max(0,facing*(-.41*x-.53*y+.74*z));
    p.shine=110*Math.max(0,facing*(-.22*x-.28*y+.933*z))**32;
    p.light=.29+.68*key+.13*Math.abs(z);
    p.rgb=colorMode==='element'?elementColors[v.atom.symbol]||neutral:
      colorMode==='chain'?groups.get(v.atom.chain):neutral;
    v.screen=p;
  }
  for(let i=0;i<faces.length;i+=3){
    const a=vertices[faces[i]].screen,b=vertices[faces[i+1]].screen,c=vertices[faces[i+2]].screen;
    if(limit===Infinity&&(b.x-a.x)*(c.y-a.y)>=(b.y-a.y)*(c.x-a.x))continue;
    if(a.z>limit&&b.z>limit&&c.z>limit)continue;
    image.triangle(a,b,c,null,limit);
  }
}

export function proteinLayer(model,center,primary){
  const groups=new Map();
  for(const {chain} of model.atoms)if(!groups.has(chain)){
    const id=groups.size;
    groups.set(chain,chain===primary?[65,136,216]:chain===({L:'M',Z:'AA',I:'J',W:'X'})[primary]?
      [40,170,161]:palette[id%palette.length]);
  }
  const local=model.atoms.filter(a=>within(a.point,center,22));
  const cache=[],meshes=[];
  function strips(full){
    const index=Number(full);
    if(!cache[index])cache[index]=model.chains.filter(chain=>full||chain.some(r=>within(r.CA,center,26)))
      .map(chain=>({color:groups.get(chain[0].chain),sections:ribbon(chain,full?3:9)}));
    return cache[index];
  }
  return function draw(image,view,scale,full,style,opacity,colorMode='element',clip=3.5){
    const {project,axes}=view;
    const cut=project(center).z;
    if(style==='surface'){
      const mesh=meshes[Number(full)]??=molecularSurface(full?model.atoms:local,full?1.22:.44);
      drawSurface(image,view,mesh,full?Infinity:cut+scale*clip,colorMode,groups);
    }else{
      for(const {color,sections} of strips(full)){
        let prev;
        for(const s of sections){
          if(!full&&!within(s.center,center,26)){prev=null;continue}
          const p=project(s.center);
          if(!full&&p.z>cut+scale*10){prev=null;continue}
          const left=project(s.left),right=project(s.right);
          const x=dot(s.normal,axes[0]),y=-dot(s.normal,axes[1]),z=dot(s.normal,axes[2]);
          const light=Math.max(0,Math.sign(z)*(-.42*x-.63*y+.65*z));
          const brightness=.46+.56*light+.13*Math.abs(z);
          left.light=right.light=brightness;
          p.r=scale*s.half;p.color=color;
          if(prev){
            if(s.half<.23&&prev.half<.23){
              image.stick(prev.p,p,Math.max(.9,p.r),0,false,true);
              image.sphere(p);
            }else{
              image.triangle(prev.left,prev.right,left,color);
              image.triangle(left,prev.right,right,color);
            }
          }
          prev={left,right,p,half:s.half};
        }
      }
    }
    // Keep the ligand readable in the pocket cutaway and assembly overview.
    const alpha=Math.round(opacity*255);
    for(let i=0;i<image.depth.length;i++){
      const z=image.depth[i];
      if(!Number.isFinite(z))continue;
      const distance=(z-cut)/scale;
      // Depth cue the assembly, feather the front and rear edges of the cutaway.
      const weight=style==='surface'?Math.max(.63,Math.min(1,full ? .85+distance/185 : 1+distance/55)):full?Math.max(.40,Math.min(1,.82+z/(scale*145))):
        Math.max(0,Math.min(1,(26+distance)/17,(10-distance)/7));
      image.pixels[i*4+3]=alpha*weight;
    }
    image.depth.fill(-Infinity);
  };
}
