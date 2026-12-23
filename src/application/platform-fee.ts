/** Convert euros to exact integer cents; never use floating point for money. */
export function parseOrderFee(input: string): number | null {
  const match = /^(\d{1,6})(?:[,.](\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function formatOrderFee(cents: number | null): string {
  return cents === null ? '' : Math.floor(cents / 100) + ',' + String(cents % 100).padStart(2, '0');
}
