import { focusSettingsField } from './settings-focus.js';
import { prepareHeaderPhoto } from './photo-resize.js';
import {
  defaultAppearance,
  isHex,
  normalizeAppearance,
  profileVariables,
  themeModes,
  colorKeys,
  warnings,
  shapes,
} from './noctiva-theme-model.js';
import type { Appearance, ThemeMode, ThemeColor, ThemeProfile } from './noctiva-theme-model.js';

let mount: AbortController | undefined;
export function bindAppearance() {
  mount?.abort();
  const root = document.querySelector<HTMLElement>('[data-appearance-editor]');
  const form = root?.closest('form');
  if (!root || !form) return;
  mount = new AbortController();
  const ctl = mount,
    opt = { signal: ctl.signal };
  function el<T extends HTMLElement = HTMLElement>(selector: string, parent: ParentNode = root!) {
    return parent.querySelector<T>(selector)!;
  }
  let saved: Appearance;
  try {
    saved =
      normalizeAppearance(JSON.parse(root.dataset.appearanceSaved ?? '')) ?? defaultAppearance();
  } catch {
    saved = defaultAppearance();
  }
  let revision = Number(root.dataset.appearanceRevision) || 0,
    draft = structuredClone(saved);
  let externalSaved: { profile: Appearance; revision: number } | undefined;
  let mode: ThemeMode = document.body.classList.contains('light') ? 'day' : 'night';
  const picks = new Map<ThemeMode, { file: File; bitmap: ImageBitmap }>();
  const pending = new Map<ThemeMode, number>();
  const imageErrors = new Map<ThemeMode, string>();
  const acknowledged = new Set<ThemeMode>();
  let seq = 0,
    busy = false;
  const file = el<HTMLInputElement>('[data-appearance-file]');
  const image = el<HTMLImageElement>('[data-appearance-image]');
  const summary = el<HTMLElement>('.settings-preview', form);
  const summaryCover = el<HTMLElement>('[data-appearance-cover]', summary);
  const summaryImage = el<HTMLImageElement>('[data-appearance-summary-image]', summary);
  const warning = el('[data-theme-warning]');
  const consent = el<HTMLInputElement>('[data-theme-confirm]');
  const consentLabel = el('[data-theme-confirm-label]');
  const error = el('[data-appearance-error]');
  const save = el<HTMLButtonElement>('.store-settings-save', form);
  const globalDirty = el<HTMLElement>('[data-settings-dirty]', form);
  const indicator = document.createElement('small');
  indicator.hidden = true;
  indicator.className = 'appearance-dirty';
  indicator.textContent = 'Cambios de apariencia sin guardar';
  globalDirty.after(indicator);
  const canvases = [image, summaryImage].map((img) => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.hidden = true;
    img.after(canvas);
    return canvas;
  });
  const dirty = () => !!picks.size || JSON.stringify(saved) !== JSON.stringify(draft);
  const fail = (message: string) => {
    error.textContent = message;
    error.hidden = !message;
  };
  const cover = (current: ThemeMode, original: boolean) =>
    '/tiendas/noctiva/' +
    (current === 'day' ? 'dia.webp' : 'noche.webp') +
    '?v=' +
    revision +
    (original ? '&original=1' : '');
  function render(sync = true) {
    const profile = draft[mode],
      original = defaultAppearance()[mode];
    const safe: ThemeProfile = { ...profile, colors: { ...profile.colors } };
    for (const key of colorKeys)
      if (!isHex(safe.colors[key])) safe.colors[key] = original.colors[key];
    for (const [key, value] of Object.entries(profileVariables(safe))) {
      root!.style.setProperty(key, value);
      summary.style.setProperty(key, value);
    }
    summary.dataset.themePreview = mode;
    for (const button of root!.querySelectorAll<HTMLButtonElement>('[data-appearance-mode]'))
      button.setAttribute('aria-pressed', String(button.dataset.appearanceMode === mode));
    for (const picker of root!.querySelectorAll<HTMLInputElement>('[data-palette-picker]'))
      picker.value = safe.colors[picker.dataset.palettePicker as ThemeColor].toLowerCase();
    if (sync) {
      for (const field of root!.querySelectorAll<HTMLInputElement>('[data-palette-text]'))
        field.value = profile.colors[field.dataset.paletteText as ThemeColor];
      for (const field of root!.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        '[data-theme-value]',
      ))
        field.value = String(profile[field.dataset.themeValue as 'x' | 'y' | 'buttons' | 'cards']);
      for (const field of root!.querySelectorAll<HTMLInputElement>('[data-appearance-identity]'))
        field.value = draft[field.dataset.appearanceIdentity as 'name' | 'tagline'];
    }
    for (const field of root!.querySelectorAll<HTMLInputElement>('[data-palette-text]')) {
      if (isHex(field.value)) field.removeAttribute('aria-invalid');
      else field.setAttribute('aria-invalid', 'true');
    }
    const invalid = colorKeys.some((key) => !isHex(profile.colors[key]));
    const concerns = invalid ? [] : warnings(safe, mode);
    warning.hidden = !invalid && !concerns.length;
    warning.textContent = invalid
      ? 'Escribe cada color como #RRGGBB.'
      : concerns.length
        ? 'Contraste insuficiente entre ' +
          concerns.join('; ') +
          '. Prueba con un texto más oscuro o un fondo más claro.'
        : '';
    consentLabel.hidden = !concerns.length;
    consent.checked = acknowledged.has(mode);
    el('[data-appearance-heading]', form!).textContent =
      mode === 'night'
        ? 'Modo oscuro · ' +
          (safe.colors.bg === original.colors.bg ? 'Noche ciruela' : 'Personalizado')
        : 'Modo claro · ' + (safe.colors.bg === original.colors.bg ? 'Original' : 'Personalizado');
    const chosen = picks.get(mode);
    const hide = profile.image === 'none';
    [image, summaryImage].forEach((img, i) => {
      const canvas = canvases[i];
      img.hidden = hide || !!chosen;
      canvas.hidden = hide || !chosen;
      if (chosen && !hide) {
        if (
          !canvas.width ||
          canvas.width !== chosen.bitmap.width ||
          canvas.height !== chosen.bitmap.height
        ) {
          canvas.width = chosen.bitmap.width;
          canvas.height = chosen.bitmap.height;
        }
        canvas.getContext('2d')?.drawImage(chosen.bitmap, 0, 0);
      } else if (!hide) {
        const src = cover(mode, profile.image === 'builtin');
        if (img.getAttribute('src') !== src) img.src = src;
      }
    });
    el('[data-appearance-cover-name]').textContent = draft.name || saved.name;
    el('strong', summaryCover).textContent = draft.name || saved.name;
    el('span', summaryCover).textContent = draft.tagline;
    el('[data-appearance-image-state]').textContent = pending.has(mode)
      ? 'Preparando imagen…'
      : chosen
        ? 'Imagen nueva · sin guardar'
        : hide
          ? 'Sin imagen'
          : 'Imagen actual';
    el<HTMLButtonElement>('[data-appearance-discard]').disabled = !dirty() && !pending.size;
    indicator.hidden = !dirty() && !pending.size;
  }
  function clean(current: ThemeMode) {
    pending.delete(current);
    imageErrors.delete(current);
    picks.get(current)?.bitmap.close();
    picks.delete(current);
  }
  function abort() {
    for (const m of themeModes) clean(m);
  }
  ctl.signal.addEventListener('abort', abort, { once: true });
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-appearance-mode]'))
    button.addEventListener(
      'click',
      () => {
        mode = button.dataset.appearanceMode === 'day' ? 'day' : 'night';
        fail(imageErrors.get(mode) ?? '');
        render();
      },
      opt,
    );
  for (const field of root.querySelectorAll<HTMLInputElement>(
    '[data-palette-picker],[data-palette-text]',
  )) {
    field.addEventListener(
      'input',
      () => {
        const key = (field.dataset.palettePicker ?? field.dataset.paletteText) as ThemeColor;
        draft[mode].colors[key] = field.value.toUpperCase();
        field.removeAttribute('aria-invalid');
        acknowledged.delete(mode);
        if (field.dataset.palettePicker)
          el<HTMLInputElement>('[data-palette-text="' + key + '"]').value = draft[mode].colors[key];
        render(false);
      },
      opt,
    );
  }
  for (const field of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    '[data-theme-value]',
  )) {
    field.addEventListener(
      'input',
      () => {
        const key = field.dataset.themeValue;
        if (key === 'x' || key === 'y') draft[mode][key] = Number(field.value);
        else if (key === 'buttons' || key === 'cards') {
          if (field.value === 'rounded' || field.value === 'soft' || field.value === 'square') {
            draft[mode][key] = field.value;
            if (key === 'buttons') draft[mode].buttonShapeEdited = true;
            else draft[mode].cardShapeEdited = true;
          }
        }
        render(false);
      },
      opt,
    );
  }
  for (const identity of root.querySelectorAll<HTMLInputElement>('[data-appearance-identity]'))
    identity.addEventListener(
      'input',
      () => {
        draft[identity.dataset.appearanceIdentity === 'name' ? 'name' : 'tagline'] = identity.value;
        identity.removeAttribute('aria-invalid');
        render(false);
      },
      opt,
    );
  consent.addEventListener(
    'change',
    () => {
      if (consent.checked) acknowledged.add(mode);
      else acknowledged.delete(mode);
    },
    opt,
  );
  file.addEventListener(
    'change',
    async () => {
      const source = file.files?.[0];
      file.value = '';
      if (!source) return;
      const editing = mode,
        ticket = ++seq;
      pending.set(editing, ticket);
      imageErrors.delete(editing);
      fail('');
      render();
      try {
        const processed = await prepareHeaderPhoto(source);
        if (ctl.signal.aborted || pending.get(editing) !== ticket) return;
        const bitmap = await createImageBitmap(processed);
        if (ctl.signal.aborted || pending.get(editing) !== ticket) {
          bitmap.close();
          return;
        }
        clean(editing);
        picks.set(editing, { file: processed, bitmap });
        draft[editing].image = 'custom';
      } catch (e) {
        if (!ctl.signal.aborted && pending.get(editing) === ticket) {
          const message = e instanceof Error ? e.message : 'No se pudo preparar la imagen.';
          imageErrors.set(editing, message);
          if (mode === editing) {
            fail(message);
            if (document.activeElement === file) focusSettingsField(file);
          }
        }
      } finally {
        if (pending.get(editing) === ticket) pending.delete(editing);
        if (!ctl.signal.aborted) render();
      }
    },
    opt,
  );
  el('[data-appearance-builtin]').addEventListener(
    'click',
    () => {
      clean(mode);
      const original = defaultAppearance()[mode];
      Object.assign(draft[mode], { image: 'builtin', x: original.x, y: original.y });
      fail('');
      render();
    },
    opt,
  );
  el('[data-appearance-none]').addEventListener(
    'click',
    () => {
      clean(mode);
      draft[mode].image = 'none';
      fail('');
      render();
    },
    opt,
  );
  el('[data-appearance-discard]').addEventListener(
    'click',
    () => {
      abort();
      if (externalSaved) {
        saved = externalSaved.profile;
        revision = externalSaved.revision;
        externalSaved = undefined;
      }
      draft = structuredClone(saved);
      acknowledged.clear();
      fail('');
      render();
    },
    opt,
  );
  form.addEventListener(
    'submit',
    async (e) => {
      if (!dirty() && !pending.size && !busy) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (busy) return;
      if (pending.size) {
        fail('Espera a que termine de prepararse la imagen.');
        return;
      }
      const valid = normalizeAppearance(draft);
      if (!valid) {
        let field: HTMLElement | undefined;
        if (!draft.name.trim() || draft.name.length > 64 || /[\x00-\x1f\x7f]/.test(draft.name))
          field = el('[data-appearance-identity="name"]');
        else if (draft.tagline.length > 100 || /[\x00-\x1f\x7f]/.test(draft.tagline))
          field = el('[data-appearance-identity="tagline"]');
        else {
          for (const candidate of themeModes) {
            const profile = draft[candidate];
            const color = colorKeys.find((key) => !isHex(profile.colors[key]));
            const key = !shapes.includes(profile.buttons)
              ? 'buttons'
              : !shapes.includes(profile.cards)
                ? 'cards'
                : !Number.isInteger(profile.x) || profile.x < 0 || profile.x > 100
                  ? 'x'
                  : !Number.isInteger(profile.y) || profile.y < 0 || profile.y > 100
                    ? 'y'
                    : '';
            if (color || key) {
              mode = candidate;
              render();
              field = color
                ? el('[data-palette-text="' + color + '"]')
                : el('[data-theme-value="' + key + '"]');
              break;
            }
          }
        }
        fail('Comprueba el nombre de la tienda y todos los colores hexadecimales.');
        if (field) {
          field.setAttribute('aria-invalid', 'true');
          focusSettingsField(field);
        }
        return;
      }
      const confirm = themeModes.filter(
        (m) =>
          warnings(valid[m], m).length &&
          JSON.stringify(valid[m].colors) !== JSON.stringify(saved[m].colors) &&
          !acknowledged.has(m),
      );
      if (confirm.length) {
        mode = confirm[0];
        render();
        fail('Corrige el contraste o confirma expresamente el aviso antes de guardar.');
        focusSettingsField(consent);
        return;
      }
      const response = new FormData();
      response.set('appearance', JSON.stringify(valid));
      response.set('revision', String(revision));
      for (const m of themeModes) {
        const photo = picks.get(m);
        if (photo) response.set('photo_' + m, photo.file);
        if (acknowledged.has(m)) response.set('contrast_' + m, '1');
      }
      busy = true;
      save.disabled = true;
      root!.setAttribute('inert', '');
      fail('');
      let failedField: HTMLElement | undefined;
      try {
        const result = await fetch('/tiendas/noctiva/ajustes/apariencia', {
          method: 'POST',
          body: response,
          signal: opt.signal,
          mode: 'same-origin',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        const data: unknown = await result.json().catch(() => null);
        if (!result.ok) {
          if (
            data &&
            typeof data === 'object' &&
            'mode' in data &&
            (data.mode === 'day' || data.mode === 'night') &&
            'field' in data
          ) {
            mode = data.mode;
            render();
            failedField =
              data.field === 'photo' ? file : data.field === 'contrast' ? consent : undefined;
          }
          throw new Error(
            data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
              ? data.error
              : 'No se pudo guardar la apariencia. Comprueba tu sesión.',
          );
        }
        if (
          !data ||
          typeof data !== 'object' ||
          !('appearance' in data) ||
          !('revision' in data) ||
          typeof data.revision !== 'number'
        )
          throw new Error('No se pudo verificar el guardado.');
        const returned = normalizeAppearance(data.appearance);
        if (!returned) throw new Error('No se pudo verificar el tema guardado.');
        saved = returned;
        draft = structuredClone(returned);
        revision = data.revision;
        externalSaved = undefined;
        abort();
        acknowledged.clear();
        render();
        document.dispatchEvent(new CustomEvent('noctiva:identity-updated', { detail: revision }));
        try {
          localStorage.setItem('pide-paga:noctiva:appearance-revision', String(revision));
        } catch {
          /* The current tab still updates. */
        }
        const notice = document.createElement('p');
        notice.setAttribute('role', 'status');
        notice.dataset.noticeOnly = '';
        notice.textContent = globalDirty.hidden
          ? 'Apariencia guardada.'
          : 'Apariencia guardada. Los otros ajustes siguen sin guardar.';
        form.prepend(notice);
      } catch (err) {
        if (!ctl.signal.aborted)
          fail(err instanceof Error ? err.message : 'No se pudo guardar la apariencia.');
      } finally {
        if (!ctl.signal.aborted) {
          busy = false;
          root!.removeAttribute('inert');
          save.disabled = false;
          form.dispatchEvent(new Event('input', { bubbles: true }));
          if (failedField) focusSettingsField(failedField);
        }
      }
    },
    opt,
  );
  document.addEventListener(
    'noctiva:appearance-synced',
    (event) => {
      const incoming = event instanceof CustomEvent ? event.detail : null;
      if (!incoming || !Number.isSafeInteger(incoming.revision) || incoming.revision <= revision)
        return;
      const profile = normalizeAppearance(incoming.appearance);
      if (!profile) return;
      if (dirty() || pending.size || busy) {
        if (!externalSaved || incoming.revision > externalSaved.revision)
          externalSaved = { profile, revision: incoming.revision };
        fail(
          'La apariencia guardada cambió en otra pestaña. Tu borrador se conserva. Descártalo o recarga para partir del tema actualizado.',
        );
        return;
      }
      saved = profile;
      draft = structuredClone(profile);
      revision = incoming.revision;
      fail('');
      render();
    },
    opt,
  );
  window.addEventListener(
    'beforeunload',
    (event) => {
      if (dirty() || pending.size) {
        event.preventDefault();
        event.returnValue = true;
      }
    },
    opt,
  );
  const leave = () =>
    (!dirty() && !pending.size) ||
    window.confirm('Hay cambios de apariencia sin guardar. ¿Salir sin guardarlos?');
  document.addEventListener(
    'pide-paga:workspace-pop',
    (event) => {
      if (!leave()) event.preventDefault();
    },
    opt,
  );
  document.addEventListener(
    'click',
    (event) => {
      if (
        !(event.target instanceof Element) ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link = event.target.closest('a[href]');
      if (
        link instanceof HTMLAnchorElement &&
        link.target !== '_blank' &&
        link.href.split('#')[0] !== location.href.split('#')[0] &&
        !leave()
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { ...opt, capture: true },
  );
  render();
}
document.addEventListener('pide-paga:workspace-changing', () => mount?.abort());
document.addEventListener('pide-paga:workspace-changed', bindAppearance);
bindAppearance();
