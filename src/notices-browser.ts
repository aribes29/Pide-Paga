export {};

const candidate = 'main :is([role="status"],[role="alert"]):not([data-inline-only])';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const noticeDurationMs = 3000;
const exitMs = 240;
type Notice = {
  source: HTMLElement;
  toast: HTMLElement;
  temporary: boolean;
  key: string;
  timer: number;
  url: string;
  query?: string;
};
const seen = new WeakMap<HTMLElement, Notice>();
const active = new Set<Notice>();
const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(position) : null;

function position() {
  let offset = 0;
  for (const entry of [...active].reverse()) {
    entry.toast.style.setProperty('--platform-toast-offset', offset + 'px');
    offset += entry.toast.offsetHeight + 8;
  }
}
function stop(entry: Notice, expired: boolean) {
  if (!active.delete(entry)) return;
  clearTimeout(entry.timer);
  resize?.unobserve(entry.toast);
  if (!entry.temporary) entry.toast.remove();
  else {
    entry.toast.classList.remove('platform-toast', 'platform-toast-leaving');
    delete entry.toast.dataset.platformToastTone;
    entry.toast.style.removeProperty('--platform-toast-offset');
    if (expired) {
      if (entry.source.hasAttribute('data-cart-message')) entry.source.textContent = '';
      else entry.source.remove();
    }
  }
  if (expired && entry.query && location.href === entry.url) {
    const url = new URL(entry.url);
    if (url.searchParams.has(entry.query)) {
      url.searchParams.delete(entry.query);
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
  }
  position();
}
function leave(entry: Notice) {
  if (reduce.matches) {
    stop(entry, true);
    return;
  }
  entry.toast.classList.add('platform-toast-leaving');
  entry.timer = window.setTimeout(() => stop(entry, true), exitMs);
}
function show(source: HTMLElement) {
  const availability = source.hasAttribute('data-availability-notice');
  const title = (
    availability
      ? source.querySelector('[data-availability-copy]')?.textContent
      : source.textContent
  )
    ?.trim()
    .replace(/\s+/g, ' ');
  if (!title || source.closest('[hidden],dialog:not([open])') || source.id === 'product-progress')
    return;
  const error = source.getAttribute('role') === 'alert' || source.dataset.noticeTone === 'error';
  const tone = error ? 'error' : 'success';
  const key = tone + '\0' + title;
  const previous = seen.get(source);
  if (previous?.key === key) return;
  if (previous) stop(previous, false);
  // A lateral-only error uses its original live region; no second visible or announced copy.
  // Keep the inline detail of other field errors and receipts.
  const temporary =
    source.hasAttribute('data-notice-only') ||
    source.hasAttribute('data-cart-message') ||
    (!error && !source.matches('[data-order-notice]') && !source.querySelector('a,button'));
  const toast = temporary ? source : document.createElement('p');
  if (!temporary) {
    toast.setAttribute('aria-hidden', 'true');
    toast.textContent = title;
    (source.closest('dialog[open]') ?? document.body).append(toast);
  }
  toast.classList.add('platform-toast');
  toast.dataset.platformToastTone = tone;
  const entry: Notice = {
    source,
    toast,
    temporary,
    key,
    timer: 0,
    url: location.href,
    query: source.dataset.noticeQuery,
  };
  if (availability) {
    for (const prior of active)
      if (prior.source.hasAttribute('data-availability-notice')) stop(prior, true);
  }
  seen.set(source, entry);
  active.add(entry);
  resize?.observe(toast);
  if (active.size > 3) stop(active.values().next().value!, true);
  position();
  entry.timer = window.setTimeout(
    () => leave(entry),
    (availability ? 4500 : noticeDurationMs) - (reduce.matches ? 0 : exitMs),
  );
}
function scan() {
  for (const entry of active) {
    if (!entry.source.isConnected) stop(entry, false);
    else if (entry.source.closest('[hidden],dialog:not([open])'))
      stop(
        entry,
        entry.temporary &&
          (entry.query !== undefined || entry.source.hasAttribute('data-notice-only')),
      );
  }
  for (const source of document.querySelectorAll<HTMLElement>(candidate)) {
    if (!source.textContent?.trim()) {
      const entry = seen.get(source);
      if (entry) {
        stop(entry, false);
        seen.delete(source);
      }
      continue;
    }
    show(source);
  }
}
if (document.body) {
  scan();
  new MutationObserver(scan).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['hidden', 'open', 'role', 'data-notice-tone'],
  });
}
