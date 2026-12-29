export type ChainBranch = { name: string; url: string };
export function piemontesaBranch(html: string, source: string): ChainBranch | null;
export function piemontesaIdentity(html: string, branch: ChainBranch): {
  tienda: { nombre: string; tipo: string; direccion: string };
  identity: { logo?: string; cabecera?: string };
} | null;
