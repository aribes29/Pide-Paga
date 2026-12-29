import { prepareExtraPhoto } from './photo-resize.js';
import './noctiva-appearance-browser.js';
import { slowDown } from './rate-language.js';
import { cleanWorkspaceHistory } from './workspace-history.js';

const main = document.querySelector<HTMLElement>('main[data-workspace]');
const scope = main?.dataset.workspace;
// The private store stylesheet exposes these controls only for a new, opted-in
// hospitality snapshot. Do not initialize new theme or translation behavior on
// existing generic stores.
const menuToolbar = main?.querySelector<HTMLElement>('.merchant-menu-toolbar');
if (menuToolbar && getComputedStyle(menuToolbar).display !== 'none') {
  for (const href of ['/idiomas.css', '/apariencia-plataforma.css']) {
    if (document.querySelector(`link[href="${href}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.append(link);
  }
  for (const source of ['/idiomas.js', '/tema-plataforma.js']) void import(source).catch(() => {});
}

const changing = 'pide-paga:workspace-changing';
const changed = 'pide-paga:workspace-changed';
const load = 'pide-paga:workspace-load';

// Only recognize application views and actions within this store. OAuth and
// sign-out, print, downloads and links out of the store keep normal navigation.
const id = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const merchantRead = new RegExp(
  '^/(?:productos/(?:nuevo|papelera|' +
    id +
    '(?:/(?:editar|eliminar))?)|pedidos(?:/' +
    id +
    '(?:/eliminar)?)?|extras(?:/(?:nuevo|_[a-z0-9_-]{1,31}(?:/eliminar)?))?|puntos(?:/' +
    id +
    '/eliminar)?)$',
);
const merchantWrite = new RegExp(
  '^/(?:ajustes|extras/(?:nuevo|_[a-z0-9_-]{1,31}(?:/eliminar)?)|productos/' +
    id +
    '/(?:stock|quitar-stock|poner-a-la-venta|retirar-de-la-venta|ajustar-existencias|borrar|recuperar|eliminar)|pedidos/' +
    id +
    '/(?:borrar|recuperar|eliminar)|puntos(?:/' +
    id +
    '/(?:borrar|recuperar|eliminar))?)$',
);
const customerRead = new RegExp('^/productos/' + id + '$');
const customerWrite = new RegExp(
  '^/(?:realizar-pedido|productos/' + id + '/(?:anadir|quitar|ajustar|deshacer))$',
);
const formError =
  'No se pudo confirmar la acción. Comprueba el estado antes de volver a intentarlo.';
let busy = false;
let pendingHistory: URL | undefined;
let displayed = new URL(location.href);

function allowed(url: URL, write = false) {
  if (!scope || url.origin !== location.origin) return false;
  const suffix = url.pathname.slice(scope.length);
  if (!url.pathname.startsWith(scope)) return false;
  if (scope === '/mis-tiendas')
    return suffix === '/nueva' || suffix === '/pide-paga' || (!write && suffix === '');
  const merchant = scope.startsWith('/tiendas/');
  return write
    ? (merchant ? merchantWrite : customerWrite).test(suffix)
    : suffix === '' || (merchant ? merchantRead : customerRead).test(suffix);
}

function showError(container: HTMLElement, message: string) {
  container.querySelector(':scope > [data-workspace-error]')?.remove();
  const error = document.createElement('p');
  error.className = 'notice error';
  error.dataset.workspaceError = '';
  if (container.hasAttribute('data-extra-form')) error.dataset.noticeOnly = '';
  error.setAttribute('role', 'alert');
  error.textContent = message;
  container.prepend(error);
}

function updateHistory(next: URL, mode: 'push' | 'replace' | 'pop') {
  if (mode !== 'pop' && next.href !== location.href) {
    if (mode === 'replace') history.replaceState(null, '', next);
    else history.pushState(null, '', next);
  }
  displayed = new URL(location.href);
}

function restoreFocus(previous: HTMLElement | null, inside: HTMLElement) {
  const catalog = inside.querySelector('[data-order-receipt]')
    ? inside.querySelector<HTMLElement>('#customer-products')
    : null;
  if (catalog) {
    catalog.focus({ preventScroll: true });
    return;
  }
  const match = previous?.id ? document.getElementById(previous.id) : null;
  if (match instanceof HTMLElement && inside.contains(match)) match.focus({ preventScroll: true });
  else if (previous?.isConnected) previous.focus({ preventScroll: true });
  else if (!inside.querySelector('dialog[open]')) {
    (
      inside.querySelector<HTMLElement>('[aria-invalid=true], [role=alert][tabindex]') ?? main
    )?.focus({ preventScroll: true });
  }
}

function renderView(doc: Document, next: HTMLElement, previous: HTMLElement | null) {
  if (!main) return;
  document.dispatchEvent(new Event(changing));
  // Keep the platform controls and theme button mounted. Only the store
  // image and identity may change (for example between catalog and detail).
  const cover = document.querySelector('.commerce-masthead > .client-hero');
  const nextCover = doc.querySelector('.commerce-masthead > .client-hero');
  if (cover && nextCover && !cover.isEqualNode(nextCover)) cover.replaceWith(nextCover);
  // Noctiva only shows the language control in Ajustes. Internal navigation
  // keeps the header mounted, so mirror just that control from the new view.
  if (scope === '/tiendas/noctiva') {
    const header = document.querySelector('.commerce-masthead .client-top-inner');
    const nextHeader = doc.querySelector('.commerce-masthead .client-top-inner');
    const currentPicker = header?.querySelector('[data-language-picker]')?.closest('label');
    const nextPicker = nextHeader?.querySelector('[data-language-picker]')?.closest('label');
    if (header && nextHeader) {
      if (!nextPicker) currentPicker?.remove();
      else if (!currentPicker) header.insertBefore(nextPicker, header.querySelector('#theme'));
    }
  }
  next.querySelectorAll('script').forEach((node) => node.remove());
  main.replaceChildren(...next.childNodes);
  const currentTitle = document.querySelector('title');
  const nextTitle = doc.querySelector('title');
  if (currentTitle) {
    const source = nextTitle?.getAttribute('data-i18n');
    if (source) currentTitle.setAttribute('data-i18n', source);
    else currentTitle.removeAttribute('data-i18n');
  }
  document.title = doc.title;
  // The merchant footer stays mounted; a customer's cart summary is data.
  if (scope?.startsWith('/comprar/')) {
    document.querySelector('body > .client-dock')?.remove();
    const dock = doc.querySelector('body > .client-dock');
    if (dock) main.after(dock);
  }
  document.dispatchEvent(new Event(changed));
  restoreFocus(previous, main);
}

async function changeView(
  url: URL,
  options: {
    method?: 'POST';
    data?: URLSearchParams | FormData;
    form?: HTMLFormElement;
    history?: 'push' | 'pop';
    preserveCatalogScroll?: boolean;
  } = {},
) {
  if (!main || busy) return false;
  const posting = options.method === 'POST';
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const form = options.form;
  if (form) form.setAttribute('aria-busy', 'true');
  busy = true;
  try {
    const response = await fetch(url, {
      method: posting ? 'POST' : 'GET',
      body: options.data,
      credentials: 'same-origin',
      mode: 'same-origin',
      referrerPolicy: 'same-origin',
      cache: 'no-store',
    });
    if (
      posting &&
      (response.status === 429 || response.status === 503) &&
      response.headers.has('Retry-After')
    ) {
      const wait = Number(response.headers.get('Retry-After'));
      const label =
        response.status === 429 && Number.isSafeInteger(wait) && wait > 0 && wait < 3600
          ? slowDown(wait)
          : 'Vuelve a intentarlo en unos segundos.';
      showError(form ?? main, label);
      (form ?? main)
        .querySelector<HTMLElement>(':scope > [data-workspace-error]')
        ?.setAttribute('data-notice-only', '');
      return false;
    }
    const final = new URL(response.url);
    if (
      posting &&
      scope === '/mis-tiendas' &&
      url.pathname === '/mis-tiendas/nueva' &&
      response.ok &&
      response.redirected &&
      final.origin === location.origin &&
      /^\/tiendas\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(final.pathname)
    ) {
      // Creating a store enters a new workspace with its own theme and modules.
      location.assign(final);
      return true;
    }
    const successView = allowed(final);
    const validationView =
      posting && !response.redirected && (response.status === 409 || response.status === 422);
    if (
      (!response.ok && !validationView) ||
      (!successView && !validationView) ||
      !response.headers.get('Content-Type')?.startsWith('text/html')
    )
      throw new Error('Invalid workspace response');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const next = doc.querySelector<HTMLElement>('main[data-workspace]');
    if (!next || next.dataset.workspace !== scope) throw new Error('Workspace changed');
    if (pendingHistory) return true;
    if (form?.classList.contains('card-stock') && form.id) {
      // Don't discard edits or change the scroll position on any other card.
      const card = doc.getElementById(form.id);
      if (!(card instanceof HTMLFormElement)) throw new Error('Missing stock card');
      const focusedName = previous?.getAttribute('name');
      form.replaceChildren(...card.childNodes);
      const focus = focusedName
        ? [...form.elements].find((e) => e.getAttribute('name') === focusedName)
        : form.querySelector('button');
      if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
      return true;
    }
    const nextUrl = validationView
      ? new URL(displayed)
      : cleanWorkspaceHistory(final, displayed, options.history === 'pop');
    if (!posting && url.hash) nextUrl.hash = url.hash;
    const samePath = nextUrl.pathname === displayed.pathname;
    updateHistory(
      nextUrl,
      options.history === 'pop' ? 'pop' : posting && samePath ? 'replace' : 'push',
    );
    // Category changes are filters within the current catalogue, not anchor navigation.
    const scrollPosition = options.preserveCatalogScroll
      ? { left: window.scrollX, top: window.scrollY }
      : null;
    renderView(doc, next, previous);
    if (scrollPosition) {
      main
        .querySelector<HTMLElement>('.client-categories [aria-current]')
        ?.focus({ preventScroll: true });
      window.scrollTo({ ...scrollPosition, behavior: 'instant' });
    } else if (!posting && nextUrl.hash) {
      document.getElementById(nextUrl.hash.slice(1))?.scrollIntoView();
    } else if (!posting && options.history !== 'pop') window.scrollTo(0, 0);
    return true;
  } catch {
    // Don't automatically send a mutation twice after an uncertain response.
    if (!posting && !options.form) return false;
    showError(form ?? main, formError);
    return false;
  } finally {
    busy = false;
    form?.removeAttribute('aria-busy');
    if (pendingHistory) {
      const queued = pendingHistory;
      pendingHistory = undefined;
      if (allowed(queued))
        void changeView(queued, { history: 'pop' }).then((ok) => {
          if (!ok) location.assign(queued);
        });
      else location.assign(queued);
    }
  }
}

if (main && scope && typeof fetch === 'function' && typeof DOMParser === 'function') {
  if (allowed(displayed)) {
    const initial = cleanWorkspaceHistory(displayed);
    if (initial.href !== displayed.href) {
      // Initial load still announces the server-rendered result once.
      history.replaceState(history.state, '', initial);
      displayed = initial;
    }
  }
  document.addEventListener('click', (event) => {
    if (
      !(event.target instanceof Element) ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event.target.closest('a');
    if (
      !link ||
      link.hasAttribute('download') ||
      (link.target && link.target !== '_self') ||
      link.hasAttribute('data-open-cart') ||
      link.hasAttribute('data-close-cart') ||
      link.classList.contains('client-skip')
    )
      return;
    const url = new URL(link.href);
    if (!allowed(url)) return;
    if (url.pathname === location.pathname && url.search === location.search) {
      if (!url.hash || url.hash === location.hash) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (!busy)
      void changeView(url, {
        preserveCatalogScroll: Boolean(link.closest('.client-categories')),
      }).then((ok) => {
        if (!ok) location.assign(url);
      });
  });
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (
      event.defaultPrevented ||
      !(form instanceof HTMLFormElement) ||
      form.method !== 'post' ||
      (form.enctype !== 'application/x-www-form-urlencoded' &&
        !form.hasAttribute('data-extra-form')) ||
      form.hasAttribute('data-point-async') ||
      form.hasAttribute('data-full-navigation') ||
      form.hasAttribute('data-quick-add') ||
      form.hasAttribute('data-noctiva-detail')
    )
      return;
    const submitter = event.submitter;
    const action = submitter?.getAttribute('formaction') ?? form.action;
    const url = new URL(action, location.href);
    if (!allowed(url, true)) return;
    event.preventDefault();
    if (busy) return;
    const values = new FormData(form, submitter);
    if (form.hasAttribute('data-extra-form')) {
      void saveExtra(form, url, values);
      return;
    }
    const data = new URLSearchParams();
    values.forEach((value, key) => {
      if (typeof value === 'string') data.append(key, value);
    });
    void changeView(url, { method: 'POST', data, form });
  });
  document.addEventListener(load, (event) => {
    if (
      !(event instanceof CustomEvent) ||
      !(event.detail?.url instanceof URL) ||
      !allowed(event.detail.url)
    )
      return;
    event.detail.result = changeView(event.detail.url);
  });
  window.addEventListener('popstate', () => {
    const raw = new URL(location.href);
    const url = allowed(raw) ? cleanWorkspaceHistory(raw, displayed, true) : raw;
    if (!document.dispatchEvent(new Event('pide-paga:workspace-pop', { cancelable: true }))) {
      history.pushState(null, '', displayed);
      return;
    }
    if (url.href !== raw.href) history.replaceState(history.state, '', url);
    if (url.pathname === displayed.pathname && url.search === displayed.search) {
      displayed = url;
      return;
    }
    if (busy) {
      pendingHistory = url;
      return;
    }
    if (allowed(url))
      void changeView(url, { history: 'pop' }).then((ok) => {
        if (!ok) location.assign(url);
      });
    else location.assign(url);
  });
}

const photoJobs = new WeakMap<
  HTMLInputElement,
  { original: File; promise: ReturnType<typeof prepareExtraPhoto> }
>();
const extraSaving = new WeakSet<HTMLFormElement>();
const initialExtraPreview = new WeakMap<Element, Node[]>();

function preparedExtraPhoto(input: HTMLInputElement, original: File) {
  const job = photoJobs.get(input);
  if (job?.original === original) return job.promise;
  const promise = prepareExtraPhoto(original);
  photoJobs.set(input, { original, promise });
  return promise;
}

function extraSaveError(status: number): string {
  if (status === 401)
    return 'Tu sesión ha caducado. Vuelve a entrar en otra pestaña antes de repetir.';
  if (status === 403)
    return 'No se pudo autorizar el guardado. Recarga la sesión de tienda y vuelve a intentarlo.';
  if (status === 413) return 'La foto preparada es demasiado grande para guardarla.';
  if (status === 415 || status === 400)
    return 'No se pudo leer el formulario. Selecciona de nuevo la foto.';
  if (status === 404) return 'Ese extra ya no está disponible en esta tienda.';
  return formError;
}

async function saveExtra(form: HTMLFormElement, url: URL, data: FormData) {
  if (extraSaving.has(form)) return;
  const input = form.querySelector<HTMLInputElement>('input[name=photo]');
  const original = input?.files?.[0];
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]');
  extraSaving.add(form);
  const oldUrl = location.href;
  form.setAttribute('aria-busy', 'true');
  if (submit) submit.disabled = true;
  const report = (message: string) => {
    if (form.isConnected) showError(form, message);
  };
  form.querySelector(':scope > [data-workspace-error]')?.remove();
  try {
    if (input && original) {
      let file: File;
      try {
        ({ file } = await preparedExtraPhoto(input, original));
      } catch (error) {
        report(
          (error instanceof Error ? error.message : 'No se pudo preparar la foto.') +
            ' Los demás campos siguen rellenados.',
        );
        if (input.isConnected) input.focus();
        return;
      }
      if (input.files?.[0] !== original) {
        report('Has cambiado la foto. Revisa la vista previa y vuelve a guardar.');
        return;
      }
      data.set('photo', file);
    }
    if (!form.isConnected || oldUrl !== location.href) return;
    const response = await fetch(url, {
      method: 'POST',
      body: data,
      credentials: 'same-origin',
      mode: 'same-origin',
      referrerPolicy: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: { Accept: 'application/json' },
    });
    const result: unknown = response.headers.get('Content-Type')?.startsWith('application/json')
      ? await response.json().catch(() => null)
      : null;
    if (!response.ok) {
      report(
        result &&
          typeof result === 'object' &&
          'error' in result &&
          typeof result.error === 'string'
          ? result.error
          : extraSaveError(response.status),
      );
      return;
    }
    if (
      !result ||
      typeof result !== 'object' ||
      !('location' in result) ||
      typeof result.location !== 'string'
    ) {
      report(formError);
      return;
    }
    const next = new URL(result.location, location.href);
    if (!scope || next.origin !== location.origin || next.pathname !== scope + '/extras') {
      report(formError);
      return;
    }
    if (!form.isConnected || oldUrl !== location.href) return;
    // The write is confirmed. Refresh the list with a separate GET, never by repeating the upload.
    await changeView(next).then((ok) => {
      if (!ok && location.href === oldUrl) location.assign(next);
    });
  } catch {
    report(formError);
  } finally {
    extraSaving.delete(form);
    form.removeAttribute('aria-busy');
    if (submit) submit.disabled = false;
  }
}

document.addEventListener('change', async (event) => {
  const input = event.target;
  const form = input instanceof HTMLInputElement ? input.form : null;
  if (
    !(input instanceof HTMLInputElement) ||
    input.name !== 'photo' ||
    !form?.hasAttribute('data-extra-form')
  )
    return;
  const original = input.files?.[0],
    container = form.querySelector('[data-extra-preview]');
  const displayedFile = form.querySelector<HTMLElement>('[data-extra-file-name]');
  if (displayedFile) {
    const filename = original?.name ?? 'Sin archivo nuevo';
    displayedFile.textContent = filename;
    displayedFile.title = filename;
  }
  const status = form.querySelector('[data-extra-photo-status]');
  if (!container) return;
  if (!initialExtraPreview.has(container))
    initialExtraPreview.set(container, [...container.childNodes]);
  form.querySelector(':scope > [data-workspace-error]')?.remove();
  if (!original) {
    photoJobs.delete(input);
    container.replaceChildren(...initialExtraPreview.get(container)!);
    if (status) status.textContent = '';
    return;
  }
  if (status) status.textContent = 'Preparando la foto…';
  try {
    const { preview } = await preparedExtraPhoto(input, original);
    if (!container.isConnected || input.files?.[0] !== original) return;
    preview.className = 'extra-photo';
    preview.setAttribute('role', 'img');
    preview.setAttribute('aria-label', 'Vista previa de la foto');
    container.replaceChildren(preview);
    if (status) status.textContent = '';
  } catch (error) {
    if (!container.isConnected || input.files?.[0] !== original) return;
    container.replaceChildren(...initialExtraPreview.get(container)!);
    if (status) status.textContent = '';
    if (!extraSaving.has(form))
      showError(
        form,
        (error instanceof Error ? error.message : 'No se pudo preparar la foto.') +
          ' Los demás campos siguen rellenados.',
      );
  }
});
