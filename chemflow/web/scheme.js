// Review parsed structures before changing the worksheet.
const node=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const button=(label,fn,cls='btn')=>Object.assign(node('button',label,cls),{onclick:fn});
export const roles={unassigned:'Unassigned',reactant:'Reactant',agent:'Agent',product:'Product'};

export function previewImage(row){
  const img=node('img');
  img.src='data:image/svg+xml;base64,'+row.svg;
  img.style.setProperty('--points',row.width+'pt');
  img.alt=row.formula+' · '+row.smiles;
  const open=button('',()=>{
    const dialog=node('dialog','','structureDetail'),heading=node('div','','dialogHead');
    heading.append(node('h2',row.name),button('Close',()=>dialog.close(),'link'));
    const picture=img.cloneNode(),download=node('a','Save SVG');
    download.href=img.src;
    download.download='Oxiranyl-'+row.formula+'.svg';
    dialog.append(heading,picture,node('p',row.formula+' · '+Number(row.mw).toFixed(3)+' g/mol'),
      node('p',row.smiles),node('p','ACS-style 2D drawing · 14.4 pt mean bond length at original SVG size. Check stereochemistry and label placement before publication.'),download);
    dialog.onclose=()=>dialog.remove();
    dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
    document.body.append(dialog);dialog.showModal();
  },'structureThumb');
  open.title='Inspect '+row.formula+' and save SVG';
  open.setAttribute('aria-label',open.title);
  open.append(img);return open;
}

export function importer(accept){
  const box=node('section','','panel worksheet importer'),top=node('div','','importTop');
  const files=node('input');
  files.type='file';files.hidden=true;files.accept='.cdxml,.rxn,.mol,.sdf,.smi,.rsmi';
  const paste=node('textarea');
  paste.rows=1;paste.spellcheck=false;paste.placeholder='Paste SMILES or a reaction';
  paste.setAttribute('aria-label','Structure or reaction text');
  const review=node('div','','importReview');
  review.setAttribute('aria-live','polite');
  const example=button('Try example',()=>{
    paste.value='CC(=O)O.CCO>>CC(=O)OCC.O';readText();
  },'link');
  const browse=button('Choose file',()=>files.click(),'btn primary');
  const parse=button('Preview',readText);
  top.append(files,browse,paste,parse,example);
  const hint=node('p','Drop a ChemDraw CDXML, RXN V2000, MOL or SDF file here. You can also paste exported text.','hint');
  box.append(top,hint,review);
  let sequence=0;
  paste.oninput=()=>{sequence++;review.replaceChildren()};
  paste.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();readText()}};
  files.onchange=()=>{if(files.files[0])read(files.files[0]);files.value=''};
  box.ondragover=e=>{e.preventDefault();box.classList.add('over')};
  box.ondragleave=()=>box.classList.remove('over');
  box.ondrop=e=>{
    e.preventDefault();e.stopPropagation();box.classList.remove('over');
    if(e.dataTransfer.files.length===1)read(e.dataTransfer.files[0]);
    else{sequence++;review.textContent='Drop one file at a time. Use an SDF to import several structures.'}
  };
  function readText(){
    const text=paste.value;
    if(!text.trim()){review.textContent='Paste a structure or select a file first.';return}
    const ext=text.trimStart().startsWith('<')?'cdxml':text.startsWith('$RXN')?'rxn':
      text.includes('$$$$')?'sdf':text.includes('V2000')?'mol':'smi';
    read(new File([text],'paste.'+ext));
  }
  async function read(file){
    const ticket=++sequence;
    review.textContent='Reading structures…';
    try{
      if(file.size>2097152)throw Error('Choose a text export up to 2 MiB.');
      const response=await fetch('/scheme.json',{method:'POST',body:file,headers:{'X-Filename':encodeURIComponent(file.name)}});
      if(!response.ok)throw Error(await response.text());
      const data=await response.json();
      if(ticket!==sequence||!box.isConnected)return;
      const control=node('div','','reviewControls'),step=node('select'),cards=node('div','','schemeCards');
      const balance=node('p'),notes=node('p',data.warnings.join(' '),'hint');
      step.setAttribute('aria-label','Reaction step');
      data.steps.forEach((s,i)=>step.add(new Option(s.rows.every(r=>r.role==='unassigned')?'Structures without roles':'Step '+(i+1),i)));
      step.hidden=data.steps.length===1;
      const add=button('Add to table',()=>accept(data,+step.value),'btn primary');
      control.append(step,add,button('Cancel',()=>review.replaceChildren(),'link'));
      function show(){
        const {rows,balanced}=data.steps[+step.value];
        balance.textContent=balanced?'Atom balance relative to the first reactant. Review ratios and enter any excess or agent amounts.':
          'No unique balance. Check roles and enter equivalents for each row.';
        cards.replaceChildren();
        for(const r of rows){
          const item=node('article');
          item.append(node('span',roles[r.role]+(r.equiv?' · '+Number(r.equiv.toPrecision(5))+' eq':'')),
            previewImage(r),node('strong',r.name),node('small',r.formula+' · '+r.mw.toFixed(3)+' g/mol'));
          if(r.review)item.append(node('small','Check stereochemistry'));
          cards.append(item);
        }
      }
      step.onchange=show;show();
      review.replaceChildren(control,cards,balance,notes);
    }catch(error){if(ticket===sequence)review.textContent=error.message}
  }
  return box;
}
