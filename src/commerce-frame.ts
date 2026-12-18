import { brandIcon } from './brand.js';
import { brasaIllustration } from './brasa.js';

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);

type Role='cliente'|'tienda';
function commerceControls(role:Role,home:string,branded:boolean){
  return `<div class="client-top-inner"><a class="client-brand" href="${home}">${brandIcon}Pide<span class="brand-accent">-Paga</span></a>
  <span class="client-tag">MODO ${role==='tienda'?'TIENDA':'CLIENTE'}</span>${branded?'<button id="theme" type="button" aria-label="Modo claro" aria-pressed="false"><span aria-hidden="true">🌙</span></button>':''}</div>`;
}
export function commerceHeader(role:Role,home:string,branded:boolean,cover=''){
  return `<header class="client-top${cover?' commerce-masthead':''}">${cover}${commerceControls(role,home,branded)}</header>`;
}
export function commerceCover(name:string,label:string,lead:boolean,themeBase?:string,subtitle?:string,illustration?:'brasa',storeInfo=false,imported?:{logo?:string;cover?:string}){
  const heading=lead?'h1':'strong';
  return `<section class="client-hero${lead?'':' compact-hero'}" aria-label="Presentación de ${escape(name)}">
  <div class="store-identity">${imported?.logo?`<img class="imported-logo" alt="" src="${escape(imported.logo)}">`:''}${storeInfo?`<button type="button" class="client-store-info-trigger" data-open-store-info aria-haspopup="dialog" aria-controls="client-store-info"><strong>Contacto</strong><span class="client-eyebrow">${escape(label)}</span></button>`:`<p class="client-eyebrow">${escape(label)}</p>`}<${heading} class="client-shop-name">${escape(name)}</${heading}>${subtitle?`<p class="store-subtitle">${escape(subtitle)}</p>`:''}</div>
  ${imported?.cover?`<div class="client-hero-art" aria-hidden="true"><img class="imported-cover" alt="" src="${escape(imported.cover)}"></div>`:themeBase?`<div class="client-hero-art" aria-hidden="true"><img class="hero night" src="${themeBase}/noche.webp" alt=""><img class="hero day" src="${themeBase}/dia.webp" alt=""></div>`:illustration==='brasa'?`<div class="client-hero-art brasa-art" aria-hidden="true">${brasaIllustration}</div>`:''}</section>`;
}
