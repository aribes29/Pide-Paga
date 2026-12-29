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
    `<label class="payment-setting-field">Instrucciones para el cliente (opcional)<small>El cliente verá este texto si elige este método.</small><textarea name="${key}" maxlength="280" rows="2">${esc(value.slice(0, 280))}</textarea></label>`;
  const group = (id: string, fields: string) =>
    `<div class="settings-payment-fields payment-fields" data-payment-fields="${id}">${fields}</div>`;
  return `<div data-settings-payments>
      <input type="hidden" name="payment_present" value="${raw !== null || draft ? '1' : '0'}">
      <div class="settings-methods settings-payment-methods">${paymentMethods
        .map((m) => {
          const disabled = m.id === 'card',
            checked = enabled.includes(m.id);
          const active = checked && !!options.find((option) => option.id === m.id) && !draft;
          return `<label class="settings-method payment-method"${disabled ? ' data-method-disabled' : active ? ' data-active' : ''}>
        <input type="checkbox" name="payment_method" value="${m.id}" aria-label="${m.name}"${disabled ? ' disabled' : checked ? ' checked' : ''}>
        <span class="payment-method-icon">${paymentIcon(m.id)}</span><strong>${m.name}</strong><small>${m.description}</small>
        <span class="payment-state" data-payment-state>${disabled ? 'Sin pasarela' : active ? 'Activo' : checked ? 'Configurar' : 'No activo'}</span>
      </label>`;
        })
        .join('')}</div>
      ${group(
        'bizum',
        `<label class="payment-setting-field">Número de Bizum<small>Número de móvil al que pueden enviar el pago.</small><input type="tel" name="payment_phone" maxlength="24" value="${esc(draft?.phone ?? bizum?.recipient ?? '')}" aria-describedby="payment-phone-error"><small id="payment-phone-error" class="settings-error" hidden>Indica un móvil español válido.</small></label>
        ${textarea('payment_bizum_note', draft?.bizumNote ?? bizum?.instructions ?? '')}`,
      )}
      ${group('cash', `<label class="settings-check payment-switch"><input type="checkbox" name="payment_cash" value="1"${(draft?.cash ?? enabled.includes('cash')) ? ' checked' : ''}><span class="payment-switch-track" aria-hidden="true"></span><span>Permitir pago contra reembolso / al entregar<small>Solo en entregas a domicilio y puntos concertados.</small></span></label>`)}
      ${group(
        'transfer',
        `<label class="payment-setting-field">IBAN<small>Solo en el justificante privado de los pedidos por transferencia.</small><input name="payment_iban" maxlength="42" value="${esc(draft?.iban ?? transfer?.recipient ?? '')}" aria-describedby="payment-iban-error"><small id="payment-iban-error" class="settings-error" hidden>Indica un IBAN válido.</small></label>
        ${textarea('payment_transfer_note', draft?.transferNote ?? transfer?.instructions ?? '')}`,
      )}
      <p data-payment-error class="settings-error" role="alert" hidden></p>
    </div>`;
}

export const paymentEditorCss = `
.noctiva-settings [data-settings-payments]{--pay-panel:var(--n-custom-field,var(--settings-paper));--pay-ink:var(--n-custom-text,var(--settings-ink));--pay-muted:var(--n-custom-muted,var(--pay-ink));--pay-line:var(--n-custom-border,var(--settings-line));--pay-selected:var(--pay-ink);--pay-sage:var(--n-custom-confirm,var(--settings-active,#5f8f5a));--pay-card-radius:var(--n-custom-card-radius,12px);min-width:0;color:var(--pay-ink)}
.noctiva-settings .settings-payment-methods{grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(6px,1vw,12px)}
.noctiva-settings .settings-payment-methods .payment-method{grid-template-rows:35px auto 1fr auto;align-content:stretch;gap:6px;padding:24px 8px 11px;background:var(--pay-panel);border:1px solid var(--pay-line);border-radius:var(--pay-card-radius);color:var(--pay-ink);cursor:pointer}
.noctiva-settings .settings-payment-methods .payment-method:has(input:checked){border-color:var(--pay-selected);box-shadow:inset 0 0 0 1px var(--pay-selected)}
.noctiva-settings .settings-payment-methods .payment-method:has(input:checked)::after{content:none}
.noctiva-settings .settings-payment-methods .payment-method:focus-within{outline:2px solid var(--n-custom-focus,var(--pay-selected));outline-offset:2px}
.noctiva-settings .settings-payment-methods .payment-method input{position:absolute;inset:8px 8px auto auto;min-height:0;width:16px;height:16px;margin:0;accent-color:var(--pay-selected)}
.noctiva-settings .settings-payment-methods .payment-method[data-method-disabled]{background:color-mix(in srgb,var(--pay-panel) 92%,var(--pay-muted));border-style:dashed;cursor:default}
.noctiva-settings .payment-method-icon{display:grid;place-items:center;height:35px;color:var(--pay-selected)}
.noctiva-settings .payment-method strong{font-size:.87rem;line-height:1.28;overflow-wrap:anywhere}
.noctiva-settings .payment-method small,.noctiva-settings .payment-setting-field small:not(.settings-error),.noctiva-settings .payment-switch small{color:var(--pay-muted);line-height:1.35;font-weight:400}
.noctiva-settings .payment-state{align-self:end;border-radius:20px;padding:2px 8px;font-size:.73rem;line-height:1.3;background:color-mix(in srgb,var(--pay-panel) 85%,var(--pay-muted));color:var(--pay-ink)}
.noctiva-settings .payment-method[data-active] .payment-state{background:var(--n-custom-positive-soft,color-mix(in srgb,var(--pay-panel) 68%,var(--pay-sage)));color:var(--pay-ink)}
.noctiva-settings .payment-method:has(input:checked):not([data-active]) .payment-state{background:var(--n-custom-accent-soft,var(--pay-panel))}
.noctiva-settings .payment-fields{background:var(--pay-panel);border-color:var(--pay-line);border-radius:var(--pay-card-radius);padding:clamp(10px,1.3vw,16px);gap:10px 16px}
.noctiva-settings .payment-fields[data-payment-fields]:not([data-payment-fields=cash]){grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}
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
@media(max-width:980px){.noctiva-settings .settings-payment-methods{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:550px){.noctiva-settings .payment-fields[data-payment-fields]:not([data-payment-fields=cash]){grid-template-columns:minmax(0,1fr)}}

`;
