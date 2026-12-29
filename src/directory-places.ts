import data from './data/es-localities.json';
import aliasData from './data/es-locality-aliases.json';

type PointRow = readonly [name: string, province: string, lat: number, lng: number];
type Index = Readonly<Record<string, readonly PointRow[]>>;
const index = data as unknown as { cities: Index; postcodes: Index };
const aliases = aliasData as Readonly<Record<string, readonly string[]>>;
function cityMatches(key: string) {
  const direct = Object.hasOwn(index.cities, key) ? index.cities[key] : [];
  const related = Object.hasOwn(aliases, key) ? aliases[key] : [];
  const matches = [
    ...direct,
    ...related.flatMap((original) =>
      (index.cities[original] ?? []).filter((row) =>
        row[0].split('/').some((part) => normalize(part) === key),
      ),
    ),
  ];
  return [...new Map(matches.map((row) => [JSON.stringify(row), row])).values()];
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, '');

// Preserve the punctuation that distinguishes an internal comma from a
// parenthesized name, while still accepting accents and incidental spacing.
const punctuatedName = (value: string) =>
  value
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    .replace(/[^a-z0-9,()'\/]/g, '');

export function directoryPlaces(input: string) {
  const query = input.trim();
  if (!query || query.length > 80 || !/^[\p{L}\p{M}\p{N}\s.,'’()/\-]+$/u.test(query)) return null;
  const full = normalize(query);
  if (!full) return null;
  // A comma can be part of a name in the static index. Match the entire
  // name first, then interpret a final comma as a province qualifier.
  const separator = query.lastIndexOf(',');
  const exactCommaNames =
    separator >= 0
      ? cityMatches(full).filter(([name]) =>
          [name, ...name.split('/')].some((part) => punctuatedName(part) === punctuatedName(query)),
        )
      : [];
  const known = exactCommaNames.length > 0;
  const place = separator >= 0 && !known ? query.slice(0, separator).trim() : query;
  const province = separator >= 0 && !known ? normalize(query.slice(separator + 1)) : '';
  const isPostcode = /^\d{5}$/.test(place);
  const key = normalize(place);
  if (!key || (separator >= 0 && !known && !province)) return null;
  const source = isPostcode ? index.postcodes : index.cities;
  const matches = (
    isPostcode
      ? Object.hasOwn(source, key)
        ? source[key]
        : []
      : known
        ? exactCommaNames
        : cityMatches(key)
  ).filter((row) => !province || normalize(row[1]) === province);
  // Bounded by the installed immutable index (maximum 95 postcode entries).
  const places = matches.map(([name, province, lat, lng]) => ({
    label: `${isPostcode ? `${place} · ` : ''}${name}${normalize(name) === normalize(province) ? '' : `, ${province}`}`,
    lat,
    lng,
  }));
  return { places, truncated: false };
}
