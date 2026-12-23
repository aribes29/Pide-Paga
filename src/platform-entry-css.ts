export const platformEntryCss = `
/* Only the platform entry uses this composition. Keep directory and merchant CSS independent. */
html.platform-skin body.entry-page:has(.platform-entry){
  --entry-ink:var(--platform-page-ink,#241833);
  --entry-muted:color-mix(in srgb,var(--entry-ink) 76%,var(--platform-background,#f5ebdd));
  --entry-gold:#794515;
  --entry-width:min(calc(100% - 2*clamp(16px,4vw,36px)),100rem);
  display:block;position:relative;isolation:isolate;overflow-x:clip;margin:0;padding:0;
  background:var(--platform-background,#F5EBDD);
  color:var(--entry-ink);
}
@media(prefers-color-scheme:dark){
  html:not([data-platform-theme="day"]).platform-skin body.entry-page:has(.platform-entry){--entry-gold:#F1BD68;
    background:radial-gradient(ellipse at 38% 36%,color-mix(in srgb,#632768 34%,transparent),transparent 66%),var(--platform-background,#1B1226)}
}

  html[data-platform-theme="night"].platform-skin body.entry-page:has(.platform-entry){--entry-gold:#F1BD68;
    background:radial-gradient(ellipse at 38% 36%,color-mix(in srgb,#632768 34%,transparent),transparent 66%),var(--platform-background,#1B1226)}


html.platform-skin:not(.platform-admin) body.entry-page:not(.customer-directory)>main.platform-entry{
  width:min(calc(100% - 2*clamp(16px,4vw,36px)),86.5rem);min-height:0;
  display:flex;flex-direction:column;align-items:stretch;gap:clamp(14px,1.35vw,23px);
  margin:0 auto;padding:clamp(18px,2.1vw,38px) 0 0;background:transparent;color:var(--entry-ink);border:0;
}
.entry-page :where(a,summary,input):focus-visible{outline:2px solid currentColor;outline-offset:4px}
.entry-page a{color:inherit;text-decoration:none}
.entry-header,.entry-footer{width:var(--entry-width);margin-inline:auto}
.entry-header{min-height:clamp(62px,5.1vw,92px);display:flex;align-items:center;justify-content:space-between;gap:clamp(8px,2vw,28px)}
.entry-logo{display:flex;flex-direction:column;align-items:flex-start;line-height:1;flex:none}
.entry-page .entry-logo .platform-wordmark{font-size:clamp(1.35rem,2.6vw,2.95rem);margin:0;gap:.24em;line-height:1}
.entry-page .entry-logo .platform-wordmark .brand-accent{color:var(--entry-gold)}
.entry-logo small{align-self:flex-end;margin:-.14em .1em 0 0;color:var(--entry-muted);font-size:clamp(.43rem,.68vw,.72rem);letter-spacing:.15em;font-weight:650}
.entry-header nav{display:flex;align-items:center;justify-content:flex-end;gap:clamp(8px,1.9vw,34px);font-size:clamp(.8rem,1.02vw,1.16rem)}
.entry-header nav>a{position:relative;color:var(--entry-muted);min-height:44px;display:inline-flex;align-items:center}
.entry-header nav>a:hover,.entry-header a[aria-current]{color:var(--entry-ink)}
.entry-header a[aria-current]::after{content:"";height:3px;border-radius:4px;background:var(--entry-gold);position:absolute;inset:auto 0 0}
.entry-intro{position:relative;text-align:center}
.entry-eyebrow,.entry-badge{text-transform:uppercase;letter-spacing:.09em;border-radius:999px;font-weight:750}
.entry-eyebrow{display:inline-flex;align-items:center;gap:.48em;padding:.35em .9em;border:1px solid color-mix(in srgb,currentColor 34%,transparent);color:var(--entry-gold);font-size:clamp(.65rem,1.01vw,1.07rem)}
.entry-eyebrow::before,.entry-badge::before{content:"";width:.44em;height:.44em;background:currentColor;border-radius:50%;opacity:.68}
.entry-intro h1{font:800 clamp(2.18rem,4.35vw,5.15rem)/1.01 system-ui,sans-serif;letter-spacing:-.05em;margin:.14em 0 .22em}
.entry-intro em{display:table;position:relative;margin:0 auto;font-style:normal;color:var(--entry-gold)}
.entry-intro em::after{content:"";position:absolute;inset:auto 20% -.12em;height:.075em;border-radius:60%;transform:rotate(-4deg);background:currentColor}
.entry-intro p{font-size:clamp(1.05rem,2vw,2.13rem);color:var(--entry-muted);margin:.72em 0 0}
.entry-choices{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(12px,1.42vw,26px)}
.entry-page .entry-card{
  min-width:0;position:relative;display:grid;grid-template-rows:auto 1fr auto auto;align-items:start;
  padding:clamp(13px,1.15vw,24px) clamp(15px,1.65vw,32px);border-radius:clamp(16px,1.4vw,24px);
  background:radial-gradient(ellipse at 15% 10%,#fff5db35,transparent 71%),var(--platform-surface,#FFF6E9);
  color:var(--platform-text,#2B1D3A);box-shadow:0 12px 30px #130a2024;
}
.entry-badge{position:absolute;top:clamp(10px,1.25vw,23px);right:clamp(12px,1.42vw,25px);display:flex;align-items:center;gap:.42em;
  padding:.28em .8em;color:#3C553A;background:#D9E5CC;font-size:clamp(.62rem,.9vw,1rem);}
.entry-card-shop .entry-badge{color:#623811;background:#F9DBA3}
.entry-title{display:flex;align-items:flex-start;gap:clamp(8px,1.45vw,26px);padding-top:clamp(22px,1.7vw,33px);}
.entry-page .entry-icon{flex:none;display:grid;place-items:center;width:clamp(50px,6.6vw,126px);height:auto;aspect-ratio:1;border-radius:50%;
  background:#F8DE9E;box-shadow:0 8px 18px #3c231117}
.entry-card-shop .entry-icon{background:#CEDCC0}
.entry-icon svg{width:65%;height:65%}
.entry-page .entry-title h2{margin:.12em 0 0;font:790 clamp(1.25rem,2.65vw,3.45rem)/1.03 system-ui,sans-serif;letter-spacing:-.047em}
.entry-title h2 span{display:block}
.entry-title h2::after{content:"";display:block;width:1.55em;height:3px;margin-top:.34em;border-radius:6px;background:#BD842F}
.entry-card-shop h2::after{background:#668360}
.entry-card-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.07fr);align-items:end;gap:clamp(4px,.75vw,15px);}
.entry-page .entry-card-body p{align-self:center;line-height:1.47;margin:.45em 0;max-width:22ch;font-size:clamp(.83rem,1.02vw,1.32rem)}
.entry-art{width:100%;height:auto;max-height:clamp(106px,9.5vw,180px);display:block;margin-top:clamp(-25px,-1vw,-4px);pointer-events:none}
.entry-page .entry-card .google-link{margin:0;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;
  min-height:44px;border-radius:10px;padding:.44em .66em .44em 2.25em;font-weight:750;font-size:clamp(.9rem,1.25vw,1.38rem);
  text-align:center;background:var(--platform-primary,#5F8F5A);color:var(--platform-button-ink,#fff);box-shadow:0 3px 8px #18342b28;}
.entry-card .google-link:hover{filter:brightness(.91)}
.entry-card .google-link svg,.entry-onboarding>svg{width:1.65em;height:1.65em;padding:.26em;border-radius:50%;background:#ffffff30}
.entry-page .entry-card-foot{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:.38em;min-height:2em;margin:.28em 0 0;font-size:clamp(.68rem,.85vw,.91rem);}
.entry-card-foot svg{width:1.1em;height:1.1em}
.entry-card-foot .check{margin:0;display:inline-flex;gap:.32em;min-height:34px}
.entry-card-foot input{accent-color:var(--platform-primary,#5F8F5A)}
.entry-remember summary{display:grid;place-items:center;cursor:pointer;border:1px solid currentColor;border-radius:50%;width:1.3em;height:1.3em;list-style:none}
.entry-page .entry-remember p{width:100%;text-align:center;margin:0;font:inherit;}
.entry-card-foot:has(.entry-remember[open]) .entry-remember{display:contents}
.entry-card-foot:has(.entry-remember[open]) .entry-remember p{flex-basis:100%}
.entry-onboarding{position:relative;align-self:center;display:flex;align-items:center;gap:clamp(9px,1vw,20px);max-width:100%;
  border:1px solid color-mix(in srgb,var(--entry-ink) 28%,transparent);border-radius:clamp(14px,1.8vw,32px);padding:.55em .86em;
  color:var(--entry-muted);background:color-mix(in srgb,var(--entry-ink) 5%,transparent);line-height:1.22;
  font-size:clamp(.87rem,1.32vw,1.42rem)}
.entry-onboarding:hover{border-color:var(--entry-gold)}
.entry-onboarding strong{color:var(--entry-ink)}
.entry-spark{display:grid;place-items:center;width:2.55em;height:2.55em;flex:none;border-radius:.65em;background:#EDB354;color:#382054}
.entry-spark svg{width:67%;height:67%}
.entry-onboarding small{max-width:19ch;border-inline-start:1px solid color-mix(in srgb,var(--entry-ink) 24%,transparent);padding-inline-start:1.05em;}
.entry-onboarding>svg{flex:none;margin-inline-start:.1em;color:var(--entry-gold);border:1px solid currentColor;background:transparent}
.entry-footer{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-top:clamp(14px,1.4vw,24px);
  padding:9px 0 14px;border-top:1px solid color-mix(in srgb,var(--entry-ink) 22%,transparent);font-size:clamp(.68rem,.95vw,.97rem);color:var(--entry-muted);}
.entry-footer details{text-align:right;max-width:39ch}
.entry-footer summary{cursor:pointer}
.entry-footer p{margin:.4em 0 0}
.entry-decor{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
.entry-decor::before{content:"";position:absolute;right:-11%;top:23%;width:34vw;aspect-ratio:1;border-radius:50%;background:color-mix(in srgb,#744189 24%,transparent);}
.entry-decor::after{content:"";position:absolute;left:-42px;top:38%;width:110px;height:56px;border-radius:110px 110px 0 0;background:#E6AF4E;opacity:.85}
.entry-decor i{position:absolute;display:block}
.entry-decor i:nth-child(1),.entry-decor i:nth-child(2){width:65px;height:52px;background:radial-gradient(circle,#E5AE55 26%,transparent 29%) 0 0/19px 19px;opacity:.78;left:1%;top:26%}
.entry-decor i:nth-child(2){left:auto;right:5.7%;top:30%;background-image:radial-gradient(circle,#8EB08A 25%,transparent 29%)}
.entry-decor i:nth-child(3),.entry-decor i:nth-child(4){width:35px;height:35px;border:4px solid #8EAA7E;border-radius:50%;left:5.1%;top:62%;opacity:.70}
.entry-decor i:nth-child(4){left:auto;right:5.6%;top:59%;border-color:#9C68A7;opacity:.36}
@media(min-width:1000px){html.platform-skin:not(.platform-admin) body.entry-page:not(.customer-directory)>main.platform-entry{width:min(72%,86.5rem)}
  .entry-header,.entry-footer{width:min(85%,100rem)}}
/* Leave room for the browser chrome: use the space alongside the subtitle first. */
@media(min-width:950px){
  html.platform-skin:not(.platform-admin) body.entry-page:not(.customer-directory)>main.platform-entry{padding-top:clamp(10px,1vw,20px)}
  .entry-intro h1{font-size:clamp(2.5rem,3.8vw,4.35rem);margin:.04em 0 .11em}
  .entry-intro em{display:inline-block;margin:0}
  .entry-eyebrow{position:absolute;inset-inline-start:0;bottom:.12em;font-size:clamp(.65rem,.79vw,.9rem)}
  .entry-intro p{font-size:clamp(1.05rem,1.52vw,1.8rem);margin:.45em 0 0}
}
.entry-page .platform-entry>p[role=status]{align-self:center;margin:0;text-align:center;font-size:.875rem}
@media(min-width:950px) and (max-height:900px){
  html.platform-skin:not(.platform-admin) body.entry-page:not(.customer-directory)>main.platform-entry{gap:clamp(10px,1.5dvh,15px)}
  .entry-onboarding{font-size:clamp(.87rem,2.4dvh,1.3rem);padding-block:.43em}
}
@media(min-width:950px) and (max-height:720px){
  .entry-header{min-height:64px}
  .entry-page .entry-card{padding-block:clamp(12px,2dvh,17px)}
  .entry-title{padding-top:22px}
  .entry-page .entry-icon{width:clamp(60px,12dvh,90px)}
  .entry-art{max-height:clamp(96px,19dvh,136px)}
}
@media(max-width:680px){
  .entry-header nav>a{display:none}
  .entry-choices{grid-template-columns:1fr}
  .entry-page .entry-title h2{font-size:clamp(1.48rem,5.7vw,2.55rem)}
  .entry-page .entry-card .google-link{min-height:48px}
  .entry-page .entry-card-body p{font-size:.875rem}
  .entry-onboarding small{display:none}
  .entry-decor i,.entry-decor::after{display:none}
  .entry-decor::before{width:55vw;right:-22%}
}
@media(max-width:400px){.entry-page .entry-logo .platform-wordmark{font-size:1.1rem}.entry-page .entry-logo small{font-size:.52rem}}
`;
