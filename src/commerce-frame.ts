import { brasaIllustration } from './brasa.js';

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);

export function commerceHeader(role:'cliente'|'tienda',home:string,branded:boolean){
  return `<header class="client-top"><div class="client-top-inner"><a class="client-brand" href="${home}"><span class="brand-mark" aria-hidden="true">▰</span>Pide<span class="brand-accent">-Paga</span></a>
  <span class="client-tag">MODO ${role==='tienda'?'TIENDA':'CLIENTE'}</span>${branded?'<button id="theme" type="button" aria-label="Modo claro" aria-pressed="false"><span aria-hidden="true">🌙</span></button>':''}</div></header>`;
}
export function commerceCover(name:string,label:string,lead:boolean,themeBase?:string,subtitle?:string,illustration?:'brasa'){
  const heading=lead?'h1':'strong';
  return `<section class="client-hero${lead?'':' compact-hero'}" aria-label="Presentación de ${escape(name)}">
  <div><p class="client-eyebrow">${escape(label)}</p><${heading} class="client-shop-name">${escape(name)}</${heading}>${subtitle?`<p>${escape(subtitle)}</p>`:''}</div>
  ${themeBase?`<div class="client-hero-art" aria-hidden="true"><img class="hero night" src="${themeBase}/noche.webp" alt=""><img class="hero day" src="${themeBase}/dia.webp" alt=""></div>`:illustration==='brasa'?`<div class="client-hero-art brasa-art" aria-hidden="true">${brasaIllustration}</div>`:''}</section>`;
}
