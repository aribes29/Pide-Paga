export {};

type LiveOrder = {
  id: string;
  reference: string;
  date: string;
  iso: string;
  total: string;
  delivery?: string | null;
};
type Update = {
  count: number;
  lifetime: number;
  revision: number;
  next?: boolean;
  orders?: LiveOrder[];
};
let disposeOrderControls: (() => void) | undefined;
let audio: AudioContext | undefined;
let noctivaCount: Pick<Update, 'count' | 'lifetime' | 'revision'> | undefined;
function mountOrders() {
  disposeOrderControls?.();
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let wrapper = document.querySelector<HTMLElement>('[data-live-orders]');
  const noctivaWorkspace = document.querySelector<HTMLElement>(
    'body.noctiva-ui.merchant-ui main[data-workspace="/tiendas/noctiva"]',
  );
  const countNode = document.querySelector<HTMLElement>('[data-live-count]');
  const extraView = !wrapper && !!noctivaWorkspace && !!countNode;
  if (noctivaWorkspace && wrapper?.dataset.count !== undefined) {
    noctivaCount = {
      count: Number(wrapper.dataset.count),
      lifetime: Number(wrapper.dataset.lifetime),
      revision: Number(wrapper.dataset.revision),
    };
  }
  if (extraView && noctivaWorkspace && countNode) {
    // Owner-only navigation has the badge even on views without order controls.
    // Use the same authenticated check, without requesting customer/order details.
    wrapper = document.createElement('aside');
    wrapper.className = 'orders-live orders-live-passive';
    wrapper.dataset.liveOrders = '/tiendas/noctiva/pedidos/estado';
    wrapper.dataset.lifetime = String(noctivaCount?.lifetime ?? 0);
    wrapper.dataset.revision = String(noctivaCount?.revision ?? 0);
    if (noctivaCount) countNode.textContent = String(noctivaCount.count);
    const status = document.createElement('p');
    status.setAttribute('data-order-notice', '');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    wrapper.append(status);
    noctivaWorkspace.append(wrapper);
  }
  const bell = wrapper?.querySelector<HTMLElement>('[data-bell-state]');
  const inlineVolume = wrapper?.querySelector<HTMLElement>('[data-inline-volume]');
  const notice = wrapper?.querySelector<HTMLParagraphElement>('[data-order-notice]');
  const volume = wrapper?.querySelector<HTMLInputElement>('[data-order-volume]');
  const toggle = wrapper?.querySelector<HTMLButtonElement>('[data-order-sound]');
  const preview = wrapper?.querySelector<HTMLButtonElement>('[data-order-preview]');
  const audioStatus = wrapper?.querySelector<HTMLElement>('[data-audio-status]');
  const list = document.querySelector<HTMLUListElement>('[data-live-order-list]');
  const noctiva = list?.closest('.noctiva-order-list') !== null && Boolean(list);
  const titleCount = document.querySelector<HTMLElement>('[data-order-title-count]');
  const trashIcon = document.querySelector<HTMLTemplateElement>('[data-order-trash-icon]');
  const pagination = document.querySelector<HTMLElement>('[data-live-pagination]');
  const nextLink = document.querySelector<HTMLAnchorElement>('[data-live-next]');
  const empty = document.querySelector<HTMLElement>('[data-live-empty]');
  const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

  if (wrapper && notice && wrapper.dataset.liveOrders) {
    const endpoint = new URL(wrapper.dataset.liveOrders, location.origin);
    const listUrl = endpoint.pathname.replace(/\/estado$/, '');
    const volumeKey = 'pide-paga-order-sound-volume';
    const soundKey = listUrl + ':sound-enabled';
    let savedVolume = 75,
      wantsSound = false;
    let audible = false;
    const renderBell = () => {
      if (!bell) return;
      const state =
        audible && audio?.state === 'running' ? (savedVolume > 0 ? 'on' : 'muted') : 'off';
      bell.dataset.bellState = state;
      if (inlineVolume) {
        inlineVolume.hidden = !wantsSound;
        bell.setAttribute('aria-pressed', String(wantsSound));
      }
      bell.setAttribute(
        'aria-label',
        'Avisos, ' +
          (state === 'on'
            ? 'sonido activado'
            : state === 'muted'
              ? 'volumen al mínimo'
              : 'sonido desactivado'),
      );
    };
    try {
      const saved = localStorage.getItem(volumeKey);
      if (saved !== null && Number.isFinite(Number(saved)))
        savedVolume = Math.max(0, Math.min(100, Number(saved)));
    } catch {
      /* Use the default without persistent storage. */
    }
    try {
      wantsSound = sessionStorage.getItem(soundKey) === 'true';
    } catch {
      /* Starts silent. */
    }
    if (volume) volume.value = String(savedVolume);
    renderBell();
    volume?.addEventListener(
      'input',
      () => {
        savedVolume = Number(volume.value);
        renderBell();
        try {
          localStorage.setItem(volumeKey, volume.value);
        } catch {
          /* Keep the current setting. */
        }
      },
      options,
    );
    const play = () => {
      if (!audio || audio.state !== 'running') return;
      const gain = savedVolume / 100;
      if (gain <= 0) return;
      const now = audio.currentTime;
      // Three bright, ascending chime notes with short decay and no repeating alarm.
      for (const [index, hz] of [880, 1174.66, 1567.98].entries()) {
        const start = now + 0.018 + index * 0.13;
        for (const [ratio, strength] of [
          [1, 0.28],
          [2.01, 0.07],
        ]) {
          const osc = audio.createOscillator(),
            envelope = audio.createGain();
          osc.type = 'sine';
          osc.frequency.value = hz * ratio;
          envelope.gain.setValueAtTime(0.0001, start);
          envelope.gain.exponentialRampToValueAtTime(
            Math.max(0.00011, strength * gain),
            start + 0.013,
          );
          envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.27);
          osc.connect(envelope);
          envelope.connect(audio.destination);
          osc.start(start);
          osc.stop(start + 0.28);
          osc.onended = () => {
            osc.disconnect();
            envelope.disconnect();
          };
        }
      }
    };
    const keepSound = (on: boolean) => {
      wantsSound = on;
      try {
        sessionStorage.setItem(soundKey, String(on));
      } catch {
        /* Stays enabled here. */
      }
    };
    const showError = () => {
      if (audioStatus)
        audioStatus.textContent =
          'El navegador no ha podido activar el sonido. Los avisos visuales siguen activos.';
    };
    let watchingAudio = false;
    const enable = async (test: boolean) => {
      try {
        if (!audio) audio = new AudioContext();
        if (!watchingAudio) {
          audio.addEventListener('statechange', renderBell, options);
          watchingAudio = true;
        }
        await audio.resume();
        audible = audio.state === 'running' && wantsSound;
        renderBell();
        if (audible) {
          if (toggle && !inlineVolume) toggle.textContent = 'Desactivar sonido';
          if (preview) preview.hidden = false;
          if (audioStatus)
            audioStatus.textContent =
              'Sonido activo en esta pantalla. Ajusta también el volumen del dispositivo.';
          if (test) play();
        }
      } catch {
        if (inlineVolume && wantsSound) {
          audible = false;
          keepSound(false);
          renderBell();
        }
        showError();
      }
    };
    toggle?.addEventListener(
      'click',
      () => {
        if (inlineVolume ? wantsSound : audible) {
          audible = false;
          keepSound(false);
          renderBell();
          if (!inlineVolume) toggle.textContent = 'Activar y probar sonido';
          if (preview) preview.hidden = true;
          if (audioStatus)
            audioStatus.textContent = 'Sonido desactivado. Los avisos visuales siguen activos.';
          return;
        }
        keepSound(true);
        renderBell();
        void enable(true);
      },
      options,
    );
    // Preview once when the adjustment is committed, rather than while dragging.
    volume?.addEventListener(
      'change',
      () => {
        if (!wantsSound || savedVolume <= 0) return;
        if (audible && audio?.state === 'running') play();
        else void enable(true);
      },
      options,
    );
    if (wantsSound) {
      if (audioStatus)
        audioStatus.textContent = 'Si el navegador lo requiere, toca Activar y probar sonido.';
      void enable(false);
    }
    // Some devices require a new gesture after navigation. Re-use the user's
    // explicit setting without adding a sound control to the order screens.
    const resumeOnGesture = () => {
      if (wantsSound && (!audible || audio?.state !== 'running')) void enable(false);
    };
    document.addEventListener('pointerdown', resumeOnGesture, { passive: true, ...options });
    document.addEventListener('keydown', resumeOnGesture, options);
    preview?.addEventListener(
      'click',
      () => {
        if (audible) play();
      },
      options,
    );

    let lifetime = Number(wrapper.dataset.lifetime),
      revision = Number(wrapper.dataset.revision),
      timer: number | undefined,
      inflight = false,
      stopped = false,
      delay = 5000;
    let outageAnnounced = false,
      baselineReady = !extraView || !!noctivaCount;
    const showCheckError = (status: number) => {
      if (stopped || outageAnnounced || !wrapper.isConnected) return;
      outageAnnounced = true;
      const alert = document.createElement('p');
      alert.setAttribute('role', 'alert');
      alert.setAttribute('data-notice-only', '');
      alert.setAttribute('data-order-check-error', '');
      alert.textContent =
        status === 401
          ? 'No se pueden comprobar los pedidos con esta sesión. Si continúa, vuelve a entrar en la tienda.'
          : 'No se han podido comprobar los pedidos nuevos. Volveremos a intentarlo.';
      wrapper.append(alert);
    };
    const renderedIds = new Set(
      Array.from(list?.children ?? []).map((el) => (el as HTMLElement).dataset.orderId),
    );
    function refreshOrders(rows: LiveOrder[], next: boolean) {
      if (!list) return;
      // Add/move only the changed rows; keep controls and the rest of the page in place.
      let anchor = list.firstElementChild;
      for (const row of rows) {
        if (
          !idPattern.test(row.id) ||
          typeof row.reference !== 'string' ||
          typeof row.date !== 'string' ||
          typeof row.iso !== 'string' ||
          typeof row.total !== 'string'
        )
          continue;
        if (anchor instanceof HTMLElement && anchor.dataset.orderId === row.id) {
          anchor = anchor.nextElementSibling;
          continue;
        }
        let entry = renderedIds.has(row.id)
          ? Array.from(list.children).find((el) => (el as HTMLElement).dataset.orderId === row.id)
          : undefined;
        if (!entry) {
          const li = document.createElement('li'),
            group = document.createElement('span'),
            link = document.createElement('a'),
            time = document.createElement('time'),
            total = document.createElement('strong');
          li.dataset.orderId = row.id;
          link.href = listUrl + '/' + row.id;
          link.textContent = 'Pedido ' + row.reference;
          time.dateTime = row.iso;
          time.textContent = row.date;
          total.textContent = row.total;
          group.className = 'order-list-meta';
          if (noctiva) {
            const reference = document.createElement('strong');
            reference.className = 'order-list-reference';
            reference.textContent = 'Pedido ' + row.reference;
            group.append(reference);
            link.className = 'order-detail-link';
            link.textContent = 'Ver detalle';
            link.setAttribute('aria-label', 'Ver detalle del pedido ' + row.reference);
            total.className = 'order-list-total';
          } else group.append(link);
          if (typeof row.delivery === 'string' && row.delivery) {
            const point = document.createElement('small');
            point.textContent = row.delivery;
            point.className = 'order-list-delivery';
            if (noctiva) {
              point.classList.add('order-fulfilment');
              point.title = row.delivery;
              if (row.delivery === 'A domicilio') point.classList.add('order-fulfilment-home');
            }
            group.append(point);
          }
          group.append(time);
          const actions = document.createElement('div'),
            form = document.createElement('form'),
            button = document.createElement('button');
          actions.className = 'order-row-actions';
          form.className = 'compact-form order-trash-form';
          form.action = listUrl + '/' + row.id + '/borrar';
          form.method = 'post';
          button.type = 'submit';
          button.className = 'danger-button point-delete';
          button.title = 'Enviar a la papelera';
          button.setAttribute('aria-label', 'Enviar pedido ' + row.reference + ' a la papelera');
          if (trashIcon) button.append(trashIcon.content.cloneNode(true));
          else button.textContent = 'Papelera';
          form.append(button);
          if (noctiva) actions.append(link);
          actions.append(total, form);
          li.append(group, actions);
          entry = li;
        }
        list.insertBefore(entry, anchor);
        renderedIds.add(row.id);
      }
      const ids = new Set(rows.map((o) => o.id));
      for (const old of Array.from(list.children)) {
        const id = (old as HTMLElement).dataset.orderId;
        if (id && !ids.has(id) && !old.contains(document.activeElement)) {
          old.remove();
          renderedIds.delete(id);
        }
      }
      list.hidden = !rows.length;
      if (empty) empty.hidden = !!rows.length;
      if (pagination) pagination.hidden = !next;
      if (nextLink) nextLink.hidden = !next;
    }
    const check = async () => {
      if (inflight || stopped || document.hidden) return;
      inflight = true;
      try {
        if (list)
          endpoint.search = new URLSearchParams({
            lista: '1',
            version: lifetime + ':' + revision,
          }).toString();
        const response = await fetch(endpoint.href, {
          credentials: 'same-origin',
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
        });
        if ([401, 403, 404].includes(response.status)) {
          showCheckError(response.status);
          delay = response.status === 401 ? 30000 : 15000;
          return;
        }
        if (!response.ok) throw new Error('Order check failed');
        const update = (await response.json()) as Update;
        if (
          !Number.isSafeInteger(update.count) ||
          update.count < 0 ||
          !Number.isSafeInteger(update.lifetime) ||
          update.lifetime < update.count ||
          !Number.isSafeInteger(update.revision) ||
          update.revision < 0
        )
          throw new Error('Invalid count');
        outageAnnounced = false;
        if (list && Array.isArray(update.orders))
          refreshOrders(update.orders, update.next === true);
        if (countNode) countNode.textContent = String(update.count);
        if (titleCount)
          titleCount.textContent = update.count + (update.count === 1 ? ' pedido' : ' pedidos');
        if (noctivaWorkspace)
          noctivaCount = {
            count: update.count,
            lifetime: update.lifetime,
            revision: update.revision,
          };
        if (!stopped && baselineReady && update.lifetime > lifetime) {
          const added = update.lifetime - lifetime;
          notice.textContent = added === 1 ? 'Nuevo pedido. ' : 'Nuevos pedidos: ' + added + '. ';
          const link = document.createElement('a');
          link.href = listUrl;
          link.textContent = 'Ver pedidos';
          notice.append(link);
          if (audible) play();
        }
        baselineReady = true;
        lifetime = update.lifetime;
        revision = update.revision;
        delay = 5000;
      } catch {
        delay = 15000;
      } finally {
        inflight = false;
        if (!stopped && !document.hidden) timer = window.setTimeout(() => void check(), delay);
      }
    };
    document.addEventListener(
      'visibilitychange',
      () => {
        window.clearTimeout(timer);
        if (!document.hidden) void check();
      },
      options,
    );
    disposeOrderControls = () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(timer);
    };
    wrapper.hidden = false;
    timer = window.setTimeout(() => void check(), extraView ? 0 : 5000);
  }
}
document.addEventListener('pide-paga:workspace-changing', () => disposeOrderControls?.());
document.addEventListener('pide-paga:workspace-changed', mountOrders);
mountOrders();
