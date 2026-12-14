export {};
const pointPanelHeader = 'X-Pide-Paga-Panel';
const pointPanelKind = 'delivery-points';

const mountedToasts=new WeakSet<HTMLElement>();
function dismissToast(toast: HTMLElement | null,after?:()=>void) {
  if (!toast||mountedToasts.has(toast)) return;
  mountedToasts.add(toast);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  setTimeout(() => {
    if(!toast.isConnected)return;
    const dismiss=()=>{if(toast.isConnected){toast.remove();after?.();}};
    if(reduce.matches){dismiss();return;}
    toast.classList.add('point-toast-leaving');
    setTimeout(dismiss,240);
  }, 2000);
}
function dismissPointToast(panel: HTMLElement) {
  dismissToast(panel.querySelector<HTMLElement>('[data-point-toast]'));
}
function mountOrderTrashToast() {
  const toast=document.querySelector<HTMLElement>('[data-order-trash-toast]');
  if(!toast)return;
  const url=new URL(location.href);
  dismissToast(toast,()=>{
    if(location.href!==url.href||url.searchParams.get('pedido')!=='borrado')return;
    url.searchParams.delete('pedido');
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  });
}

let mountedPanel: HTMLElement | null = null;
function mountPoints() {
  const pointPanel = document.querySelector<HTMLElement>('[data-point-panel]');
  if (!pointPanel || pointPanel === mountedPanel) return;
  mountedPanel = pointPanel;
  // For ordinary form navigation, a refresh should not replay a successful save.
  if (pointPanel.querySelector('[data-point-toast]')) {
    const url = new URL(location.href);
    url.searchParams.delete('creado');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    dismissPointToast(pointPanel);
  }

  pointPanel.addEventListener('click', event => {
    if (!(event.target instanceof Element) || event.defaultPrevented || event.ctrlKey ||
      event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const link = event.target.closest<HTMLAnchorElement>('[data-point-preview]');
    const dialog = pointPanel.querySelector<HTMLDialogElement>('[data-point-dialog]');
    const title = dialog?.querySelector('h2');
    const image = dialog?.querySelector('img');
    if (!link || !dialog || !title || !image || typeof dialog.showModal !== 'function') return;
    const {pointImage, pointLabel} = link.dataset;
    if (!pointImage || !pointLabel) return;
    title.textContent = pointLabel;
    image.src = pointImage;
    image.alt = 'Código QR de ' + pointLabel;
    dialog.showModal();
    event.preventDefault();
  });

  if (typeof fetch === 'function' && typeof DOMParser === 'function') {
    pointPanel.addEventListener('submit', event => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-point-async') ||
        form.method !== 'post' || new URL(form.action).origin !== location.origin) return;
      event.preventDefault();
      if (pointPanel.hasAttribute('aria-busy')) return;
      void updatePointPanel(pointPanel, form);
    });
  }
}

async function updatePointPanel(panel: HTMLElement, form: HTMLFormElement) {
  const data = new URLSearchParams();
  new FormData(form).forEach((value, key) => { if (typeof value === 'string') data.append(key, value); });
  const button = form.querySelector<HTMLButtonElement>('button[type=submit]');
  panel.querySelector('[data-point-request-error]')?.remove();
  panel.setAttribute('aria-busy', 'true');
  if (button) button.disabled = true;
  try {
    const response = await fetch(form.action, {
      method: 'POST', credentials: 'same-origin', mode: 'same-origin', body: data,
      headers: {[pointPanelHeader]: pointPanelKind},
    });
    if (response.status !== 200 && response.status !== 409 && response.status !== 422) throw new Error('point-status');
    if (response.headers.get(pointPanelHeader) !== pointPanelKind ||
      !response.headers.get('Content-Type')?.startsWith('text/html')) throw new Error('point-fragment');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const fragment = doc.body.firstElementChild;
    if (!fragment?.matches('[data-point-panel]') || fragment.nextElementSibling) throw new Error('point-panel');
    panel.replaceChildren(...fragment.childNodes);
    dismissPointToast(panel);
    (panel.querySelector<HTMLElement>('input:not([type=hidden])') ?? panel).focus({preventScroll: true});
  } catch {
    // The server might have applied the change; never replay a POST automatically.
    const error = document.createElement('p');
    error.className = 'notice error';
    error.setAttribute('role', 'alert');
    error.setAttribute('data-point-request-error', '');
    error.textContent = 'No se pudo confirmar el cambio. Consulta la lista antes de volver a intentarlo.';
    form.prepend(error);
    if (button) button.disabled = false;
  } finally {
    panel.removeAttribute('aria-busy');
  }
}

const mountDeliveryControls=()=>{mountPoints();mountOrderTrashToast();};
document.addEventListener('pide-paga:workspace-changed',mountDeliveryControls);
mountDeliveryControls();

document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!(event.target instanceof Element))return;
  const trigger=event.target.closest<HTMLAnchorElement>('[data-trash-confirm]');
  if(!trigger?.dataset.trashConfirm)return;
  const dialog=document.getElementById(trigger.dataset.trashConfirm);
  if(!(dialog instanceof HTMLDialogElement)||typeof dialog.showModal!=='function')return;
  dialog.showModal();
  event.preventDefault();
});

const printButton = document.querySelector<HTMLButtonElement>('[data-print-point]');
if (printButton) {
  printButton.addEventListener('click', () => window.print());
  if (new URL(location.href).searchParams.get('imprimir') === '1') {
    window.addEventListener('load', () => window.print(), {once: true});
  }
}
