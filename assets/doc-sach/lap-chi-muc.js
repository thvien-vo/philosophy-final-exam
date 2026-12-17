// Web Worker: tách chữ của mọi trang PDF. pdf.js chạy trọn trong luồng này (không mở thêm worker con), trang web không bị đơ.
import * as loi from '../vendor/pdfjs/pdf.worker.min.mjs';
import { getDocument } from '../vendor/pdfjs/pdf.min.mjs';
import { tachTrang } from './chu.js';
globalThis.pdfjsWorker = loi;

addEventListener('message', async e => {
  if (!e.data || !e.data.lap) return;      // bỏ qua tin nội bộ của pdf.js
  try {
    const t = performance.now();
    const pdf = await getDocument({ data: await e.data.lap.arrayBuffer(), isEvalSupported: false, disableFontFace: true, useWorkerFetch: false, useSystemFonts: false, verbosity: 0 }).promise;
    const n = pdf.numPages, trang = [];
    for (let i = 1; i <= n; i++) {
      const p = await pdf.getPage(i), c = tachTrang((await p.getTextContent()).items);
      trang.push([c.than.chu, c.chan.chu]); p.cleanup();
      postMessage({ tim: 'tien', xong: i, tong: n });
    }
    postMessage({ tim: 'xong', trang, ms: Math.round(performance.now() - t) });
  } catch (x) { postMessage({ tim: 'loi', loi: String(x && x.message || x) }) }
});
