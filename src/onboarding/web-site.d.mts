export function extraerSitioWeb(
  result: Record<string, unknown>,
  source: string,
  validar: (url: string) => string,
): {
  draft: ReturnType<typeof import('./catalogo.mjs').combinar>;
  webPages: string[];
  webWarnings: { url: string; code: string }[];
  webLimited: boolean;
  webEvidence: Record<string, unknown>;
  webMenuLinks: string[];
  webMenuPdfs: string[];
  webCatalogStatus: string;
};
