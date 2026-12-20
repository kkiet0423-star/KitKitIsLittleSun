import {
  BackgroundPattern,
  BoundingBox,
  createDefaultPage,
  generateId,
  TextElement,
  WhiteboardElement,
  WhiteboardPage,
} from '../types/whiteboard';
import { getStrokeBounds } from './canvasNavigation';
import { getShapeBounds, hitTestShape } from './shapeEngine';
import { drawPageBackground, drawStroke } from './drawingEngine';
import { drawShape } from './shapeEngine';
import { drawImageElement } from './imageManager';

/**
 * Draw a TextElement cleanly on canvas (used for rendering, thumbnails, and export).
 */
export function drawTextElement(ctx: CanvasRenderingContext2D, el: TextElement): void {
  if (!el.text) return;
  ctx.save();
  const cx = el.x + el.width * 0.5;
  const cy = el.y + el.height * 0.5;
  if (el.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate(el.rotation);
    ctx.translate(-cx, -cy);
  }

  if (el.backgroundColor && el.backgroundColor !== 'transparent') {
    ctx.fillStyle = el.backgroundColor;
    ctx.fillRect(el.x, el.y, el.width, el.height);
  }

  const weight = el.bold ? '600' : '400';
  const style = el.italic ? 'italic' : 'normal';
  ctx.font = `${style} ${weight} ${el.fontSize}px ${el.fontFamily || '"Plus Jakarta Sans", sans-serif'}`;
  ctx.fillStyle = el.color;
  ctx.textBaseline = 'top';

  const padX = 8;
  const padY = 6;
  const maxWidth = Math.max(20, el.width - padX * 2);
  const lineHeight = el.fontSize * 1.42;

  const paragraphs = el.text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (para === '') {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    lines.push(line);
  }

  ctx.textAlign = el.align;
  let anchorX = el.x + padX;
  if (el.align === 'center') anchorX = el.x + el.width * 0.5;
  if (el.align === 'right') anchorX = el.x + el.width - padX;

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], anchorX, el.y + padY + i * lineHeight);
  }

  ctx.restore();
}

export function getElementBounds(el: WhiteboardElement): BoundingBox {
  switch (el.type) {
    case 'stroke':
      return getStrokeBounds(el);
    case 'shape':
      return getShapeBounds(el);
    case 'image':
      return { x: el.x, y: el.y, width: el.width, height: el.height };
    case 'text':
      return { x: el.x, y: el.y, width: el.width, height: el.height };
  }
}

export function getCombinedBounds(elements: WhiteboardElement[]): BoundingBox | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const b = getElementBounds(el);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(4, maxX - minX),
    height: Math.max(4, maxY - minY),
  };
}

export function hitTestElement(px: number, py: number, el: WhiteboardElement, tol = 8): boolean {
  if (el.type === 'shape') {
    return hitTestShape(px, py, el, tol);
  }
  const b = getElementBounds(el);
  if (el.type === 'stroke') {
    // Precise stroke hit-test
    if (
      px < b.x - tol ||
      px > b.x + b.width + tol ||
      py < b.y - tol ||
      py > b.y + b.height + tol
    ) {
      return false;
    }
    const threshold = Math.max(tol, el.size * 0.8 + 4);
    for (let i = 0; i < el.points.length; i++) {
      const p = el.points[i];
      if (Math.hypot(px - (p.x + el.x), py - (p.y + el.y)) <= threshold) {
        return true;
      }
    }
    return false;
  }
  return (
    px >= b.x - tol &&
    px <= b.x + b.width + tol &&
    py >= b.y - tol &&
    py <= b.y + b.height + tol
  );
}

/**
 * Draw any WhiteboardElement.
 */
export function drawElement(
  ctx: CanvasRenderingContext2D,
  el: WhiteboardElement,
  onAsyncImageLoad?: () => void
): void {
  switch (el.type) {
    case 'stroke':
      drawStroke(ctx, el);
      break;
    case 'shape':
      drawShape(ctx, el);
      break;
    case 'image':
      drawImageElement(ctx, el, onAsyncImageLoad);
      break;
    case 'text':
      drawTextElement(ctx, el);
      break;
  }
}

export function duplicatePage(page: WhiteboardPage, suffix = '(Bản sao)'): WhiteboardPage {
  const now = Date.now();
  return {
    ...page,
    id: generateId('page'),
    name: `${page.name} ${suffix}`,
    background: { ...page.background },
    pdfBackground: page.pdfBackground ? { ...page.pdfBackground } : undefined,
    elements: page.elements.map((el) => ({
      ...el,
      id: generateId(el.type === 'stroke' ? 'str' : el.type === 'shape' ? 'shp' : el.type === 'image' ? 'img' : 'txt'),
      ...(el.type === 'stroke' ? { points: el.points.map((p) => ({ ...p })) } : {}),
      ...(el.type === 'shape' && el.vertices
        ? { vertices: el.vertices.map((v) => ({ ...v })) }
        : {}),
    })),
    createdAt: now,
    updatedAt: now,
  };
}

export function insertPageAfter(
  pages: WhiteboardPage[],
  afterPageId: string,
  newPages: WhiteboardPage[]
): WhiteboardPage[] {
  const idx = pages.findIndex((p) => p.id === afterPageId);
  if (idx === -1) return [...pages, ...newPages];
  const copy = [...pages];
  copy.splice(idx + 1, 0, ...newPages);
  return copy;
}

export function createBlankNotePage(
  indexNumber: number,
  pattern: BackgroundPattern = 'grid'
): WhiteboardPage {
  return createDefaultPage(`Trang ${indexNumber}`, pattern);
}

/**
 * Render a crisp miniature thumbnail data URL for a WhiteboardPage.
 */
export function renderPageThumbnail(
  page: WhiteboardPage,
  thumbWidth = 180,
  thumbHeight = 112
): string {
  const canvas = document.createElement('canvas');
  canvas.width = thumbWidth * 2;
  canvas.height = thumbHeight * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const previewW = Math.min(page.width, 1920);
  const previewH = Math.min(page.height, 1200);
  const scale = Math.min(canvas.width / previewW, canvas.height / previewH);

  ctx.fillStyle = page.background.color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(scale, scale);
  drawPageBackground(ctx, previewW, previewH, page.background, 0, 0, previewW, previewH);

  if (page.pdfBackground) {
    drawImageElement(ctx, {
      id: 'pdf_thumb',
      type: 'image',
      x: 0,
      y: 0,
      width: page.pdfBackground.width,
      height: page.pdfBackground.height,
      rotation: 0,
      opacity: 1,
      dataUrl: page.pdfBackground.dataUrl,
      naturalWidth: page.pdfBackground.width,
      naturalHeight: page.pdfBackground.height,
      zIndex: -1,
    });
  }

  for (const el of page.elements) {
    drawElement(ctx, el);
  }
  ctx.restore();

  return canvas.toDataURL('image/png');
}
