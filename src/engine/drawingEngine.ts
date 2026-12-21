import {
  BackgroundConfig,
  Point,
  StrokeElement,
} from '../types/whiteboard';
import { computeStrokePointsDistance, pointDistanceToSegment } from './canvasNavigation';

/**
 * Draw the page background pattern (whiteboard, chalkboard, plain, ruled, grid, dotted)
 * clipped to the visible world rectangle for maximum performance even on huge infinite pages.
 */
export function drawPageBackground(
  ctx: CanvasRenderingContext2D,
  pageWidth: number,
  pageHeight: number,
  bg: BackgroundConfig,
  visibleMinX = 0,
  visibleMinY = 0,
  visibleMaxX = pageWidth,
  visibleMaxY = pageHeight
): void {
  const x0 = Math.max(0, visibleMinX);
  const y0 = Math.max(0, visibleMinY);
  const x1 = Math.min(pageWidth, visibleMaxX);
  const y1 = Math.min(pageHeight, visibleMaxY);

  // Page base fill
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, pageWidth, pageHeight);

  if (bg.pattern === 'whiteboard' || bg.pattern === 'plain' || bg.pattern === 'chalkboard') {
    if (bg.pattern === 'chalkboard') {
      // Very subtle chalk dust vignette for authentic tactile feel
      ctx.save();
      const grad = ctx.createRadialGradient(
        pageWidth * 0.5,
        pageHeight * 0.4,
        Math.min(pageWidth, pageHeight) * 0.1,
        pageWidth * 0.5,
        pageHeight * 0.5,
        Math.max(pageWidth, pageHeight) * 0.75
      );
      grad.addColorStop(0, 'rgba(255,255,255,0.03)');
      grad.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, pageWidth, pageHeight);
      ctx.restore();
    }
    return;
  }

  const spacing = Math.max(12, Math.min(120, bg.spacing || 32));
  ctx.save();

  if (bg.pattern === 'grid') {
    ctx.beginPath();
    ctx.strokeStyle = bg.lineColor;
    ctx.lineWidth = 1;
    const startX = Math.floor(x0 / spacing) * spacing;
    const startY = Math.floor(y0 / spacing) * spacing;

    for (let x = startX; x <= x1; x += spacing) {
      ctx.moveTo(x + 0.5, y0);
      ctx.lineTo(x + 0.5, y1);
    }
    for (let y = startY; y <= y1; y += spacing) {
      ctx.moveTo(x0, y + 0.5);
      ctx.lineTo(x1, y + 0.5);
    }
    ctx.stroke();

    // Every 4th major grid line slightly stronger
    ctx.beginPath();
    ctx.strokeStyle = bg.lineColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.25;
    const major = spacing * 4;
    const mStartX = Math.floor(x0 / major) * major;
    const mStartY = Math.floor(y0 / major) * major;
    for (let x = mStartX; x <= x1; x += major) {
      ctx.moveTo(x + 0.5, y0);
      ctx.lineTo(x + 0.5, y1);
    }
    for (let y = mStartY; y <= y1; y += major) {
      ctx.moveTo(x0, y + 0.5);
      ctx.lineTo(x1, y + 0.5);
    }
    ctx.stroke();
  } else if (bg.pattern === 'ruled') {
    ctx.beginPath();
    ctx.strokeStyle = bg.lineColor;
    ctx.lineWidth = 1;
    const startY = Math.max(spacing * 2, Math.floor(y0 / spacing) * spacing);
    for (let y = startY; y <= y1; y += spacing) {
      ctx.moveTo(x0, y + 0.5);
      ctx.lineTo(x1, y + 0.5);
    }
    ctx.stroke();

    if (bg.showMargin !== false) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.moveTo(96.5, 0);
      ctx.lineTo(96.5, pageHeight);
      ctx.stroke();
    }
  } else if (bg.pattern === 'dotted') {
    ctx.fillStyle = bg.lineColor;
    const startX = Math.max(spacing, Math.floor(x0 / spacing) * spacing);
    const startY = Math.max(spacing, Math.floor(y0 / spacing) * spacing);
    const radius = spacing >= 36 ? 1.8 : 1.45;
    ctx.beginPath();
    for (let x = startX; x <= x1; x += spacing) {
      for (let y = startY; y <= y1; y += spacing) {
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Compute effective width of a stroke point using pressure sensitivity.
 */
function getPointWidth(baseSize: number, point: Point, pressureSensitive: boolean): number {
  if (!pressureSensitive) return baseSize;
  const p = Math.max(0.15, Math.min(1.0, point.pressure ?? 0.5));
  return baseSize * (0.4 + p * 1.15);
}

function isStrokeCorner(points: Point[], index: number): boolean {
  if (index === 0 || index === points.length - 1) return false;
  const prev = points[index - 1];
  const current = points[index];
  const next = points[index + 1];
  const incomingX = current.x - prev.x;
  const incomingY = current.y - prev.y;
  const outgoingX = next.x - current.x;
  const outgoingY = next.y - current.y;
  const lengths = Math.hypot(incomingX, incomingY) * Math.hypot(outgoingX, outgoingY);
  if (lengths === 0) return false;
  return (incomingX * outgoingX + incomingY * outgoingY) / lengths < 0.5;
}

function getStrokeSegmentControls(points: Point[], index: number): [Point, Point] {
  const start = points[index];
  const end = points[index + 1];
  const before = points[index - 1] ?? start;
  const after = points[index + 2] ?? end;
  const startCorner = isStrokeCorner(points, index);
  const endCorner = isStrokeCorner(points, index + 1);
  return [
    startCorner
      ? start
      : {
          x: start.x + (end.x - before.x) / 6,
          y: start.y + (end.y - before.y) / 6,
          pressure: start.pressure,
        },
    endCorner
      ? end
      : {
          x: end.x - (after.x - start.x) / 6,
          y: end.y - (after.y - start.y) / 6,
          pressure: end.pressure,
        },
  ];
}

/**
 * High-performance smooth stroke renderer.
 * Uses a Catmull–Rom spline converted to cubic Bézier segments, preserving each
 * input point while keeping deliberate sharp turns crisp.
 */
export function drawStroke(ctx: CanvasRenderingContext2D, stroke: StrokeElement): void {
  const pts = stroke.points;
  if (!pts || pts.length === 0) return;

  ctx.save();
  ctx.translate(stroke.x, stroke.y);

  const isHighlighter = stroke.tool === 'highlighter';
  if (isHighlighter) {
    ctx.globalAlpha = Math.min(0.65, stroke.opacity);
    ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
  } else {
    ctx.globalAlpha = stroke.opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;

  // Single dot tap
  if (pts.length === 1) {
    const w = getPointWidth(stroke.size, pts[0], stroke.pressureSensitive && !isHighlighter);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const pressureSensitive = stroke.pressureSensitive && !isHighlighter;
  if (!pressureSensitive) {
    ctx.lineWidth = stroke.size;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const [control1, control2] = getStrokeSegmentControls(pts, i);
      const end = pts[i + 1];
      ctx.bezierCurveTo(
        control1.x,
        control1.y,
        control2.x,
        control2.y,
        end.x,
        end.y
      );
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const start = pts[i];
    const end = pts[i + 1];
    const [control1, control2] = getStrokeSegmentControls(pts, i);
    ctx.lineWidth =
      (getPointWidth(stroke.size, start, true) + getPointWidth(stroke.size, end, true)) / 2;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.bezierCurveTo(
      control1.x,
      control1.y,
      control2.x,
      control2.y,
      end.x,
      end.y
    );
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Append every distinct pointer coordinate, estimating pressure for mouse or touch
 * devices that report constant pressure (0.5).
 */
export function appendSmoothPoint(
  points: Point[],
  x: number,
  y: number,
  rawPressure: number,
  pointerType: string,
  t: number
): Point[] {
  const prev = points[points.length - 1];
  if (!prev) {
    const p = pointerType === 'pen' && rawPressure > 0 ? rawPressure : 0.55;
    return [{ x, y, pressure: p, t }];
  }

  const dist = Math.hypot(x - prev.x, y - prev.y);

  let pressure = rawPressure;
  if (pointerType !== 'pen' || rawPressure === 0 || rawPressure === 0.5) {
    // Subtle natural velocity-based taper for mouse/touch writing
    const dt = Math.max(8, t - (prev.t ?? t - 16));
    const velocity = dist / dt; // px / ms
    const target = Math.max(0.32, Math.min(0.78, 0.72 - velocity * 0.16));
    pressure = prev.pressure * 0.65 + target * 0.35;
  } else {
    pressure = prev.pressure * 0.25 + rawPressure * 0.75;
  }

  if (dist === 0) {
    prev.pressure = pressure;
    prev.t = t;
    return points;
  }

  points.push({ x, y, pressure, t });
  return points;
}

/**
 * Check if eraser circle hits a stroke.
 */
export function doesEraserHitStroke(
  ex: number,
  ey: number,
  radius: number,
  stroke: StrokeElement
): boolean {
  const threshold = radius + stroke.size * 0.55;
  return computeStrokePointsDistance(ex, ey, stroke.points, stroke.x, stroke.y) <= threshold;
}

/**
 * Partial erase: split a stroke into remaining sub-strokes outside the eraser circle.
 */
export function eraseStrokeArea(
  ex: number,
  ey: number,
  radius: number,
  stroke: StrokeElement
): { changed: boolean; remaining: StrokeElement[] } {
  const threshold = radius + stroke.size * 0.45;
  const pts = stroke.points;
  if (pts.length === 0) return { changed: false, remaining: [] };

  let changed = false;
  const segments: Point[][] = [];
  let current: Point[] = [];

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const wx = p.x + stroke.x;
    const wy = p.y + stroke.y;
    const dist = Math.hypot(ex - wx, ey - wy);
    const segHit =
      i > 0 &&
      pointDistanceToSegment(
        ex,
        ey,
        pts[i - 1].x + stroke.x,
        pts[i - 1].y + stroke.y,
        wx,
        wy
      ) <= threshold;

    if (dist <= threshold || segHit) {
      changed = true;
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    } else {
      current.push(p);
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }

  if (!changed) return { changed: false, remaining: [stroke] };

  const remaining: StrokeElement[] = segments.map((seg, idx) => ({
    ...stroke,
    id: idx === 0 ? stroke.id : `${stroke.id}_p${Date.now().toString(36)}_${idx}`,
    points: seg,
  }));

  return { changed: true, remaining };
}
