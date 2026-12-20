import { generateId, ImageElement } from '../types/whiteboard';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const imageCache = new Map<string, HTMLImageElement>();

/**
 * Validate and read an image File into a data URL + natural dimensions.
 */
export async function loadImageFile(file: File): Promise<{
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      throw new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPG, JPEG hoặc WEBP.');
    }
  }

  const maxSizeBytes = 20 * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    throw new Error('Kích thước ảnh quá lớn (tối đa 20MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
    reader.readAsDataURL(file);
  });

  const img = await decodeImage(dataUrl);
  imageCache.set(dataUrl, img);

  return {
    dataUrl,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
  };
}

export function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(dataUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error('Không thể giải mã hình ảnh.'));
    img.src = dataUrl;
  });
}

export function getCachedImage(dataUrl: string, onLoad?: () => void): HTMLImageElement | null {
  const cached = imageCache.get(dataUrl);
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const img = new Image();
  img.onload = () => {
    imageCache.set(dataUrl, img);
    onLoad?.();
  };
  img.src = dataUrl;
  imageCache.set(dataUrl, img);
  return null;
}

/**
 * Create a positioned ImageElement scaled cleanly to fit within maxDim.
 */
export function createImageElement(
  dataUrl: string,
  naturalWidth: number,
  naturalHeight: number,
  centerX: number,
  centerY: number,
  zIndex: number,
  maxDim = 560
): ImageElement {
  const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(40, Math.round(naturalWidth * scale));
  const height = Math.max(40, Math.round(naturalHeight * scale));
  return {
    id: generateId('img'),
    type: 'image',
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
    rotation: 0,
    opacity: 1,
    dataUrl,
    naturalWidth,
    naturalHeight,
    zIndex,
  };
}

/**
 * Draw an ImageElement respecting rotation, opacity, and crop rectangle.
 */
export function drawImageElement(
  ctx: CanvasRenderingContext2D,
  el: ImageElement,
  onAsyncLoad?: () => void
): void {
  const img = getCachedImage(el.dataUrl, onAsyncLoad);
  if (!img) {
    ctx.save();
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.fillRect(el.x, el.y, el.width, el.height);
    ctx.strokeRect(el.x, el.y, el.width, el.height);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;
  const cx = el.x + el.width * 0.5;
  const cy = el.y + el.height * 0.5;
  if (el.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate(el.rotation);
    ctx.translate(-cx, -cy);
  }

  const crop = el.crop ?? { sx: 0, sy: 0, sw: 1, sh: 1 };
  const sx = crop.sx * img.naturalWidth;
  const sy = crop.sy * img.naturalHeight;
  const sw = Math.max(1, crop.sw * img.naturalWidth);
  const sh = Math.max(1, crop.sh * img.naturalHeight);

  ctx.drawImage(img, sx, sy, sw, sh, el.x, el.y, el.width, el.height);
  ctx.restore();
}
