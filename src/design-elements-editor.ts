/** Browser code for the custom elements toolbox. Operates on the existing design draft only. */
export const elementEditorScript = String.raw`
const toolbox=form.querySelector('[data-toolbox]');
const toolboxToggle=form.querySelector('[data-toolbox-toggle]');
const elementSelect=form.querySelector('[data-element-select]');
const labelField=form.querySelector('[data-element-label]');
const undo=form.querySelector('[data-element-undo]');
const toolboxStatus=form.querySelector('[data-toolbox-status]');
const duplicate=form.querySelector('[data-element-duplicate]');
const placementTools=form.querySelector('[data-placement-tools]');
const guides=form.querySelector('[data-design-guides]');
const snap=form.querySelector('[data-design-snap]');
const overlapStatus=form.querySelector('[data-overlap-status]');
let selected=null, elementDrag=null, history=[], pending=null, ghost=null;
const interactiveTypes=['button','input','select','checkbox','radio','date'];
const elements=()=>layout.elements??=[];
const selectedElement=()=>elements().find(e=>e.id===selected);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v)));
const remember=()=>{history.push(JSON.stringify(elements()));if(history.length>30)history.shift();};
const toolboxMessage=(message)=>paintCopy(toolboxStatus,message);
const defaultLabels={button:'Botón',text:'Texto',input:'Campo de entrada',image:'Imagen',select:'Desplegable',checkbox:'Casilla de verificación',radio:'Selección única',date:'Fecha'};
function customNode(element){
 const node=document.createElement('div');
 node.className='custom-design-element';node.dataset.customElement=element.id;node.dataset.type=element.type;
 if(element.type==='button'){
  const button=document.createElement('button');button.type='button';button.disabled=true;button.textContent=element.label;
  button.dataset.i18nTitle='Sin acción configurada';node.append(button);
 }else if(element.type==='input'||element.type==='date'){
  const input=document.createElement('input');input.type=element.type==='date'?'date':'text';input.placeholder=element.label;input.setAttribute('aria-label',element.label);input.autocomplete='off';input.maxLength=120;
  input.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});node.append(input);
 }else if(element.type==='select'){
  const select=document.createElement('select');select.setAttribute('aria-label',element.label);
  for(const copy of ['Opción 1','Opción 2']){const option=new Option(copy);option.dataset.i18n=copy;select.append(option);}
  node.append(select);
 }else if(element.type==='checkbox'||element.type==='radio'){
  const group=document.createElement(element.type==='checkbox'?'label':'div');
  group.className=element.type==='checkbox'?'design-choice':'design-radio';
  if(element.type==='radio'){group.setAttribute('role','group');group.setAttribute('aria-label',element.label);}
  for(const copy of (element.type==='checkbox'?[element.label]:['Opción 1','Opción 2'])){
   const label=element.type==='checkbox'?group:document.createElement('label');
   const input=document.createElement('input');input.type=element.type;input.autocomplete='off';
   if(element.type==='radio'){input.name=element.id;input.setAttribute('form','design-sample-no-form');}
   const span=document.createElement('span');span.textContent=copy;
   if(element.type==='radio')span.dataset.i18n=copy;
   label.append(input,span);if(label!==group)group.append(label);
  }
  node.append(group);
 }else{
  const span=document.createElement('span');span.textContent=element.label;
  if(element.type==='image'){span.className='design-image-placeholder';span.setAttribute('role','img');span.setAttribute('aria-label',element.label);span.textContent='▧ '+element.label;}
  node.append(span);
 }
 if(unlocked){
  // Sample controls must not receive focus or edit values while dragging the design.
  for(const sample of node.querySelectorAll('input,select,button'))sample.tabIndex=-1;
  node.tabIndex=0;
  node.setAttribute('aria-label',element.label);
  for(const corner of ['nw','ne','sw','se']){
   const handle=document.createElement('button');handle.type='button';handle.className='element-handle '+corner;handle.dataset.resize=corner;handle.dataset.i18nAriaLabel='Redimensionar elemento';handle.setAttribute('aria-label','Redimensionar elemento');node.append(handle);
   handle.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();remember();
    resize(element[viewport.value],corner,e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,e.key==='ArrowUp'?-8:e.key==='ArrowDown'?8:0);paintGeometry();
   });
  }
  const trash=document.createElement('button');trash.type='button';trash.className='element-trash';trash.dataset.elementTrash=element.id;
  trash.textContent='🗑';trash.dataset.i18nAriaLabel='Eliminar elemento';trash.setAttribute('aria-label','Eliminar elemento');
  trash.addEventListener('pointerdown',e=>e.stopPropagation());
  trash.onclick=e=>{e.stopPropagation();removeElement(element.id);};node.append(trash);
  if(interactiveTypes.includes(element.type)){
   const request=document.createElement('button');request.type='button';request.className='element-request';request.dataset.elementRequest=element.id;
   request.textContent='🎙';request.dataset.i18nAriaLabel='Solicitar mejora de elemento';request.setAttribute('aria-label','Solicitar mejora de elemento');
   request.addEventListener('pointerdown',e=>e.stopPropagation());
   request.onclick=e=>{e.stopPropagation();dispatchElement('pide-paga:design-request',element);};node.append(request);
  }
  node.addEventListener('pointerdown',e=>{
   if(!unlocked||e.button!==0||e.target.closest('[data-element-trash],[data-element-request]'))return;
   e.preventDefault();e.stopPropagation();selectElement(element.id);remember();
   const pos=element[viewport.value];
   elementDrag={id:element.id,node,corner:e.target.dataset.resize||'',origin:{...pos},x:e.clientX,y:e.clientY,width:Math.max(1,node.parentElement.offsetWidth)};
   node.setPointerCapture(e.pointerId);
  });
  node.addEventListener('pointermove',e=>{
   if(elementDrag?.node!==node)return;
   const pos=element[viewport.value],d=elementDrag;
   Object.assign(pos,d.origin);
   const dx=(e.clientX-d.x)*100/d.width,dy=e.clientY-d.y;
   if(d.corner)resize(pos,d.corner,dx,dy);
   else{pos.x=clamp(pos.x+dx,0,100-pos.width);pos.y=clamp(pos.y+dy,0,1600);alignPosition(pos,element.id);}
   paintGeometry();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(event,()=>{elementDrag=null;clearGuides();});
  node.addEventListener('keydown',e=>{
   if(e.target!==node||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Delete'].includes(e.key))return;
   e.preventDefault();selectElement(element.id);
   if(e.key==='Delete'){removeElement(element.id);return;}
   remember();const pos=element[viewport.value];
   pos.x=clamp(pos.x+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0),0,100-pos.width);
   pos.y=clamp(pos.y+(e.key==='ArrowUp'?-8:e.key==='ArrowDown'?8:0),0,1600);paintGeometry();
  });
 }
 return node;
}
function resize(pos,corner,dx,dy){
 const right=pos.x+pos.width,bottom=pos.y+pos.height;
 if(corner.includes('w')){pos.x=clamp(pos.x+dx,Math.max(0,right-100),right-8);pos.width=right-pos.x;}
 else pos.width=clamp(pos.width+dx,8,100-pos.x);
 if(corner.includes('n')){pos.y=clamp(pos.y+dy,Math.max(0,bottom-480),Math.min(1600,bottom-32));pos.height=bottom-pos.y;}
 else pos.height=clamp(pos.height+dy,32,480);
}
let customLayer=canvas.querySelector('.custom-design-layer');
function dispatchElement(name,el){
 if(el)document.dispatchEvent(new CustomEvent(name,{detail:{id:el.id,type:el.type,label:el.label}}));
}
function clearGuides(){customLayer?.querySelectorAll('[data-design-guide]').forEach(n=>n.remove());}
// Positions are bounded percentages/pixels, never unrestricted CSS.
function alignPosition(pos,id){
 clearGuides();
 const others=elements().filter(el=>el.id!==id).map(el=>el[viewport.value]);
 for(const axis of ['x','y']){
  const size=axis==='x'?'width':'height';
  const unit=axis==='x'?'%':'px';
  const candidates=axis==='x'?[0,50,100]:[0];
  for(const other of others)candidates.push(other[axis],other[axis]+other[size]);
  let best=null,delta=Infinity;
  for(const target of candidates)for(const edge of [pos[axis],pos[axis]+pos[size]]){
   const diff=target-edge;
   if(Math.abs(diff)<Math.abs(delta)){best=target;delta=diff;}
  }
  if(Math.abs(delta)>(axis==='x'?2:12))continue;
  if(snap.checked)pos[axis]=clamp(pos[axis]+delta,0,axis==='x'?100-pos.width:1600);
  if(guides.checked){
   const guide=document.createElement('div');guide.dataset.designGuide=axis;
   guide.style[axis==='x'?'left':'top']=best+unit;
   customLayer.append(guide);
  }
 }
}
function overlap(a,b){return a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;}
function reportOverlaps(){
 const mode=viewport.value;let any=false;
 for(const el of elements()){
  const overlapping=elements().some(other=>other.id!==el.id&&overlap(el[mode],other[mode]));
  customLayer?.querySelector('[data-custom-element="'+el.id+'"]')?.toggleAttribute('data-custom-overlap',overlapping);
  any||=overlapping;
 }
 paintCopy(overlapStatus,unlocked&&any?'Hay elementos superpuestos. Puedes conservarlos.':'');
}
function paintGeometry(){
 for(const mode of ['desktop','mobile']){
  canvas.style.setProperty('--extent-'+mode,(Math.max(0,...elements().map(e=>e[mode].y+e[mode].height))+12)+'px');
 }
 for(const element of elements()){
  const node=customLayer.querySelector('[data-custom-element="'+element.id+'"]');
  for(const mode of ['desktop','mobile']){
   const p=element[mode];
   for(const [key,value] of Object.entries({x:p.x+'%',y:p.y+'px',w:p.width+'%',h:p.height+'px',z:p.layer}))node.style.setProperty('--'+key+'-'+mode,value);
  }
  node.toggleAttribute('data-custom-selected',element.id===selected);
 }
 reportOverlaps();
 labelField.disabled=!unlocked||!selectedElement()||!!pending;
 undo.disabled=!unlocked||history.length===0||!!pending;
 duplicate.disabled=!unlocked||!selectedElement()||elements().length>=24||!!pending;
 for(const btn of toolbox.querySelectorAll('[data-add-element]'))btn.disabled=!unlocked||elements().length>=24||!!pending;
 field.value=JSON.stringify(layout);
}
function selectElement(id){
 selected=id;
 elementSelect.value=id||'';
 const element=selectedElement();
 labelField.value=element?.label||'';
 for(const button of toolbox.querySelectorAll('[data-custom-layer]'))button.disabled=!element||!unlocked;
 paintGeometry();
 dispatchElement('pide-paga:design-element-selected',element);
}
function renderElements(){
 customLayer?.remove();
 customLayer=document.createElement('div');customLayer.className='custom-design-layer';
 if(elements().length){canvas.append(customLayer);for(const element of elements())customLayer.append(customNode(element));}
 elementSelect.replaceChildren(new Option('—',''));
 for(const element of elements())elementSelect.append(new Option(element.label,element.id));
 if(!selectedElement())selected=null;
 selectElement(selected);
 document.dispatchEvent(new Event('pide-paga:workspace-changed'));
}
function removeElement(id){
 if(!unlocked||pending)return;
 remember();layout.elements=elements().filter(e=>e.id!==id);selected=null;renderElements();toolboxMessage('Elemento eliminado. Puedes deshacerlo.');
}
function newId(){return 'element-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function ensureLayer(){if(!customLayer.isConnected)canvas.append(customLayer);}
function paintGhost(){
 if(!pending)return;
 ensureLayer();
 if(!ghost){
  ghost=document.createElement('div');ghost.dataset.designGhost='';ghost.setAttribute('aria-label',pending.label);
  ghost.textContent=pending.label;ghost.tabIndex=0;
  ghost.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();cancelPlacement();return;}
   if(e.key==='Enter'||e.key===' '){e.preventDefault();placeElement();return;}
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();const p=pending[viewport.value];
   p.x=clamp(p.x+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0),0,100-p.width);
   p.y=clamp(p.y+(e.key==='ArrowUp'?-8:e.key==='ArrowDown'?8:0),0,1600);
   paintGhost();
  });
  customLayer.append(ghost);
 }
 const p=pending[viewport.value];
 ghost.style.left=p.x+'%';ghost.style.top=p.y+'px';ghost.style.width=p.width+'%';ghost.style.height=p.height+'px';
 // The ghost must remain visible even below the current canvas extent.
 canvas.style.setProperty('--extent-'+viewport.value,Math.max(p.y+p.height+12,...elements().map(e=>e[viewport.value].y+e[viewport.value].height+12))+'px');
}
function addElement(type){
 if(!unlocked||pending||elements().length>=24||!Object.hasOwn(defaultLabels,type))return;
 const n=elements().length;
 const y=clamp(255+n*64,0,1600);
 const height=type==='image'?140:type==='radio'?84:48;
 const translatedLabel=toolbox.querySelector('[data-add-element='+type+']')?.textContent.trim()||defaultLabels[type];
 pending={id:newId(),type,label:translatedLabel,desktop:{x:12,y,width:type==='image'?28:20,height,layer:Math.min(24,n+1)},mobile:{x:8,y,width:type==='image'?55:65,height,layer:Math.min(24,n+1)}};
 placementTools.hidden=false;
 paintGeometry();paintGhost();ghost.focus({preventScroll:true});
 toolboxMessage('Mueve la vista previa y pulsa Intro o Colocar elemento.');
}
function endPlacement(){
 ghost?.remove();ghost=null;pending=null;placementTools.hidden=true;clearGuides();
}
function cancelPlacement(){
 if(!pending)return;
 endPlacement();renderElements();toolboxMessage('Colocación cancelada.');toolboxToggle.focus();
}
function placeElement(){
 if(!pending||!unlocked||elements().length>=24)return;
 remember();const el=pending;endPlacement();
 elements().push(el);selected=el.id;renderElements();toolboxMessage('Elemento añadido.');
 customLayer.querySelector('[data-custom-element="'+el.id+'"]')?.focus({preventScroll:true});
}
canvas.addEventListener('pointermove',e=>{
 if(!pending)return;
 const rect=customLayer.getBoundingClientRect(),p=pending[viewport.value];
 p.x=clamp((e.clientX-rect.left)*100/Math.max(1,rect.width)-p.width/2,0,100-p.width);
 p.y=clamp(e.clientY-rect.top-p.height/2,0,1600);
 alignPosition(p,pending.id);paintGhost();
});
canvas.addEventListener('pointerdown',e=>{if(pending){e.preventDefault();e.stopImmediatePropagation();}},true);
canvas.addEventListener('click',e=>{if(pending){e.preventDefault();e.stopImmediatePropagation();placeElement();}},true);
form.addEventListener('keydown',e=>{if(pending&&e.key==='Escape'){e.preventDefault();cancelPlacement();}});
placementTools.querySelector('[data-place-element]').onclick=placeElement;
placementTools.querySelector('[data-cancel-placement]').onclick=cancelPlacement;
guides.onchange=()=>{if(!guides.checked)clearGuides();};
duplicate.onclick=()=>{
 const el=selectedElement();if(!unlocked||pending||!el||elements().length>=24)return;
 remember();const clone=JSON.parse(JSON.stringify(el));clone.id=newId();
 for(const mode of ['desktop','mobile']){const pos=clone[mode];pos.x=clamp(pos.x+3,0,100-pos.width);pos.y=clamp(pos.y+16,0,1600);pos.layer=clamp(pos.layer+1,0,24);}
 elements().push(clone);selected=clone.id;renderElements();toolboxMessage('Elemento duplicado.');
};
form.addEventListener('submit',e=>{if(pending){e.preventDefault();toolboxMessage('Mueve la vista previa y pulsa Intro o Colocar elemento.');ghost?.focus();}});
toolboxToggle.onclick=()=>{
 if(!unlocked)return;
 toolbox.hidden=!toolbox.hidden;toolboxToggle.setAttribute('aria-expanded',String(!toolbox.hidden));
};
pin.addEventListener('click',()=>{
 toolboxToggle.disabled=!unlocked;
 if(!unlocked){if(pending)endPlacement();toolbox.hidden=true;toolboxToggle.setAttribute('aria-expanded','false');}
 renderElements();
});
viewport.addEventListener('change',()=>{clearGuides();paintGeometry();paintGhost();});
for(const button of toolbox.querySelectorAll('[data-add-element]'))button.onclick=()=>addElement(button.dataset.addElement);
elementSelect.onchange=()=>selectElement(elementSelect.value||null);
labelField.onchange=()=>{
 const el=selectedElement(),value=labelField.value.trim();
 if(!unlocked||pending||!el||!value){if(el)labelField.value=el.label;return;}
 remember();el.label=value;renderElements();
};
undo.onclick=()=>{
 if(!unlocked||!history.length)return;
 if(pending)return;
 layout.elements=JSON.parse(history.pop());renderElements();toolboxMessage('Cambio deshecho.');
};
for(const button of toolbox.querySelectorAll('[data-custom-layer]'))button.onclick=()=>{
 const el=selectedElement();if(!unlocked||!el)return;
 remember();const pos=el[viewport.value];pos.layer=clamp(pos.layer+Number(button.dataset.customLayer),0,24);paintGeometry();
};
renderElements();
`;
