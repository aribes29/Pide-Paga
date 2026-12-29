export function enlacesCarta(
  html: string,
  fuente: string,
  validar: (url: string) => string,
  limit?: number,
): string[];
export function tablaCarta(html: string, candidato?: (url: string) => string): unknown;
export function unirCartaHtml(estructurados: unknown[], html: unknown[], dudas: string[]): void;
export function enlacesRelevantes(
  html: string,
  fuente: string,
  validar: (url: string) => string,
): string[];
