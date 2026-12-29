import { preserveCartPrices } from './passive-cart-prices.js';
import { paintProductBadges } from './product-badge.js';
import { availabilityVariants } from './customer-notice-language.js';
import type { AvailabilityNotice } from './customer-notice-language.js';

let pageListeners: AbortController | undefined;
const stockCopy = (units: number) =>
  units === 0 ? 'Agotado' : units === 1 ? 'Queda 1' : 'Quedan ' + units;
function setRetired(node: HTMLElement, retired: boolean, after?: () => void) {
  node
    .getAnimations?.()
    .filter((animation) => animation.id === 'availability-retirement')
    .forEach((animation) => animation.cancel());
  node.inert = retired;
  if (!retired) {
    node.hidden = false;
    after?.();
    return;
  }
  if (node.hidden) return;
  if (node.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const animation = node.animate(
      [
        { opacity: 1, transform: 'translateX(0)' },
        { opacity: 0, transform: 'translateX(8px)' },
      ],
      { duration: 180, fill: 'forwards' },
    );
    animation.id = 'availability-retirement';
    animation.onfinish = () => {
      node.hidden = true;
      animation.cancel();
      after?.();
    };
  } else {
    node.hidden = true;
    after?.();
  }
}

function patchProduct(node: HTMLElement, units: number | null) {
  node.dataset.liveUnits = units === null ? 'retirado' : String(units);
  const unavailable = units === null || units === 0;
  if (node.matches('li')) {
    const focus = node.contains(document.activeElement);
    const list = node.closest('ul');
    if (units !== null && list) list.hidden = false;
    setRetired(node, units === null, () => {
      const count =
        list?.querySelectorAll('[data-live-product]:not([data-live-units=retirado])').length ?? 0;
      const label = document.querySelector('[data-live-count]');
      if (label) label.textContent = count + ' ' + (count === 1 ? 'opción' : 'opciones');
      const empty = document.querySelector<HTMLElement>('[data-live-empty]');
      if (empty) empty.hidden = count !== 0;
      if (list)
        list.hidden = count === 0 && !list.querySelector('[data-live-product]:not([hidden])');
    });
    if (units === null) {
      if (focus)
        document.querySelector<HTMLElement>('#customer-products')?.focus({ preventScroll: true });
      return;
    }
  }
  if (node.dataset.orderModeEnabled === '0') return;
  const action = node.querySelector<HTMLElement>('[data-live-buy]');
  const lostFocus = unavailable && action?.contains(document.activeElement);
  if (action) action.hidden = unavailable;
  if (node.matches('li')) {
    const submit = action?.querySelector<HTMLButtonElement>('button[type=submit]');
    if (submit) submit.disabled = unavailable;
    node.classList.toggle('noctiva-unavailable', unavailable);
    let status = node.querySelector<HTMLElement>('[data-live-sold]');
    if (unavailable && !status) {
      status = document.createElement('span');
      status.dataset.liveSold = '';
      status.className = 'client-sold-out';
      status.textContent = 'Agotado';
      node.querySelector('.client-quick')?.append(status);
    } else if (!unavailable) status?.remove();
    if (document.body.classList.contains('customer-noctiva')) {
      let stock = node.querySelector<HTMLElement>('[data-live-stock]');
      if (units !== null && units > 0 && units <= 5) {
        if (!stock) {
          stock = document.createElement('span');
          stock.className = 'noctiva-low-stock';
          stock.dataset.liveStock = '';
          node.querySelector('.catalog-caption')?.append(stock);
        }
        stock.textContent = stockCopy(units);
      } else stock?.remove();
    }
    if (lostFocus) node.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
  } else {
    const status = node.querySelector<HTMLElement>('[data-live-sold]'),
      badge = node.querySelector('[data-product-stock]');
    const max = node.querySelector('#noctiva-product-max'),
      qty = node.querySelector<HTMLInputElement>('[name=quantity]');
    if (status) {
      status.hidden = !unavailable;
      status.textContent =
        units === null ? 'Este producto ya no está disponible.' : 'Agotado por ahora.';
    }
    if (badge) badge.textContent = units === null ? 'Retirado' : stockCopy(units);
    if (max)
      max.textContent = unavailable
        ? 'Sin unidades disponibles'
        : 'Máximo ' + units + ' ' + (units === 1 ? 'disponible' : 'disponibles');
    if (qty) {
      qty.max = String(Math.max(1, units ?? 0));
      qty.disabled = unavailable;
      if (!unavailable && qty.valueAsNumber > (units ?? 0)) qty.value = String(units);
      qty.dispatchEvent(new Event('input', { bubbles: true }));
    }
    for (const button of node.querySelectorAll<HTMLButtonElement>('[data-quantity]'))
      if (unavailable) button.disabled = true;
    const submit = action?.querySelector<HTMLButtonElement>('button[type=submit]');
    if (submit) submit.disabled = unavailable;
    if (lostFocus) {
      const heading = node.querySelector<HTMLElement>('h1');
      heading?.setAttribute('tabindex', '-1');
      heading?.focus({ preventScroll: true });
    }
  }
}

type AvailabilityState = {
  version: number;
  products: { id: string; sale_units: number }[];
  extras: { id: string; sold_out: number }[];
};
type AvailabilityChange = {
  id: string;
  version: number;
  entidad: 'producto' | 'extra';
  entidadId: string;
  estado: 'disponible' | 'agotado' | 'retirado';
  stock?: number;
};
type AvailabilityDelta = { version: number; changes: AvailabilityChange[] };
type CartReconciliation = (
  message: (key: string, copy: AvailabilityNotice) => void,
  signal: AbortSignal,
) => Promise<void>;
function trackAvailability(
  options: { signal: AbortSignal },
  busy: () => boolean,
  reconcileCart: CartReconciliation,
) {
  const root = document.querySelector<HTMLElement>('[data-workspace]');
  if (
    !root?.dataset.workspace ||
    !root.querySelector('[data-live-product],[data-order-mode-product],#customer-products') ||
    typeof fetch !== 'function'
  )
    return;
  const url = new URL(root.dataset.workspace + '/disponibilidad', location.origin);
  const hidden = () => document.visibilityState === 'hidden';
  const products = [...root.querySelectorAll<HTMLElement>('[data-live-product]')];
  const detail = products.find((el) => el.matches('article'));
  const tiles = [...(detail?.querySelectorAll<HTMLInputElement>('input[data-extra]') ?? [])];
  const renderedMode = root.dataset.orderMode;
  const modeProducts = [...root.querySelectorAll<HTMLElement>('[data-order-mode-product]')];
  const query = new URLSearchParams(
    (modeProducts.length
      ? modeProducts.map((el) => el.dataset.orderModeProduct!)
      : products.map((el) => el.dataset.liveProduct!)
    ).map((id) => ['id', id]),
  );
  const enabled = modeProducts
    .filter((el) => el.dataset.orderModeEnabled === '1')
    .map((el) => el.dataset.orderModeProduct!)
    .sort()
    .join(',');
  if (detail) query.set('detalle', detail.dataset.liveProduct!);
  const point = new URL(location.href).searchParams.get('punto');
  if (point) query.set('punto', point);
  const announced = new Set<string>();
  let version: number | undefined,
    cartPending = false,
    needSnapshot = false;
  let timer = 0,
    request: AbortController | undefined,
    suspended = false,
    offline = false,
    away = false,
    misses = 0,
    rerun = false;
  const ready = () => !options.signal.aborted && !suspended && !offline && !away && !hidden();
  const schedule = (delay?: number) => {
    clearTimeout(timer);
    if (ready())
      timer = window.setTimeout(
        poll,
        delay ?? (misses ? Math.min(60000, 12000 * 2 ** misses) : 9000 + Math.random() * 6000),
      );
  };
  const notices = new Map<string, AvailabilityNotice>();
  const notified = new Map<string, number>();
  const inform = () => {
    if (!notices.size) return;
    const all = [...notices].filter(([key]) => notified.get(key) !== version);
    notices.clear();
    if (!all.length) return;
    for (const [key] of all) if (version !== undefined) notified.set(key, version);
    if (notified.size > 128)
      for (const key of [...notified.keys()].slice(0, notified.size - 128)) notified.delete(key);
    const copies = all.map(([, copy]) => copy);
    const notice = document.createElement('p');
    notice.dataset.noticeOnly = '';
    notice.dataset.noticeTone = 'success';
    notice.dataset.availabilityNotice = '';
    notice.setAttribute('role', 'status');
    const copy = document.createElement('span');
    copy.dataset.availabilityCopy = '';
    const translated = availabilityVariants(copies);
    copy.dataset.i18nVariants = JSON.stringify(translated);
    copy.textContent = translated.es;
    notice.append(copy);
    (root.querySelector('dialog[open] [data-cart-body]') ?? root).append(notice);
  };
  const message = (key: string, copy: AvailabilityNotice) => {
    const prior = notices.get(key);
    if (!prior) notices.set(key, copy);
    else if (copy.cart) notices.set(key, prior.selected ? { ...prior, cart: true } : copy);
  };
  function apply(data: AvailabilityState | AvailabilityDelta) {
    const snapshot = 'products' in data;
    const ps = new Map<string, number | null>();
    const xs = new Map<string, number | null>();
    if (snapshot) {
      for (const row of products) ps.set(row.dataset.liveProduct!, null);
      for (const input of tiles) xs.set(input.value, null);
      for (const row of data.products) ps.set(row.id, row.sale_units);
      for (const row of data.extras) xs.set(row.id, row.sold_out);
    } else {
      // One resulting state per entity. Advancing the cursor makes repeat delivery harmless.
      const watermark = version ?? -1;
      for (const e of data.changes) {
        if (e.version <= watermark) continue;
        if (e.entidad === 'producto')
          ps.set(
            e.entidadId,
            e.estado === 'retirado' ? null : e.estado === 'agotado' ? 0 : (e.stock ?? null),
          );
        else xs.set(e.entidadId, e.estado === 'retirado' ? null : e.estado === 'agotado' ? 1 : 0);
      }
    }
    for (const node of products) {
      const id = node.dataset.liveProduct!;
      if (!ps.has(id)) continue;
      const units = ps.get(id) ?? null;
      const before = node.dataset.liveUnits;
      if (before === (units === null ? 'retirado' : String(units))) continue;
      const key = 'producto:' + id,
        name = node.dataset.liveName ?? 'El producto';
      const qty = node.querySelector<HTMLInputElement>('[name=quantity]')?.valueAsNumber ?? 0;
      patchProduct(node, units);
      if (units === null) message(key, { name, entity: 'producto', kind: 'removed' });
      else if (node.dataset.orderModeEnabled === '0') continue;
      else if (units === 0 && Number(before) > 0) {
        announced.add(key);
        message(key, { name, entity: 'producto', kind: 'soldOut' });
      } else if (units > 0 && announced.delete(key))
        message(key, { name, entity: 'producto', kind: 'restored' });
      else if (units > 0 && qty > units)
        message(key, { name, entity: 'producto', kind: 'adjusted', units });
    }
    if (!detail || detail.dataset.liveUnits === 'retirado') return;
    let changed = false;
    for (const input of tiles) {
      if (!xs.has(input.value)) continue;
      const tile = input.closest('label');
      if (!tile) continue;
      const state = xs.get(input.value) ?? null,
        key = 'extra:' + input.value;
      const retired = tile.dataset.liveExtraRetired === 'true';
      if (
        (state === null && retired) ||
        (state !== null && !retired && input.disabled === (state === 1))
      )
        continue;
      const picked = input.checked,
        focus = state !== 0 && tile.contains(document.activeElement);
      const label = input.dataset.extraLabel ?? tile.title ?? '';
      const name = label;
      changed = true;
      tile.dataset.liveExtraRetired = String(state === null);
      input.disabled = state !== 0;
      if (state !== 0) input.checked = false;
      if (state === null) {
        setRetired(tile, true);
        message(key, { name, entity: 'extra', kind: 'removed', selected: picked });
      } else {
        setRetired(tile, false);
        tile.setAttribute('aria-disabled', String(state === 1));
        const flag = tile.querySelector('[data-extra-sold-out]');
        if (state === 1) {
          if (!flag) {
            const tag = document.createElement('small');
            tag.dataset.extraSoldOut = '';
            tag.textContent = 'Agotado';
            (tile.querySelector('.client-extra-tile-content') ?? tile).append(tag);
          }
          if (!retired) {
            announced.add(key);
            message(key, { name, entity: 'extra', kind: 'soldOut', selected: picked });
          }
        } else {
          flag?.remove();
          if (announced.delete(key)) message(key, { name, entity: 'extra', kind: 'restored' });
        }
      }
      if (focus)
        detail
          .querySelector<HTMLElement>('[name=quantity]:not(:disabled)')
          ?.focus({ preventScroll: true });
    }
    if (changed)
      detail.querySelector('[name=quantity]')?.dispatchEvent(new Event('input', { bubbles: true }));
  }
  async function poll() {
    if (!ready()) return;
    if (request) {
      rerun = true;
      return;
    }
    if (busy()) {
      schedule(750);
      return;
    }
    const current = (request = new AbortController());
    const cancel = () => current.abort();
    const timeout = window.setTimeout(cancel, 5000);
    options.signal.addEventListener('abort', cancel, { once: true });
    if (version !== undefined && !needSnapshot) query.set('version', String(version));
    else query.delete('version');
    url.search = query.toString();
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'same-origin',
        mode: 'same-origin',
        redirect: 'error',
        signal: current.signal,
      });
      if (!ready() || current.signal.aborted) return;
      if (response.status === 401) {
        suspended = true;
        return;
      }
      const currentMode = response.headers.get('X-Order-Mode');
      const currentEnabled = response.headers.get('X-Digital-Products');
      if (
        renderedMode &&
        currentMode &&
        (currentMode !== renderedMode ||
          (modeProducts.length > 0 && currentEnabled !== null && currentEnabled !== enabled))
      ) {
        if (busy()) {
          rerun = true;
          return;
        }
        // Ordering controls changed administratively; reload once to render the new policy.
        suspended = true;
        location.reload();
        return;
      }
      if (response.status !== 304) {
        if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json'))
          throw new Error('Disponibilidad no confirmada');
        const data = (await response.json()) as AvailabilityState | AvailabilityDelta;
        if (!ready() || current.signal.aborted) return;
        if (busy()) {
          rerun = true;
          return;
        }
        if (!data || !Number.isSafeInteger(data.version) || data.version < 0)
          throw new Error('Versión no válida');
        if (
          version === undefined ||
          data.version > version ||
          (needSnapshot && data.version === version)
        ) {
          if ('products' in data) {
            if (
              !Array.isArray(data.products) ||
              !Array.isArray(data.extras) ||
              data.products.some(
                (x) =>
                  typeof x.id !== 'string' ||
                  !Number.isSafeInteger(x.sale_units) ||
                  x.sale_units < 0,
              ) ||
              data.extras.some(
                (x) => typeof x.id !== 'string' || (x.sold_out !== 0 && x.sold_out !== 1),
              )
            )
              throw new Error('Estado no válido');
          } else if (
            !Array.isArray(data.changes) ||
            data.changes.some(
              (x) =>
                !x ||
                typeof x.id !== 'string' ||
                typeof x.entidadId !== 'string' ||
                !Number.isSafeInteger(x.version) ||
                x.version > data.version ||
                (x.entidad !== 'producto' && x.entidad !== 'extra') ||
                !['disponible', 'agotado', 'retirado'].includes(x.estado) ||
                (x.entidad === 'producto' &&
                  x.estado === 'disponible' &&
                  (!Number.isSafeInteger(x.stock) || x.stock! <= 0)),
            )
          )
            throw new Error('Cambios no válidos');
          if (
            !('products' in data) &&
            detail?.dataset.liveUnits === 'retirado' &&
            data.changes.some(
              (change) =>
                change.entidad === 'producto' &&
                change.entidadId === detail.dataset.liveProduct &&
                change.estado !== 'retirado',
            )
          ) {
            // Extra events are scoped to a live detail and can have been omitted while it was retired.
            needSnapshot = true;
            rerun = true;
            return;
          }
          apply(data);
          version = data.version;
          cartPending = true;
          needSnapshot = false;
        }
      }
      if (cartPending && !busy()) {
        await reconcileCart(message, current.signal);
        cartPending = false;
      }
      misses = 0;
    } catch {
      if (ready() && !offline) misses = Math.min(3, misses + 1);
    } finally {
      clearTimeout(timeout);
      options.signal.removeEventListener('abort', cancel);
      request = undefined;
      if (ready()) inform();
      if (rerun) {
        rerun = false;
        schedule(0);
      } else schedule();
    }
  }
  function pause() {
    clearTimeout(timer);
    rerun = false;
    request?.abort();
  }
  function resume() {
    if (ready()) {
      if (request) rerun = true;
      else schedule(0);
    }
  }
  options.signal.addEventListener('abort', pause, { once: true });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (hidden()) pause();
      else resume();
    },
    options,
  );
  window.addEventListener(
    'offline',
    () => {
      offline = true;
      pause();
    },
    options,
  );
  window.addEventListener(
    'online',
    () => {
      offline = false;
      resume();
    },
    options,
  );
  window.addEventListener(
    'pagehide',
    () => {
      away = true;
      pause();
    },
    options,
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) {
        away = false;
        resume();
      }
    },
    options,
  );
  schedule(0);
}
// Keep only a display preference in this tab, never alter its delivery or order state.
const pickupSessionFallback = new Map<string, string>();
function pickupSessionValue(key: string) {
  try {
    return sessionStorage.getItem(key) ?? pickupSessionFallback.get(key);
  } catch {
    return pickupSessionFallback.get(key);
  }
}
function setPickupSessionValue(key: string, value: string) {
  pickupSessionFallback.set(key, value);
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* Allow in-document navigation when storage is disabled. */
  }
}
function mountCustomerControls() {
  paintProductBadges();
  pageListeners?.abort();
  pageListeners = new AbortController();
  const options = { signal: pageListeners.signal };
  const infoButton = document.querySelector<HTMLButtonElement>('[data-open-store-info]');
  const infoDialog = document.querySelector<HTMLDialogElement>('#client-store-info');
  if (infoButton && infoDialog) {
    infoButton.addEventListener(
      'click',
      () => {
        const hero = infoButton.closest('.client-hero');
        for (const [from, to] of [
          ['.client-shop-name', '[data-store-info-name]'],
          ['.store-subtitle', '[data-store-info-tagline]'],
        ]) {
          const target = infoDialog.querySelector<HTMLElement>(to);
          if (target)
            target.textContent = hero?.querySelector(from)?.textContent ?? target.textContent;
        }
        const image = infoDialog.querySelector<HTMLImageElement>('[data-store-info-image]');
        const tone = document.body.classList.contains('light') ? 'day' : 'night';
        const original = hero?.querySelector<HTMLImageElement>('img.hero.' + tone);
        if (image) {
          image.hidden =
            !original || original.hidden || getComputedStyle(original).display === 'none';
          if (original && !image.hidden) image.src = original.currentSrc || original.src;
        }
        if (!infoDialog.open) infoDialog.showModal();
      },
      options,
    );
    infoDialog
      .querySelector<HTMLButtonElement>('[data-close-store-info]')
      ?.addEventListener('click', () => infoDialog.close(), options);
    infoDialog.addEventListener('close', () => infoButton.focus({ preventScroll: true }), options);
  }
  const pickupBanner = document.querySelector<HTMLElement>('[data-pickup-banner]');
  const point = pickupBanner?.dataset.pickupBanner;
  if (pickupBanner && point) {
    const key = 'pide-paga:pickup-dismissed:' + point;
    const receipt = pickupBanner.dataset.pickupReceipt;
    if (receipt) {
      const seen = 'pide-paga:pickup-receipt:' + receipt;
      if (!pickupSessionValue(seen)) {
        setPickupSessionValue(seen, '1');
        setPickupSessionValue(key, '0');
      }
    }
    const hideDismissed = () => {
      if (pickupSessionValue(key) === '1') pickupBanner.remove();
    };
    hideDismissed();
    window.addEventListener('pageshow', hideDismissed, options);
    pickupBanner.querySelector<HTMLButtonElement>('[data-close-pickup-banner]')?.addEventListener(
      'click',
      () => {
        setPickupSessionValue(key, '1');
        pickupBanner.remove();
        (
          document.getElementById('customer-products') ??
          document.querySelector<HTMLElement>('main')
        )?.focus({ preventScroll: true });
      },
      options,
    );
  }
  const dialog = document.querySelector<HTMLDialogElement>('#customer-cart');
  const open = document.querySelector<HTMLAnchorElement>('[data-open-cart]');
  const close = document.querySelectorAll<HTMLAnchorElement>('[data-close-cart]');
  const status = document.querySelector<HTMLElement>('[data-cart-message]');
  const cartBody = dialog?.querySelector<HTMLElement>('[data-cart-body]');
  const selectedDelivery = () =>
    cartBody?.querySelector<HTMLSelectElement | HTMLInputElement>(
      '#checkout-point,[data-delivery-option]:checked',
    );
  const focusDelivery = () =>
    cartBody?.querySelector<HTMLElement>('#checkout-point,[data-delivery-option]');
  function updateHomeAddress(event?: Event) {
    const delivery = selectedDelivery();
    const payment = cartBody?.querySelector<HTMLSelectElement>('#checkout-payment');
    const cash = payment?.querySelector<HTMLOptionElement>('option[value=cash]');
    if (cash && payment) {
      cash.disabled = !delivery?.value;
      if (cash.disabled && payment.value === 'cash') payment.value = '';
    }
    const address = cartBody?.querySelector<HTMLInputElement>('#checkout-address');
    if (!address) return;
    address.required = delivery?.value === 'domicilio';
    address.disabled = !address.required;
    const fee = cartBody?.querySelector<HTMLElement>('[data-shipping]');
    const total = cartBody?.querySelector<HTMLElement>('[data-full-cart-total]');
    const subtotal = Number(cartBody?.querySelector<HTMLInputElement>('input[name=total]')?.value);
    if (fee && total && Number.isSafeInteger(subtotal)) {
      const threshold = Number(fee.dataset.freeFrom),
        cost =
          address.required && !(threshold > 0 && subtotal >= threshold)
            ? Number(fee.dataset.fee)
            : 0;
      const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
      fee.textContent = euro.format(cost / 100);
      total.textContent = euro.format((subtotal + cost) / 100);
      const feeInput = cartBody?.querySelector<HTMLInputElement>('input[name=envio]');
      if (feeInput) feeInput.value = String(cost);
      const submitTotal = cartBody?.querySelector<HTMLElement>('[data-checkout-submit-total]');
      if (submitTotal) submitTotal.textContent = euro.format((subtotal + cost) / 100);
    }
    const field = address.closest<HTMLElement>('[data-home-address]');
    if (field) field.hidden = !address.required;
    const missing = address.required && !address.value.trim();
    address.setCustomValidity(missing ? 'Indica la dirección para la entrega a domicilio.' : '');
    if (!missing && (event || !address.hasAttribute('aria-invalid'))) {
      cartBody?.querySelector('[data-address-error]')?.remove();
      address.removeAttribute('aria-invalid');
      address.setAttribute('aria-describedby', 'home-address-help');
    }
  }
  cartBody?.addEventListener(
    'change',
    (event) => {
      updateHomeAddress(event);
      const delivery = event.target;
      if (
        ((delivery instanceof HTMLSelectElement && delivery.id === 'checkout-point') ||
          (delivery instanceof HTMLInputElement &&
            delivery.hasAttribute('data-delivery-option'))) &&
        delivery.value
      ) {
        const error = cartBody.querySelector<HTMLElement>('#checkout-point-error');
        if (error) {
          error.hidden = true;
          error.textContent = '';
        }
        cartBody
          .querySelectorAll('#checkout-point,[data-delivery-option]')
          .forEach((node) => node.removeAttribute('aria-invalid'));
      }
    },
    options,
  );
  cartBody?.addEventListener('input', updateHomeAddress, options);
  cartBody?.addEventListener(
    'invalid',
    (event) => {
      const address = event.target;
      if (
        (address instanceof HTMLSelectElement &&
          address.id === 'checkout-point' &&
          !address.value) ||
        (address instanceof HTMLInputElement &&
          address.hasAttribute('data-delivery-option') &&
          !selectedDelivery())
      ) {
        const error = cartBody.querySelector<HTMLElement>('#checkout-point-error');
        if (!error) return;
        event.preventDefault();
        error.textContent = 'Elige un punto de entrega para continuar.';
        error.hidden = false;
        const first = focusDelivery();
        first?.setAttribute('aria-invalid', 'true');
        if (first !== document.activeElement) first?.focus();
        return;
      }
      if (
        !(address instanceof HTMLInputElement) ||
        address.id !== 'checkout-address' ||
        !address.required ||
        address.value.trim()
      )
        return;
      const field = address.closest<HTMLElement>('[data-home-address]');
      if (!field) return;
      event.preventDefault();
      cartBody?.querySelector('[data-address-error]')?.remove();
      const error = document.createElement('p');
      error.className = 'notice error';
      error.dataset.addressError = '';
      error.dataset.noticeOnly = '';
      error.setAttribute('role', 'alert');
      error.textContent = 'Indica la dirección para la entrega a domicilio.';
      address.after(error);
      address.setAttribute('aria-invalid', 'true');
      address.focus();
    },
    { ...options, capture: true },
  );
  updateHomeAddress();
  function showCart() {
    if (!dialog?.showModal) return false;
    if (dialog.open) {
      if (dialog.matches(':modal')) return true;
      dialog.removeAttribute('open');
    }
    dialog.showModal();
    return true;
  }
  if (dialog && open) {
    open.addEventListener(
      'click',
      (e) => {
        if (open.getAttribute('aria-disabled') === 'true' || showCart()) e.preventDefault();
      },
      options,
    );
    close.forEach((link) =>
      link.addEventListener(
        'click',
        (e) => {
          if (dialog.matches(':modal')) {
            e.preventDefault();
            dialog.close();
          }
        },
        options,
      ),
    );
    dialog.addEventListener('close', () => open.focus(), options);
    if (dialog.dataset.autoOpen !== undefined && showCart()) {
      dialog.querySelector<HTMLElement>('[aria-invalid=true]')?.focus({ preventScroll: true });
    }
  }
  function refreshCart(data: { cart?: string; count?: string; total?: string }) {
    if (
      !cartBody ||
      typeof data.cart !== 'string' ||
      typeof data.count !== 'string' ||
      typeof data.total !== 'string'
    )
      return false;
    const delivery = selectedDelivery()?.value;
    const oldTakeawayPoint = cartBody.querySelector<HTMLInputElement>(
      'input[name=takeaway_point]',
    )?.value;
    const address = cartBody.querySelector<HTMLInputElement>('#checkout-address')?.value;
    // The response is same-origin server-rendered HTML; customer/catalog text is escaped.
    cartBody.innerHTML = data.cart;
    const selection = cartBody.querySelector<HTMLSelectElement>('#checkout-point');
    const sameTakeaway =
      delivery !== 'para-llevar' ||
      (!!oldTakeawayPoint &&
        cartBody.querySelector<HTMLInputElement>('input[name=takeaway_point]')?.value ===
          oldTakeawayPoint);
    if (!sameTakeaway) {
      if (selection) selection.value = '';
      cartBody.querySelectorAll<HTMLInputElement>('[data-delivery-option]').forEach((input) => {
        input.checked = false;
      });
    }
    const radio = [...cartBody.querySelectorAll<HTMLInputElement>('[data-delivery-option]')].find(
      (input) => input.value === delivery,
    );
    if (
      delivery &&
      sameTakeaway &&
      (radio ||
        (selection && Array.from(selection.options).some((option) => option.value === delivery)))
    ) {
      if (radio) radio.checked = true;
      else if (selection) selection.value = delivery;
      const field = cartBody.querySelector<HTMLInputElement>('#checkout-address');
      if (field && address !== undefined) field.value = address;
    }
    updateHomeAddress();
    for (const node of document.querySelectorAll('[data-cart-count]'))
      node.textContent = data.count;
    const cartUnits = Number.parseInt(data.count, 10);
    for (const node of document.querySelectorAll('[data-cart-badge]')) {
      node.textContent = String(cartUnits);
      node.closest<HTMLElement>('.client-cart-badge')?.toggleAttribute('hidden', cartUnits === 0);
    }
    for (const node of document.querySelectorAll('[data-cart-total]'))
      node.textContent = data.total;
    if (open) {
      const empty = cartUnits === 0;
      if (empty) {
        open.setAttribute('aria-disabled', 'true');
        open.tabIndex = -1;
      } else {
        open.removeAttribute('aria-disabled');
        open.removeAttribute('tabindex');
      }
    }
    cartRevision++;
    return true;
  }
  let mutating = false;
  cartBody?.addEventListener(
    'submit',
    async (e) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-cart-mutation')) return;
      if (typeof fetch !== 'function') return;
      e.preventDefault();
      if (mutating) return;
      mutating = true;
      const body = new URLSearchParams(
        [...new FormData(form, e.submitter)].map(([key, val]) => [key, String(val)]),
      );
      form.setAttribute('aria-busy', 'true');
      const report = (message: string, tone: string) => {
        cartBody.querySelector('[data-cart-mutation-feedback]')?.remove();
        const p = document.createElement('p');
        p.dataset.cartMutationFeedback = '';
        p.dataset.noticeOnly = '';
        p.setAttribute('role', tone === 'error' ? 'alert' : 'status');
        p.textContent = message;
        cartBody.prepend(p);
      };
      try {
        const response = await fetch(form.action, {
          method: 'POST',
          body,
          credentials: 'same-origin',
          mode: 'same-origin',
          referrerPolicy: 'same-origin',
          redirect: 'error',
          headers: { Accept: 'application/json' },
        });
        if (!response.headers.get('Content-Type')?.startsWith('application/json'))
          throw new Error('No JSON');
        const data = (await response.json()) as {
          message?: string;
          cart?: string;
          count?: string;
          total?: string;
        };
        if (!refreshCart(data)) throw new Error('No cart');
        const active = Array.from(
          cartBody.querySelectorAll<HTMLFormElement>('form[data-cart-mutation]'),
        ).find(
          (el) =>
            el.action === form.action &&
            el.querySelector<HTMLInputElement>('input[name=variant]')?.value ===
              body.get('variant'),
        );
        const destination =
          active &&
          Array.from(active.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).find(
            (btn) => btn.value === e.submitter?.getAttribute('value'),
          );
        (
          destination ||
          active?.querySelector<HTMLButtonElement>('button:not(:disabled)') ||
          cartBody.querySelector<HTMLButtonElement>('.cart-undo button') ||
          focusDelivery() ||
          cartBody.querySelector<HTMLElement>('.client-order-actions button:not(:disabled)') ||
          dialog?.querySelector<HTMLElement>('[data-close-cart]')
        )?.focus({ preventScroll: true });
        if (!response.ok || !cartBody.querySelector('.cart-undo'))
          report(data.message ?? 'Carrito actualizado.', response.ok ? 'success' : 'error');
      } catch {
        report('No se pudo confirmar el cambio. Revisa el carrito antes de repetirlo.', 'error');
      } finally {
        mutating = false;
        form.removeAttribute('aria-busy');
      }
    },
    options,
  );
  let adding = false;
  let cartRevision = 0;
  document.addEventListener(
    'submit',
    async (e) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement) || !dialog || !cartBody || !status) return;
      const isDetail = form.hasAttribute('data-noctiva-detail');
      if (!isDetail && form.dataset.quickAdd === undefined) return;
      e.preventDefault();
      if (
        adding ||
        form.hidden ||
        form.querySelector('button[type=submit]')?.getAttribute('aria-disabled') === 'true'
      )
        return;
      adding = true;
      const button = form.querySelector<HTMLButtonElement>('button[type=submit]');
      form.setAttribute('aria-busy', 'true');
      try {
        const r = await fetch(form.action, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new URLSearchParams(
            [...new FormData(form)].map(([key, val]) => [key, String(val)]),
          ),
        });
        if (r.redirected || !r.headers.get('Content-Type')?.includes('application/json')) {
          status.dataset.noticeTone = 'error';
          status.textContent =
            'No se pudo comprobar el carrito. Recarga la carta antes de volver a añadir.';
          return;
        }
        const data = (await r.json()) as {
          message?: string;
          cart?: string;
          count?: string;
          total?: string;
          soldOut?: boolean;
          lineUnits?: number;
          available?: number;
        };
        status.dataset.noticeTone = r.ok && data.message ? 'success' : 'error';
        status.textContent = data.message ?? 'No se pudo añadir el producto.';
        if (r.ok && button?.hasAttribute('data-noctiva-quick')) {
          const label = document.createElement('span');
          label.className = 'noctiva-quick-feedback';
          label.textContent =
            'Añadido ✓ · ' + (Number.isSafeInteger(data.lineUnits) ? data.lineUnits : 1);
          button.querySelector('.noctiva-quick-feedback')?.remove();
          button.append(label);
          window.setTimeout(() => label.remove(), 1350);
        }
        refreshCart(data);
        if (isDetail && form.isConnected) {
          const copy = form.querySelector<HTMLElement>('[data-noctiva-add-copy]');
          const done = form.querySelector<HTMLElement>('[data-noctiva-added]');
          if (r.ok && copy && done && button) {
            copy.hidden = true;
            done.hidden = false;
            button.setAttribute('aria-disabled', 'true');
            window.setTimeout(() => {
              copy.hidden = false;
              done.hidden = true;
              button.removeAttribute('aria-disabled');
            }, 2000);
          }
          if (
            !r.ok &&
            typeof data.available === 'number' &&
            Number.isSafeInteger(data.available) &&
            data.available >= 0
          ) {
            const product = form.closest<HTMLElement>('[data-live-product]');
            if (product) patchProduct(product, data.available);
          }
        } else if (data.soldOut && button) {
          const product = form.closest<HTMLElement>('[data-live-product]');
          if (product) patchProduct(product, 0);
        }
      } catch {
        status.dataset.noticeTone = 'error';
        status.textContent =
          'No se pudo comprobar el carrito. Recarga la carta antes de volver a añadir.';
      } finally {
        form.removeAttribute('aria-busy');
        adding = false;
      }
    },
    options,
  );
  for (const f of document.querySelectorAll<HTMLFormElement>('[data-detail-form]')) {
    const base = Number(f.dataset.unitCents);
    const number = f.querySelector<HTMLInputElement>('[name=quantity]');
    const sum = f.querySelector<HTMLElement>('[data-subtotal]');
    if (!number || !sum || !Number.isSafeInteger(base)) continue;
    const isNoctiva = f.hasAttribute('data-noctiva-detail');
    const format = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
    const money = (cents: number) => format.format(cents / 100);
    const set = (selector: string, value: string) => {
      const el = f.querySelector(selector);
      if (el && el.textContent !== value) el.textContent = value;
    };
    const refresh = () => {
      const units = number.valueAsNumber;
      const selected = [
        ...f.querySelectorAll<HTMLInputElement>('input[data-extra]:checked:not(:disabled)'),
      ];
      const extras = selected.reduce((n, x) => n + Number(x.dataset.extra), 0);
      const valid =
        Number.isInteger(units) &&
        units > 0 &&
        units <= Number(number.max) &&
        number.validity.valid;
      const total = valid ? money((base + extras) * units) : '—';
      sum.textContent = total;
      if (isNoctiva) {
        set('[data-summary-quantity]', valid ? String(units) : '—');
        set('[data-summary-base]', valid ? money(base * units) : '—');
        const summaryExtras = f.querySelector('[data-summary-extras]');
        if (summaryExtras) {
          const empty = selected.length === 0;
          summaryExtras.toggleAttribute('data-empty-summary', empty);
          const labels = empty
            ? 'ninguno'
            : selected
                .map((x) => {
                  try {
                    const labels = JSON.parse(x.dataset.extraLabelVariants ?? '{}');
                    const localized = labels[document.documentElement.lang];
                    if (typeof localized === 'string') return localized;
                  } catch {
                    /* use original */
                  }
                  return x.dataset.extraLabel;
                })
                .join(', ');
          if (summaryExtras.textContent !== labels) summaryExtras.textContent = labels;
        }
        set('[data-summary-extra-price]', valid ? money(extras * units) : '—');
        set('[data-summary-total]', total);
      }
      for (const btn of f.querySelectorAll<HTMLButtonElement>('[data-quantity]')) {
        btn.disabled =
          number.disabled ||
          (Number.isFinite(units) &&
            (btn.dataset.quantity === '1' ? units >= Number(number.max) : units <= 1));
      }
    };
    document.addEventListener('pide-paga:language-changed', refresh, options);
    f.addEventListener('change', refresh, options);
    f.addEventListener('input', refresh, options);
    for (const btn of f.querySelectorAll<HTMLButtonElement>('[data-quantity]')) {
      btn.addEventListener(
        'click',
        () => {
          const qty = number.valueAsNumber;
          const change = Number(btn.dataset.quantity);
          number.value = String(
            Number.isFinite(qty) ? Math.max(1, Math.min(Number(number.max), qty + change)) : 1,
          );
          refresh();
        },
        options,
      );
    }
    refresh();
  }
  const busy = () =>
    adding ||
    mutating ||
    !!cartBody?.querySelector('form[action*="/realizar-pedido"][aria-busy=true]');
  trackAvailability(options, busy, async (message, signal) => {
    const workspace = document.querySelector<HTMLElement>('[data-workspace]')?.dataset.workspace;
    if (!workspace || !cartBody) return;
    const url = new URL(workspace + '/carrito/reconciliar', location.origin);
    const point = new URLSearchParams(location.search).get('punto');
    if (point) url.searchParams.set('punto', point);
    url.searchParams.set('actualizar', '1');
    const hadCart =
      Number.parseInt(document.querySelector('[data-cart-count]')?.textContent ?? '0', 10) > 0;
    if (!hadCart) return;
    const revision = cartRevision;
    const response = await fetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin',
      mode: 'same-origin',
      redirect: 'error',
      referrerPolicy: 'same-origin',
      signal,
    });
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json'))
      throw new Error('Carrito no confirmado');
    const data = (await response.json()) as {
      cart: string;
      count: string;
      total: string;
      removed: { name: string; entity: 'producto' | 'extra'; id: string }[];
    };
    if (signal.aborted || options.signal.aborted) throw new Error('Vista inactiva');
    if (!Array.isArray(data.removed)) throw new Error('Carrito no válido');
    if (busy() || revision !== cartRevision)
      throw new Error('Carrito modificado durante la comprobación');
    const before = [...cartBody.querySelectorAll<HTMLElement>('[data-passive-cart-line]')];
    const fragment = document.createElement('template');
    fragment.innerHTML = data.cart;
    const after = [...fragment.content.querySelectorAll<HTMLElement>('[data-passive-cart-line]')];
    const key = (el: HTMLElement) =>
      JSON.stringify([el.dataset.passiveCartLine, el.dataset.cartVariant, el.dataset.cartUnits]);
    const changes =
      JSON.stringify(before.map(key).sort()) !== JSON.stringify(after.map(key).sort());
    if (!changes) return;
    const focused = cartBody.contains(document.activeElement);
    const scroll = dialog?.scrollTop ?? 0;
    if (!refreshCart(preserveCartPrices(cartBody, data))) throw new Error('Carrito no válido');
    if (dialog) dialog.scrollTop = scroll;
    if (focused)
      (focusDelivery() ?? dialog?.querySelector<HTMLElement>('[data-close-cart]'))?.focus({
        preventScroll: true,
      });
    const remaining = new Set(after.map((el) => el.dataset.passiveCartLine));
    for (const row of data.removed) {
      const label =
        row.entity === 'extra' && row.name === 'Extra'
          ? (before
              .flatMap((el) => [...el.querySelectorAll<HTMLElement>('[data-cart-extra-price]')])
              .find((el) => el.dataset.cartExtraPrice === row.id)
              ?.closest<HTMLElement>('[title]')?.title ?? row.name)
          : row.name;
      message(row.entity + ':' + row.id, {
        name: label,
        entity: row.entity,
        kind: 'removed',
        cart: true,
      });
    }
    for (const line of before) {
      const id = line.dataset.passiveCartLine;
      const name = line.querySelector('.cart-line-info strong')?.textContent?.trim();
      if (id && name && !remaining.has(id))
        message('producto:' + id, { name, entity: 'producto', kind: 'removed', cart: true });
    }
  });
}
document.addEventListener('pide-paga:workspace-changing', () => pageListeners?.abort());
document.addEventListener('pide-paga:workspace-changed', mountCustomerControls);
mountCustomerControls();
