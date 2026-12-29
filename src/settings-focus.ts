// Field identifiers emitted by validators, not free-form selectors from a request.
export type SettingsErrorField = { name: string; index?: number };

export function focusSettingsField(field: HTMLElement | null | undefined) {
  if (!field?.isConnected || field.matches(':disabled,[type=hidden]')) return false;
  const details: HTMLDetailsElement[] = [];
  let ancestor = field.parentElement;
  while (ancestor) {
    if (ancestor instanceof HTMLDetailsElement) details.unshift(ancestor);
    ancestor = ancestor.parentElement;
  }
  for (const detail of details) detail.open = true;
  const previous = document.activeElement;
  field.focus();
  // Let the disclosure become visible; do not steal focus if the user moved on.
  requestAnimationFrame(() => {
    if (!field.isConnected) return;
    if (document.activeElement === previous) field.focus();
    if (document.activeElement === field) field.scrollIntoView({ block: 'nearest' });
  });
  return document.activeElement === field;
}

export function settingsField(form: HTMLFormElement, name: string, index = 0) {
  const selector =
    name.endsWith('_mode') && name.startsWith('hours_')
      ? '[data-hour-day="' + name.slice(6, -5) + '"] [data-hour-switch]'
      : name === 'pickup_enabled'
        ? '[data-pickup-toggle]'
        : name === 'radius_km'
          ? '[data-radius-number]'
          : '';
  const alternative = selector && form.querySelector<HTMLElement>(selector);
  if (alternative && !alternative.matches(':disabled,[hidden]')) return alternative;
  return Array.from(form.elements)
    .filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && element.getAttribute('name') === name,
    )
    .at(index);
}
