import { focusSettingsField, settingsField } from './settings-focus.js';
import {
  isLocalTime,
  overlappingExceptionTail,
  overlappingWeeklyStart,
  rangeLabel,
  rangesOverlap,
  validRange,
} from './domain/hours-range.js';
import { updatePaymentPreview } from './settings-payment-copy.js';
import { setupContactUX, refreshContactTeamSummary } from './settings-contact-browser.js';
import { setupInvitationLinkOwner } from './settings-team-invitation-browser.js';
import {
  currentHoursLanguage,
  hoursText,
  setupHoursVisual,
} from './settings-hours-presentation.js';

let mount: AbortController | undefined;
function setup() {
  mount?.abort();
  const form = document.querySelector<HTMLFormElement>('form[data-store-settings]');
  if (!form) return;
  mount = new AbortController();
  const options = { signal: mount.signal };
  const radius = form.querySelector<HTMLInputElement>('[name=radius_km]')!;
  const delivery = form.querySelector<HTMLInputElement>('[name=home_delivery]')!;
  const lat = form.querySelector<HTMLInputElement>('[name=latitude]')!;
  const lng = form.querySelector<HTMLInputElement>('[name=longitude]')!;
  const address = form.querySelector<HTMLInputElement>('[name=address]')!;
  const output = form.querySelector<HTMLOutputElement>('output[for=store-radius]')!;
  const schematic = form.querySelector<HTMLElement>('[data-map-schematic]')!;
  const link = form.querySelector<HTMLAnchorElement>('[data-store-map-link]')!;
  const load = form.querySelector<HTMLButtonElement>('[data-load-store-map]');
  const auto = form.hasAttribute('data-noctiva-settings');
  // The browser validates multiple fields in one pass. Focus only the first.
  let firstNativeError: HTMLElement | undefined;
  form.addEventListener(
    'invalid',
    (event) => {
      if (!(event.target instanceof HTMLElement)) return;
      if (firstNativeError) {
        event.preventDefault();
        return;
      }
      firstNativeError = event.target;
      focusSettingsField(firstNativeError);
      queueMicrotask(() => {
        firstNativeError = undefined;
      });
    },
    { ...options, capture: true },
  );
  const storeSlug = new URL(form.action, location.href).pathname.split('/')[2];
  const find = form.querySelector<HTMLButtonElement>('[data-map-find]');
  let requestedAddress: string | undefined;
  let frame: HTMLIFrameElement | undefined;
  const feedback = form.querySelector<HTMLElement>('[data-store-map-feedback]');
  let ready = false;
  let timer: number | undefined;
  const clearWait = () => {
    window.clearTimeout(timer);
    timer = undefined;
  };
  function showFallback() {
    clearWait();
    frame?.remove();
    frame = undefined;
    ready = false;
    schematic.hidden = false;
    if (find) find.hidden = true;
    if (load) {
      load.hidden = false;
      load.disabled = false;
      load.textContent = 'Reintentar Google Maps';
    }
    if (feedback)
      feedback.textContent =
        'No se pudo cargar Google Maps. Puedes reintentar o introducir las coordenadas.';
  }
  options.signal.addEventListener('abort', clearWait, { once: true });
  const number = (s: string, limit: number) =>
    s.trim() &&
    Number.isFinite(Number(s.replace(',', '.'))) &&
    Math.abs(Number(s.replace(',', '.'))) <= limit
      ? Number(s.replace(',', '.'))
      : null;
  function refresh(fit = false) {
    const y = number(lat.value, 90),
      x = number(lng.value, 180),
      km = Number(radius.value);
    const coordinate = y !== null && x !== null;
    output.value = km + ' km';
    schematic
      .querySelector('.store-map-radius')
      ?.setAttribute('r', String(Math.min(83, Math.max(3, km * 2.6))));
    const args = new URLSearchParams({
      api: '1',
      query: coordinate ? y + ',' + x : address.value.trim() || 'Reus',
    });
    link.href = 'https://www.google.com/maps/search/?' + args;
    if (ready)
      frame?.contentWindow?.postMessage(
        {
          kind: 'pide-paga-map-state',
          position: coordinate ? { lat: y, lng: x } : null,
          radius: delivery.checked ? km * 1000 : 0,
          fit,
        },
        '*',
      );
  }
  const radiusNumber = form.querySelector<HTMLInputElement>('[data-radius-number]');
  radius.addEventListener(
    'input',
    () => {
      if (radiusNumber && radiusNumber.valueAsNumber !== Number(radius.value))
        radiusNumber.value = radius.value;
      refresh();
    },
    options,
  );
  radiusNumber?.addEventListener(
    'input',
    () => {
      if (!radiusNumber.validity.valid) return;
      radius.value = radiusNumber.value;
      radius.dispatchEvent(new Event('input', { bubbles: true }));
      refresh(true);
    },
    options,
  );
  radius.addEventListener('change', () => refresh(true), options);
  delivery.addEventListener('change', () => refresh(true), options);
  for (const field of [lat, lng]) field.addEventListener('change', () => refresh(true), options);
  address.addEventListener('input', () => refresh(), options);
  find?.addEventListener(
    'click',
    () => {
      if (!ready || !frame) return;
      if (!address.value.trim()) {
        if (feedback)
          feedback.textContent =
            'Para activar el reparto, indica la dirección y sitúa la tienda en el mapa o introduce sus coordenadas.';
        focusSettingsField(address);
        return;
      }
      requestedAddress = address.value.trim();
      if (feedback) feedback.textContent = 'Buscando la dirección en Google Maps.';
      frame.contentWindow?.postMessage(
        { kind: 'pide-paga-map-find', address: requestedAddress },
        '*',
      );
    },
    options,
  );
  window.addEventListener(
    'message',
    (event) => {
      if (
        event.origin !== 'null' ||
        !frame ||
        event.source !== frame.contentWindow ||
        !event.data ||
        typeof event.data !== 'object'
      )
        return;
      if (event.data.kind === 'pide-paga-map-ready') {
        clearWait();
        ready = true;
        schematic.hidden = true;
        frame.removeAttribute('data-map-loading');
        if (load) {
          load.textContent = 'Google Maps cargado';
          load.hidden = auto;
        }
        if (find) find.hidden = false;
        if (feedback) feedback.textContent = '';
        refresh(true);
      } else if (event.data.kind === 'pide-paga-map-error') showFallback();
      else if (
        event.data.kind === 'pide-paga-map-not-found' &&
        ready &&
        event.data.address === requestedAddress &&
        requestedAddress === address.value.trim()
      ) {
        if (feedback)
          feedback.textContent =
            'No se encontró la dirección. Sitúa el pin en el mapa o indica las coordenadas.';
        focusSettingsField(address);
      } else if (
        ready &&
        (event.data.kind === 'pide-paga-map-pin' ||
          (event.data.kind === 'pide-paga-map-found' &&
            event.data.address === requestedAddress &&
            requestedAddress === address.value.trim()))
      ) {
        const y = event.data.lat,
          x = event.data.lng;
        if (
          typeof y === 'number' &&
          typeof x === 'number' &&
          Number.isFinite(y) &&
          Number.isFinite(x) &&
          Math.abs(y) <= 90 &&
          Math.abs(x) <= 180
        ) {
          lat.value = y.toFixed(7);
          lng.value = x.toFixed(7);
          if (event.data.kind === 'pide-paga-map-found' && feedback)
            feedback.textContent = 'Dirección situada en el mapa.';
          lat.dispatchEvent(new Event('input', { bubbles: true }));
          refresh(event.data.kind === 'pide-paga-map-found');
        }
      }
    },
    options,
  );
  function loadMap() {
    if (!load || frame) return;
    frame = document.createElement('iframe');
    frame.title = 'Google Maps · Ubicación de la tienda';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'origin';
    frame.setAttribute('data-map-loading', '');
    frame.src = '/mapa-ajustes?' + new URLSearchParams({ tienda: storeSlug });
    schematic.before(frame);
    load.disabled = true;
    load.hidden = auto;
    load.textContent = 'Cargando Google Maps…';
    if (feedback) feedback.textContent = 'El esquema seguirá visible mientras se carga el mapa.';
    timer = window.setTimeout(showFallback, 16000);
  }
  load?.addEventListener('click', loadMap, options);
  if (auto) {
    const deliveryConfig = form.querySelector<HTMLDetailsElement>('[data-delivery-config]');
    if (!deliveryConfig || deliveryConfig.open) loadMap();
    deliveryConfig?.addEventListener(
      'toggle',
      () => {
        if (deliveryConfig.open && load && !frame && !load.disabled && load.hidden) loadMap();
      },
      options,
    );
  }
  setupHours(form, options);
  setupNoctivaSettings(form, options);
  setupHoursVisual(form, options);
  if (!auto) {
    form.addEventListener('input', () => refreshContactFields(form), options);
    form.addEventListener('change', () => refreshContactFields(form), options);
    form.addEventListener(
      'submit',
      (event) => {
        const field = refreshContactFields(form);
        if (field) {
          event.preventDefault();
          event.stopImmediatePropagation();
          focusSettingsField(field);
        }
      },
      { ...options, capture: true },
    );
  }
  refresh();
  // A 422 response can replace the workspace; defer until its focus restoration ends.
  const failedName = form.dataset.settingsErrorField;
  if (failedName)
    queueMicrotask(() => {
      const field = settingsField(form, failedName, Number(form.dataset.settingsErrorIndex) || 0);
      if (options.signal.aborted || !field) return;
      const paymentGroup = field.closest<HTMLElement>('[data-payment-fields]');
      if (paymentGroup) paymentGroup.hidden = false;
      field.setAttribute('aria-invalid', 'true');
      if (document.getElementById('settings-server-error'))
        field.setAttribute(
          'aria-describedby',
          [field.getAttribute('aria-describedby'), 'settings-server-error']
            .filter(Boolean)
            .join(' '),
        );
      focusSettingsField(field);
    });
}

function settingsPaymentValidator(form: HTMLFormElement, options: AddEventListenerOptions) {
  const root = form.querySelector<HTMLElement>('[data-settings-payments]')!;
  const present = root.querySelector<HTMLInputElement>('[name=payment_present]')!;
  const phone = root.querySelector<HTMLInputElement>('[name=payment_phone]')!;
  const iban = root.querySelector<HTMLInputElement>('[name=payment_iban]')!;
  const cash = root.querySelector<HTMLInputElement>('[name=payment_cash]')!;
  const error = root.querySelector<HTMLElement>('[data-payment-error]')!;
  const names: Record<string, string> = {
    bizum: 'Bizum',
    cash: 'Efectivo',
    transfer: 'Transferencia',
  };
  root.addEventListener(
    'change',
    () => {
      present.value = '1';
    },
    options,
  );
  root.addEventListener(
    'input',
    () => {
      present.value = '1';
    },
    options,
  );
  function ibanIsValid(value: string) {
    if (
      !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value) ||
      (value.startsWith('ES') && value.length !== 24)
    )
      return false;
    let r = 0;
    for (const c of value.slice(4) + value.slice(0, 4))
      r = (r * (c >= 'A' ? 100 : 10) + (c >= 'A' ? c.charCodeAt(0) - 55 : Number(c))) % 97;
    return r === 1;
  }
  return () => {
    const fields = [
      ...root.querySelectorAll<HTMLInputElement>('[name=payment_method]:not(:disabled)'),
    ];
    const active = new Set(fields.filter((f) => f.checked).map((f) => f.value));
    const valid: Record<string, boolean> = {
      bizum: /^(?:\+34)?[67]\d{8}$/.test(phone.value.replace(/[\s-]/g, '')),
      cash: cash.checked,
      transfer: ibanIsValid(iban.value.replace(/[\s-]/g, '').toUpperCase()),
    };
    for (const field of fields) {
      const on = active.has(field.value),
        ready = on && valid[field.value];
      const area = root.querySelector<HTMLElement>('[data-payment-fields="' + field.value + '"]')!;
      area.hidden = !on;
      const label = field.closest('label')!;
      label.toggleAttribute('data-active', ready);
      label.querySelector('[data-payment-state]')!.textContent = ready
        ? 'Activo'
        : on
          ? 'Falta configurar'
          : 'No activo';
    }
    for (const [input, id, errorId] of [
      [phone, 'bizum', 'payment-phone-error'],
      [iban, 'transfer', 'payment-iban-error'],
    ] as const) {
      const bad = active.has(id) && !valid[id];
      root.querySelector<HTMLElement>('#' + errorId)!.hidden = !bad;
      if (bad) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    const selected = [...active].filter((id) => valid[id]).map((id) => names[id]);
    const prompt =
      present.value === '1' && !active.size
        ? 'Activa al menos un método de pago.'
        : [...active].some((id) => !valid[id])
          ? 'Completa la configuración de los métodos seleccionados.'
          : '';
    error.textContent = prompt;
    error.hidden = !prompt;
    form.querySelector('[data-payment-heading]')!.textContent =
      selected.join(' · ') || 'Sin configurar';
    form.querySelector('[data-preview-payments]')!.textContent = selected.length
      ? 'Pago: ' + selected.join(' · ')
      : 'Pago: sin métodos configurados';
    updatePaymentPreview(form, active, valid, prompt);
    const invalidField =
      present.value === '1' && !active.size
        ? fields[0]
        : active.has('bizum') && !valid.bizum
          ? phone
          : active.has('transfer') && !valid.transfer
            ? iban
            : active.has('cash') && !valid.cash
              ? cash
              : undefined;
    return invalidField;
  };
}
function settingsHoursValidator(form: HTMLFormElement, options: AddEventListenerOptions) {
  const list = form.querySelector<HTMLElement>('[data-exception-list]')!;
  const add = form.querySelector<HTMLButtonElement>('[data-add-exception]')!;
  const template = form.querySelector<HTMLTemplateElement>('[data-exception-template]')!;
  const weekly = [...form.querySelectorAll<HTMLElement>('[data-hour-day]')];
  const exceptionPreview = form.querySelector<HTMLElement>('[data-preview-exception]')!;
  const today = form.dataset.settingsToday ?? '';
  const timeOk = isLocalTime;
  let onStructureChange = () => {};
  add.addEventListener(
    'click',
    () => {
      if (list.childElementCount >= 20) return;
      const entry = template.content.cloneNode(true) as DocumentFragment;
      const first = entry.querySelector('input');
      list.append(entry);
      first?.focus();
      onStructureChange();
    },
    options,
  );
  list.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element)) return;
      const button = e.target.closest('[data-remove-exception]');
      if (button) {
        button.closest('[data-exception-row]')?.remove();
        add.focus();
        onStructureChange();
      }
    },
    options,
  );
  return {
    watch(callback: () => void) {
      onStructureChange = callback;
    },
    validate() {
      let firstError: HTMLElement | undefined;
      const dayRows = weekly.map((day) => {
        const open = day.querySelector('select')?.value === 'open';
        const inputs = [...day.querySelectorAll<HTMLInputElement>('input[data-time-24h]')];
        const fields = inputs.map((e) => e.value);
        const two = day.dataset.secondExpanded === 'true';
        const first = { start: fields[0], end: fields[1] };
        const second = { start: fields[2], end: fields[3] };
        const firstInvalid = open && !validRange(first);
        const secondInvalid =
          open && two && (!validRange(second) || (!firstInvalid && rangesOverlap(first, second)));
        return { day, open, inputs, fields, two, first, second, firstInvalid, secondInvalid };
      });
      const daySlots = dayRows.map(({ open, first, second, two, firstInvalid, secondInvalid }) =>
        open && !firstInvalid && !secondInvalid ? [first, ...(two ? [second] : [])] : [],
      );
      const overlap = overlappingWeeklyStart(daySlots);
      for (const [
        index,
        { day, inputs, fields, firstInvalid, secondInvalid },
      ] of dayRows.entries()) {
        const previousOverlap = overlap === index;
        const msg = firstInvalid
          ? 'Indica la primera franja, con apertura y cierre distintos.'
          : secondInvalid
            ? 'Completa la segunda franja sin solapar la primera.'
            : previousOverlap
              ? 'La primera franja se solapa con el cierre del día anterior.'
              : '';
        const output = day.querySelector<HTMLElement>('[data-hour-error]')!;
        const bad = firstInvalid
          ? !timeOk(fields[0])
            ? inputs[0]
            : inputs[1]
          : secondInvalid
            ? !timeOk(fields[2])
              ? inputs[2]
              : !timeOk(fields[3]) || fields[2] === fields[3]
                ? inputs[3]
                : inputs[2]
            : previousOverlap
              ? inputs[0]
              : undefined;
        for (const input of inputs) {
          if (input === bad) {
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', output.id);
          } else {
            input.removeAttribute('aria-invalid');
            input.removeAttribute('aria-describedby');
          }
        }
        output.textContent = hoursText(msg, currentHoursLanguage());
        output.hidden = !msg;
        firstError ??= bad;
      }
      const rows = [...list.querySelectorAll<HTMLElement>('[data-exception-row]')].map((e) => {
        const val = (name: string) =>
          e.querySelector<HTMLInputElement | HTMLSelectElement>('[name=' + name + ']')!.value;
        const from = val('exception_from'),
          to = val('exception_to') || from,
          open = val('exception_mode') === 'open';
        const start = val('exception_start'),
          end = val('exception_end');
        for (const field of e.querySelectorAll<HTMLElement>('[data-special-time]')) {
          field.hidden = !open;
          const time = field.querySelector<HTMLInputElement>('input');
          if (time) {
            if (open) time.pattern = '(?:[01][0-9]|2[0-3]):[0-5][0-9]';
            else time.removeAttribute('pattern');
          }
        }
        return { e, from, to, open, start, end, note: val('exception_note') };
      });
      const tailOverlap = overlappingExceptionTail(
        rows.map((row) => ({
          from: row.from,
          to: row.to,
          closed: !row.open,
          start: row.start,
          end: row.end,
        })),
        daySlots,
      );
      for (const [index, row] of rows.entries()) {
        const output = row.e.querySelector<HTMLElement>('[data-exception-error]')!;
        const msg =
          !row.from || !row.to || row.to < row.from
            ? 'Introduce un rango de fechas válido.'
            : row.open && !validRange(row)
              ? 'El horario especial necesita apertura y cierre válidos.'
              : rows.some(
                    (other) =>
                      other !== row &&
                      other.from &&
                      other.to &&
                      other.from <= row.to &&
                      other.to >= row.from,
                  )
                ? 'Este rango coincide con otra excepción.'
                : tailOverlap === index
                  ? 'El cierre de la excepción se solapa con la apertura del día siguiente.'
                  : '';
        const fieldName = !row.from
          ? 'exception_from'
          : row.to < row.from
            ? 'exception_to'
            : row.open && !timeOk(row.start)
              ? 'exception_start'
              : row.open && (!timeOk(row.end) || row.start === row.end)
                ? 'exception_end'
                : tailOverlap === index
                  ? 'exception_end'
                  : msg
                    ? 'exception_from'
                    : '';
        const bad = fieldName ? row.e.querySelector<HTMLElement>('[name=' + fieldName + ']') : null;
        for (const field of row.e.querySelectorAll<HTMLElement>('input,select')) {
          if (field === bad) field.setAttribute('aria-invalid', 'true');
          else {
            field.removeAttribute('aria-invalid');
            field.removeAttribute('aria-describedby');
          }
        }
        output.id = 'exception-error-' + index;
        if (bad) {
          bad.setAttribute('aria-describedby', output.id);
          firstError ??= bad;
        }
        output.textContent = hoursText(msg, currentHoursLanguage());
        output.hidden = !msg;
      }
      add.disabled = rows.length >= 20;
      const active = rows.find((row) => row.from && row.from <= today && row.to >= today);
      exceptionPreview.hidden = !active;
      exceptionPreview.textContent = active
        ? (active.open ? 'Hoy: horario especial ' + rangeLabel(active) : 'Hoy: cerrado') +
          (active.note ? ' · ' + active.note : '')
        : '';
      return firstError;
    },
  };
}

function setupNoctivaSettings(form: HTMLFormElement, options: AddEventListenerOptions) {
  if (!form.hasAttribute('data-noctiva-settings')) return;
  setupContactUX(form, options);
  setupTeam(form, options);
  setupInvitationLinkOwner(form, options);
  const folds = [...form.querySelectorAll<HTMLDetailsElement>('[data-settings-fold]')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scrollRevision = 0;
  const cancelScroll = () => {
    scrollRevision++;
  };
  const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  options.signal?.addEventListener('abort', cancelScroll, { once: true });
  for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const)
    window.addEventListener(event, cancelScroll, { ...options, passive: true, capture: true });
  for (const fold of folds) {
    const summary = fold.querySelector('summary');
    fold.addEventListener(
      'toggle',
      () => {
        for (const entry of folds)
          entry.querySelector('summary')?.setAttribute('aria-expanded', String(entry.open));
      },
      options,
    );
    summary?.addEventListener(
      'click',
      (event) => {
        cancelScroll();
        if (fold.open || event.defaultPrevented) return;
        const revision = scrollRevision;
        const closingAbove = folds.slice(0, folds.indexOf(fold)).find((entry) => entry.open);
        void (async () => {
          // Let details activate and the browser register the collapse transition.
          await nextFrame();
          await nextFrame();
          if (revision !== scrollRevision || !fold.open || !fold.isConnected) return;
          if (closingAbove && !reduceMotion.matches) {
            const transitions = closingAbove
              .getAnimations({ subtree: true })
              .filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
            await Promise.allSettled(transitions.map((animation) => animation.finished));
            await nextFrame();
          }
          if (revision !== scrollRevision || !fold.open || !fold.isConnected) return;
          const arrow = summary.querySelector('.settings-chevron') ?? summary;
          window.scrollTo({
            top: window.scrollY + arrow.getBoundingClientRect().top - 12,
            behavior: reduceMotion.matches ? 'instant' : 'smooth',
          });
        })();
      },
      options,
    );
  }
  const delivery = form.querySelector<HTMLInputElement>('[name=home_delivery]')!;
  const pickup = form.querySelector<HTMLSelectElement>('[name=pickup_enabled]')!;
  const pickupToggle = form.querySelector<HTMLInputElement>('[data-pickup-toggle]')!;
  pickup.hidden = true;
  pickupToggle.hidden = false;
  const radius = form.querySelector<HTMLInputElement>('[name=radius_km]')!;
  const fieldset = form.querySelector<HTMLElement>('[data-weekly-hours]')!;
  const dirty = form.querySelector<HTMLElement>('[data-settings-dirty]')!;
  const error = form.querySelector<HTMLElement>('[data-delivery-method-error]')!;
  const deliverySummary = form.querySelector<HTMLElement>('[data-preview-delivery]')!;
  const hours = form.querySelector<HTMLElement>('[data-preview-hours]')!;
  const homeRow = form.querySelector<HTMLElement>('[data-summary-home]')!;
  const pickupRow = form.querySelector<HTMLElement>('[data-summary-pickup]')!;
  const count = form.querySelector<HTMLElement>('[data-method-count]')!;
  const pickupCard = form.querySelector<HTMLElement>('[data-method-pickup]')!;
  const pickupExists = Number(form.dataset.pickupCount) > 0;
  const otherMethods = Number(form.dataset.otherMethodCount || 0);
  const pickupConfig = form.querySelector<HTMLElement>('[data-pickup-config]')!;
  const deliveryConfig = form.querySelector<HTMLDetailsElement>('[data-delivery-config]')!;
  const changeBadge = (element: HTMLElement, label: string) => {
    if (element.dataset.i18n === label || element.dataset.badgeState === label) return;
    element.dataset.badgeState = label;
    // The global language helper translates newly inserted elements, so update a span.
    const translated = document.createElement('span');
    translated.dataset.i18n = label;
    translated.textContent = label;
    element.removeAttribute('data-i18n');
    element.replaceChildren(translated);
  };
  const fields = [...form.querySelectorAll<HTMLInputElement>('.settings-cost input')];
  const format = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  const validatePayment = settingsPaymentValidator(form, options);
  const validateHours = settingsHoursValidator(form, options);
  const baseline = new URLSearchParams(
    [...new FormData(form)].map(([key, value]) => [key, String(value)]),
  ).toString();
  function update() {
    const fixed = pickup.value === '1';
    const active = Number(delivery.checked) + Number(fixed && pickupExists) + otherMethods;
    const pending = fixed && !pickupExists;
    const mode = pending ? 'pending' : String(active);
    if (count.dataset.methodState !== mode) {
      count.dataset.methodState = mode;
      const label = document.createElement('span');
      label.dataset.i18n = pending
        ? 'Falta configurar'
        : active === 1
          ? 'método activo'
          : 'métodos activos';
      label.textContent = label.dataset.i18n;
      count.replaceChildren(...(pending ? [] : [document.createTextNode(active + ' ')]), label);
    }
    pickupCard.toggleAttribute('data-active', fixed && pickupExists);
    pickupCard.toggleAttribute('data-needs-setup', pending);
    pickupConfig.hidden = !fixed;
    changeBadge(
      pickupCard.querySelector<HTMLElement>('.settings-state')!,
      fixed ? (pickupExists ? 'Activo' : 'Falta configurar') : 'Desactivado',
    );
    changeBadge(
      form.querySelector<HTMLElement>('[data-method-home] .settings-state')!,
      delivery.checked ? 'Activo' : 'Desactivado',
    );
    homeRow.hidden = !delivery.checked;
    pickupRow.hidden = !fixed || !pickupExists;
    const validMethods = delivery.checked || fixed || otherMethods > 0;
    error.hidden = validMethods;
    let invalidCost: HTMLInputElement | undefined;
    const amounts = fields.map((field) => {
      const value = field.value.trim();
      const valid = !value || /^\d{1,5}(?:[.,]\d{1,2})?$/.test(value);
      if (!valid) invalidCost ??= field;
      const msg = field.closest('label')!.querySelector<HTMLElement>('[data-delivery-error]')!;
      msg.hidden = valid;
      msg.textContent = valid ? '' : 'Introduce euros sin negativos y con hasta dos decimales.';
      if (valid) field.removeAttribute('aria-invalid');
      else field.setAttribute('aria-invalid', 'true');
      return valid && value ? Number(value.replace(',', '.')) : 0;
    });
    const invalidPayment = validatePayment(),
      invalidHours = validateHours.validate();
    const invalidContact = refreshContactFields(form);
    refreshContactTeamSummary(form);
    const radiusNumber = form.querySelector<HTMLInputElement>('[data-radius-number]');
    if (radiusNumber) radiusNumber.disabled = !delivery.checked;
    const validRadius = !delivery.checked || !radiusNumber || radiusNumber.validity.valid;
    const radiusError = form.querySelector<HTMLElement>('[data-radius-error]');
    if (radiusError) radiusError.hidden = validRadius;
    if (radiusNumber) {
      if (validRadius) radiusNumber.removeAttribute('aria-invalid');
      else radiusNumber.setAttribute('aria-invalid', 'true');
    }
    const firstError = !validMethods
      ? delivery
      : (invalidCost ??
        (!validRadius ? radiusNumber : undefined) ??
        invalidContact ??
        invalidPayment ??
        invalidHours);
    deliverySummary.textContent =
      'Radio de ' +
      radius.value +
      ' km · ' +
      format.format(amounts[0]) +
      (amounts[1] ? ' · Gratis desde ' + format.format(amounts[1]) : '');
    const rows = [...fieldset.querySelectorAll<HTMLElement>('[data-hour-day]')];
    const slots = rows.map((row) => {
      if (row.querySelector('select')?.value !== 'open') return '';
      const times = [
        ...row.querySelectorAll<HTMLInputElement>('input[data-time-24h]:not(:disabled)'),
      ].map((e) => e.value);
      return times[0] && times[1]
        ? times[0] +
            '–' +
            times[1] +
            (times[2] && times[3] ? ' / ' + times[2] + '–' + times[3] : '')
        : '';
    });
    const chunks: string[] = [];
    const dayLabel = ['Lun.', 'Mar.', 'Mié.', 'Jue.', 'Vie.', 'Sáb.', 'Dom.'];
    for (let i = 0; i < slots.length; ) {
      const start = i,
        slot = slots[i++];
      while (i < slots.length && slots[i] === slot) i++;
      if (slot)
        chunks.push(dayLabel[start] + (i - start > 1 ? '–' + dayLabel[i - 1] : '') + ' ' + slot);
    }
    if (chunks.length && rows.slice(5).every((row) => row.dataset.hourState === 'closed'))
      chunks.push('fin de semana cerrado');
    hours.textContent = chunks.join(' · ') || 'Sin horario de apertura indicado';
    form.querySelector('[data-hours-heading]')!.textContent = hours.textContent;
    form.dispatchEvent(new Event('pide-paga:hours-validated'));
    dirty.hidden =
      new URLSearchParams(
        [...new FormData(form)].map(([key, value]) => [key, String(value)]),
      ).toString() === baseline;
    return firstError;
  }
  pickupToggle.addEventListener(
    'change',
    () => {
      pickup.value = pickupToggle.checked ? '1' : '0';
    },
    options,
  );
  delivery.addEventListener(
    'change',
    () => {
      deliveryConfig.open = delivery.checked;
    },
    options,
  );
  form.addEventListener('input', update, options);
  form.addEventListener('change', update, options);
  fieldset.addEventListener('click', () => queueMicrotask(update), options);
  validateHours.watch(update);
  form.addEventListener(
    'submit',
    (event) => {
      const invalid = update();
      if (invalid) {
        event.preventDefault();
        event.stopImmediatePropagation();
        focusSettingsField(invalid);
      }
    },
    { ...options, capture: true },
  );
  update();
}

function setupTeam(form: HTMLFormElement, options: AddEventListenerOptions) {
  const root = form.querySelector<HTMLElement>('[data-team]');
  if (!root) return;
  const sel = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const email = sel<HTMLInputElement>('[data-team-invite-email]');
  const choices = sel<HTMLSelectElement>('[data-team-invite-role]');
  const source = sel<HTMLSelectElement>('[data-team-target]');
  const former = sel<HTMLSelectElement>('[data-team-demotion]');
  const teamError = sel('[data-team-error]'),
    inviteError = sel('#team-invite-error');
  const transferControls = sel('[data-team-transfer-controls]'),
    transferEditor = sel('[data-team-transfer-editor]');
  const ownerTransfer = sel<HTMLButtonElement>('[data-team-owner-transfer]');
  const people = sel('[data-team-people]');
  const actionUrl = root.dataset.teamEndpoint;
  if (actionUrl !== '/tiendas/noctiva/equipo') return;
  type Member = {
    email: string;
    role: string;
    status: 'active' | 'pending';
    expires_at: number;
    transfer: number;
  };
  type Reply = {
    error?: string;
    message?: string;
    field?: 'email' | 'role';
    now?: number;
    team?: { people: Member[]; pending: string | null };
  };
  const node = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text?: string,
    className?: string,
  ) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  };
  const button = (label: string, action: string, css?: string) => {
    const el = node('button', label, css);
    el.type = 'button';
    el.dataset.teamAction = action;
    return el;
  };
  const showError = (message: string, field = false) => {
    inviteError.textContent = field ? message : '';
    inviteError.hidden = !field || !message;
    if (field && message) email.setAttribute('aria-invalid', 'true');
    else email.removeAttribute('aria-invalid');
    teamError.textContent = field ? '' : message;
    teamError.hidden = field || !message;
  };
  email.addEventListener('input', () => showError(''), options);
  let busy = false;
  const apply = (data: Reply) => {
    if (!data.team || !Array.isArray(data.team.people)) return;
    const rows = data.team.people.filter(
      (p) => typeof p.email === 'string' && ['active', 'pending'].includes(p.status),
    );
    const validRoles = new Map(
      [...choices.options].map((opt) => [opt.value, opt.dataset.teamSummary ?? '']),
    );
    const optionsNodes = [...choices.options];
    people.replaceChildren(
      ...rows.flatMap((row) => {
        if (!validRoles.has(row.role)) return [];
        const line = node('div', undefined, 'team-person');
        line.dataset.teamEmail = row.email;
        const avatar = node('span', row.email.slice(0, 2).toUpperCase(), 'team-avatar');
        avatar.setAttribute('aria-hidden', 'true');
        const identity = node('div');
        identity.append(
          node('strong', row.email),
          node('small', 'Permisos: ' + validRoles.get(row.role)),
        );
        const role = node('select');
        role.dataset.teamRole = '';
        role.setAttribute('aria-label', 'Rol de ' + row.email);
        role.replaceChildren(...optionsNodes.map((opt) => opt.cloneNode(true)));
        role.value = row.role;
        role.dataset.previousRole = row.role;
        const active = row.status === 'active';
        const status = node(
          'span',
          active
            ? 'Activo'
            : row.expires_at > (data.now ?? Date.now())
              ? 'Invitación pendiente'
              : 'Invitación caducada',
          'team-status' + (active ? ' team-active' : ''),
        );
        const actions = node('div', undefined, 'team-actions');
        if (active) {
          const promote = node('button', 'Hacer encargado');
          promote.type = 'button';
          promote.dataset.teamSelectTarget = '';
          promote.hidden = !!data.team?.pending;
          actions.append(promote);
        } else actions.append(button('Renovar invitación', 'resend'));
        actions.append(
          button(active ? 'Quitar' : 'Cancelar invitación', 'remove', 'danger-button'),
        );
        line.append(avatar, identity, role, status, actions);
        return [line];
      }),
    );
    source.replaceChildren(
      ...rows.filter((p) => p.status === 'active').map((p) => node('option', p.email)),
    );
    sel('[data-team-transfer-text]').textContent = data.team.pending
      ? 'Pendiente de aceptación por ' + data.team.pending
      : '';
    transferControls.hidden = !data.team.pending;
    ownerTransfer.hidden = !!data.team.pending || source.options.length === 0;
    transferEditor.hidden = true;
  };
  async function send(
    action: string,
    target = '',
    role = '',
    confirm = false,
    roleField?: HTMLSelectElement,
  ) {
    if (busy) return false;
    busy = true;
    showError('');
    root!.setAttribute('aria-busy', 'true');
    try {
      const payload = new URLSearchParams({ action });
      if (target) payload.set('email', target);
      if (role) payload.set('role', role);
      if (confirm) payload.set('confirm', '1');
      const response = await fetch(actionUrl!, {
        method: 'POST',
        credentials: 'same-origin',
        mode: 'same-origin',
        body: payload,
        headers: { Accept: 'application/json' },
        signal: options.signal,
      });
      const data = (await response.json()) as Reply;
      if (!response.ok) {
        const invalid =
          data.field === 'email' && action === 'invite'
            ? email
            : data.field === 'role'
              ? roleField
              : undefined;
        showError(data.error ?? 'No se pudo completar la acción.', invalid === email);
        if (invalid) focusSettingsField(invalid);
        return false;
      }
      if (action === 'invite') email.value = '';
      apply(data);
      refreshContactTeamSummary(form);
      const toast = node('p', data.message ?? 'Equipo actualizado.');
      toast.setAttribute('role', 'status');
      toast.dataset.noticeOnly = '';
      root!.prepend(toast);
      return true;
    } catch {
      if (!options.signal?.aborted)
        showError('No se pudo confirmar la acción; comprueba el estado antes de reintentar.');
      return false;
    } finally {
      busy = false;
      root!.removeAttribute('aria-busy');
    }
  }
  for (const picker of root.querySelectorAll<HTMLSelectElement>('[data-team-role]'))
    picker.dataset.previousRole = picker.value;
  root.addEventListener(
    'change',
    (event) => {
      const picker = event.target;
      if (!(picker instanceof HTMLSelectElement) || !picker.hasAttribute('data-team-role')) return;
      const member = picker.closest<HTMLElement>('[data-team-email]');
      if (member?.dataset.teamEmail)
        void send('role', member.dataset.teamEmail, picker.value, false, picker).then((ok) => {
          if (!ok && picker.isConnected) picker.value = picker.dataset.previousRole ?? 'kitchen';
        });
    },
    options,
  );
  root.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter' && event.target === email) {
        event.preventDefault();
        root.querySelector<HTMLButtonElement>('[data-team-action=invite]')?.click();
      }
    },
    options,
  );
  root.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const trigger = event.target.closest('button');
      if (!trigger || busy) return;
      const row = trigger.closest<HTMLElement>('[data-team-email]'),
        target = row?.dataset.teamEmail ?? '';
      if (trigger === ownerTransfer || trigger.hasAttribute('data-team-select-target')) {
        transferEditor.hidden = !transferEditor.hidden && trigger === ownerTransfer;
        if (target) source.value = target;
        if (!transferEditor.hidden) source.focus();
        return;
      }
      const action = trigger.dataset.teamAction;
      if (action === 'invite') {
        if (!email.value.trim() || !email.checkValidity()) {
          showError('Introduce un email válido.', true);
          email.focus();
          return;
        }
        void send(action, email.value, choices.value, false, choices);
      } else if (action === 'remove') {
        if (window.confirm(target + ' perderá el acceso a la tienda. ¿Continuar?'))
          void send(action, target, '', true);
      } else if (action === 'transfer') {
        const to = source.value,
          role = former.selectedOptions[0]?.textContent ?? 'empleado';
        if (
          to &&
          window.confirm(
            to +
              ' pasará a ser el encargado de la tienda y tú pasarás a ' +
              role +
              ' cuando acepte. El nuevo encargado podrá quitarte el acceso. ¿Continuar?',
          )
        )
          void send(action, to, former.value, true, former);
      } else if (action === 'resend' || action === 'cancel-transfer') void send(action, target);
    },
    options,
  );
}
function refreshContactFields(form: HTMLFormElement): HTMLInputElement | undefined {
  let firstError: HTMLInputElement | undefined;
  for (const field of ['contact_phone', 'contact_email', 'contact_whatsapp']) {
    const input = form.querySelector<HTMLInputElement>('[name=' + field + ']');
    if (!input) continue;
    const value = input.value.trim(),
      msg = form.querySelector<HTMLElement>('#' + field + '-error')!;
    const valid =
      !value ||
      (field === 'contact_email'
        ? input.validity.valid && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(value)
        : /^\+?[0-9 ()-]+$/.test(value) && /^\+?\d{7,15}$/.test(value.replace(/[ ()-]/g, '')));
    if (!valid) firstError ??= input;
    msg.hidden = valid;
    msg.textContent = valid
      ? ''
      : field === 'contact_email'
        ? 'Introduce un email válido.'
        : 'Introduce un teléfono válido (7 a 15 cifras).';
    if (valid) input.removeAttribute('aria-invalid');
    else input.setAttribute('aria-invalid', 'true');
    const line = form.querySelector<HTMLElement>('[data-contact-line=' + field + ']');
    if (line) {
      line.hidden = !value || !valid;
      line.querySelector('small')!.textContent = valid ? value : '';
    }
    if (field === 'contact_whatsapp')
      form
        .querySelector('[data-whatsapp-recommended]')
        ?.toggleAttribute('hidden', !value || !valid);
  }
  return firstError;
}

function setupHours(form: HTMLFormElement, options: AddEventListenerOptions) {
  const schedule = form.querySelector<HTMLElement>('[data-weekly-hours]');
  if (!schedule) return;
  const weekSummary = schedule.querySelector<HTMLElement>('[data-hours-week-summary]')!;
  const rows = [...schedule.querySelectorAll<HTMLFieldSetElement>('[data-hour-day]')].map(
    (element) => {
      const mode = element.querySelector<HTMLSelectElement>('select')!;
      const toggle = element.querySelector<HTMLInputElement>('[data-hour-switch]')!;
      const ranges = element.querySelector<HTMLElement>('[data-hour-ranges]')!;
      const second = element.querySelector<HTMLElement>('[data-hour-slot=second]')!;
      const secondButton = element.querySelector<HTMLButtonElement>('[data-hour-second]')!;
      const openButton = element.querySelector<HTMLButtonElement>('[data-hour-open]');
      const compact = !!openButton;
      const fields = [...ranges.querySelectorAll<HTMLInputElement>('input')];
      const state = element.querySelector<HTMLElement>('[data-hour-state]')!;
      const summary = element.querySelector<HTMLElement>('[data-hour-summary]')!;
      const model = {
        element,
        mode,
        toggle,
        fields,
        summary,
        showSecond:
          element.dataset.secondExpanded === 'true' ||
          fields.slice(2).some((field) => !!field.value),
        render,
      };
      function render() {
        const open = mode.value === 'open';
        toggle.checked = open;
        state.textContent = open ? 'Abierto' : 'Cerrado';
        ranges.hidden = !open && !compact;
        second.hidden = !open || !model.showSecond;
        element.dataset.hourState = open ? 'open' : 'closed';
        if (openButton) openButton.hidden = open;
        element.dataset.secondExpanded = String(model.showSecond);
        secondButton.hidden = !open;
        secondButton.textContent = model.showSecond
          ? 'Quitar segunda franja'
          : 'Añadir segunda franja';
        secondButton.title = secondButton.textContent;
        secondButton.setAttribute('aria-expanded', String(model.showSecond));
        for (const [index, field] of fields.entries())
          field.disabled = !open || (index >= 2 && !model.showSecond);
        const format = (start: string, end: string) =>
          validRange({ start, end }) ? rangeLabel({ start, end }) : 'Por completar';
        summary.textContent = open
          ? [
              format(fields[0].value, fields[1].value),
              ...(model.showSecond ? [format(fields[2].value, fields[3].value)] : []),
            ].join(' · ')
          : 'Cerrado';
      }
      element.querySelector<HTMLElement>('[data-hour-fallback]')!.hidden = true;
      toggle.closest('label')!.hidden = false;
      function setOpen(open: boolean, focusToggle = false) {
        const top = toggle.getBoundingClientRect().top;
        mode.value = open ? 'open' : 'closed';
        render();
        if (focusToggle) toggle.focus({ preventScroll: true });
        if (!compact) return;
        const scroll = window.scrollY;
        // The summary and validation can change height. Keep the control in place before painting.
        requestAnimationFrame(() => {
          if (
            options.signal?.aborted ||
            !toggle.isConnected ||
            Math.abs(window.scrollY - scroll) > 1
          )
            return;
          const delta = toggle.getBoundingClientRect().top - top;
          if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
        });
      }
      openButton?.addEventListener(
        'click',
        () => {
          setOpen(true, true);
          mode.dispatchEvent(new Event('change', { bubbles: true }));
        },
        options,
      );
      toggle.addEventListener('change', () => setOpen(toggle.checked), options);
      for (const field of fields) field.addEventListener('input', render, options);
      secondButton.addEventListener(
        'click',
        () => {
          model.showSecond = !model.showSecond;
          if (!model.showSecond) for (const field of fields.slice(2)) field.value = '';
          render();
          if (model.showSecond) fields[2].focus();
        },
        options,
      );
      render();
      return model;
    },
  );
  schedule.setAttribute('data-hours-ready', '');
  const updateSummary = () => {
    const first = rows.find((row) => row.mode.value === 'open');
    if (!first) {
      weekSummary.textContent = 'Cerrado toda la semana';
      return;
    }
    const same = rows.filter(
      (row) => row.mode.value === 'open' && row.summary.textContent === first.summary.textContent,
    );
    const names = same.map((row) =>
      row.element.querySelector('legend')!.textContent!.toLowerCase(),
    );
    const time = first.summary.textContent ?? '';
    weekSummary.textContent =
      'Abres ' +
      new Intl.ListFormat('es').format(names) +
      ' · ' +
      time +
      (rows.some((row) => row.mode.value === 'open' && !same.includes(row))
        ? ' · Otros días con horario distinto'
        : '');
  };
  schedule.addEventListener('input', updateSummary, options);
  schedule.addEventListener('change', updateSummary, options);
  schedule.addEventListener('click', updateSummary, options);
  updateSummary();
  const button = schedule.querySelector<HTMLButtonElement>('[data-copy-monday]')!;
  const allButton = schedule.querySelector<HTMLButtonElement>('[data-copy-all]');
  const notice = schedule.querySelector<HTMLElement>('[data-copy-notice]')!;
  button.closest<HTMLElement>('.store-hours-tools')!.hidden = false;
  const copyMonday = (all: boolean) => {
    const monday = rows.find((row) => row.element.dataset.hourDay === 'mon');
    if (!monday) return;
    const prompt = all
      ? 'Se sustituirá el horario de martes a domingo. ¿Continuar?'
      : 'Se sustituirá el horario de martes a viernes. ¿Continuar?';
    if (
      form.hasAttribute('data-noctiva-settings') &&
      !window.confirm(hoursText(prompt, currentHoursLanguage()))
    )
      return;
    const targets = all ? ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] : ['tue', 'wed', 'thu', 'fri'];
    for (const row of rows.filter((entry) =>
      targets.includes(entry.element.dataset.hourDay ?? ''),
    )) {
      row.mode.value = monday.mode.value;
      row.showSecond = monday.showSecond;
      row.fields.forEach((field, index) => (field.value = monday.fields[index].value));
      row.render();
    }
    updateSummary();
    notice.textContent = hoursText(
      all
        ? 'Horario del lunes copiado de martes a domingo.'
        : 'Horario del lunes copiado de martes a viernes.',
      currentHoursLanguage(),
    );
  };
  button.addEventListener('click', () => copyMonday(false), options);
  allButton?.addEventListener('click', () => copyMonday(true), options);
}
document.addEventListener('pide-paga:workspace-changing', () => mount?.abort());
document.addEventListener('pide-paga:workspace-changed', setup);
setup();
