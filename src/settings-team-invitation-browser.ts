import { teamInvitationTranslations } from './team-invitation-language.js';
import { settingsContactTranslations } from './settings-contact-language.js';

const endpoint = '/tiendas/noctiva/equipo/enlaces';
const recipient = '/tiendas/noctiva/equipo/enlace';
const copies = { ...settingsContactTranslations, ...teamInvitationTranslations };
const roleNames: Record<string, string> = {
  kitchen: 'Cocina',
  waiter: 'Camarero',
  cleaning: 'Limpieza',
  courier: 'Repartidor',
};
const statuses: Record<string, string> = {
  active: 'Disponible',
  expired: 'Caducado',
  revoked: 'Revocado',
  used: 'Utilizado',
  unavailable: 'No disponible',
};
type Link = { id: string; role: string; expiresAt: number; status: string };
type Reply = { links?: unknown; link?: unknown; testOnly?: boolean; error?: string };

export function setupInvitationLinkOwner(form: HTMLFormElement, options: AddEventListenerOptions) {
  const panel = form.querySelector<HTMLElement>('[data-team-links]');
  if (!panel) return;
  const sel = <T extends HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const role = sel<HTMLSelectElement>('[data-team-link-role]');
  const create = sel<HTMLButtonElement>('[data-team-link-create]');
  const list = sel<HTMLElement>('[data-team-link-list]');
  const generated = sel<HTMLElement>('[data-team-link-generated]');
  const input = sel<HTMLInputElement>('[data-team-link-value]');
  const feedback = sel<HTMLElement>('[data-team-link-feedback]');
  const testOnly = sel<HTMLElement>('[data-team-link-test-only]');
  const fold = panel.closest<HTMLDetailsElement>('[data-settings-fold]');
  let links: Link[] = [];
  let busy = false,
    loaded = false,
    shownId = '';
  const language = () => document.documentElement.lang || 'es';
  const string = (source: string) => copies[source]?.[language()] ?? source;
  const translated = (node: HTMLElement, source: string) => {
    node.dataset.i18n = source;
    node.textContent = string(source);
  };
  const text = <K extends keyof HTMLElementTagNameMap>(tag: K, source: string) => {
    const node = document.createElement(tag);
    translated(node, source);
    return node;
  };
  const report = (message: string) => {
    translated(feedback, message);
    feedback.hidden = false;
  };
  const hide = () => {
    input.value = '';
    shownId = '';
    generated.hidden = true;
  };
  const setBusy = (value: boolean) => {
    busy = value;
    panel.setAttribute('aria-busy', String(value));
    create.disabled = value || !loaded;
    for (const button of list.querySelectorAll<HTMLButtonElement>('[data-revoke-team-link]'))
      button.disabled = value;
  };
  const validLink = (data: unknown): data is Link => {
    if (!data || typeof data !== 'object') return false;
    const row = data as Partial<Link>;
    return (
      typeof row.id === 'string' &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(row.id) &&
      typeof row.role === 'string' &&
      Object.hasOwn(roleNames, row.role) &&
      typeof row.status === 'string' &&
      Object.hasOwn(statuses, row.status) &&
      typeof row.expiresAt === 'number' &&
      Number.isFinite(row.expiresAt)
    );
  };
  const render = () => {
    list.replaceChildren();
    if (!links.length) {
      list.append(text('p', 'Sin enlaces registrados'));
      return;
    }
    for (const link of links) {
      const row = document.createElement('div');
      row.className = 'team-link-row';
      row.dataset.teamLinkId = link.id;
      const label = text('strong', roleNames[link.role]);
      const state = text('span', statuses[link.status]);
      state.className = 'team-status' + (link.status === 'active' ? ' team-active' : '');
      const expiry = document.createElement('small');
      expiry.append(
        text('span', 'Caduca'),
        ': ' +
          new Intl.DateTimeFormat(language(), { dateStyle: 'medium', timeStyle: 'short' }).format(
            new Date(link.expiresAt),
          ),
      );
      row.append(label, state, expiry);
      if (link.status === 'active') {
        const button = text('button', 'Revocar enlace');
        button.type = 'button';
        button.className = 'danger-button';
        button.dataset.revokeTeamLink = link.id;
        button.disabled = busy;
        row.append(button);
      }
      list.append(row);
    }
  };
  async function request(data?: URLSearchParams) {
    const response = await fetch(endpoint, {
      method: data ? 'POST' : 'GET',
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      body: data,
      signal: options.signal,
    });
    const reply = (await response.json().catch(() => ({}))) as Reply;
    if (!response.ok) {
      const source =
        reply.error && Object.hasOwn(copies, reply.error)
          ? reply.error
          : 'No se pudo confirmar la acción. Revisa el registro antes de volver a intentarlo.';
      report(source);
      return null;
    }
    if (!Array.isArray(reply.links) || !reply.links.every(validLink))
      throw new Error('Invalid response');
    links = reply.links;
    testOnly.hidden = !reply.testOnly;
    loaded = true;
    render();
    return reply;
  }
  async function load() {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await request())) report('No se pudo cargar el registro de enlaces.');
    } catch {
      if (!options.signal?.aborted) report('No se pudo cargar el registro de enlaces.');
    } finally {
      setBusy(false);
    }
  }
  fold?.addEventListener(
    'toggle',
    () => {
      if (fold.open) void load();
    },
    options,
  );
  if (!fold || fold.open) void load();
  create.addEventListener(
    'click',
    async () => {
      if (busy || !loaded || !Object.hasOwn(roleNames, role.value)) return;
      if (
        input.value &&
        !window.confirm(
          string('Copia este enlace ahora. No volverá a mostrarse. No se envía ningún correo.'),
        )
      )
        return;
      hide();
      setBusy(true);
      feedback.hidden = true;
      try {
        const reply = await request(new URLSearchParams({ action: 'create', role: role.value }));
        if (reply && typeof reply.link === 'string') {
          const url = new URL(reply.link);
          if (
            url.origin !== location.origin ||
            url.pathname !== recipient ||
            url.search ||
            !/^#[A-Za-z0-9_-]{43}$/.test(url.hash)
          )
            throw new Error('Invalid link');
          input.value = url.href;
          generated.hidden = false;
          // The link is returned only once. The top of the new record list is normally
          // the created row, but simultaneous creation in another tab can reorder it.
          // Match via returned ID rather than relying on list order.
          const newId = (reply as Reply & { createdId?: string }).createdId;
          shownId = typeof newId === 'string' ? newId : '';
          input.focus();
          input.select();
        }
      } catch {
        if (!options.signal?.aborted)
          report(
            'No se pudo confirmar la acción. Revisa el registro antes de volver a intentarlo.',
          );
      } finally {
        setBusy(false);
      }
    },
    options,
  );
  sel<HTMLButtonElement>('[data-team-link-copy]').addEventListener(
    'click',
    async () => {
      if (!input.value) return;
      try {
        await navigator.clipboard.writeText(input.value);
        report('Enlace copiado.');
      } catch {
        input.focus();
        input.select();
        report('No se pudo copiar. Selecciona y copia el enlace manualmente.');
      }
    },
    options,
  );
  sel<HTMLButtonElement>('[data-team-link-hide]').addEventListener('click', hide, options);
  input.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter') event.preventDefault();
    },
    options,
  );
  list.addEventListener(
    'click',
    async (event) => {
      if (!(event.target instanceof Element) || busy) return;
      const id =
        event.target.closest<HTMLElement>('[data-revoke-team-link]')?.dataset.revokeTeamLink;
      if (
        !id ||
        !links.some((link) => link.id === id && link.status === 'active') ||
        !window.confirm(string('¿Revocar este enlace? Ya no podrá utilizarse.'))
      )
        return;
      setBusy(true);
      feedback.hidden = true;
      try {
        if (await request(new URLSearchParams({ action: 'revoke', id, confirm: '1' }))) {
          if (shownId === id) hide();
          report('Enlace revocado.');
        }
      } catch {
        if (!options.signal?.aborted)
          report(
            'No se pudo confirmar la acción. Revisa el registro antes de volver a intentarlo.',
          );
      } finally {
        setBusy(false);
      }
    },
    options,
  );
  document.addEventListener(
    'pide-paga:language-changed',
    () => {
      if (loaded) render();
    },
    options,
  );
  options.signal?.addEventListener('abort', hide, { once: true });
}
