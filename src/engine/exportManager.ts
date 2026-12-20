import { jsPDF } from 'jspdf';
import { WhiteboardPage, WhiteboardProject } from '../types/whiteboard';
import { drawPageBackground } from './drawingEngine';
import { decodeImage } from './imageManager';
import { drawElement, getCombinedBounds } from './pageManager';

export type ExportResolution = 1 | 2 | 3;

/**
 * Determine optimal export bounding rectangle so no content is clipped
 * while preserving original aspect ratio and page margins.
 */
function getExportDimensions(page: WhiteboardPage): { width: number; height: number } {
  const bounds = getCombinedBounds(page.elements);
  let width = page.pdfBackground ? Math.max(page.pdfBackground.width, 1200) : Math.min(page.width, 1920);
  let height = page.pdfBackground ? Math.max(page.pdfBackground.height, 900) : Math.min(page.height, 1200);

  if (bounds) {
    width = Math.max(width, Math.ceil(bounds.x + bounds.width + 64));
    height = Math.max(height, Math.ceil(bounds.y + bounds.height + 64));
  }

  return { width, height };
}

/**
 * Render an entire WhiteboardPage to an offscreen high-DPI Canvas.
 */
export async function renderPageToCanvas(
  page: WhiteboardPage,
  resolution: ExportResolution = 2
): Promise<HTMLCanvasElement> {
  const { width, height } = getExportDimensions(page);

  // Guard browser canvas memory limits
  const maxDim = 8192;
  const effScale = Math.min(resolution, maxDim / width, maxDim / height);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * effScale));
  canvas.height = Math.max(1, Math.round(height * effScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể khởi tạo Canvas xuất ảnh.');
  }

  // Preload all images before drawing so exported file is never blank
  const preloadPromises: Promise<unknown>[] = [];
  if (page.pdfBackground?.dataUrl) {
    preloadPromises.push(decodeImage(page.pdfBackground.dataUrl).catch(() => null));
  }
  for (const el of page.elements) {
    if (el.type === 'image') {
      preloadPromises.push(decodeImage(el.dataUrl).catch(() => null));
    }
  }
  await Promise.all(preloadPromises);

  ctx.save();
  ctx.scale(effScale, effScale);

  drawPageBackground(ctx, width, height, page.background, 0, 0, width, height);

  if (page.pdfBackground) {
    const pdfImg = await decodeImage(page.pdfBackground.dataUrl).catch(() => null);
    if (pdfImg) {
      ctx.drawImage(pdfImg, 0, 0, page.pdfBackground.width, page.pdfBackground.height);
    }
  }

  const sorted = [...page.elements].sort((a, b) => a.zIndex - b.zIndex);
  for (const el of sorted) {
    drawElement(ctx, el);
  }

  ctx.restore();
  return canvas;
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function sanitizeFilename(name: string): string {
  return name.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'bang-viet';
}

/**
 * Export a single page as a high-quality PNG image.
 */
export async function exportPageToPNG(
  page: WhiteboardPage,
  resolution: ExportResolution = 2
): Promise<void> {
  const canvas = await renderPageToCanvas(page, resolution);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Không thể tạo file PNG.');
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${sanitizeFilename(page.name)}_${resolution}x.png`);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Export a single page as a PDF file.
 */
export async function exportSinglePageToPDF(
  page: WhiteboardPage,
  resolution: ExportResolution = 2
): Promise<void> {
  const canvas = await renderPageToCanvas(page, resolution);
  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [canvas.width, canvas.height],
    hotfixes: ['px_scaling'],
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);
  pdf.save(`${sanitizeFilename(page.name)}.pdf`);
}

/**
 * Export all pages in a project into a single multi-page PDF document.
 */
export async function exportProjectToPDF(
  project: WhiteboardProject,
  resolution: ExportResolution = 2,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  if (project.pages.length === 0) {
    throw new Error('Không có trang nào để xuất PDF.');
  }

  let pdf: jsPDF | null = null;
  for (let i = 0; i < project.pages.length; i++) {
    onProgress?.(i + 1, project.pages.length);
    const page = project.pages[i];
    const canvas = await renderPageToCanvas(page, resolution);
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait';

    if (!pdf) {
      pdf = new jsPDF({
        orientation,
        unit: 'px',
        format: [canvas.width, canvas.height],
        hotfixes: ['px_scaling'],
      });
    } else {
      pdf.addPage([canvas.width, canvas.height], orientation);
    }
    pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);
  }

  if (pdf) {
    pdf.save(`${sanitizeFilename(project.name)}.pdf`);
  }
}
