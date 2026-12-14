const toast = document.querySelector<HTMLElement>('[data-point-toast]');
if (toast) {
  // A refresh should not replay a successful save.
  const url = new URL(location.href);
  url.searchParams.delete('creado');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  setTimeout(() => {
    toast.classList.add('point-toast-leaving');
    setTimeout(() => toast.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240);
  }, 2000);
}

const dialog = document.querySelector<HTMLDialogElement>('[data-point-dialog]');
const title = dialog?.querySelector('h2');
const image = dialog?.querySelector('img');
if (dialog && title && image && typeof dialog.showModal === 'function') {
  document.querySelectorAll<HTMLAnchorElement>('[data-point-preview]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const {pointImage, pointLabel} = link.dataset;
      if (!pointImage || !pointLabel) return;
      title.textContent = pointLabel;
      image.src = pointImage;
      image.alt = 'Código QR de ' + pointLabel;
      dialog.showModal();
      event.preventDefault();
    });
  });
}

const printButton = document.querySelector<HTMLButtonElement>('[data-print-point]');
if (printButton) {
  printButton.addEventListener('click', () => window.print());
  if (new URL(location.href).searchParams.get('imprimir') === '1') {
    window.addEventListener('load', () => window.print(), {once: true});
  }
}
