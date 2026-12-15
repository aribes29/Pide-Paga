export {};

const candidate='main :is([role="status"],[role="alert"])';
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
type Notice={
  source:HTMLElement; toast:HTMLElement; temporary:boolean; key:string;
  timer:number; url:string; query?:string;
};
const seen=new WeakMap<HTMLElement,Notice>();
const active=new Set<Notice>();
const resize=typeof ResizeObserver==='function'?new ResizeObserver(position):null;

function position() {
  let offset=0;
  for(const entry of [...active].reverse()){
    entry.toast.style.setProperty('--platform-toast-offset',offset+'px');
    offset+=entry.toast.offsetHeight+8;
  }
}
function stop(entry:Notice,expired:boolean) {
  if(!active.delete(entry))return;
  clearTimeout(entry.timer);
  resize?.unobserve(entry.toast);
  if(!entry.temporary)entry.toast.remove();
  else{
    entry.toast.classList.remove('platform-toast','platform-toast-leaving');
    delete entry.toast.dataset.platformToastTone;
    entry.toast.style.removeProperty('--platform-toast-offset');
    if(expired){
      if(entry.source.hasAttribute('data-cart-message'))entry.source.textContent='';
      else entry.source.remove();
    }
  }
  if(expired&&entry.query&&location.href===entry.url){
    const url=new URL(entry.url);
    url.searchParams.delete(entry.query);
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }
  position();
}
function leave(entry:Notice) {
  if(reduce.matches){stop(entry,true);return;}
  entry.toast.classList.add('platform-toast-leaving');
  entry.timer=window.setTimeout(()=>stop(entry,true),240);
}
function show(source:HTMLElement) {
  const title=source.matches('[data-order-receipt]')?'Pedido recibido.':source.textContent?.trim().replace(/\s+/g,' ');
  if(!title||source.closest('[hidden],dialog:not([open])')||source.id==='product-progress')return;
  const error=source.getAttribute('role')==='alert'||source.dataset.noticeTone==='error';
  const tone=error?'error':'success';
  const key=tone+'\0'+title;
  const previous=seen.get(source);
  if(previous?.key===key)return;
  if(previous)stop(previous,false);
  // Field errors and receipts must remain available, including to assistive technology.
  const temporary=source.hasAttribute('data-cart-message')||(!error&&!source.matches('[data-order-receipt],[data-order-notice]')&&!source.querySelector('a,button'));
  const toast=temporary?source:document.createElement('p');
  if(!temporary){
    toast.setAttribute('aria-hidden','true');
    toast.textContent=title;
    (source.closest('dialog[open]')??document.body).append(toast);
  }
  toast.classList.add('platform-toast');
  toast.dataset.platformToastTone=tone;
  const entry:Notice={source,toast,temporary,key,timer:0,url:location.href,query:source.dataset.noticeQuery};
  seen.set(source,entry);
  active.add(entry);
  resize?.observe(toast);
  if(active.size>3)stop(active.values().next().value!,true);
  position();
  entry.timer=window.setTimeout(()=>leave(entry),reduce.matches?2000:1760);
}
function scan() {
  for(const entry of active){
    if(!entry.source.isConnected)stop(entry,false);
    else if(entry.source.closest('[hidden],dialog:not([open])'))stop(entry,entry.temporary&&entry.query!==undefined);
  }
  for(const source of document.querySelectorAll<HTMLElement>(candidate)){
    if(!source.textContent?.trim()){
      const entry=seen.get(source);
      if(entry){stop(entry,false);seen.delete(source);}
      continue;
    }
    show(source);
  }
}
if(document.body){
  scan();
  new MutationObserver(scan).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','open','role','data-notice-tone']});
}
