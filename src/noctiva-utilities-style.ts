export const noctivaUtilitiesCss = `
/* Editorial surfaces shared by delivery, new point, extras and trash. */
.noctiva-ui.merchant-ui{
  --utility-paper:#f4e3cd;
  --utility-field:#fff8ee;--utility-line:var(--n-custom-border,#d8bfa5);
  --utility-ink:var(--merchant-ink);--utility-sage:var(--merchant-sage);
  --utility-action-ink:var(--n-custom-confirm-text,#201629);
  --utility-danger:var(--n-custom-error,#892d3d);--utility-danger-paper:#f6dadb;
  --utility-radius:var(--n-custom-card-radius,18px);
}
.noctiva-ui.merchant-ui.light{--utility-paper:#fffbf5;--utility-field:#fff}
.noctiva-ui.merchant-ui :is(.point-panel,.extras-list-layout,section.inventory.utility-trash){
  --utility-focus:var(--n-custom-focus,var(--utility-sage));
}
.noctiva-ui.merchant-ui :is(.point-list>.point-item,form.point-fields-pickup,.extras-list-layout li,section.inventory.utility-trash){
  color-scheme:only light;
  --ink:var(--utility-ink);--muted:var(--merchant-muted);--surface:var(--utility-paper);
  --line:var(--utility-line);--soft:var(--utility-field);
  background:var(--utility-paper);color:var(--utility-ink);border:1px solid var(--utility-line);
  border-radius:var(--utility-radius);box-shadow:none;
}
/* Do not style the printed poster or modify the QR bitmap. */
.noctiva-ui.merchant-ui .point-list{margin:.5rem 0 0;gap:.6rem}
.noctiva-ui.merchant-ui .point-list .point-thumb{border-color:var(--utility-line);align-self:center}
.noctiva-ui.merchant-ui .point-list .point-info .point-name{font-size:1.04rem;line-height:1.28;margin:0 0 .24rem}
.noctiva-ui.merchant-ui .point-list .point-info p{color:var(--merchant-muted);font-size:.875rem;line-height:1.4;margin:0 0 .2rem}
.noctiva-ui.merchant-ui .point-list .point-info p:last-child{margin-bottom:0}
.noctiva-ui.merchant-ui .point-list .point-item .point-actions :is(a,button){
  background:var(--utility-sage);color:var(--utility-action-ink);border:1px solid transparent;
  min-height:48px;box-shadow:none;text-decoration:none;
}
.noctiva-ui.merchant-ui .point-list .point-actions .point-action-icon{display:block;width:18px;height:18px}
.noctiva-ui.merchant-ui .point-list .point-actions>a{gap:.35rem}
.noctiva-ui.merchant-ui .point-list .point-actions .point-delete{background:var(--utility-danger-paper);color:var(--utility-danger);border:1px solid color-mix(in srgb,var(--utility-danger) 32%,transparent)}
.noctiva-ui.merchant-ui .point-list .point-delete .point-delete-label{display:none}
.noctiva-ui.merchant-ui form.point-fields-pickup{margin-block:.5rem 0;gap:.85rem}
.noctiva-ui.merchant-ui form.point-fields-pickup label{font-size:.94rem;font-weight:650}
.noctiva-ui.merchant-ui form.point-fields-pickup input:not([type=hidden]){
  background:var(--utility-field);color:var(--utility-ink);border-color:var(--utility-line);min-height:48px;font-size:1rem;
}
.noctiva-ui.merchant-ui form.point-fields-pickup small{font-size:.8rem;margin:.13rem 0 0;color:var(--merchant-muted)}
.noctiva-ui.merchant-ui form.point-fields-pickup .point-field-notice{
  margin:.25rem 0 0;padding:.4rem .55rem;border-radius:.5rem;color:var(--utility-danger);background:var(--utility-danger-paper);
}
.noctiva-ui.merchant-ui :is(.point-panel,.extras-list-layout,.utility-trash) :is(a,button,input):focus-visible{
  outline:2px solid var(--utility-focus);outline-offset:2px;
}
.noctiva-ui.merchant-ui :is(.point-pickup-submit button,.extras-list-layout .extras-new,.utility-trash .trash-actions button){
  min-height:48px;border:1px solid transparent;background:var(--utility-sage);color:var(--utility-action-ink);
  text-decoration:none;box-shadow:none;font-weight:650;
}
.noctiva-ui.merchant-ui .extras-list-layout .extra-edit-link{
  display:inline-flex;align-items:center;justify-content:center;gap:.25rem;background:var(--utility-field);
  color:var(--utility-ink);border:1px solid var(--utility-line);border-radius:11px;min-height:48px;
  padding:.25rem .4rem;font-size:.81rem;font-weight:650;white-space:nowrap;text-decoration:none;box-shadow:none;
}
.noctiva-ui.merchant-ui .extras-list-layout .extra-edit-link svg{width:15px;height:15px;flex:none}
.noctiva-ui.merchant-ui :is(.extras-list-layout,.utility-trash) .trash-purge{
  display:inline-grid;place-items:center;box-sizing:border-box;min-width:48px;min-height:48px;padding:0;
  border:1px solid color-mix(in srgb,var(--utility-danger) 28%,transparent);border-radius:10px;
  color:var(--utility-danger);background:var(--utility-danger-paper);text-decoration:none;box-shadow:none;
}
.noctiva-ui.merchant-ui .extras-list-layout .trash-purge{background:transparent;border-color:transparent}
.noctiva-ui.merchant-ui .extras-list-layout .extra-state{
  display:inline-block;padding:.12rem .32rem;border-radius:8px;
  background:var(--utility-field);color:var(--merchant-muted);
  font-size:.75rem;line-height:1.25;white-space:normal;
}
.noctiva-ui.merchant-ui .extras-list-layout .extra-state[data-state=active]{
  background:color-mix(in srgb,var(--utility-paper) 72%,var(--utility-sage));color:#28482c;
}
.noctiva-ui.merchant-ui .extras-list-layout .extra-inline-separator{display:none}
.noctiva-ui.merchant-ui section.inventory.utility-trash{margin:.55rem 0;padding:.75rem}
.noctiva-ui.merchant-ui .utility-trash .trash-heading{display:flex;align-items:baseline;gap:.5rem}
.noctiva-ui.merchant-ui .utility-trash .trash-heading h2{font-size:clamp(1.05rem,3.8vw,1.35rem);margin:.1rem 0 .4rem;letter-spacing:-.02em}
.noctiva-ui.merchant-ui .utility-trash .trash-count{padding:.1rem .42rem;border-radius:1rem;background:var(--utility-field);font-size:.78rem}
.noctiva-ui.merchant-ui .utility-trash>p:not(.notice){margin:.2rem 0 .3rem;color:var(--merchant-muted);font-size:.875rem}
.noctiva-ui.merchant-ui .utility-trash .trash-list>li{padding:.6rem;margin:.25rem 0 .45rem;border:1px solid var(--utility-line);background:var(--utility-field);border-radius:calc(var(--utility-radius) * .75)}
.noctiva-ui.merchant-ui .utility-trash .trash-list>li:last-child{margin-bottom:0}
.noctiva-ui.merchant-ui .utility-trash .trash-actions{gap:.45rem}
.noctiva-ui.merchant-ui .merchant-scroll-hint{display:none}
@media(max-width:739px){
  .noctiva-ui.merchant-ui .point-list .point-item-pickup{
    box-sizing:border-box;inline-size:100%;padding:.65rem;gap:.7rem;
    grid-template-columns:82px minmax(0,1fr);
  }
  .noctiva-ui.merchant-ui .point-list .point-item-pickup .point-info{max-inline-size:none}
  .noctiva-ui.merchant-ui .point-list .point-item .point-actions{gap:4px;grid-template-columns:repeat(4,minmax(0,1fr))}
  .noctiva-ui.merchant-ui .point-list .point-item .point-actions :is(a,button){
    flex-direction:column;gap:2px;box-sizing:border-box;width:100%;min-width:0;padding:.24rem .12rem;
  }
  .noctiva-ui.merchant-ui .point-list .point-actions :is(.point-action-label,.point-delete .point-delete-label){
    display:block;font-size:.68rem;line-height:1.2;
  }
  .noctiva-ui.merchant-ui .point-fields-pickup .point-pickup-submit button{width:100%;margin:0}
  .noctiva-ui.merchant-ui .merchant-nav[data-utility-nav]{margin-bottom:.2rem}
  .noctiva-ui.merchant-ui .merchant-nav[data-utility-nav] .merchant-nav-short{white-space:nowrap}
  .noctiva-ui.merchant-ui .merchant-scroll-hint:not([hidden]){
    display:block;text-align:end;color:var(--muted);font-size:.75rem;margin:.12rem .25rem .45rem;
  }
}
@media(max-width:799px){
  .noctiva-ui.merchant-ui .extras-manager:has(.extras-list-layout){max-width:none}
  .noctiva-ui.merchant-ui .extras-list-layout li{
    display:grid;grid-template-columns:36px minmax(0,1fr) max-content;gap:.35rem;padding:.4rem .42rem;
  }
  .noctiva-ui.merchant-ui .extras-list-layout li>.extra-photo{width:36px;height:36px}
  .noctiva-ui.merchant-ui .extras-list-layout .extra-description strong{
    display:block;font-size:.88rem;line-height:1.25;white-space:normal;text-overflow:clip;overflow-wrap:anywhere;
  }
  .noctiva-ui.merchant-ui .extras-list-layout li .extra-meta{display:flex;flex-wrap:wrap;align-items:center;gap:.22rem}
  .noctiva-ui.merchant-ui .extras-list-layout .extra-row-actions{grid-column:auto;gap:.12rem;margin:0}
}

/* NOCTIVA merchant order list: one warm panel, a shared grid for every row. */
.noctiva-ui.merchant-ui .merchant-nav .merchant-nav-orders[aria-current=page]{
  background:var(--utility-sage);color:var(--utility-action-ink);border-color:transparent;box-shadow:none;
}
.noctiva-ui.merchant-ui .noctiva-orders-heading{
  display:flex;align-items:center;gap:.65rem;flex-wrap:wrap;margin:clamp(.65rem,2.4vw,1.65rem) 0 .65rem;
}
.noctiva-ui.merchant-ui .noctiva-orders-heading h2{margin:0;font-size:clamp(1.35rem,3vw,2rem);line-height:1.15}
.noctiva-ui.merchant-ui .noctiva-orders-heading span{
  display:inline-block;padding:.22rem .58rem;background:#efcf94;color:#332138;border-radius:20px;font-size:.81rem;font-weight:650;
}
.noctiva-ui.merchant-ui section.noctiva-order-list{
  --surface:var(--utility-paper);--ink:var(--utility-ink);--line:var(--utility-line);
  background:var(--utility-paper);color:var(--utility-ink);border:1px solid var(--utility-line);
  border-radius:var(--utility-radius);box-shadow:none;margin:0;padding:clamp(.6rem,2vw,1.2rem);
  color-scheme:only light;
}
.noctiva-ui.merchant-ui .noctiva-order-list .inventory-list>li{
  display:grid;align-items:center;
  grid-template-columns: minmax(0,10.6rem) minmax(0,1fr) 10.25rem 6.85rem 5.15rem 3rem;
  grid-template-areas:"reference fulfilment date detail total trash";
  gap:.25rem clamp(.85rem,1.4vw,1.5rem);padding:.58rem 0;
  border-color:var(--utility-line);min-width:0;
}
.noctiva-ui.merchant-ui .noctiva-order-list .inventory-list li>.order-list-meta,
.noctiva-ui.merchant-ui .noctiva-order-list .order-row-actions{display:contents}
.noctiva-ui.merchant-ui .noctiva-order-list .order-list-reference{grid-area:reference;line-height:1.25}
.noctiva-ui.merchant-ui .noctiva-order-list .order-list-meta>time{
  grid-area:date;color:var(--utility-ink);opacity:1;font-size:.85rem;white-space:nowrap;font-variant-numeric:tabular-nums;
}
.noctiva-ui.merchant-ui .noctiva-order-list .order-fulfilment{
  grid-area:fulfilment;justify-self:start;max-width:100%;min-width:0;box-sizing:border-box;
  background:#efd298;color:#34213b;border-radius:8px;
  opacity:1;padding:.28rem .4rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:.8rem;font-weight:600;line-height:1.24;
}
.noctiva-ui.merchant-ui .noctiva-order-list .order-fulfilment-home{background:#a9c49e;color:#261c2d}
.noctiva-ui.merchant-ui .noctiva-order-list .order-detail-link{
  grid-area:detail;display:inline-flex;align-items:center;justify-content:center;min-height:48px;
  background:var(--utility-field);color:var(--utility-ink);border:1px solid var(--utility-line);
  border-radius:11px;padding:.26rem .55rem;font-size:.85rem;font-weight:650;text-decoration:none;white-space:nowrap;
}
.noctiva-ui.merchant-ui .noctiva-order-list .order-list-total{
  grid-area:total;justify-self:end;text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums;
}
.noctiva-ui.merchant-ui .noctiva-order-list .order-trash-form{grid-area:trash;justify-self:end}
.noctiva-ui.merchant-ui .noctiva-order-list .order-trash-form .point-delete{
  min-width:48px;min-height:48px;background:var(--utility-danger-paper);color:var(--utility-danger);
  border:1px solid color-mix(in srgb,var(--utility-danger) 32%,transparent);box-shadow:none;
}
.noctiva-ui.merchant-ui .noctiva-order-list :is(a,button):focus-visible{
  outline:2px solid var(--n-custom-focus,var(--utility-sage));outline-offset:2px;
}
.noctiva-ui.merchant-ui .noctiva-order-list [data-live-empty]{margin:.15rem 0;font-size:.9rem;color:var(--merchant-muted)}
.noctiva-ui.merchant-ui .noctiva-order-list .catalog-pages:not([hidden]){margin-top:.65rem}
@media(min-width:850px){
  .noctiva-ui.merchant-ui .noctiva-order-list .inventory-list>li{column-gap:clamp(16px,1.4vw,24px)}
}
@media(max-width:849px){
  .noctiva-ui.merchant-ui .noctiva-order-list .inventory-list>li{
    grid-template-columns:minmax(0,1fr) minmax(0,auto) 3rem;
    grid-template-areas:"reference reference total" "fulfilment date date" ". detail trash";
    gap:.32rem .5rem;
  }
  .noctiva-ui.merchant-ui .noctiva-order-list .order-list-meta>time{justify-self:end;font-size:.76rem}
  .noctiva-ui.merchant-ui .noctiva-order-list .order-detail-link{justify-self:end}
}

/* Keep the compact file picker native outside the desktop edit screen. */
.noctiva-extra-edit .extra-file-control{position:relative;display:flex;align-items:center;gap:6px;min-width:0;min-height:44px;padding:6px;border:1px solid var(--n-custom-border);border-radius:8px}
.noctiva-extra-edit .extra-file-control input[type=file]{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.noctiva-extra-edit .extra-file-button{flex:none;font-weight:650}
.noctiva-extra-edit .extra-file-name{overflow-wrap:anywhere;min-width:0}
.noctiva-extra-edit .extra-file-control:focus-within{outline:2px solid var(--n-custom-focus)}

@media(min-width:800px){
  .noctiva-ui.merchant-ui .client-shell:has(> .noctiva-extra-edit) .merchant-nav a[href$="/extras"][aria-current=page]{
    background:var(--utility-sage);color:var(--utility-action-ink);border-color:transparent;box-shadow:none;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor{
    grid-template-columns:minmax(0,1.55fr) minmax(0,.95fr) minmax(8.5rem,.75fr);
    gap:1rem clamp(.8rem,2vw,1.5rem);padding:clamp(1rem,2vw,1.45rem);
    color-scheme:only light;
    --ink:var(--utility-ink);--surface:#fffaf0;--line:var(--utility-line);
    background:#fff6e9;color:var(--utility-ink);border:1px solid var(--utility-line);
    border-radius:var(--utility-radius);box-shadow:none;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor label{color:inherit;font-weight:650}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor>label{justify-content:start}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor input:not([type=checkbox],[type=file]){
    box-sizing:border-box;align-self:start;margin:0;
    background:var(--surface);color:var(--utility-ink);border:1px solid var(--utility-line);
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit input[name=name]{width:min(100%,16rem)}
  .noctiva-ui.merchant-ui .noctiva-extra-edit input[name=label]{width:min(100%,9rem)}
  .noctiva-ui.merchant-ui .noctiva-extra-edit input[name=price]{width:5.5rem;text-align:start}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-detail-row{
    display:grid;grid-column:1/-1;grid-template-columns:minmax(0,20rem) max-content;align-items:start;gap:clamp(.65rem,2vw,1.3rem);
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor .extras-photo-field{
    grid-column:1;width:100%;padding:0;gap:.22rem .6rem;grid-template-areas:'photo preview' 'status status';
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor .extras-toggles{
    grid-column:2;align-content:center;align-self:start;border:0;padding:0;min-width:0;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-switch{white-space:nowrap}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extra-desktop-file-label{display:grid;gap:.35rem}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extra-file-control{
    position:relative;display:flex;align-items:center;min-height:44px;width:min(100%,17rem);min-width:0;gap:.45rem;
    box-sizing:border-box;padding:.2rem .38rem;background:var(--surface);border:1px solid var(--utility-line);border-radius:11px;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extra-file-control input[type=file]{
    position:absolute;inset:0;box-sizing:border-box;width:100%;height:100%;padding:0;margin:0;opacity:0;cursor:pointer;z-index:1;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extra-file-control:focus-within{
    outline:2px solid var(--n-custom-focus,#694682);outline-offset:2px;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit :is(.extra-file-button,.extra-file-name){display:inline-block;font-size:.81rem;line-height:1.2}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extra-file-button{
    flex:none;padding:.35rem .45rem;border:1px solid var(--utility-line);border-radius:8px;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extra-file-name{
    color:var(--merchant-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;font-weight:500;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-editor .extras-actions{
    justify-content:center;gap:clamp(1.4rem,3vw,2.4rem);padding:.1rem 0 0;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-actions :is(button,a){
    box-sizing:border-box;text-decoration:none;padding:.45rem .85rem;font-weight:650;
    border:1px solid var(--utility-line);border-radius:11px;box-shadow:none;
  }
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-actions button{background:#52734a;color:#fff;border-color:transparent}
  .noctiva-ui.merchant-ui .noctiva-extra-edit .extras-actions a{background:var(--surface);color:var(--utility-ink)}
}
`;
