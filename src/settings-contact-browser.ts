import { settingsContactTranslations } from './settings-contact-language.js';

const contactFields = ['contact_phone', 'contact_email', 'contact_whatsapp'] as const;
const field = (form: HTMLFormElement, name: string) =>
  form.querySelector<HTMLInputElement>('[name=' + name + ']');

const contactLanguage = () =>
  document.querySelector<HTMLSelectElement>('[data-language-picker]')?.value || 'es';

function setTranslatedCopy(node: HTMLElement, source: string) {
  const language = contactLanguage();
  node.dataset.i18n = source;
  const text = settingsContactTranslations[source]?.[language] ?? source;
  if (node.textContent !== text) node.textContent = text;
}

/** Synchronize only after the owner explicitly checks the local UI control.
 * No extra field is sent to the server; a distinct draft number can be restored. */
export function setupContactUX(form: HTMLFormElement, options: AddEventListenerOptions) {
  const toggle = form.querySelector<HTMLInputElement>('[data-same-whatsapp]');
  const phone = field(form, 'contact_phone');
  const whatsapp = field(form, 'contact_whatsapp');
  const row = form.querySelector<HTMLElement>('[data-whatsapp-field]');
  if (!toggle || !phone || !whatsapp || !row) return;

  let linked = toggle.checked;
  let previousWhatsApp = whatsapp.value;
  toggle.hidden = false;
  toggle.closest<HTMLElement>('[data-same-whatsapp-option]')!.hidden = false;

  const sync = () => {
    if (toggle.checked !== linked) {
      linked = toggle.checked;
      if (linked) previousWhatsApp = whatsapp.value;
      else whatsapp.value = previousWhatsApp;
    }
    if (linked && whatsapp.value !== phone.value) whatsapp.value = phone.value;
    row.hidden = linked;
    toggle.setAttribute('aria-expanded', String(!linked));
  };

  // Capture before the form's normal validation and preview listeners so that
  // both fields and the dirty indicator observe the same values.
  const listen = (event: Event) => {
    if (event.target === toggle || event.target === phone) sync();
  };
  form.addEventListener('input', listen, { ...options, capture: true });
  form.addEventListener('change', listen, { ...options, capture: true });
  form.addEventListener('submit', sync, { ...options, capture: true });
  sync();
  document.addEventListener(
    'pide-paga:language-changed',
    () => refreshContactTeamSummary(form),
    options,
  );
}

/** Refresh actual draft contact values and real team counts, never example identities. */
export function refreshContactTeamSummary(form: HTMLFormElement) {
  let visibleContacts = 0;
  for (const name of contactFields) {
    const input = field(form, name);
    const line = form.querySelector<HTMLElement>('[data-team-contact-summary=' + name + ']');
    const value = line?.querySelector<HTMLElement>('[data-team-summary-value]');
    if (!input || !line || !value) continue;
    const valid = !!input.value.trim() && input.getAttribute('aria-invalid') !== 'true';
    line.hidden = !valid;
    if (valid) visibleContacts++;
    const text = valid ? input.value.trim() : '';
    if (value.textContent !== text) value.textContent = text;
  }
  const empty = form.querySelector<HTMLElement>('[data-team-contact-empty]');
  if (empty) empty.hidden = visibleContacts > 0;
  const root = form.querySelector<HTMLElement>('[data-team]');
  if (root) {
    const active = root.querySelectorAll('.team-person .team-status.team-active').length + 1;
    const invites = root.querySelectorAll('.team-person .team-status:not(.team-active)').length;
    const count = form.querySelector<HTMLElement>('[data-team-active-count]');
    const countLabel = form.querySelector<HTMLElement>('[data-team-active-label]');
    const inviteCount = form.querySelector<HTMLElement>('[data-team-invite-count]');
    const inviteLabel = form.querySelector<HTMLElement>('[data-team-invite-label]');
    if (count && count.textContent !== String(active)) count.textContent = String(active);
    if (inviteCount && inviteCount.textContent !== String(invites))
      inviteCount.textContent = String(invites);
    if (countLabel)
      setTranslatedCopy(countLabel, active === 1 ? 'persona activa' : 'personas activas');
    if (inviteLabel) setTranslatedCopy(inviteLabel, invites === 1 ? 'invitación' : 'invitaciones');
    const inviteSummary = inviteCount?.closest<HTMLElement>('[data-team-invites-summary]');
    if (inviteSummary) inviteSummary.hidden = !invites;
    // The existing AJAX team handler creates rows using textContent. Add
    // markers after refresh without replacing or changing any controls.
    for (const node of root.querySelectorAll<HTMLElement>(
      '.team-person .team-status, .team-actions button',
    )) {
      const source = node.dataset.i18n ?? node.textContent?.trim() ?? '';
      if (settingsContactTranslations[source]) setTranslatedCopy(node, source);
    }
    for (const line of root.querySelectorAll<HTMLElement>('.team-person')) {
      const text = line.querySelector<HTMLElement>('small');
      if (!text || text.hasAttribute('data-contact-permissions')) continue;
      const source = text.textContent?.replace(/^Permisos:\s*/, '') ?? '';
      if (settingsContactTranslations[source]) {
        const label = document.createElement('span');
        setTranslatedCopy(label, 'Permisos:');
        const rights = document.createElement('span');
        setTranslatedCopy(rights, source);
        text.replaceChildren(label, ' ', rights);
        text.dataset.contactPermissions = '';
      }
    }
  }
  // Errors are produced by the preexisting client/server validators.
  for (const name of contactFields) {
    const message = form.querySelector<HTMLElement>('#' + name + '-error');
    if (!message) continue;
    if (message.hidden) {
      delete message.dataset.i18n;
      continue;
    }
    const source = message.textContent?.trim() || '';
    // A freshly translated error may already be localized; keep its marker.
    if (settingsContactTranslations[source]) setTranslatedCopy(message, source);
  }
}
