import type { SettingsErrorField } from './settings-focus.js';
import {
  paymentVariantAttr,
  paymentCopy,
  paymentText,
  paymentCount,
  paymentPreviewOrder,
  paymentPreviewNames,
  type PaymentCopy,
} from './settings-payment-copy.ts';
import type { Database } from './d1.ts';
import {
  ManualPaymentPolicy,
  type PaymentConfigurationError,
  type PaymentDraft,
} from './domain/manual-payment-policy.ts';
import { D1PaymentConfigRepository } from './adapters/d1-payment-config.ts';
import {
  ReadStorePayments,
  readPayments,
  type PaymentState,
} from './application/store-payment-state.ts';

export {
  validIban,
  type PaymentId,
  type PaymentOption,
  type PaymentDraft,
} from './domain/manual-payment-policy.ts';
export {
  readPayments,
  eligiblePayments,
  selectPayment,
  type PaymentSelection,
  type PaymentState,
} from './application/store-payment-state.ts';
export const paymentMethods = [
  { id: 'bizum', name: 'Bizum', description: 'Pago inmediato por tu cuenta.' },
  { id: 'card', name: 'Tarjeta', description: 'No disponible hasta configurar una pasarela.' },
  {
    id: 'cash',
    name: 'Efectivo al entregar',
    description: 'Solo a domicilio y puntos concertados.',
  },
  { id: 'transfer', name: 'Transferencia', description: 'Con antelación, tras recibir el pedido.' },
] as const;
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
export async function paymentState(db: Database, slug: string): Promise<PaymentState> {
  return new ReadStorePayments(new D1PaymentConfigRepository(db)).execute(slug);
}

export const paymentName = (id: string) => paymentMethods.find((m) => m.id === id)?.name ?? '';

const configurationError: Record<PaymentConfigurationError, string> = {
  'invalid-method': 'Hay un método de pago no válido.',
  'no-method': 'Activa al menos un método de pago.',
  'invalid-phone': 'Introduce un número móvil español válido para Bizum.',
  'invalid-iban': 'Introduce un IBAN válido.',
  'cash-not-confirmed': 'Confirma que aceptas efectivo al entregar.',
  'instructions-too-long': 'Las instrucciones admiten hasta 280 caracteres.',
};

export function parsePayments(form: URLSearchParams): {
  raw: string | null;
  draft?: PaymentDraft;
  error?: string;
  field?: SettingsErrorField;
} {
  const enabled = form.getAll('payment_method');
  if (form.get('payment_present') !== '1' && !enabled.length) return { raw: null };
  const get = (key: string) => form.get(key) ?? '';
  const draft: PaymentDraft = {
    enabled,
    cash: get('payment_cash') === '1',
    phone: get('payment_phone'),
    iban: get('payment_iban'),
    bizumNote: get('payment_bizum_note'),
    transferNote: get('payment_transfer_note'),
  };
  const invalid = (error: PaymentConfigurationError) => ({
    raw: null,
    draft,
    error: configurationError[error],
    field: {
      name: {
        'invalid-method': 'payment_method',
        'no-method': 'payment_method',
        'invalid-phone': 'payment_phone',
        'invalid-iban': 'payment_iban',
        'cash-not-confirmed': 'payment_cash',
        'instructions-too-long':
          draft.bizumNote.length > 280 ? 'payment_bizum_note' : 'payment_transfer_note',
      }[error],
    },
  });
  if (
    [
      'payment_present',
      'payment_cash',
      'payment_phone',
      'payment_iban',
      'payment_bizum_note',
      'payment_transfer_note',
    ].some((key) => form.getAll(key).length > 1)
  )
    return invalid('invalid-method');
  const result = ManualPaymentPolicy.configure(draft);
  return 'error' in result
    ? invalid(result.error)
    : { raw: JSON.stringify(result.policy.toSnapshot()), draft };
}
const paymentIcons = {
  bizum:
    '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M10 7h3a2.5 2.5 0 0 1 0 5h-3m0-5-2 10h4a2.5 2.5 0 0 0 0-5"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 9h18M6 15h4m5 0h3"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="1"/><circle cx="12" cy="12" r="2.5"/><path d="M3 10a4 4 0 0 0 4-4m-4 8a4 4 0 0 1 4 4m14-8a4 4 0 0 1-4-4m4 8a4 4 0 0 0-4 4"/>',
  transfer: '<path d="M3 9h18L12 3 3 9Zm1 12h16M6 18v-6m4 6v-6m4 6v-6m4 6v-6"/>',
} as const;
const paymentIcon = (id: keyof typeof paymentIcons) =>
  `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paymentIcons[id]}</svg>`;
export function renderPayments(raw: string | null, draft?: PaymentDraft) {
  const options = readPayments(raw),
    enabled = draft?.enabled ?? options.map((m) => m.id);
  const bizum = options.find((m) => m.id === 'bizum'),
    transfer = options.find((m) => m.id === 'transfer');
  const textarea = (key: string, value: string) =>
    `<label class="payment-setting-field">${paymentText('Instrucciones para el cliente (opcional)')}<small>${paymentText('El cliente verá este texto si elige este método.')}</small><textarea name="${key}" maxlength="280" rows="2">${esc(value.slice(0, 280))}</textarea></label>`;
  const group = (id: string, fields: string) =>
    `<div class="settings-payment-fields payment-fields" data-payment-fields="${id}"${enabled.includes(id) ? '' : ' hidden'}>${fields}</div>`;
  const bizumFields = group(
    'bizum',
    `<label class="payment-setting-field">${paymentText('Número de Bizum')}<small>${paymentText('Número de móvil al que pueden enviar el pago.')}</small><input type="tel" name="payment_phone" maxlength="24" value="${esc(draft?.phone ?? bizum?.recipient ?? '')}" placeholder="+34 612 345 678" aria-describedby="payment-phone-error"><small>${paymentText('Formato español: +34 opcional, móvil de 9 cifras.')}</small><small id="payment-phone-error" class="settings-error" hidden>${paymentText('Indica un móvil español válido.')}</small></label>
        ${textarea('payment_bizum_note', draft?.bizumNote ?? bizum?.instructions ?? '')}`,
  );
  const cashFields = group(
    'cash',
    `<label class="settings-check payment-switch"><input type="checkbox" name="payment_cash" value="1"${(draft?.cash ?? enabled.includes('cash')) ? ' checked' : ''}><span class="payment-switch-track" aria-hidden="true"></span><span>${paymentText('Permitir pago contra reembolso / al entregar')}<small>${paymentText('Solo en entregas a domicilio y puntos concertados.')}</small></span></label>`,
  );
  const transferFields = group(
    'transfer',
    `<label class="payment-setting-field">${paymentText('IBAN')}<small>${paymentText('Solo en el justificante privado de los pedidos por transferencia.')}</small><input name="payment_iban" maxlength="42" value="${esc(draft?.iban ?? transfer?.recipient ?? '')}" aria-describedby="payment-iban-error"><small id="payment-iban-error" class="settings-error" hidden>${paymentText('Indica un IBAN válido.')}</small></label>
        ${textarea('payment_transfer_note', draft?.transferNote ?? transfer?.instructions ?? '')}`,
  );
  const configured = new Set(draft ? [] : options.map((option) => option.id));
  const method = (id: (typeof paymentMethods)[number]['id'], fields = '') => {
    const m = paymentMethods.find((entry) => entry.id === id)!;
    const disabled = id === 'card',
      checked = !disabled && enabled.includes(id);
    const active = !disabled && configured.has(id) && checked;
    const state = disabled
      ? 'Sin pasarela'
      : active
        ? 'Activo'
        : checked
          ? 'Falta configurar'
          : 'No activo';
    return `<article class="payment-option"><label class="settings-method payment-method"${disabled ? ' data-method-disabled' : active ? ' data-active' : ''}>
        <input type="checkbox" name="payment_method" value="${id}" aria-label="${m.name}"${disabled ? ' disabled' : checked ? ' checked' : ''} data-i18n-aria-label="${m.name}">
        <span class="payment-method-icon">${paymentIcon(id)}</span><span class="payment-method-copy"><strong>${paymentText(m.name)}</strong><small>${paymentText(m.description)}</small></span>
        <span class="payment-state" data-payment-state ${paymentVariantAttr(paymentCopy(state))}>${state}</span>
      </label>${fields}</article>`;
  };
  const methodGroup = (
    title: PaymentCopy,
    description: PaymentCopy,
    ids: string,
    content: string,
  ) => {
    const count = ids
      .split(' ')
      .filter((id) => configured.has(id as 'bizum' | 'cash' | 'transfer')).length;
    const label = paymentCount(count);
    return `<section class="payment-method-group"><header><div><h3>${paymentText(title)}</h3><small>${paymentText(description)}</small></div><span class="payment-group-count" data-payment-group-count="${ids}" ${paymentVariantAttr(label)}>${label.es}</span></header>${content}</section>`;
  };
  const preview = `<section class="payment-checkout-preview" aria-labelledby="payment-preview-title"><h3 id="payment-preview-title">${paymentText('Vista previa del pago')}</h3><p>${paymentText('Así se mostrarán los métodos preparados. El efectivo depende del tipo de entrega. Guarda los ajustes para aplicarlos.')}</p>
      <ul class="payment-preview-list">${paymentPreviewOrder.map((id) => `<li data-payment-preview-method="${id}"${configured.has(id) ? '' : ' hidden'}><span class="payment-preview-radio" aria-hidden="true"></span>${paymentIcon(id)}<strong>${paymentText(paymentPreviewNames[id])}</strong>${id === 'cash' ? `<small>${paymentText('Solo a domicilio y puntos concertados.')}</small>` : ''}</li>`).join('')}</ul><p data-payment-preview-empty${configured.size ? ' hidden' : ''}>${paymentText('Sin métodos configurados')}</p></section>`;
  return `<div data-settings-payments>
      <input type="hidden" name="payment_present" value="${raw !== null || draft ? '1' : '0'}">
      <div class="settings-methods settings-payment-methods">
        ${methodGroup('Pago previo o por cuenta propia', 'El comercio proporciona los datos para pagar manualmente. Pide-Paga no realiza el cobro.', 'bizum transfer', method('bizum', bizumFields) + method('transfer', transferFields))}
        ${methodGroup('Pago online', 'No disponible hasta configurar una pasarela.', 'card', method('card'))}
        ${methodGroup('Pago al entregar', 'Solo a domicilio y puntos concertados.', 'cash', method('cash', cashFields))}
      </div>
      <p data-payment-error class="settings-error" role="alert" hidden></p>
      ${preview}
    </div>`;
}

export const paymentEditorCss = `
.noctiva-settings [data-settings-payments]{--pay-panel:var(--n-custom-field,var(--settings-paper));--pay-ink:var(--n-custom-text,var(--settings-ink));--pay-muted:var(--n-custom-muted,var(--pay-ink));--pay-line:var(--n-custom-border,var(--settings-line));--pay-selected:var(--pay-ink);--pay-sage:var(--n-custom-confirm,var(--settings-active,#5f8f5a));--pay-card-radius:var(--n-custom-card-radius,12px);min-width:0;color:var(--pay-ink)}
.noctiva-settings .settings-payment-methods{grid-template-columns:repeat(4,minmax(0,1fr));align-items:start;gap:clamp(8px,1.3vw,14px)}
.noctiva-settings .payment-method-group{grid-column:span 2;display:grid;align-content:start;gap:0;min-width:0;background:var(--pay-panel);border:1px solid var(--pay-line);border-radius:var(--pay-card-radius);overflow:hidden}
.noctiva-settings .payment-method-group:first-child{grid-row:span 2}
.noctiva-settings .payment-method-group>header{display:flex;align-items:start;justify-content:space-between;gap:8px;min-width:0;padding:12px;background:color-mix(in srgb,var(--pay-panel) 94%,var(--pay-sage))}
.noctiva-settings .payment-method-group h3,.noctiva-settings .payment-checkout-preview h3{margin:0;font:700 1rem/1.3 Georgia,serif;color:var(--pay-ink);overflow-wrap:anywhere}
.noctiva-settings .payment-method-group header small{display:block;color:var(--pay-muted);line-height:1.35;font-size:.78rem;margin-block:4px 0}
.noctiva-settings .payment-group-count{flex:none;padding:3px 7px;border-radius:20px;font-size:.73rem;background:var(--n-custom-positive-soft,color-mix(in srgb,var(--pay-panel) 68%,var(--pay-sage)));color:var(--pay-ink);white-space:nowrap}
.noctiva-settings .payment-option{min-width:0;padding:8px;border-block-start:1px solid var(--pay-line)}
.noctiva-settings .payment-method-copy{display:grid;gap:3px;min-width:0;text-align:start}
.noctiva-settings .settings-payment-methods .payment-method{display:grid;grid-template-columns:30px minmax(0,1fr) 42px;grid-template-rows:auto auto;align-items:center;justify-items:start;column-gap:7px;row-gap:2px;min-height:56px;padding:8px;background:var(--pay-panel);border:1px solid var(--pay-line);border-radius:var(--pay-card-radius);color:var(--pay-ink);cursor:pointer}.noctiva-settings .payment-method .payment-method-icon{grid-column:1;grid-row:1/3}.noctiva-settings .payment-method .payment-method-copy{grid-column:2;grid-row:1}.noctiva-settings .payment-method .payment-state{grid-column:2;grid-row:2;justify-self:start}
.noctiva-settings .settings-payment-methods .payment-method:has(input:checked){border-color:var(--pay-selected);box-shadow:inset 0 0 0 1px var(--pay-selected)}
.noctiva-settings .settings-payment-methods .payment-method:has(input:checked)::after{content:none}
.noctiva-settings .settings-payment-methods .payment-method:focus-within{outline:2px solid var(--n-custom-focus,var(--pay-selected));outline-offset:2px}
.noctiva-settings .settings-payment-methods .payment-method input{grid-column:3;grid-row:1/3;justify-self:end;align-self:start}
.noctiva-settings .settings-payment-methods .payment-method[data-method-disabled]{background:color-mix(in srgb,var(--pay-panel) 92%,var(--pay-muted));border-style:dashed;cursor:not-allowed}
.noctiva-settings .payment-method-icon{display:grid;place-items:center;height:30px;color:var(--pay-selected)}.noctiva-settings .payment-method-icon svg{width:28px;height:28px}
.noctiva-settings .payment-method strong{font-size:.87rem;line-height:1.28;overflow-wrap:anywhere}
.noctiva-settings .payment-method small,.noctiva-settings .payment-setting-field small:not(.settings-error),.noctiva-settings .payment-switch small{color:var(--pay-muted);line-height:1.35;font-weight:400}
.noctiva-settings .payment-state{align-self:end;border-radius:20px;padding:2px 8px;font-size:.73rem;line-height:1.3;background:color-mix(in srgb,var(--pay-panel) 85%,var(--pay-muted));color:var(--pay-ink)}
.noctiva-settings .payment-method[data-active] .payment-state{background:var(--n-custom-positive-soft,color-mix(in srgb,var(--pay-panel) 68%,var(--pay-sage)));color:var(--pay-ink)}
.noctiva-settings .payment-method:has(input:checked):not([data-active]) .payment-state{background:var(--n-custom-accent-soft,var(--pay-panel))}
.noctiva-settings .payment-fields{background:var(--pay-panel);border-color:var(--pay-line);border-radius:var(--pay-card-radius);padding:clamp(10px,1.3vw,16px);gap:10px 16px}
.noctiva-settings .payment-fields[data-payment-fields]:not([data-payment-fields=cash]){grid-template-columns:minmax(0,1fr)}
.noctiva-settings .payment-setting-field{display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;gap:4px;min-width:0;margin:0;font-size:.85rem;font-weight:650}
.noctiva-settings .payment-setting-field :is(input,textarea){margin-top:3px}
.noctiva-settings .payment-switch{position:relative;display:grid;grid-template-columns:40px minmax(0,1fr);align-items:start;gap:8px;margin:0;font-size:.85rem;font-weight:650;cursor:pointer}
.noctiva-settings .payment-switch input{position:absolute;inset:0 auto auto 0;width:40px;height:25px;margin:0;opacity:0}
.noctiva-settings .payment-switch-track{display:flex;align-items:center;width:40px;height:24px;padding:3px;border-radius:20px;border:1px solid var(--pay-line);background:var(--pay-line)}
.noctiva-settings .payment-switch-track::before{content:'';display:block;width:16px;height:16px;border-radius:50%;background:var(--pay-panel)}
.noctiva-settings .payment-switch input:checked+.payment-switch-track{background:var(--pay-sage)}
.noctiva-settings .payment-switch input:checked+.payment-switch-track::before{margin-inline-start:auto}
.noctiva-settings .payment-switch input:focus-visible+.payment-switch-track{outline:2px solid var(--n-custom-focus,var(--pay-selected));outline-offset:2px}
.noctiva-settings .payment-switch small{display:block;margin-top:3px}
.noctiva-settings .payment-checkout-preview{padding:12px;margin-block-start:12px;border:1px solid var(--pay-line);border-radius:var(--pay-card-radius);background:var(--pay-panel);color:var(--pay-ink)}
.noctiva-settings .payment-checkout-preview p{margin-block:5px 8px;font-size:.8rem;line-height:1.4;color:var(--pay-muted)}
.noctiva-settings .payment-preview-list{display:grid;gap:6px;list-style:none;padding:0;margin:0}
.noctiva-settings .payment-preview-list li{display:grid;grid-template-columns:13px 24px minmax(0,1fr);align-items:center;gap:6px;padding:7px;border:1px solid var(--pay-line);border-radius:8px;font-size:.86rem}
.noctiva-settings .payment-preview-list svg{width:24px;height:24px;color:var(--pay-selected)}
.noctiva-settings .payment-preview-list small{grid-column:3;color:var(--pay-muted);font-size:.77rem;line-height:1.35}
.noctiva-settings .payment-preview-radio{width:12px;height:12px;border:1px solid currentColor;border-radius:50%}
@media(max-width:980px){.noctiva-settings .settings-payment-methods{grid-template-columns:repeat(2,minmax(0,1fr))}.noctiva-settings .payment-method-group:first-child{grid-row:auto}}
@media(max-width:580px){
  .noctiva-settings [data-settings-fold="3"]>summary{display:grid;grid-template-columns:29px minmax(0,1fr) 29px;grid-template-areas:"number title chevron" "number count chevron";gap:3px 8px;align-items:center}
  .noctiva-settings [data-settings-fold="3"]>summary>.settings-number{grid-area:number}
  .noctiva-settings [data-settings-fold="3"]>summary>span:nth-child(2){grid-area:title;min-width:0}
  .noctiva-settings [data-settings-fold="3"]>summary>[data-payment-heading]{grid-area:count;max-width:none;margin:0;text-align:left;overflow-wrap:normal}
  .noctiva-settings [data-settings-fold="3"]>summary>.settings-chevron{grid-area:chevron}
}
@media(max-width:420px){
  .noctiva-settings .payment-option{padding:5px}
  .noctiva-settings .settings-payment-methods .payment-method{grid-template-columns:26px minmax(0,1fr) 42px;grid-template-rows:auto auto auto;column-gap:5px;padding:7px}
  .noctiva-settings .payment-method .payment-method-copy{display:contents}
  .noctiva-settings .payment-method .payment-method-copy strong{grid-column:2;grid-row:1;text-align:start}
  .noctiva-settings .payment-method .payment-method-copy small{grid-column:1/-1;grid-row:3;text-align:start}
  .noctiva-settings .payment-method-icon svg{width:24px;height:24px}
}
@media(max-width:360px){.noctiva-settings .payment-method-group>header{flex-wrap:wrap}}
@media(max-width:550px){.noctiva-settings .payment-fields[data-payment-fields]:not([data-payment-fields=cash]){grid-template-columns:minmax(0,1fr)}}

`;
