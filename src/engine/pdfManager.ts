import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { BACKGROUND_PRESETS, generateId, WhiteboardPage } from '../types/whiteboard';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfImportProgress {
  currentPage: number;
  totalPages: number;
}

/**
 * Import a PDF file from disk and convert each page into a high-resolution WhiteboardPage
 * preserving original PDF content as a locked background layer for annotations.
 */
export async function importPdfAsPages(
  file: File,
  onProgress?: (progress: PdfImportProgress) => void,
  renderScale = 1.75
): Promise<WhiteboardPage[]> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Vui lòng chọn file định dạng PDF hợp lệ.');
  }

  const maxBytes = 60 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('File PDF quá lớn (tối đa 60MB).');
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });

  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    throw new Error(
      err instanceof Error ? `Không thể đọc file PDF: ${err.message}` : 'Không thể đọc file PDF.'
    );
  }

  const totalPages = pdfDoc.numPages;
  const pages: WhiteboardPage[] = [];
  const baseName = file.name.replace(/\.pdf$/i, '').trim() || 'Tài liệu PDF';
  const preset = BACKGROUND_PRESETS.whiteboard;

  for (let i = 1; i <= totalPages; i++) {
    onProgress?.({ currentPage: i, totalPages });
    const pdfPage = await pdfDoc.getPage(i);
    const baseViewport = pdfPage.getViewport({ scale: 1 });
    // Target crisp ~1200-1500px logical width so annotations feel natural
    const targetLogicalWidth = Math.max(960, Math.min(1440, baseViewport.width * 1.6));
    const logicalScale = targetLogicalWidth / baseViewport.width;
    const viewport = pdfPage.getViewport({ scale: logicalScale });

    const hiResScale = Math.min(2.2, Math.max(1.2, renderScale));
    const renderViewport = pdfPage.getViewport({ scale: logicalScale * hiResScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(renderViewport.width);
    canvas.height = Math.ceil(renderViewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Không thể khởi tạo Canvas để kết xuất trang PDF.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await pdfPage.render({
      canvasContext: ctx,
      viewport: renderViewport,
    } as Parameters<typeof pdfPage.render>[0]).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const now = Date.now();
    const logicalW = Math.round(viewport.width);
    const logicalH = Math.round(viewport.height);

    pages.push({
      id: generateId('page'),
      name: `${baseName} · Trang ${i}`,
      width: Math.max(logicalW, 1280),
      height: Math.max(logicalH, 900),
      background: {
        pattern: 'whiteboard',
        color: preset.color,
        lineColor: preset.lineColor,
        spacing: preset.spacing,
      },
      pdfBackground: {
        dataUrl,
        width: logicalW,
        height: logicalH,
        pageNumber: i,
        fileName: file.name,
      },
      elements: [],
      createdAt: now,
      updatedAt: now,
    });

    pdfPage.cleanup();
  }

  await loadingTask.destroy();
  return pages;
}
