import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc = worker;

export async function openPDF(file: Blob) {
  return getDocument({
    data: await file.arrayBuffer(),
    stopAtErrors: true,
    maxImageSize: 16000000,
    useSystemFonts: true,
  }).promise;
}

export async function draw(
  file: Blob,
  page: number,
  canvas: HTMLCanvasElement,
) {
  const pdf = await openPDF(file);
  try {
    const sheet = await pdf.getPage(page);
    const base = sheet.getViewport({ scale: 1 });
    const viewport = sheet.getViewport({
      scale: Math.min(1500 / base.width, 2200 / base.height),
    });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await sheet.render({ canvas, viewport }).promise;
  } finally {
    await pdf.loadingTask.destroy();
  }
}
