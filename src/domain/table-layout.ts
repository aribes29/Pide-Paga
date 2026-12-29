export type FloorTable = Readonly<{
  id: string;
  number: number;
  capacity: number;
  x: number;
  y: number;
  pointId: string | null;
}>;

export type TableLayoutUpdate = Readonly<{ revision: number; tables: FloorTable[] }>;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
}

// One bounded, normalized plan per store. The QR association is checked atomically by the adapter.
export function parseTableLayout(value: unknown): TableLayoutUpdate | null {
  const update = record(value);
  if (
    !update ||
    Object.keys(update).length !== 2 ||
    !integer(update.revision, 0, 2147483646) ||
    !Array.isArray(update.tables) ||
    update.tables.length > 100
  )
    return null;
  const ids = new Set<string>();
  const numbers = new Set<number>();
  const points = new Set<string>();
  const tables: FloorTable[] = [];
  for (const value of update.tables) {
    const table = record(value);
    if (
      !table ||
      Object.keys(table).length !== 6 ||
      typeof table.id !== 'string' ||
      !uuid.test(table.id) ||
      !integer(table.number, 1, 9999) ||
      !integer(table.capacity, 1, 100) ||
      !integer(table.x, 0, 1000) ||
      !integer(table.y, 0, 1000) ||
      !(table.pointId === null || (typeof table.pointId === 'string' && uuid.test(table.pointId)))
    )
      return null;
    const id = table.id.toLowerCase();
    const pointId = table.pointId;
    if (ids.has(id) || numbers.has(table.number) || (pointId && points.has(pointId.toLowerCase())))
      return null;
    ids.add(id);
    numbers.add(table.number);
    if (pointId) points.add(pointId.toLowerCase());
    tables.push({
      id,
      number: table.number,
      capacity: table.capacity,
      x: table.x,
      y: table.y,
      pointId,
    });
  }
  return { revision: update.revision, tables };
}
