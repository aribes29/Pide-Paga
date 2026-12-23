import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, readdir, stat, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { leerImagenWindows } from './ocr-local.mjs';

const exec = promisify(execFile);
const MAX_PAGES = 5;
const MAX_INPUT = 10 * 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const flags = { windowsHide: true, timeout: 15_000, maxBuffer: 64 * 1024 };

export async function pdfToolsAvailable(run = exec) {
  try {
    await run('pdfinfo', ['-v'], flags);
    await run('pdftoppm', ['-v'], flags);
    return true;
  } catch {
    return false;
  }
}

/** En el conector local de Windows, renderiza hasta cinco páginas y reutiliza el OCR instalado. */
export async function readPdfMenu(bytes, { run = exec, ocr = leerImagenWindows } = {}) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length > MAX_INPUT ||
    bytes.length < 5 ||
    bytes.subarray(0, 5).toString('ascii') !== '%PDF-'
  )
    throw Error('PDF no válido o demasiado grande.');
  const folder = await mkdtemp(join(tmpdir(), 'pide-paga-pdf-'));
  const input = join(folder, 'menu.pdf');
  try {
    await writeFile(input, bytes);
    const { stdout } = await run('pdfinfo', [input], flags);
    const count = Number(/^Pages:\s+(\d+)\s*$/m.exec(stdout)?.[1]);
    if (!Number.isInteger(count) || count < 1 || count > MAX_PAGES)
      throw Error('Sube un PDF de hasta cinco páginas, o divide la carta.');
    await run(
      'pdftoppm',
      ['-f', '1', '-l', String(count), '-scale-to', '1800', '-png', input, join(folder, 'page')],
      { ...flags, timeout: 30_000 },
    );
    const names = (await readdir(folder))
      .filter((name) => /^page-\d+\.png$/u.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (names.length !== count) throw Error('No se pudieron leer todas las páginas del PDF.');
    const pages = [];
    for (const [i, name] of names.entries()) {
      const path = join(folder, name);
      if ((await stat(path)).size > MAX_IMAGE)
        throw Error('Una página renderizada supera el límite.');
      const data = await readFile(path);
      pages.push({ page: i + 1, data: await ocr(data, 'image/png') });
    }
    return pages;
  } finally {
    // Solo se eliminan archivos dentro del directorio temporal creado en esta invocación.
    const names = await readdir(folder).catch(() => []);
    for (const name of names)
      if (name === 'menu.pdf' || /^page-\d+\.png$/u.test(name))
        await unlink(join(folder, name)).catch(() => {});
    await rmdir(folder).catch(() => {});
  }
}
