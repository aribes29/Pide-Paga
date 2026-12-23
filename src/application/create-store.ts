export type NewStore = Readonly<{ name: string; slug: string }>;

export function newStore(value: string): NewStore | null {
  const name = value.trim().replace(/\s+/gu, ' ');
  if (!name || name.length > 80 || /[\p{Cc}\p{Cf}]/u.test(name)) return null;
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
    .replace(/-$/g, '');
  return slug ? { name, slug } : null;
}
