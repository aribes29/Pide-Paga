import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { readPdfMenu, pdfToolsAvailable } from '../src/onboarding/pdf-local.mjs';
const bytes = Buffer.from('%PDF-1.4\nfixture');
test('PDF local procesa páginas con límites y pasa cada página al OCR', async () => {
  let renders = 0;
  const pages = await readPdfMenu(bytes, {
    run: async (program, args) => {
      if (program === 'pdfinfo') return { stdout: 'Pages:          2\n' };
      renders++;
      const prefix = args.at(-1);
      await writeFile(prefix + '-1.png', Buffer.from('primera'));
      await writeFile(prefix + '-2.png', Buffer.from('segunda'));
      return { stdout: '' };
    },
    ocr: async (data, mime) => {
      assert.equal(mime, 'image/png');
      return { text: data.toString() };
    },
  });
  assert.equal(renders, 1);
  assert.deepEqual(pages, [
    { page: 1, data: { text: 'primera' } },
    { page: 2, data: { text: 'segunda' } },
  ]);
});
test('rechaza PDF inválido y más de cinco páginas antes de renderizar', async () => {
  let renders = 0;
  const deps = {
    run: async (p) => {
      if (p === 'pdfinfo') return { stdout: 'Pages: 6\n' };
      renders++;
      throw Error();
    },
    ocr: async () => {
      throw Error();
    },
  };
  await assert.rejects(readPdfMenu(Buffer.from('not pdf'), deps));
  await assert.rejects(readPdfMenu(bytes, deps));
  assert.equal(renders, 0);
});
test('la capacidad PDF depende de ambos programas; no deshabilita el OCR de imágenes', async () => {
  assert.equal(await pdfToolsAvailable(async () => ({})), true);
  assert.equal(
    await pdfToolsAvailable(async (command) => {
      if (command === 'pdftoppm') throw Error();
    }),
    false,
  );
});
