import data from './data/es-localities.json';

type PointRow = readonly [name: string, province: string, lat: number, lng: number];
type Index = Readonly<Record<string, readonly PointRow[]>>;
const index = data as unknown as { cities: Index; postcodes: Index };

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, '');

export function directoryPlaces(input: string) {
  const query = input.trim();
  if (!query || query.length > 80 || !/^[\p{L}\p{M}\p{N}\s.,'’()-]+$/u.test(query)) return null;
  const parts = query.split(',').map((part) => part.trim());
  if (parts.length > 2 || parts.some((part) => !normalize(part))) return null;
  const isPostcode = /^\d{5}$/.test(parts[0]);
  const key = normalize(parts[0]);
  const source = isPostcode ? index.postcodes : index.cities;
  const matches = (Object.hasOwn(source, key) ? source[key] : []).filter(
    (row) => !parts[1] || normalize(row[1]) === normalize(parts[1]),
  );
  const places = matches.slice(0, 12).map(([name, province, lat, lng]) => ({
    label: `${isPostcode ? `${parts[0]} · ` : ''}${name}${normalize(name) === normalize(province) ? '' : `, ${province}`}`,
    lat,
    lng,
  }));
  return { places, truncated: matches.length > places.length };
}
