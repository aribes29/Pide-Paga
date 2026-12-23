export const uncategorized = 'Sin categoría';

export function categoryName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  return name.length >= 1 && name.length <= 100 && !/[\u0000-\u001f\u007f]/u.test(name)
    ? name
    : undefined;
}
export function isNewCategory(name: string): boolean {
  return name.toLocaleLowerCase('es') !== uncategorized.toLocaleLowerCase('es');
}
