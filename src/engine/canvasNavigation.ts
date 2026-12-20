import {
  BackgroundConfig,
  BoundingBox,
  Point,
  StrokeElement,
  ViewState,
  WhiteboardPage,
} from '../types/whiteboard';

/**
 * Convert screen (client/canvas CSS) coordinates to world coordinates.
 */
export function screenToWorld(
  screenX: number,
  screenY: number,
  view: ViewState
): { x: number; y: number } {
  return {
    x: (screenX - view.offsetX) / view.zoom,
    y: (screenY - view.offsetY) / view.zoom,
  };
}

/**
 * Convert world coordinates to screen (canvas CSS) coordinates.
 */
export function worldToScreen(
  worldX: number,
  worldY: number,
  view: ViewState
): { x: number; y: number } {
  return {
    x: worldX * view.zoom + view.offsetX,
    y: worldY * view.zoom + view.offsetY,
  };
}

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 4.0;

/**
 * Zoom while keeping the world point beneath (anchorX, anchorY) fixed on screen.
 */
export function zoomAtPoint(
  view: ViewState,
  nextZoom: number,
  anchorX: number,
  anchorY: number
): ViewState {
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
  if (clamped === view.zoom) return view;
  const worldX = (anchorX - view.offsetX) / view.zoom;
  const worldY = (anchorY - view.offsetY) / view.zoom;
  return {
    zoom: clamped,
    offsetX: anchorX - worldX * clamped,
    offsetY: anchorY - worldY * clamped,
  };
}

/**
 * Compute view state that fits the top portion of a page cleanly into the viewport.
 */
export function fitPageWidthView(
  pageWidth: number,
  pageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 28
): ViewState {
  const availW = Math.max(200, viewportWidth - padding * 2);
  const availH = Math.max(200, viewportHeight - padding * 2);
  const scaleX = availW / pageWidth;
  const scaleY = availH / pageHeight;
  const zoom = Math.max(0.4, Math.min(1.0, Math.max(scaleX * 0.96, Math.min(scaleX, scaleY))));
  const offsetX = (viewportWidth - pageWidth * zoom) / 2;
  const offsetY = Math.max(padding, (viewportHeight - pageHeight * zoom) / 2);
  return { zoom, offsetX, offsetY };
}

export function resetDefaultView(viewportWidth: number): ViewState {
  const zoom = 1;
  const offsetX = Math.max(20, (viewportWidth - 1920) / 2);
  return {
    zoom,
    offsetX: viewportWidth >= 1960 ? offsetX : 0,
    offsetY: 0,
  };
}

/**
 * Auto-expand page width/height if a world point approaches right/bottom edge.
 * Never shifts existing content coordinates (0,0 stays fixed).
 */
export function computeExpandedPageSize(
  page: WhiteboardPage,
  worldPointX: number,
  worldPointY: number,
  threshold = 220,
  expandStepX = 960,
  expandStepY = 800
): { width: number; height: number; changed: boolean } {
  let width = page.width;
  let height = page.height;
  let changed = false;

  if (worldPointX > width - threshold) {
    width = Math.ceil((worldPointX + expandStepX) / 100) * 100;
    changed = true;
  }
  if (worldPointY > height - threshold) {
    height = Math.ceil((worldPointY + expandStepY) / 100) * 100;
    changed = true;
  }
  return { width, height, changed };
}

/**
 * Compute smooth auto-scroll delta when writing approaches the right or bottom edge
 * of the visible viewport. Returns new offsetX/offsetY if scrolling should happen.
 */
export function computeAutoScroll(
  screenX: number,
  screenY: number,
  viewportWidth: number,
  viewportHeight: number,
  view: ViewState,
  edgeMargin = 110,
  scrollSpeed = 12
): { view: ViewState; scrolled: boolean } {
  let dx = 0;
  let dy = 0;

  if (screenX > viewportWidth - edgeMargin) {
    const ratio = Math.min(1, (screenX - (viewportWidth - edgeMargin)) / edgeMargin);
    dx = -Math.max(2, scrollSpeed * (0.4 + ratio * 1.2));
  }
  if (screenY > viewportHeight - edgeMargin) {
    const ratio = Math.min(1, (screenY - (viewportHeight - edgeMargin)) / edgeMargin);
    dy = -Math.max(2, scrollSpeed * (0.4 + ratio * 1.2));
  }

  if (dx === 0 && dy === 0) {
    return { view, scrolled: false };
  }

  return {
    view: {
      ...view,
      offsetX: view.offsetX + dx,
      offsetY: view.offsetY + dy,
    },
    scrolled: true,
  };
}

/**
 * Clamp pan offset softly so the page cannot be lost completely off-screen.
 */
export function clampView(
  view: ViewState,
  pageWidth: number,
  pageHeight: number,
  viewportWidth: number,
  viewportHeight: number
): ViewState {
  const scaledW = pageWidth * view.zoom;
  const scaledH = pageHeight * view.zoom;
  const keepVisible = 160;

  const minX = keepVisible - scaledW;
  const maxX = viewportWidth - keepVisible;
  const minY = keepVisible - scaledH;
  const maxY = viewportHeight - keepVisible;

  return {
    ...view,
    offsetX: Math.max(minX, Math.min(maxX, view.offsetX)),
    offsetY: Math.max(minY, Math.min(maxY, view.offsetY)),
  };
}

export function snapValue(value: number, gridSize: number, enabled: boolean): number {
  if (!enabled || gridSize <= 0) return value;
  return Math.round(value / gridSize) * gridSize;
}

export function snapPointToBackground(
  x: number,
  y: number,
  bg: BackgroundConfig,
  enabled: boolean
): { x: number; y: number } {
  if (!enabled) return { x, y };
  const step = Math.max(8, bg.spacing);
  return {
    x: Math.round(x / step) * step,
    y: Math.round(y / step) * step,
  };
}

/**
 * Compute bounding box of a stroke.
 */
export function getStrokeBounds(stroke: StrokeElement): BoundingBox {
  if (stroke.points.length === 0) {
    return { x: stroke.x, y: stroke.y, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of stroke.points) {
    const px = p.x + stroke.x;
    const py = p.y + stroke.y;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  const pad = Math.max(4, stroke.size * 0.75);
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(4, maxX - minX + pad * 2),
    height: Math.max(4, maxY - minY + pad * 2),
  };
}

export function pointInBox(px: number, py: number, box: BoundingBox, pad = 0): boolean {
  return (
    px >= box.x - pad &&
    px <= box.x + box.width + pad &&
    py >= box.y - pad &&
    py <= box.y + box.height + pad
  );
}

export function boxesIntersect(a: BoundingBox, b: BoundingBox): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

export function pointDistanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function computeStrokePointsDistance(
  px: number,
  py: number,
  points: Point[],
  offsetX: number,
  offsetY: number
): number {
  if (points.length === 0) return Infinity;
  if (points.length === 1) {
    return Math.hypot(px - (points[0].x + offsetX), py - (points[0].y + offsetY));
  }
  let minDist = Infinity;
  for (let i = 1; i < points.length; i++) {
    const d = pointDistanceToSegment(
      px,
      py,
      points[i - 1].x + offsetX,
      points[i - 1].y + offsetY,
      points[i].x + offsetX,
      points[i].y + offsetY
    );
    if (d < minDist) minDist = d;
  }
  return minDist;
}
