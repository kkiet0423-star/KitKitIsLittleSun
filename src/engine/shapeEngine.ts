import { BoundingBox, ShapeElement, ShapeKind } from '../types/whiteboard';
import { pointDistanceToSegment } from './canvasNavigation';

export const SHAPE_CATALOG: Array<{
  kind: ShapeKind;
  label: string;
  group: '2d' | '3d';
}> = [
  { kind: 'line', label: 'Đường thẳng', group: '2d' },
  { kind: 'parallel', label: 'Song song', group: '2d' },
  { kind: 'perpendicular', label: 'Vuông góc', group: '2d' },
  { kind: 'circle', label: 'Đường tròn', group: '2d' },
  { kind: 'ellipse', label: 'Hình elip', group: '2d' },
  { kind: 'triangle', label: 'Tam giác', group: '2d' },
  { kind: 'square', label: 'Hình vuông', group: '2d' },
  { kind: 'rect', label: 'Chữ nhật', group: '2d' },
  { kind: 'polygon', label: 'Đa giác', group: '2d' },
  { kind: 'cuboid', label: 'Hộp chữ nhật', group: '3d' },
  { kind: 'cube', label: 'Lập phương', group: '3d' },
  { kind: 'pyramid', label: 'Hình chóp', group: '3d' },
  { kind: 'prism', label: 'Lăng trụ', group: '3d' },
  { kind: 'cylinder', label: 'Hình trụ', group: '3d' },
];

/**
 * Check if a shape supports direct vertex editing.
 */
export function supportsVertexEdit(shape: ShapeElement): boolean {
  return (
    shape.shapeKind === 'line' ||
    shape.shapeKind === 'triangle' ||
    shape.shapeKind === 'rect' ||
    shape.shapeKind === 'square' ||
    shape.shapeKind === 'polygon'
  );
}

/**
 * Build default local vertices for vertex-editable shapes (relative to shape.x, shape.y).
 */
export function getDefaultVertices(shape: ShapeElement): Array<{ x: number; y: number }> {
  const w = shape.width;
  const h = shape.height;
  switch (shape.shapeKind) {
    case 'line':
      return [
        { x: 0, y: 0 },
        { x: w, y: h },
      ];
    case 'triangle':
      return [
        { x: w * 0.5, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
    case 'rect':
    case 'square':
      return [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
    case 'polygon': {
      const sides = Math.max(3, Math.min(12, shape.sides ?? 5));
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rx = w * 0.5;
      const ry = h * 0.5;
      const verts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < sides; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / sides;
        verts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
      }
      return verts;
    }
    default:
      return [];
  }
}

export function ensureVertices(shape: ShapeElement): Array<{ x: number; y: number }> {
  if (shape.vertices && shape.vertices.length >= 2) return shape.vertices;
  return getDefaultVertices(shape);
}

/**
 * Compute world bounding box of a shape (handling negative width/height or custom vertices).
 */
export function getShapeBounds(shape: ShapeElement): BoundingBox {
  if (shape.vertices && shape.vertices.length >= 2) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const v of shape.vertices) {
      const vx = shape.x + v.x;
      const vy = shape.y + v.y;
      if (vx < minX) minX = vx;
      if (vy < minY) minY = vy;
      if (vx > maxX) maxX = vx;
      if (vy > maxY) maxY = vy;
    }
    const pad = Math.max(4, shape.strokeWidth);
    return {
      x: minX - pad,
      y: minY - pad,
      width: Math.max(8, maxX - minX + pad * 2),
      height: Math.max(8, maxY - minY + pad * 2),
    };
  }

  const x = Math.min(shape.x, shape.x + shape.width);
  const y = Math.min(shape.y, shape.y + shape.height);
  const width = Math.abs(shape.width);
  const height = Math.abs(shape.height);
  const pad = Math.max(4, shape.strokeWidth);
  return {
    x: x - pad,
    y: y - pad,
    width: Math.max(8, width + pad * 2),
    height: Math.max(8, height + pad * 2),
  };
}

/**
 * Compute center point of a shape in world coordinates.
 */
export function getShapeCenter(shape: ShapeElement): { x: number; y: number } {
  if (shape.vertices && shape.vertices.length >= 2) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const v of shape.vertices) {
      if (v.x < minX) minX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.x > maxX) maxX = v.x;
      if (v.y > maxY) maxY = v.y;
    }
    return { x: shape.x + (minX + maxX) * 0.5, y: shape.y + (minY + maxY) * 0.5 };
  }
  return { x: shape.x + shape.width * 0.5, y: shape.y + shape.height * 0.5 };
}

/**
 * Draw any 2D or 3D shape onto CanvasRenderingContext2D.
 */
export function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeElement): void {
  const center = getShapeCenter(shape);
  ctx.save();
  ctx.globalAlpha = shape.opacity;
  ctx.strokeStyle = shape.strokeColor;
  ctx.lineWidth = shape.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (shape.dashed) {
    ctx.setLineDash([8, 6]);
  }

  // Apply rotation around center
  if (shape.rotation) {
    ctx.translate(center.x, center.y);
    ctx.rotate(shape.rotation);
    ctx.translate(-center.x, -center.y);
  }

  const hasFill = shape.fillColor && shape.fillColor !== 'transparent' && shape.fillColor !== 'none';

  const drawClosedPoly = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(shape.x + pts[0].x, shape.y + pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(shape.x + pts[i].x, shape.y + pts[i].y);
    }
    ctx.closePath();
    if (hasFill) {
      ctx.fillStyle = shape.fillColor;
      ctx.fill();
    }
    ctx.stroke();
  };

  // Normalized top-left rectangle coordinates for non-vertex shapes
  const rx = Math.min(shape.x, shape.x + shape.width);
  const ry = Math.min(shape.y, shape.y + shape.height);
  const rw = Math.abs(shape.width);
  const rh = Math.abs(shape.height);
  const cx = rx + rw * 0.5;
  const cy = ry + rh * 0.5;

  const drawDashedLine = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.save();
    ctx.setLineDash([Math.max(5, shape.strokeWidth * 2.5), Math.max(4, shape.strokeWidth * 2)]);
    ctx.globalAlpha = shape.opacity * 0.72;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  };

  const drawSolidLine = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  switch (shape.shapeKind) {
    case 'line': {
      const verts = shape.vertices && shape.vertices.length >= 2
        ? shape.vertices
        : [
            { x: 0, y: 0 },
            { x: shape.width, y: shape.height },
          ];
      drawSolidLine(
        shape.x + verts[0].x,
        shape.y + verts[0].y,
        shape.x + verts[1].x,
        shape.y + verts[1].y
      );
      break;
    }

    case 'parallel': {
      // Draw two parallel lines spanning horizontally or along bounding diagonal
      const len = Math.max(20, Math.hypot(shape.width, shape.height));
      const angle = Math.atan2(shape.height, shape.width);
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const nx = -uy;
      const ny = ux;
      const gap = Math.max(20, Math.min(70, len * 0.22));
      const x1 = shape.x;
      const y1 = shape.y;
      const x2 = shape.x + shape.width;
      const y2 = shape.y + shape.height;
      drawSolidLine(x1 + nx * (gap / 2), y1 + ny * (gap / 2), x2 + nx * (gap / 2), y2 + ny * (gap / 2));
      drawSolidLine(x1 - nx * (gap / 2), y1 - ny * (gap / 2), x2 - nx * (gap / 2), y2 - ny * (gap / 2));
      // Small parallel chevrons in the middle
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const chev = 6;
      for (const s of [-1, 1]) {
        const px = mx + nx * (s * gap * 0.5);
        const py = my + ny * (s * gap * 0.5);
        drawSolidLine(px - ux * chev - nx * 4, py - uy * chev - ny * 4, px + ux * 2, py + uy * 2);
        drawSolidLine(px - ux * chev + nx * 4, py - uy * chev + ny * 4, px + ux * 2, py + uy * 2);
      }
      break;
    }

    case 'perpendicular': {
      const ix = rx + rw * 0.5;
      const iy = ry + rh;
      // Horizontal base line & vertical perpendicular line
      drawSolidLine(rx, iy, rx + rw, iy);
      drawSolidLine(ix, ry, ix, iy);
      // Right-angle square symbol
      const sq = Math.max(10, Math.min(20, Math.min(rw, rh) * 0.22));
      drawSolidLine(ix, iy - sq, ix + sq, iy - sq);
      drawSolidLine(ix + sq, iy - sq, ix + sq, iy);
      break;
    }

    case 'circle': {
      const r = Math.min(rw, rh) * 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, r), 0, Math.PI * 2);
      if (hasFill) {
        ctx.fillStyle = shape.fillColor;
        ctx.fill();
      }
      ctx.stroke();
      break;
    }

    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rw * 0.5), Math.max(1, rh * 0.5), 0, 0, Math.PI * 2);
      if (hasFill) {
        ctx.fillStyle = shape.fillColor;
        ctx.fill();
      }
      ctx.stroke();
      break;
    }

    case 'triangle': {
      drawClosedPoly(ensureVertices(shape));
      break;
    }

    case 'square':
    case 'rect': {
      if (shape.vertices && shape.vertices.length >= 3) {
        drawClosedPoly(shape.vertices);
      } else {
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        if (hasFill) {
          ctx.fillStyle = shape.fillColor;
          ctx.fill();
        }
        ctx.stroke();
      }
      break;
    }

    case 'polygon': {
      drawClosedPoly(ensureVertices(shape));
      break;
    }

    case 'cube':
    case 'cuboid': {
      const dx = Math.min(rw * 0.34, rh * 0.38);
      const dy = dx * 0.62;
      // Front face
      const fx = rx;
      const fy = ry + dy;
      const fw = Math.max(8, rw - dx);
      const fh = Math.max(8, rh - dy);
      // Back face corners
      const b0 = { x: fx + dx, y: ry };
      const b1 = { x: fx + dx + fw, y: ry };
      const b2 = { x: fx + dx + fw, y: ry + fh };
      const b3 = { x: fx + dx, y: ry + fh };
      // Front face corners
      const f0 = { x: fx, y: fy };
      const f1 = { x: fx + fw, y: fy };
      const f2 = { x: fx + fw, y: fy + fh };
      const f3 = { x: fx, y: fy + fh };

      if (hasFill) {
        ctx.fillStyle = shape.fillColor;
        ctx.beginPath();
        ctx.moveTo(f0.x, f0.y);
        ctx.lineTo(b0.x, b0.y);
        ctx.lineTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(f2.x, f2.y);
        ctx.lineTo(f3.x, f3.y);
        ctx.closePath();
        ctx.fill();
      }

      // Hidden edges (dashed)
      drawDashedLine(b0.x, b0.y, b3.x, b3.y);
      drawDashedLine(b3.x, b3.y, b2.x, b2.y);
      drawDashedLine(f3.x, f3.y, b3.x, b3.y);

      // Visible edges (solid)
      drawSolidLine(f0.x, f0.y, f1.x, f1.y);
      drawSolidLine(f1.x, f1.y, f2.x, f2.y);
      drawSolidLine(f2.x, f2.y, f3.x, f3.y);
      drawSolidLine(f3.x, f3.y, f0.x, f0.y);

      drawSolidLine(f0.x, f0.y, b0.x, b0.y);
      drawSolidLine(f1.x, f1.y, b1.x, b1.y);
      drawSolidLine(f2.x, f2.y, b2.x, b2.y);

      drawSolidLine(b0.x, b0.y, b1.x, b1.y);
      drawSolidLine(b1.x, b1.y, b2.x, b2.y);
      break;
    }

    case 'pyramid': {
      // Quadrilateral pyramid S.ABCD with dashed hidden edges
      const apex = { x: rx + rw * 0.45, y: ry };
      const depthY = Math.max(12, rh * 0.24);
      const A = { x: rx + rw * 0.22, y: ry + rh - depthY };
      const B = { x: rx + rw, y: ry + rh - depthY };
      const C = { x: rx + rw * 0.78, y: ry + rh };
      const D = { x: rx, y: ry + rh };

      if (hasFill) {
        ctx.fillStyle = shape.fillColor;
        ctx.beginPath();
        ctx.moveTo(apex.x, apex.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        ctx.lineTo(D.x, D.y);
        ctx.closePath();
        ctx.fill();
      }

      // Hidden edges
      drawDashedLine(apex.x, apex.y, A.x, A.y);
      drawDashedLine(D.x, D.y, A.x, A.y);
      drawDashedLine(A.x, A.y, B.x, B.y);

      // Visible edges
      drawSolidLine(apex.x, apex.y, D.x, D.y);
      drawSolidLine(apex.x, apex.y, C.x, C.y);
      drawSolidLine(apex.x, apex.y, B.x, B.y);
      drawSolidLine(D.x, D.y, C.x, C.y);
      drawSolidLine(C.x, C.y, B.x, B.y);
      break;
    }

    case 'prism': {
      // Triangular prism (lăng trụ tam giác)
      const capH = Math.max(16, rh * 0.26);
      const tA = { x: rx + rw * 0.5, y: ry };
      const tB = { x: rx, y: ry + capH };
      const tC = { x: rx + rw, y: ry + capH * 0.85 };

      const bShiftY = rh - capH;
      const bA = { x: tA.x, y: tA.y + bShiftY };
      const bB = { x: tB.x, y: tB.y + bShiftY };
      const bC = { x: tC.x, y: tC.y + bShiftY };

      if (hasFill) {
        ctx.fillStyle = shape.fillColor;
        ctx.beginPath();
        ctx.moveTo(tA.x, tA.y);
        ctx.lineTo(tC.x, tC.y);
        ctx.lineTo(bC.x, bC.y);
        ctx.lineTo(bB.x, bB.y);
        ctx.lineTo(tB.x, tB.y);
        ctx.closePath();
        ctx.fill();
      }

      // Hidden edges
      drawDashedLine(tA.x, tA.y, bA.x, bA.y);
      drawDashedLine(bA.x, bA.y, bB.x, bB.y);
      drawDashedLine(bA.x, bA.y, bC.x, bC.y);

      // Visible edges
      drawSolidLine(tA.x, tA.y, tB.x, tB.y);
      drawSolidLine(tB.x, tB.y, tC.x, tC.y);
      drawSolidLine(tC.x, tC.y, tA.x, tA.y);

      drawSolidLine(tB.x, tB.y, bB.x, bB.y);
      drawSolidLine(tC.x, tC.y, bC.x, bC.y);
      drawSolidLine(bB.x, bB.y, bC.x, bC.y);
      break;
    }

    case 'cylinder': {
      const erx = Math.max(4, rw * 0.5);
      const ery = Math.max(6, Math.min(rh * 0.2, erx * 0.42));
      const topY = ry + ery;
      const botY = ry + rh - ery;

      if (hasFill) {
        ctx.fillStyle = shape.fillColor;
        ctx.beginPath();
        ctx.ellipse(cx, topY, erx, ery, 0, Math.PI, Math.PI * 2);
        ctx.lineTo(cx + erx, botY);
        ctx.ellipse(cx, botY, erx, ery, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
      }

      // Top full ellipse
      ctx.beginPath();
      ctx.ellipse(cx, topY, erx, ery, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Side vertical edges
      drawSolidLine(cx - erx, topY, cx - erx, botY);
      drawSolidLine(cx + erx, topY, cx + erx, botY);

      // Bottom front arc (solid)
      ctx.beginPath();
      ctx.ellipse(cx, botY, erx, ery, 0, 0, Math.PI);
      ctx.stroke();

      // Bottom back arc (dashed)
      ctx.save();
      ctx.setLineDash([Math.max(5, shape.strokeWidth * 2.5), Math.max(4, shape.strokeWidth * 2)]);
      ctx.globalAlpha = shape.opacity * 0.72;
      ctx.beginPath();
      ctx.ellipse(cx, botY, erx, ery, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}

/**
 * Hit-test if world point (px, py) touches a shape.
 */
export function hitTestShape(px: number, py: number, shape: ShapeElement, tolerance = 8): boolean {
  const center = getShapeCenter(shape);
  let tx = px;
  let ty = py;
  if (shape.rotation) {
    const dx = px - center.x;
    const dy = py - center.y;
    const cos = Math.cos(-shape.rotation);
    const sin = Math.sin(-shape.rotation);
    tx = center.x + dx * cos - dy * sin;
    ty = center.y + dx * sin + dy * cos;
  }

  const tol = Math.max(tolerance, shape.strokeWidth * 0.8 + 4);
  if (shape.shapeKind === 'line') {
    const verts = shape.vertices && shape.vertices.length >= 2
      ? shape.vertices
      : [{ x: 0, y: 0 }, { x: shape.width, y: shape.height }];
    return (
      pointDistanceToSegment(
        tx,
        ty,
        shape.x + verts[0].x,
        shape.y + verts[0].y,
        shape.x + verts[1].x,
        shape.y + verts[1].y
      ) <= tol
    );
  }

  const bounds = getShapeBounds(shape);
  return (
    tx >= bounds.x - tol &&
    tx <= bounds.x + bounds.width + tol &&
    ty >= bounds.y - tol &&
    ty <= bounds.y + bounds.height + tol
  );
}

/**
 * Apply Shift key proportion lock while dragging to create a shape.
 */
export function applyShapeShiftConstraint(
  shapeKind: ShapeKind,
  startX: number,
  startY: number,
  curX: number,
  curY: number,
  shiftKey: boolean
): { x: number; y: number; width: number; height: number } {
  let dx = curX - startX;
  let dy = curY - startY;

  if (shiftKey) {
    if (shapeKind === 'line' || shapeKind === 'parallel') {
      // Snap angle to 15° increments
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const snapped = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
      dx = Math.cos(snapped) * len;
      dy = Math.sin(snapped) * len;
    } else {
      const size = Math.max(Math.abs(dx), Math.abs(dy));
      dx = dx >= 0 ? size : -size;
      dy = dy >= 0 ? size : -size;
    }
  } else if (shapeKind === 'square' || shapeKind === 'circle' || shapeKind === 'cube') {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    dx = dx >= 0 ? size : -size;
    dy = dy >= 0 ? size : -size;
  }

  return { x: startX, y: startY, width: dx, height: dy };
}
