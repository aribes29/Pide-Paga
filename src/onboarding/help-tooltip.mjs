// Keeps guidance accessible without taking vertical space in the wizard.
export function helpTooltip(id, text, label) {
  const box = document.createElement('span');
  box.className = 'review-help';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'review-help-button';
  trigger.textContent = '?';
  trigger.setAttribute('aria-label', label);
  trigger.setAttribute('aria-describedby', id);
  const tip = document.createElement('span');
  tip.id = id;
  tip.className = 'review-help-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.textContent = text;
  tip.hidden = true;
  box.append(trigger, tip);
  box.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') tip.hidden = false;
  });
  box.addEventListener('pointerleave', () => {
    if (!trigger.matches(':focus-visible')) tip.hidden = true;
  });
  trigger.addEventListener('focus', () => {
    if (trigger.matches(':focus-visible')) tip.hidden = false;
  });
  trigger.addEventListener('blur', () => {
    tip.hidden = true;
  });
  trigger.addEventListener('click', (event) => {
    tip.hidden = event.pointerType === 'mouse' ? false : !tip.hidden;
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') tip.hidden = true;
  });
  return box;
}
export const helpLabel = (language) =>
  ({
    es: 'Información',
    ca: 'Informació',
    en: 'Information',
    fr: 'Informations',
    de: 'Information',
    nl: 'Informatie',
  })[language] || 'Information';
