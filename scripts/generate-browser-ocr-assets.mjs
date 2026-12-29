import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Serve only exact pinned package assets; no runtime downloads or arbitrary paths.
const assets = {
  'tesseract.mjs': 'node_modules/tesseract.js/dist/tesseract.esm.min.js',
  'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.js',
  'tesseract-core-lstm.wasm': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm',
  'pdf.mjs': 'node_modules/pdfjs-dist/legacy/build/pdf.min.mjs',
  'pdf.worker.mjs': 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  'spa.traineddata.gz': 'assets/ocr-models/spa.traineddata.gz',
  'cat.traineddata.gz': 'assets/ocr-models/cat.traineddata.gz',
  'eng.traineddata.gz': 'assets/ocr-models/eng.traineddata.gz',
  'licenses/models.txt': 'assets/ocr-models/LICENSE',
  'licenses/tesseract.txt': 'node_modules/tesseract.js/LICENSE.md',
  'licenses/core.txt': 'node_modules/tesseract.js-core/LICENSE',
  'licenses/pdfjs.txt': 'node_modules/pdfjs-dist/LICENSE',
};
const expected = {
  'cat.traineddata.gz': 'fc0574fb138a1d1b246ae6d749389bf668bff22f20a20d416eb4ef53a540df17',
  'eng.traineddata.gz': '2a66ec904bc0e7657b27e200a874c01e1bc8a58b756cbbaa9afbae736fa50edc',
  'spa.traineddata.gz': 'f06d57281e3b57df60e979937b8c0eaa56038c38c16b3d24ada9f550b8a3bb63',
};
// PDF.js's own image decoders, not the JavaScript-form sandbox.
for (const name of [
  'jbig2.wasm',
  'openjpeg.wasm',
  'qcms_bg.wasm',
  'LICENSE_JBIG2',
  'LICENSE_OPENJPEG',
  'LICENSE_QCMS',
  'LICENSE_PDFJS_JBIG2',
  'LICENSE_PDFJS_OPENJPEG',
  'LICENSE_PDFJS_QCMS',
]) {
  assets['wasm/' + name] = 'node_modules/pdfjs-dist/wasm/' + name;
}
const entries = {};
for (const [name, path] of Object.entries(assets)) {
  const bytes = readFileSync(path);
  if (!bytes.length) throw Error('Empty OCR asset: ' + name);
  if (expected[name] && createHash('sha256').update(bytes).digest('hex') !== expected[name])
    throw Error('OCR model integrity mismatch: ' + name);
  entries[name] = bytes.toString('base64');
}
writeFileSync(
  'src/ocr-browser-assets-generated.ts',
  'export const browserOcrAssets: Readonly<Record<string,string>> = ' +
    JSON.stringify(entries) +
    ';\n',
);
