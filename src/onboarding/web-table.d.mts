export function enlacesCarta(
  html: string,
  fuente: string,
  validar: (url: string) => string,
): string[];
export function tablaCarta(html: string, candidato?: (url: string) => string): unknown;
export function unirCartaHtml(estructurados: unknown[], html: unknown[], dudas: string[]): void;
