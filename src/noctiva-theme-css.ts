const confirmControls=`:is(.client-quick button:not(.client-sold-out),.client-detail .client-add-item,.client-order-actions button[type=submit],
  .store-settings-save,#product-form button[type=submit],button[type=submit][form=product-form],.merchant-detail a.action-link,.card-stock button[type=submit],.point-fields button[type=submit],
  .point-actions a,.extras-list-layout :is(.extras-new,.extra-edit-link),.extras-editor .extras-actions button[type=submit],.trash-actions button[type=submit],
  .catalog .new-product,.client-order-link,.client-view,.order-detail-link,.client-categories a[aria-current],
  .team-invite button,.team-stock button,[data-noctiva-editor] .product-preview-card button)`;
const trashControls=':is(.danger-button,.trash-purge,.remove-line,.point-delete)';
export const noctivaThemeCss=`

body.commerce-ui.noctiva-ui{background:var(--n-custom-bg)!important;color:var(--n-custom-bg-text)!important}
body.commerce-ui.noctiva-ui .noctiva-settings{background:var(--n-custom-bg)!important;color:var(--n-custom-bg-text)!important}
body.commerce-ui.noctiva-ui :is(.commerce-masthead .client-hero,.commerce-masthead){background:var(--n-custom-bg)!important;color:var(--n-custom-bg-text)!important;border-color:transparent}
body.commerce-ui.noctiva-ui .commerce-masthead .client-hero-art::after{
  /* A single flat scrim only over the photograph; never tint page surfaces. */
  background:color-mix(in srgb,var(--n-custom-bg) 32%,transparent)!important
}
body.commerce-ui.noctiva-ui .commerce-masthead .client-hero-art{inset:0!important;width:100%!important}
body.commerce-ui.noctiva-ui .commerce-masthead .client-hero-art img{object-fit:cover!important;object-position:var(--n-custom-picture-x) var(--n-custom-picture-y)!important;filter:none}
body.commerce-ui.noctiva-ui .commerce-masthead :is(.client-shop-name,.store-subtitle){color:var(--n-custom-bg-text)!important;text-shadow:0 1px 5px var(--n-custom-bg),0 0 8px var(--n-custom-bg)}
body.commerce-ui.noctiva-ui .commerce-masthead .client-eyebrow{color:var(--n-custom-accent-on-bg)!important;text-shadow:0 1px 5px var(--n-custom-bg),0 0 8px var(--n-custom-bg)}
body.commerce-ui.noctiva-ui .commerce-masthead :is(.client-brand,.client-tag,#theme){
  background:var(--n-custom-shell)!important;color:var(--n-custom-bg-text)!important;border-color:var(--n-custom-shell-line)!important
}
body.commerce-ui.noctiva-ui .commerce-masthead .brand-accent{color:var(--n-custom-accent-on-bg)}
body.commerce-ui.noctiva-ui :is(.shop-actions,.client-dock){
  background:var(--n-custom-shell)!important;color:var(--n-custom-bg-text)!important;border-color:var(--n-custom-shell-line)!important
}
body.commerce-ui.noctiva-ui .merchant-nav{
  background:var(--n-custom-navBg)!important;color:var(--n-custom-navBg-text)!important;
  border-color:color-mix(in srgb,var(--n-custom-navBg) 76%,var(--n-custom-navBg-text))!important
}
body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-link:not([aria-current],:hover,:focus-visible){color:var(--n-custom-navBg-text)!important}
body.commerce-ui.noctiva-ui :is(.shop-actions,.client-dock) :is(.shop-return,button,.back-link){color:var(--n-custom-bg-text)!important}
body.commerce-ui.noctiva-ui :is(.shop-actions,.client-dock) :is(.shop-return,button,.back-link){background:var(--n-custom-shell)!important;border-color:var(--n-custom-shell-line)!important;box-shadow:none;text-decoration:none}
body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-link[aria-current=page]{
  background:var(--n-custom-tab)!important;color:var(--n-custom-tab-text)!important;border-color:transparent!important;box-shadow:none!important
}
@media(any-hover:hover){
  body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-link:not([aria-current]):is(:hover,:focus-visible){
    background:var(--n-custom-tabHover)!important;color:var(--n-custom-tabHover-text)!important
  }
  body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-link[aria-current=page]:hover{
    background:var(--n-custom-tabSelectedHover)!important;color:var(--n-custom-tabSelectedHover-text)!important
  }
}
body.commerce-ui.noctiva-ui :is(.merchant-nav [data-live-count],[data-order-title-count],.noctiva-low-stock,.noctiva-product[data-live-units]:not([data-live-units="0"],[data-live-units="retirado"]) .noctiva-product-stock,.order-fulfilment:not(.order-fulfilment-home),.settings-preview-badge,.settings-number){
  background:var(--n-custom-accent)!important;color:var(--n-custom-accent-text)!important
}
body.commerce-ui.noctiva-ui .merchant-scroll-hint{color:var(--n-custom-bg-text)}
body.commerce-ui.noctiva-ui :is(.catalog-grid>li,.noctiva-product-main,.noctiva-product-fact,.noctiva-product .client-detail-info,
      .inventory,.client-empty,.client-trust,.noctiva-trust,.merchant-detail-data,.product-editor,.stock-panel,.orders-live:not(.orders-live-passive),
      .point-list>.point-item,.point-fields-pickup,.extras-list-layout li,.extras-editor,.trash-list>li,
      .settings-fold,.settings-alerts,.store-settings-form,dialog,
      #product-form,.merchant-ui :is(.product-form-preview,.product-editor-preview),.client-delivery,.client-receipt,.client-customer-card,
      .catalog-with-stock>li>.card-stock):not(.card-stock){
  background:var(--n-custom-card)!important;color:var(--n-custom-text)!important;
  border-color:var(--n-custom-border)!important;border-radius:var(--n-custom-card-radius)!important;
  --surface:var(--n-custom-card);--ink:var(--n-custom-text);--muted:var(--n-custom-muted);--line:var(--n-custom-border);
  color-scheme:only light;
}
body.commerce-ui.noctiva-ui :is(.catalog-grid,.client-detail.noctiva-product,.noctiva-settings,.noctiva-order-list,.noctiva-cart){
  --card-bg:var(--n-custom-card);--card-unavailable:var(--n-custom-field);--card-ink:var(--n-custom-text);
  --card-description:var(--n-custom-muted);--card-weight:var(--n-custom-muted);--card-price:var(--n-custom-price);
  --detail-cream:var(--n-custom-card);--detail-ink:var(--n-custom-text);--detail-muted:var(--n-custom-muted);
  --detail-line:var(--n-custom-border);--detail-price:var(--n-custom-price);
  --cart-panel:var(--n-custom-card);--cart-line:var(--n-custom-border);--cart-surface:var(--n-custom-field);
  --cart-ink:var(--n-custom-text);--cart-muted:var(--n-custom-muted);--cart-honey:var(--n-custom-price);
  --cart-extra:var(--n-custom-positive-soft);--cart-extra-ink:var(--n-custom-text);--cart-delete:var(--n-custom-error);
  --settings-paper:var(--n-custom-card);--settings-ink:var(--n-custom-text);--settings-line:var(--n-custom-border)
}
body.commerce-ui.noctiva-ui .noctiva-cart-grid{background:var(--n-custom-card)!important;border-radius:var(--n-custom-card-radius)}
body.commerce-ui.noctiva-ui :is(.settings-location,.settings-method:not(.payment-method),.settings-payment-fields,.settings-exceptions,.settings-exception,
       .appearance-color,.appearance-identity,.client-extra-tile-content,.noctiva-product-pills li,.client-qty,.noctiva-delivery-card,
       .noctiva-product-media,.catalog-no-photo,.product-photo-drop,.noctiva-cart-photo.no-photo){
  background:var(--n-custom-field)!important;color:var(--n-custom-text)!important;border-color:var(--n-custom-border);
  border-radius:var(--n-custom-card-radius)
}
body.commerce-ui.noctiva-ui :is(.catalog-grid>li.noctiva-unavailable,.client-sold-out){
  background:var(--n-custom-field)!important;color:var(--n-custom-muted)!important
}
body.commerce-ui.noctiva-ui :is(.settings-note,.settings-location small,.settings-method small,.settings-cost small,.settings-fold summary small,
  .noctiva-order-list [data-live-empty],.point-info p,.trash-price,.utility-trash>p:not(.notice),.extra-file-name,.noctiva-cart-test){
  color:var(--n-custom-muted)!important
}
body.commerce-ui.noctiva-ui :is(.catalog-price,.cart-line-price,.cart-total strong,.noctiva-product-pills .noctiva-product-price,.extra-list-price,.order-list-total){
  color:var(--n-custom-price)!important
}
body.commerce-ui.noctiva-ui .noctiva-product-pills .noctiva-product-price{background:var(--n-custom-accent-soft)!important}
body.commerce-ui.noctiva-ui :is(input:not([type=hidden],[type=checkbox],[type=radio],[type=range],[type=file],[type=color]),textarea,select,.extra-file-control,.appearance-file){
  background:var(--n-custom-field)!important;color:var(--n-custom-text-on-field)!important;border-color:var(--n-custom-border)!important;
  border-radius:var(--n-custom-button-radius)
}
body.commerce-ui.noctiva-ui input:is([type=checkbox],[type=radio],[type=range]){accent-color:var(--n-custom-confirm)!important}
body.commerce-ui.noctiva-ui :is(a,button,select,input,textarea,summary):focus-visible{
  outline:2px solid var(--n-custom-focus)!important;outline-offset:2px
}
body.commerce-ui.noctiva-ui :is(.appearance-file,.extra-file-control):focus-within{outline:2px solid var(--n-custom-focus)!important}
body.commerce-ui.noctiva-ui :is(.client-extra-tile input:checked+span,.noctiva-delivery-card:has(input:checked),.order-fulfilment-home,
       .extra-state[data-state=active],.noctiva-quick-feedback,.catalog-notice,.settings-state,.settings-payment-preview){
  background:var(--n-custom-positive-soft)!important;color:var(--n-custom-text)!important;border-color:var(--n-custom-confirm)!important;box-shadow:none
}
body.commerce-ui.noctiva-ui :is(button,.action-link,.client-order-link,.trash-purge,.point-actions a,.order-detail-link,.extras-actions a,.shop-return,.back-link,.merchant-nav-link,.extra-edit-link,.client-close){
  border-radius:var(--n-custom-button-radius)!important
}
body.commerce-ui.noctiva-ui :is(button,.action-link,.client-close,.order-detail-link,.extras-actions a,.extra-edit-link,.extra-file-button):not(.appearance-mode-controls button,[data-open-store-info]){
  background:var(--n-custom-field);color:var(--n-custom-text);border-color:var(--n-custom-border);
}
/* The detail stepper and selection mark are circular controls, not themed action buttons. */
body.commerce-ui.noctiva-ui .noctiva-product .client-qty button[data-quantity]{
  inline-size:44px;block-size:44px;border-radius:50%!important;
  background:var(--n-custom-tabHover);color:var(--n-custom-tabHover-text);border:1px solid var(--n-custom-border);
}
body.commerce-ui.noctiva-ui .noctiva-product .client-qty input[readonly]{background:transparent!important}
body.commerce-ui.noctiva-ui .noctiva-product .client-extra-tile input:checked + .client-extra-tile-content{
  box-shadow:inset 0 0 0 2px var(--n-custom-confirm);
}
body.commerce-ui.noctiva-ui .noctiva-product .noctiva-extra-check{
  background:var(--n-custom-success);color:var(--n-custom-success-text)
}
body.commerce-ui.noctiva-ui :is(.client-close,.extras-actions a,.extra-edit-link,.client-delivery-close,.trash-purge-buttons form[method=dialog] button,
       .point-dialog form[method=dialog] button,.appearance-tools button,.appearance-file,.appearance-editor [data-appearance-discard]){
  background:var(--n-custom-field)!important;color:var(--n-custom-text)!important;border-color:var(--n-custom-border)!important;text-decoration:none
}
body.commerce-ui.noctiva-ui ${confirmControls}:not(${trashControls}){
  background:var(--n-custom-confirm)!important;color:var(--n-custom-confirm-text)!important;border-color:transparent!important;text-decoration:none
}
@media(any-hover:hover){
  body.commerce-ui.noctiva-ui ${confirmControls}:not(:disabled,[aria-disabled=true],${trashControls}):hover{
    background:var(--n-custom-confirmHover)!important;color:var(--n-custom-confirmHover-text)!important
  }
}
body.commerce-ui.noctiva-ui ${confirmControls}:not(:disabled,[aria-disabled=true],${trashControls}):active{
  background:var(--n-custom-confirmPressed)!important;color:var(--n-custom-confirmPressed-text)!important
}
body.commerce-ui.noctiva-ui ${trashControls}{
  background:var(--n-custom-trash)!important;color:var(--n-custom-trash-text)!important;
  border-color:color-mix(in srgb,var(--n-custom-trash-text) 24%,var(--n-custom-trash))!important;text-decoration:none;box-shadow:none;
}
@media(any-hover:hover){
  body.commerce-ui.noctiva-ui ${trashControls}:not(:disabled,[aria-disabled=true]):hover{
    background:var(--n-custom-trashHover)!important;color:var(--n-custom-trashHover-text)!important
  }
}
body.commerce-ui.noctiva-ui ${trashControls}:not(:disabled,[aria-disabled=true]):active{
  background:var(--n-custom-trashPressed)!important;color:var(--n-custom-trashPressed-text)!important
}
body.commerce-ui.noctiva-ui :is(.settings-error,.notice.error,.client-cart .cart-point-error,.point-field-notice,[data-level-error],.stock-error,[data-delivery-error]){
  color:var(--n-custom-error-ink)!important;border-color:var(--n-custom-error)!important
}
body.commerce-ui.noctiva-ui :is(.cart-point-error,.point-field-notice,.notice.error){background:var(--n-custom-negative-soft)!important}
body.commerce-ui.noctiva-ui :is(input,textarea,select)[aria-invalid=true]{border-color:var(--n-custom-error)!important}
body.commerce-ui.noctiva-ui .platform-toast[data-platform-toast-tone]{
  background:var(--n-custom-positive-soft)!important;color:var(--n-custom-success-ink)!important;
  border-color:var(--n-custom-success)!important;border-radius:var(--n-custom-card-radius)!important
}
body.commerce-ui.noctiva-ui .platform-toast[data-platform-toast-tone=error]{
  background:var(--n-custom-negative-soft)!important;color:var(--n-custom-error-ink)!important;border-color:var(--n-custom-error)!important
}
body.commerce-ui.noctiva-ui .appearance-mode-controls button:not([aria-pressed=true]){
  background:var(--n-custom-field);color:var(--n-custom-text)
}

body.commerce-ui.noctiva-ui :is(.settings-payment-preview,.settings-preview-badge){
  background:var(--n-custom-confirm)!important;color:var(--n-custom-confirm-text)!important
}
body.commerce-ui.noctiva-ui .client-hero .store-subtitle{font-weight:750}
body.commerce-ui.noctiva-ui .client-shop-hours{
  display:flex;flex-wrap:wrap;column-gap:.6rem;row-gap:.2rem;margin:.5rem 0 1rem;font-size:.875rem;
  color:var(--n-custom-bg-text);overflow-wrap:anywhere;
}
body.commerce-ui.noctiva-ui .client-shop-hours small{margin:0;color:inherit;font-size:inherit}
body.commerce-ui.noctiva-ui .client-shop-hours br{display:none}

body.commerce-ui.noctiva-ui .noctiva-settings .settings-fold .settings-chevron{
  background:var(--n-custom-accent-soft);color:var(--n-custom-text)
}
body.commerce-ui.noctiva-ui .settings-preview{
  /* Keep the chosen palette intact in browsers with forced darkening. */
  color-scheme:only light;
  background:var(--n-custom-summaryBg)!important;color:var(--n-custom-summary-text)!important;
  border-color:var(--n-custom-border);border-radius:var(--n-custom-card-radius)
}
/* Native dark controls for the bank of settings in the authored night theme. */
body.commerce-ui.noctiva-ui.merchant-ui:not(.light) .settings-preview{color-scheme:dark}
body.commerce-ui.noctiva-ui .settings-preview small{color:var(--n-custom-summary-muted)}
body.commerce-ui.noctiva-ui .settings-preview-cover[data-appearance-cover]{border-radius:var(--n-custom-card-radius)}
body.commerce-ui.noctiva-ui .settings-preview-cover[data-appearance-cover]:has(:is(img,canvas):not([hidden])){
  color:var(--n-custom-bg-text);text-shadow:0 1px 5px var(--n-custom-bg),0 0 8px var(--n-custom-bg)
}
body.commerce-ui.noctiva-ui .appearance-header-sample{border-radius:var(--n-custom-card-radius)}
body.commerce-ui.noctiva-ui ${confirmControls}:is(:disabled,[aria-disabled=true]){
  background:var(--n-custom-field)!important;color:var(--n-custom-muted)!important;border:1px dashed var(--n-custom-border)!important;box-shadow:none!important;opacity:.65;cursor:not-allowed
}
body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-link:not([aria-current]):focus-visible{
  background:var(--n-custom-tabHover)!important;color:var(--n-custom-tabHover-text)!important
}
body.commerce-ui.noctiva-ui .noctiva-settings .settings-fold[open] summary .settings-number{background:var(--n-custom-confirm)!important;color:var(--n-custom-confirm-text)!important}
body.commerce-ui.noctiva-ui .noctiva-settings .appearance-mode-controls button[aria-pressed=true]{background:var(--n-custom-confirm)!important;color:var(--n-custom-confirm-text)!important;border-color:var(--n-custom-confirm)!important;box-shadow:none}
body.commerce-ui.noctiva-ui :is(.settings-fold,.appearance-editor) summary{overflow-wrap:anywhere}
body.commerce-ui.noctiva-ui .merchant-nav{display:grid!important;grid-template-columns:repeat(8,minmax(0,1fr));overflow:visible!important}
body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-link{min-width:0!important;white-space:normal!important;margin:0!important;text-align:center;flex-direction:column;padding:5px 2px!important}
body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-label{display:block!important;line-height:1.15;font-size:.75rem;overflow-wrap:anywhere}
body.commerce-ui.noctiva-ui .merchant-nav .merchant-nav-short,.merchant-scroll-hint{display:none!important}
@media(max-width:760px){body.commerce-ui.noctiva-ui .merchant-nav{grid-template-columns:repeat(4,minmax(0,1fr))}}
body.commerce-ui.noctiva-ui main.has-shop-actions,body.commerce-ui.noctiva-ui .client-shell:has(~.client-dock){padding-bottom:calc(112px + env(safe-area-inset-bottom))!important}
body.commerce-ui.noctiva-ui .platform-toast{inset:auto max(12px,env(safe-area-inset-right)) calc(100px + env(safe-area-inset-bottom) + var(--platform-toast-offset,0px)) auto}
body.commerce-ui.noctiva-ui .noctiva-settings .settings-aside{position:static}
body.commerce-ui.noctiva-ui .point-delete-label{display:inline!important}
body.commerce-ui.noctiva-ui .trash-purge{width:auto!important;min-width:44px;min-height:44px;gap:4px;padding-inline:8px!important;display:inline-flex!important;align-items:center;justify-content:center;white-space:nowrap}
body.commerce-ui.noctiva-ui .extra-row-actions{display:flex;align-items:stretch;flex-wrap:wrap;justify-content:flex-end}
body.commerce-ui.noctiva-ui .extra-row-actions :is(.extra-edit-link,.trash-purge){min-height:44px;align-self:stretch}
body.commerce-ui.noctiva-ui .product-edit-trash{width:auto!important;height:auto!important;min-height:48px;min-width:44px;display:inline-flex!important;gap:4px;padding:5px!important;flex-basis:auto!important}
body.commerce-ui.noctiva-ui .product-edit-trash span{display:inline}
body.commerce-ui.noctiva-ui .product-edit-actions:has(.product-edit-trash){grid-template-columns:minmax(0,1fr) max-content max-content;flex-wrap:wrap;min-width:0}
body.commerce-ui.noctiva-ui .product-edit-actions>button[type=submit]{max-width:100%;white-space:normal!important}
body.commerce-ui.noctiva-ui .order-fulfilment{white-space:normal!important;overflow-wrap:anywhere}
body.commerce-ui.noctiva-ui .appearance-editor .appearance-color-group{margin-block:5px}

body.commerce-ui.noctiva-ui :is(.back-link,.extras-actions a,.catalog-grid a,.appearance-examples-heading h4){text-decoration:none!important}
body.commerce-ui.noctiva-ui input[type=file]{min-width:0;max-width:100%;overflow:hidden}
body.commerce-ui.noctiva-ui .settings-method[data-method-disabled]{opacity:.66;cursor:not-allowed!important;border-style:dashed!important}
body.commerce-ui.noctiva-ui .settings-fold summary{display:grid;grid-template-columns:29px minmax(0,1fr) 29px;align-items:start}
body.commerce-ui.noctiva-ui .settings-fold summary .settings-method-count{grid-column:2;grid-row:2;margin:0;text-align:left;max-width:none!important;white-space:normal;overflow:visible;text-overflow:clip}
body.commerce-ui.noctiva-ui .settings-fold summary .settings-chevron{grid-column:3;grid-row:1}
body.commerce-ui.noctiva-ui .appearance-editor .appearance-advanced summary{display:block;padding:10px 0;font-weight:700;color:var(--n-custom-text)}
body.commerce-ui.noctiva-ui .appearance-editor .appearance-advanced{border-top:1px solid var(--n-custom-border)}
body.commerce-ui.noctiva-ui .settings-preview small{overflow-wrap:anywhere;white-space:normal}
`;
