type Fragment = { cart?: string; count?: string; total?: string };

const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
function variant(row: HTMLElement): string[] {
  try {
    return JSON.parse(row.dataset.cartVariant ?? '[]') as string[];
  } catch {
    return [];
  }
}
function costs(row: HTMLElement): Record<string, number> {
  try {
    return JSON.parse(row.dataset.cartExtraCents ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

// The server remains the price authority. Preserve the prices the buyer was already
// shown while reconciling retired items, so a passive inventory event cannot reprice
// their open cart. Checkout still compares this shown total with authoritative prices.
export function preserveCartPrices(body: HTMLElement, data: Fragment): Fragment {
  if (typeof data.cart !== 'string') return data;
  const previous = Array.from(body.querySelectorAll<HTMLElement>('[data-passive-cart-line]'));
  const fragment = document.createElement('template');
  fragment.innerHTML = data.cart;
  let total = 0,
    shortage = false;
  for (const row of fragment.content.querySelectorAll<HTMLElement>('[data-passive-cart-line]')) {
    const ids = variant(row);
    const candidates = previous.filter(
      (old) =>
        old.dataset.passiveCartLine === row.dataset.passiveCartLine &&
        old.dataset.cartBaseCents &&
        ids.every((id) => variant(old).includes(id)),
    );
    const old =
      candidates.find((old) => old.dataset.cartVariant === row.dataset.cartVariant) ??
      candidates[0];
    const base = Number((old ?? row).dataset.cartBaseCents ?? 0);
    const extra = costs(old ?? row);
    let price = base;
    for (const id of ids) price += extra[id] ?? 0;
    const units = Number(row.dataset.cartUnits ?? 0);
    const available = row.dataset.cartAvailable === '1';
    if (available) total += units * price;
    else shortage = true;
    row.dataset.cartBaseCents = String(base);
    row.dataset.cartExtraCents = JSON.stringify(extra);
    const line = row.querySelector('.cart-line-price');
    if (available && line) line.textContent = money.format((units * price) / 100);
    const unit = row.querySelector('[data-cart-unit-price]');
    if (unit) unit.textContent = money.format(price / 100) + ' por unidad';
    for (const tag of row.querySelectorAll<HTMLElement>('[data-cart-extra-price]')) {
      tag.textContent = ' · +' + money.format((extra[tag.dataset.cartExtraPrice ?? ''] ?? 0) / 100);
    }
  }
  for (const node of fragment.content.querySelectorAll('[data-passive-cart-total]'))
    node.textContent = money.format(total / 100);
  const input = fragment.content.querySelector<HTMLInputElement>(
    '.client-order-actions input[name=total]',
  );
  if (input) input.value = String(total);
  const submit = fragment.content.querySelector(
    '.noctiva-cart-grid .client-order-actions button[type=submit]',
  );
  if (submit?.firstChild?.nodeType === Node.TEXT_NODE && data.count)
    submit.firstChild.textContent =
      'Realizar pedido · ' + data.count + ' · ' + money.format(total / 100) + ' ';
  return {
    ...data,
    cart: fragment.innerHTML,
    total: shortage ? 'Por revisar' : money.format(total / 100),
  };
}
