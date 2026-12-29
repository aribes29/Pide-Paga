import {
  maxPhotoBytes,
  parseProvisionalProductPrice,
  productInputIssues,
  type ProductFieldIssue,
  type ProductFormField,
} from './application/product.js';
import { inspectStockLevels } from './application/inventory.js';
import { focusSettingsField } from './settings-focus.js';
import { preparePhoto } from './photo-resize.js';
import { paintBadgeColor, paintProductBadges } from './product-badge.js';

const productFields: readonly ProductFormField[] = [
  'name',
  'shortName',
  'badgeColor',
  'category',
  'description',
  'ingredients',
  'quantity',
  'unit',
  'price',
  'stockUnits',
  'saleUnits',
  'photo',
];
const productField = (field: unknown): field is ProductFormField =>
  typeof field === 'string' && productFields.some((candidate) => candidate === field);
let pageListeners: AbortController | undefined;
function mountProductControls() {
  paintProductBadges();
  pageListeners?.abort();
  pageListeners = new AbortController();
  const options = { signal: pageListeners.signal };
  const form = document.querySelector<HTMLFormElement>('#product-form');
  const feedback = document.querySelector<HTMLParagraphElement>('#product-feedback');
  const progress = document.querySelector<HTMLParagraphElement>('#product-progress');
  const button = document.querySelector<HTMLButtonElement>(
    'button[form="product-form"][type="submit"]',
  );
  const photoInput = form?.querySelector<HTMLInputElement>('#photo');

  const levels = (target: HTMLFormElement) => {
    const stock = target.elements.namedItem('stockUnits'),
      sale = target.elements.namedItem('saleUnits');
    if (!(stock instanceof HTMLInputElement) || !(sale instanceof HTMLInputElement)) return true;
    const price = target.elements.namedItem('price');
    const provisional =
      price instanceof HTMLInputElement && parseProvisionalProductPrice(price.value) === 0;
    const tooMany =
      Number.isFinite(sale.valueAsNumber) &&
      Number.isFinite(stock.valueAsNumber) &&
      sale.valueAsNumber > stock.valueAsNumber;
    const issue = tooMany
      ? 'Las unidades a la venta no pueden superar el inventario.'
      : provisional && sale.valueAsNumber > 0
        ? 'Indica un precio mayor que cero antes de poner unidades a la venta.'
        : '';
    const invalid = !!issue;
    sale.setCustomValidity(issue);
    if (invalid) sale.setAttribute('aria-invalid', 'true');
    else sale.removeAttribute('aria-invalid');
    const error = target.querySelector<HTMLElement>('[data-level-error]');
    if (error) {
      error.textContent = issue;
      error.hidden = !invalid;
      if (invalid) sale.setAttribute('aria-describedby', error.id);
      else sale.removeAttribute('aria-describedby');
    }
    return !invalid;
  };
  function bindOverview() {
    for (const card of document.querySelectorAll<HTMLFormElement>('form.card-stock')) {
      let savedTimer = 0;
      const update = () => {
        const same = [
          ['stockUnits', 'previousStock'],
          ['saleUnits', 'previousSale'],
          ['price', 'previousPrice'],
        ].every(([current, before]) => {
          const field = card.elements.namedItem(current),
            original = card.elements.namedItem(before);
          return (
            field instanceof HTMLInputElement &&
            original instanceof HTMLInputElement &&
            field.value.trim().replace(',', '.') === original.value.replace(',', '.')
          );
        });
        const stock = card.elements.namedItem('stockUnits'),
          sale = card.elements.namedItem('saleUnits'),
          price = card.elements.namedItem('price');
        if (
          !(stock instanceof HTMLInputElement) ||
          !(sale instanceof HTMLInputElement) ||
          !(price instanceof HTMLInputElement)
        )
          return;
        const stockIssue = !stock.validity.valid ? 'Indica un inventario entero no negativo.' : '';
        sale.setCustomValidity('');
        const priceCents = parseProvisionalProductPrice(price.value);
        const saleIssue = !sale.validity.valid
          ? 'Indica una cantidad a la venta entera no negativa.'
          : !stockIssue && sale.valueAsNumber > stock.valueAsNumber
            ? 'Las unidades a la venta no pueden superar el inventario.'
            : priceCents === 0 && sale.valueAsNumber > 0
              ? 'Indica un precio mayor que cero antes de poner unidades a la venta.'
              : '';
        sale.setCustomValidity(saleIssue);
        const priceIssue =
          priceCents === undefined ? 'Indica un precio no negativo, con hasta dos decimales.' : '';
        const issue = stockIssue || saleIssue || priceIssue;
        const error = card.querySelector<HTMLElement>('[data-level-error]');
        if (error) {
          if (error.textContent !== issue) error.textContent = issue;
          error.hidden = !issue;
        }
        for (const [field, problem] of [
          [stock, stockIssue],
          [sale, saleIssue],
          [price, priceIssue],
        ] as const) {
          if (problem) {
            field.setAttribute('aria-invalid', 'true');
            if (error?.id) field.setAttribute('aria-describedby', error.id);
          } else {
            field.removeAttribute('aria-invalid');
            field.removeAttribute('aria-describedby');
          }
        }
        for (const [field, limit] of [
          [stock, Number(stock.max)],
          [sale, priceCents === 0 ? 0 : stockIssue ? Number(sale.max) : stock.valueAsNumber],
        ] as const) {
          const arrows = field
            .closest<HTMLElement>('.card-stock-stepper')
            ?.querySelector<HTMLElement>('[data-card-arrows]');
          if (!arrows) continue;
          arrows.hidden = false;
          const amount = field.valueAsNumber;
          for (const arrow of arrows.querySelectorAll<HTMLButtonElement>('[data-card-step]')) {
            const unavailable =
              arrow.dataset.cardStep === '1'
                ? Number.isFinite(amount)
                  ? amount >= limit
                  : limit < 1
                : !Number.isFinite(amount) || amount <= 0;
            arrow.setAttribute('aria-disabled', String(unavailable));
          }
        }
        const save = card.querySelector<HTMLButtonElement>('button[type=submit]');
        if (save) {
          save.disabled = !!issue || same;
          const confirmation = card.querySelector<HTMLElement>('.card-stock-note[role=status]');
          if (!same && save.hasAttribute('data-card-saved')) {
            clearTimeout(savedTimer);
            delete save.dataset.cardSaved;
            save.textContent = 'Guardar';
          } else if (
            same &&
            confirmation?.textContent?.trim() === 'Cambios guardados.' &&
            !confirmation.hasAttribute('data-feedback-shown')
          ) {
            confirmation.dataset.feedbackShown = '';
            save.dataset.cardSaved = '';
            save.textContent = 'Guardado ✓';
            clearTimeout(savedTimer);
            savedTimer = window.setTimeout(() => {
              if (save.isConnected) {
                delete save.dataset.cardSaved;
                save.textContent = 'Guardar';
              }
            }, 2000);
          }
        }
      };
      card.addEventListener('input', update, options);
      card.addEventListener(
        'click',
        (event) => {
          const target =
            event.target instanceof Element
              ? event.target.closest<HTMLButtonElement>('button[data-card-step]')
              : null;
          if (
            !target ||
            target.getAttribute('aria-disabled') === 'true' ||
            card.getAttribute('aria-busy') === 'true'
          )
            return;
          const field = target
            .closest('.card-stock-stepper')
            ?.querySelector<HTMLInputElement>('input');
          if (!field) return;
          if (target.dataset.cardStep === '1') field.stepUp();
          else field.stepDown();
          field.dispatchEvent(new Event('input', { bubbles: true }));
        },
        options,
      );
      const observer = new MutationObserver((records) => {
        if (records.some((r) => r.target === card)) update();
      });
      observer.observe(card, { childList: true });
      options.signal.addEventListener(
        'abort',
        () => {
          observer.disconnect();
          clearTimeout(savedTimer);
        },
        { once: true },
      );
      update();
    }
  }
  bindOverview();

  if (form && feedback && progress && button && photoInput && typeof window.fetch === 'function') {
    const preview = form.querySelector<HTMLImageElement>('[data-product-preview-image]'),
      empty = form.querySelector<HTMLElement>('[data-product-no-photo]');
    const name = form.querySelector<HTMLElement>('[data-product-preview-name]'),
      price = form.querySelector<HTMLElement>('[data-preview-amount]');
    const packPreview = form.querySelector<HTMLElement>('[data-preview-pack]');
    const uploadImage = form.querySelector<HTMLImageElement>('[data-product-upload-image]');
    const editPath = form.getAttribute('action') ?? '';
    const savedPhotoPath =
      /^\/tiendas\/[a-z0-9-]+\/productos\/(?:[a-zA-Z0-9_.!~*'()-]|%[a-fA-F0-9]{2})+\/editar$/.test(
        editPath,
      )
        ? editPath.slice(0, -'/editar'.length) + '/foto'
        : undefined;
    // Keep the server-rendered image. Never read a DOM URL and assign it to another image.
    const photoSlots = [preview, uploadImage].flatMap((original) => {
      if (!original) return [];
      const hasSaved = !!savedPhotoPath && original.getAttribute('src') === savedPhotoPath;
      if (!hasSaved) original.removeAttribute('src');
      original.hidden = !hasSaved;
      const temporary = original.cloneNode(false) as HTMLImageElement;
      temporary.removeAttribute('src');
      temporary.hidden = false;
      if (original === uploadImage) temporary.alt = 'Vista previa de la nueva foto';
      return [{ original, temporary, hasSaved }];
    });
    const undo = form.querySelector<HTMLButtonElement>('[data-product-undo-photo]');
    const description = form.querySelector<HTMLTextAreaElement>('#description');
    const stock = form.querySelector<HTMLInputElement>('#initial-stock'),
      sale = form.querySelector<HTMLInputElement>('#initial-sale');
    const quantity = form.querySelector<HTMLInputElement>('#quantity'),
      unit = form.querySelector<HTMLSelectElement>('#unit');
    const stockStatus = form.querySelector<HTMLElement>('[data-preview-stock]');
    const culture = form.querySelector<HTMLElement>('[data-preview-culture]');
    const shortName = form.querySelector<HTMLInputElement>('#short-name'),
      badgeColor = form.querySelector<HTMLInputElement>('#badge-color');
    const descriptionPreview = form.querySelector<HTMLElement>('[data-preview-description]');
    const isNoctiva = !!form.closest('[data-noctiva-editor]');
    const creating = !form.hasAttribute('data-edit-product');
    // Keep Guardar usable for creation; our submit handler checks native and
    // domain constraints in form order before sending anything.
    if (creating) form.noValidate = true;
    let activeError: { field: ProductFormField; describedBy: string } | undefined;
    const inputName = form.querySelector<HTMLInputElement>('#name'),
      inputPrice = form.querySelector<HTMLInputElement>('#price');
    const priceValue = () => Number(inputPrice?.value.replace(',', '.'));
    const numberFormatter = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
    let objectUrl: string | undefined;
    const editFields = Array.from(
      form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input:not([type=hidden],[type=file]),select,textarea',
      ),
    );
    const original = editFields.map((field) => field.value);
    let busy = false,
      committed = false,
      leaving = false;
    const dirty = () =>
      !!photoInput.files?.length || editFields.some((field, i) => field.value !== original[i]);
    const allowExit = () =>
      !isNoctiva ||
      committed ||
      leaving ||
      !dirty() ||
      window.confirm('Hay cambios sin guardar. ¿Quieres salir sin guardarlos?');
    if (isNoctiva) {
      document.addEventListener(
        'click',
        (event) => {
          const link =
            event.target instanceof Element
              ? event.target.closest<HTMLAnchorElement>('a[href]')
              : null;
          if (
            !link ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            (link.target && link.target !== '_self')
          )
            return;
          if (link.href.split('#')[0] === location.href.split('#')[0]) return;
          if (!allowExit()) {
            event.preventDefault();
            event.stopImmediatePropagation();
          } else if (dirty() && !committed) {
            leaving = true;
            window.setTimeout(() => {
              leaving = false;
            }, 1000);
          }
        },
        { ...options, capture: true },
      );
      window.addEventListener(
        'beforeunload',
        (event) => {
          if (!committed && !busy && !leaving && dirty()) {
            event.preventDefault();
            event.returnValue = '';
          }
        },
        options,
      );
      document.addEventListener(
        'pide-paga:workspace-pop',
        (event) => {
          if (!allowExit()) event.preventDefault();
        },
        options,
      );
    }
    const refresh = () => {
      const valid = levels(form);
      if (isNoctiva && stock && sale) {
        const error = form.querySelector<HTMLElement>('[data-level-error]');
        for (const field of [stock, sale]) {
          const invalid =
            field.validity.rangeUnderflow ||
            field.validity.rangeOverflow ||
            field.validity.stepMismatch ||
            field.validity.badInput;
          if (invalid) {
            field.setAttribute('aria-invalid', 'true');
            if (error) field.setAttribute('aria-describedby', error.id);
          } else if (field !== sale || valid) {
            field.removeAttribute('aria-invalid');
            field.removeAttribute('aria-describedby');
          }
          if (invalid && error) {
            error.hidden = false;
            error.textContent = field.validity.rangeUnderflow
              ? 'No se permiten existencias negativas.'
              : 'Introduce un número entero válido.';
          }
        }
        const amount = quantity?.value.trim();
        quantity?.setCustomValidity(
          amount && Number(amount.replace(',', '.')) < 0
            ? 'La cantidad no puede ser negativa.'
            : '',
        );
        inputPrice?.setCustomValidity(
          inputPrice.value.trim() && priceValue() < 0 ? 'El precio no puede ser negativo.' : '',
        );
        for (const field of [quantity, inputPrice]) {
          if (field?.validity.customError) {
            field.setAttribute('aria-invalid', 'true');
          } else field?.removeAttribute('aria-invalid');
          const msg = form.querySelector<HTMLElement>('[data-negative-for="' + field?.id + '"]');
          if (msg) {
            msg.hidden = !field?.validity.customError;
            msg.textContent = field?.validationMessage ?? '';
          }
        }
      }
      button.disabled =
        busy ||
        committed ||
        (!creating && (!valid || (isNoctiva && !form.checkValidity()) || !dirty()));
      if (activeError) markActiveError();
      const text = inputName?.value.trim() || '';
      if (name) name.textContent = text || 'Nombre del producto';
      const pack = quantity?.value.trim();
      if (price)
        price.textContent = inputPrice?.value.trim()
          ? isNoctiva && !Number.isNaN(priceValue())
            ? numberFormatter.format(priceValue())
            : inputPrice.value.trim() + ' €'
          : 'Precio por indicar';
      if (packPreview)
        packPreview.textContent = pack && unit?.value ? ' · ' + pack + ' ' + unit.value : '';
      if (stockStatus && sale) {
        const count = sale.valueAsNumber,
          visibility = form.dataset.previewVisible !== '0';
        stockStatus.toggleAttribute('data-scarce', visibility && count > 0 && count <= 5);
        stockStatus.classList.toggle('noctiva-low-stock', visibility && count > 0 && count <= 5);
        stockStatus.textContent = !visibility
          ? 'No visible'
          : !Number.isFinite(count)
            ? 'Existencias por indicar'
            : count === 0
              ? 'Agotado'
              : count === 1
                ? 'Queda 1'
                : count <= 5
                  ? 'Quedan ' + count
                  : 'Disponible';
      }
      if (shortName && badgeColor) {
        paintBadgeColor(shortName, badgeColor.value);
        if (culture) {
          const label = shortName.value.trim();
          culture.hidden = !label;
          culture.textContent = label;
          paintBadgeColor(culture, badgeColor.value);
        }
      }
      if (descriptionPreview) {
        const copy = description?.value.trim() ?? '';
        descriptionPreview.textContent =
          isNoctiva &&
          /premium|mixto/i.test(text) &&
          /original.+shirota.+gasseri.+helveticus/i.test(copy)
            ? 'Mezcla de los cuatro cultivos: Original, Shirota, Gasseri y Helveticus, 100 g de cada uno'
            : copy || 'Descripción breve del producto';
      }
    };
    function control(field: ProductFormField) {
      const element = form!.elements.namedItem(field);
      return element instanceof HTMLElement ? element : undefined;
    }
    function errorControls(field: ProductFormField) {
      const input = control(field);
      const visible =
        field === 'photo'
          ? form!.querySelector<HTMLElement>('[data-product-picker]:not([hidden])')
          : null;
      return [input, visible].filter((el): el is HTMLElement => !!el);
    }
    function clearActiveError() {
      if (!activeError) return;
      for (const el of errorControls(activeError.field)) {
        el.removeAttribute('aria-invalid');
        const described = (el.getAttribute('aria-describedby') ?? '')
          .split(/\s+/)
          .filter((id) => id && id !== activeError?.describedBy);
        if (described.length) el.setAttribute('aria-describedby', described.join(' '));
        else el.removeAttribute('aria-describedby');
      }
      activeError = undefined;
    }
    function markActiveError(focus = false) {
      if (!activeError) return;
      const controls = errorControls(activeError.field);
      for (const el of controls) {
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute(
          'aria-describedby',
          Array.from(
            new Set([
              ...(el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean),
              activeError.describedBy,
            ]),
          ).join(' '),
        );
      }
      if (focus) focusSettingsField(controls.at(-1));
    }
    function firstCreateIssue(): ProductFieldIssue | undefined {
      const data = new FormData(form!);
      const issues = productInputIssues(
        data,
        !creating,
        !form!.querySelector<HTMLTextAreaElement>('#description')?.required,
      ).issues;
      const category = control('category');
      if (!(category instanceof HTMLSelectElement) || !category.value)
        issues.push({ field: 'category', error: 'Selecciona una categoría de producto válida.' });
      const inventory = inspectStockLevels(data);
      if ('field' in inventory) {
        issues.push({
          field: inventory.field,
          error:
            inventory.field === 'saleUnits' &&
            stock &&
            sale &&
            Number.isFinite(stock.valueAsNumber) &&
            Number.isFinite(sale.valueAsNumber) &&
            sale.valueAsNumber > stock.valueAsNumber
              ? 'Las unidades a la venta no pueden superar el inventario.'
              : inventory.field === 'stockUnits'
                ? 'Indica un inventario entero no negativo.'
                : 'Indica una cantidad a la venta entera no negativa.',
        });
      }
      const file = photoInput!.files?.[0];
      if (file) {
        const error = !file.size
          ? 'La foto está vacía. Elige otra o deja el campo sin rellenar.'
          : !/^image\/(?:jpeg|png|webp)$/.test(file.type)
            ? 'Usa una foto en formato JPEG, PNG o WebP.'
            : file.size > 30_000_000
              ? 'La foto supera los 30 MB y este dispositivo no puede prepararla aquí.'
              : '';
        if (error) issues.push({ field: 'photo', error });
      }
      // DOM order is visual order in both creation templates. Optional fields
      // do not produce a missing-value error, only a bad submitted value.
      for (const element of form!.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >('input:not([type=hidden]),textarea,select')) {
        const field = element.name;
        if (!productField(field)) continue;
        const problem = issues.find((entry) => entry.field === field);
        if (problem)
          return {
            field,
            error: element.validity.customError ? element.validationMessage : problem.error,
          };
        if (!element.validity.valid) return { field, error: element.validationMessage };
      }
    }
    const showPhoto = () => {
      const file = photoInput.files?.[0];
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl =
        file && /^image\/(?:jpeg|png|webp)$/.test(file.type)
          ? URL.createObjectURL(file)
          : undefined;
      for (const { original, temporary } of photoSlots) {
        if (objectUrl) {
          temporary.src = objectUrl;
          if (original.parentNode) original.replaceWith(temporary);
        } else {
          if (temporary.parentNode) temporary.replaceWith(original);
          temporary.removeAttribute('src');
        }
      }
      if (undo) undo.hidden = !file;
      if (empty)
        empty.hidden =
          !!objectUrl || photoSlots.some((slot) => slot.original === preview && slot.hasSaved);
      refresh();
    };
    if (empty) empty.hidden = photoSlots.some((slot) => slot.original === preview && slot.hasSaved);
    photoInput.addEventListener(
      'change',
      () => {
        if (activeError?.field === 'photo') {
          clearActiveError();
          feedback.hidden = true;
          feedback.textContent = '';
        }
        showPhoto();
      },
      options,
    );
    undo?.addEventListener(
      'click',
      () => {
        photoInput.value = '';
        if (activeError?.field === 'photo') {
          clearActiveError();
          feedback.hidden = true;
          feedback.textContent = '';
        }
        showPhoto();
        form.querySelector<HTMLElement>('[data-product-picker]')?.focus();
      },
      options,
    );
    document.querySelector('#product-trash-form')?.addEventListener(
      'submit',
      () => {
        leaving = true;
        window.setTimeout(() => {
          leaving = false;
        }, 1000);
      },
      options,
    );
    const picker = form.querySelector<HTMLButtonElement>('[data-product-picker]'),
      drop = form.querySelector<HTMLElement>('[data-product-drop]');
    if (picker) {
      picker.hidden = false;
      photoInput.classList.add('sr-only');
      photoInput.tabIndex = -1;
      picker.addEventListener('click', () => photoInput.click(), options);
    }
    drop?.addEventListener(
      'dragover',
      (event) => {
        if (event.dataTransfer?.types.includes('Files')) {
          event.preventDefault();
          drop.dataset.dragover = '';
        }
      },
      options,
    );
    drop?.addEventListener('dragleave', () => delete drop.dataset.dragover, options);
    drop?.addEventListener(
      'drop',
      (event) => {
        event.preventDefault();
        delete drop.dataset.dragover;
        const file = event.dataTransfer?.files[0];
        if (!file) return;
        const data = new DataTransfer();
        data.items.add(file);
        photoInput.files = data.files;
        if (activeError?.field === 'photo') {
          clearActiveError();
          feedback.hidden = true;
          feedback.textContent = '';
        }
        showPhoto();
      },
      options,
    );
    form.addEventListener(
      'input',
      (event) => {
        if (activeError && event.target === control(activeError.field)) {
          clearActiveError();
          feedback.hidden = true;
          feedback.textContent = '';
        }
        refresh();
      },
      options,
    );
    const failed = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      '[data-product-error-focus]',
    );
    if (failed && productField(failed.name)) {
      activeError = { field: failed.name, describedBy: 'product-validation-note' };
      queueMicrotask(() => {
        if (!options.signal.aborted) markActiveError(true);
      });
    }
    refresh();
    options.signal.addEventListener(
      'abort',
      () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      },
      { once: true },
    );
    const trash = document.querySelector<HTMLDialogElement>('#product-trash-dialog');
    form.querySelector('[data-product-trash]')?.addEventListener(
      'click',
      () => {
        if (trash && !trash.open) trash.showModal();
      },
      options,
    );
    const notify = (text: string) => {
      progress.textContent = text;
    };
    const fail = (message: string, field?: ProductFormField) => {
      clearActiveError();
      feedback.textContent = message;
      feedback.hidden = false;
      if (field) {
        activeError = { field, describedBy: 'product-feedback' };
        markActiveError(true);
      }
    };
    form.addEventListener(
      'submit',
      async (event) => {
        event.preventDefault();
        if (busy || button.disabled) return;
        if (creating) {
          refresh();
          const issue = firstCreateIssue();
          if (issue) {
            fail(issue.error, issue.field);
            return;
          }
        }
        clearActiveError();
        busy = true;
        button.disabled = true;
        form.setAttribute('aria-busy', 'true');
        feedback.hidden = true;
        feedback.textContent = '';
        let navigating = false;
        try {
          const data = new FormData(form);
          const file = photoInput.files?.[0];
          if (file) {
            if (file.size > maxPhotoBytes) notify('Reduciendo la foto en este dispositivo…');
            try {
              data.set('photo', await preparePhoto(file));
            } catch (error) {
              fail(
                (error instanceof Error ? error.message : 'No se pudo preparar la foto.') +
                  ' Los demás campos siguen rellenados.',
                'photo',
              );
              return;
            }
          }
          notify('Guardando el producto…');
          const response = await fetch(form.action, {
            method: 'POST',
            body: data,
            credentials: 'same-origin',
            mode: 'same-origin',
            referrerPolicy: 'same-origin',
            redirect: 'error',
            headers: { Accept: 'application/json' },
          });
          const result: unknown = await response.json().catch(() => null);
          if (!response.ok) {
            const message =
              response.status === 401
                ? 'Tu sesión ha caducado. Vuelve a entrar a la tienda en otra pestaña y repite el envío.'
                : result &&
                    typeof result === 'object' &&
                    'error' in result &&
                    typeof result.error === 'string'
                  ? result.error
                  : 'No se pudo guardar el producto. Comprueba el catálogo antes de volver a intentarlo.';
            const field =
              result &&
              typeof result === 'object' &&
              'field' in result &&
              productField(result.field)
                ? result.field
                : undefined;
            fail(message, field);
            return;
          }
          if (
            !result ||
            typeof result !== 'object' ||
            !('location' in result) ||
            typeof result.location !== 'string'
          )
            throw new Error('Missing redirect');
          const next = new URL(result.location, location.href);
          const expected = form.dataset.returnPath;
          if (next.origin !== location.origin || next.pathname !== expected)
            throw new Error('Unexpected redirect');
          committed = true;
          const change: { url: URL; result?: Promise<boolean> } = { url: next };
          document.dispatchEvent(new CustomEvent('pide-paga:workspace-load', { detail: change }));
          if (change.result) {
            if (!(await change.result))
              fail(
                'El producto se guardó, pero no se pudo abrir la lista. Consulta Productos sin volver a enviarlo.',
              );
            return;
          }
          navigating = true;
          location.assign(next.href);
        } catch {
          fail(
            'No se pudo confirmar el guardado. Los datos siguen aquí; comprueba el catálogo antes de volver a intentarlo.',
          );
        } finally {
          if (!navigating) {
            busy = false;
            refresh();
            form.removeAttribute('aria-busy');
            notify('');
          }
        }
      },
      options,
    );
    // Back/forward cache may restore a page captured while the request was pending.
    window.addEventListener(
      'pageshow',
      (event) => {
        if (event.persisted) {
          busy = false;
          refresh();
          form.removeAttribute('aria-busy');
          notify('');
        }
      },
      options,
    );
  }

  for (const stockForm of Array.from(document.querySelectorAll<HTMLFormElement>('.stock-form'))) {
    const stockQuantity = stockForm.querySelector<HTMLInputElement>('input[name=quantity]');
    const stockError = stockForm.querySelector<HTMLParagraphElement>('.stock-error');
    if (!stockQuantity || !stockError) continue;
    const focusQuantity = () => {
      stockQuantity.focus({ preventScroll: true });
      stockQuantity.scrollIntoView({ block: 'center' });
      if (!stockError.hidden) stockError.scrollIntoView({ block: 'nearest' });
    };
    if (!stockError.hidden) focusQuantity();
    stockQuantity.addEventListener(
      'invalid',
      (event) => {
        event.preventDefault();
        stockQuantity.setAttribute('aria-invalid', 'true');
        stockError.hidden = false;
        stockError.textContent = stockQuantity.validity.rangeOverflow
          ? 'La cantidad supera el máximo permitido.'
          : 'Introduce una cantidad entera de al menos 1 unidad.';
        focusQuantity();
      },
      options,
    );
    stockQuantity.addEventListener(
      'input',
      () => {
        stockQuantity.removeAttribute('aria-invalid');
        stockError.hidden = true;
        stockError.textContent = '';
      },
      options,
    );
  }
}
document.addEventListener('pide-paga:workspace-changing', () => pageListeners?.abort());
document.addEventListener('pide-paga:workspace-changed', mountProductControls);
mountProductControls();
