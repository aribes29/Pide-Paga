export {};
const toggle = document.querySelector('#theme');
const knob = toggle?.querySelector('span');
if (toggle instanceof HTMLButtonElement && knob instanceof HTMLElement) {
  const update = (light: boolean) => {
    document.body.classList.toggle('light', light);
    if (document.body.classList.contains('noctiva-ui'))
      document.documentElement.classList.toggle('noctiva-day', light);
    const colorScheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (colorScheme && !colorScheme.hasAttribute('data-preserve-palette'))
      colorScheme.content = light ? 'only light' : 'dark';
    toggle.setAttribute('aria-pressed', String(light));
    toggle.setAttribute('aria-label', light ? 'Modo oscuro' : 'Modo claro');
    knob.textContent = light ? '☀️' : '🌙';
  };
  const preference = 'noctiva-day-theme';
  try {
    update(localStorage.getItem(preference) === 'day');
  } catch {
    /* The toggle still works. */
  }
  toggle.addEventListener('click', () => {
    const light = !document.body.classList.contains('light');
    update(light);
    try {
      localStorage.setItem(preference, light ? 'day' : 'night');
    } catch {
      /* Preference stays on this page. */
    }
  });
}

// Preserve vertical working position while making the active tab visible on narrow screens.
function revealActiveMerchantTab() {
  const nav = document.querySelector<HTMLElement>('.noctiva-ui.merchant-ui .merchant-nav');
  const current = nav?.querySelector<HTMLElement>('[aria-current=page]');
  if (!nav || !current) return;
  const overflow = nav.scrollWidth > nav.clientWidth + 1;
  const hint = document.querySelector<HTMLElement>('#merchant-scroll-hint');
  if (hint) hint.hidden = !overflow;
  if (!overflow) return;
  if (nav.hasAttribute('data-utility-nav')) {
    nav.scrollLeft +=
      current.getBoundingClientRect().left +
      current.offsetWidth / 2 -
      nav.getBoundingClientRect().left -
      nav.clientWidth / 2;
    return;
  }
  const outer = nav.getBoundingClientRect(),
    item = current.getBoundingClientRect();
  if (item.left < outer.left || item.right > outer.right)
    nav.scrollLeft += item.left + item.width / 2 - outer.left - outer.width / 2;
}
revealActiveMerchantTab();
document.addEventListener('pide-paga:workspace-changed', revealActiveMerchantTab);
window.addEventListener('resize', revealActiveMerchantTab);
void document.fonts?.ready.then(revealActiveMerchantTab);

const appearanceStorageKey = 'pide-paga:noctiva:appearance-revision';
const merchantTheme = document.body.matches('.noctiva-ui.merchant-ui');
type Identity = { name: string; tagline: string; revision: number; appearance?: unknown };
let shown: Identity | undefined;
function paintIdentity(profile: Identity) {
  if (!profile.revision) return;
  for (const identity of document.querySelectorAll('.store-identity')) {
    const name = identity.querySelector('.client-shop-name'),
      tag = identity.querySelector<HTMLElement>('.store-subtitle');
    if (name) name.textContent = profile.name;
    if (tag) {
      tag.textContent = profile.tagline;
      tag.hidden = !profile.tagline;
    }
  }
  const base = merchantTheme ? '/tiendas/noctiva' : '/comprar/noctiva';
  for (const art of document.querySelectorAll('.client-hero-art')) {
    for (const [mode, file] of [
      ['night', 'noche'],
      ['day', 'dia'],
    ]) {
      const image = art.querySelector<HTMLImageElement>('.' + mode),
        src = base + '/' + file + '.webp?v=' + profile.revision;
      if (image && image.getAttribute('src') !== src) image.src = src;
    }
  }
}
async function applySavedNoctivaIdentity(refreshAssets = false) {
  if (!document.body.classList.contains('noctiva-ui')) return;
  try {
    const reply = await fetch('/noctiva-identidad.json', {
      mode: 'same-origin',
      cache: 'no-store',
    });
    if (!reply.ok) return;
    const profile = (await reply.json()) as Identity;
    if (
      typeof profile.name !== 'string' ||
      typeof profile.tagline !== 'string' ||
      !Number.isSafeInteger(profile.revision) ||
      profile.revision < (shown?.revision ?? 0)
    )
      return;
    shown = profile;
    paintIdentity(profile);
    if (!refreshAssets) return;
    // Keep the existing sheet visible while the replacement loads.
    const css = document.querySelector<HTMLLinkElement>('[data-noctiva-theme-sheet]');
    const url = '/noctiva-apariencia.css?v=' + profile.revision;
    if (css && css.getAttribute('href') !== url) {
      const replacement = document.createElement('link');
      replacement.rel = 'stylesheet';
      replacement.href = url;
      replacement.addEventListener(
        'load',
        () => {
          if (profile.revision !== shown?.revision || !css.isConnected) {
            replacement.remove();
            return;
          }
          replacement.setAttribute('data-noctiva-theme-sheet', '');
          css.remove();
        },
        { once: true },
      );
      replacement.addEventListener('error', () => replacement.remove(), { once: true });
      css.after(replacement);
    }
    document.dispatchEvent(new CustomEvent('noctiva:appearance-synced', { detail: profile }));
  } catch {
    /* Keep the original theme if it cannot refresh. */
  }
}
void applySavedNoctivaIdentity();
document.addEventListener('pide-paga:workspace-changed', () => {
  if (shown) paintIdentity(shown);
});
if (merchantTheme) {
  document.addEventListener('noctiva:identity-updated', () => void applySavedNoctivaIdentity(true));
  window.addEventListener('storage', (event) => {
    if (event.key === appearanceStorageKey && event.newValue && /^\d+$/.test(event.newValue))
      void applySavedNoctivaIdentity(true);
  });
}
