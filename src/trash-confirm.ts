import { readBody } from './read-body.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const closeIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const binIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>';
type Purge = Readonly<{
  action: string;
  dialogId: string;
  label: string;
  title: string;
  warning: string;
  icon?: 'bin';
}>;
const form = (
  action: string,
) => `<form class="compact-form" action="${escape(action)}" method="post">
  <input type="hidden" name="confirmar" value="1"><button type="submit" class="danger-button">Eliminar definitivamente</button></form>`;
export function trashConfirmTrigger({ action, dialogId, label, icon }: Purge) {
  return `<a class="trash-purge" href="${escape(action)}" data-trash-confirm="${escape(dialogId)}" aria-label="Eliminar definitivamente ${escape(label)}" title="Eliminar definitivamente">${icon === 'bin' ? binIcon : closeIcon}<span>Eliminar</span></a>`;
}
export function trashConfirmDialog({ action, dialogId, title, warning }: Purge) {
  const id = escape(dialogId);
  return `<dialog id="${id}" class="point-dialog" aria-labelledby="${id}-title" aria-describedby="${id}-description">
    <h2 id="${id}-title">${escape(title)}</h2>
    <p id="${id}-description">${escape(warning)}</p>
    <div class="trash-purge-buttons"><form method="dialog" class="compact-form"><button type="submit" autofocus>Cancelar</button></form>${form(action)}</div>
  </dialog>`;
}
export function trashConfirmPage(action: string, back: string, warning: string) {
  return `<p>${escape(warning)}</p><div class="actions">${form(action)}<a href="${escape(back)}">Cancelar</a></div>`;
}
export async function readTrashConfirmation(req: Request): Promise<0 | 400 | 413 | 415> {
  if (
    req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
    'application/x-www-form-urlencoded'
  )
    return 415;
  const body = await readBody(req, 128);
  if (typeof body === 'number') return body;
  const values = new URLSearchParams(await body.text()).getAll('confirmar');
  return values.length === 1 && values[0] === '1' ? 0 : 400;
}
