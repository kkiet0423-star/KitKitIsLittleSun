export type ToolType =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'select'
  | 'lasso'
  | 'pan'
  | 'space'
  | 'text'
  | 'shape';

export type EraserMode = 'stroke' | 'area';

export type ShapeKind =
  | 'line'
  | 'parallel'
  | 'perpendicular'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'square'
  | 'rect'
  | 'polygon'
  | 'cuboid'
  | 'cube'
  | 'pyramid'
  | 'prism'
  | 'cylinder';

export type BackgroundPattern =
  | 'whiteboard'
  | 'chalkboard'
  | 'plain'
  | 'ruled'
  | 'grid'
  | 'dotted';

export interface Point {
  x: number;
  y: number;
  pressure: number;
  t?: number;
}

export interface BackgroundConfig {
  pattern: BackgroundPattern;
  color: string;
  lineColor: string;
  spacing: number;
  showMargin?: boolean;
}

export interface BaseElement {
  id: string;
  type: 'stroke' | 'shape' | 'image' | 'text';
  x: number;
  y: number;
  rotation: number; // radians
  locked?: boolean;
  groupId?: string;
  zIndex: number;
}

export interface StrokeElement extends BaseElement {
  type: 'stroke';
  tool: 'pen' | 'highlighter';
  points: Point[]; // relative to (0,0) in world coordinates; x,y used as offset
  color: string;
  size: number;
  opacity: number;
  pressureSensitive: boolean;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shapeKind: ShapeKind;
  width: number;
  height: number;
  strokeColor: string;
  strokeWidth: number;
  fillColor: string;
  opacity: number;
  dashed?: boolean;
  // Custom editable vertices in local space relative to (x, y)
  vertices?: Array<{ x: number; y: number }>;
  // Extra param for polygon sides or parallel gap
  sides?: number;
}

export interface ImageCrop {
  sx: number; // normalized 0..1
  sy: number;
  sw: number;
  sh: number;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  width: number;
  height: number;
  dataUrl: string;
  opacity: number;
  crop?: ImageCrop;
  naturalWidth: number;
  naturalHeight: number;
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextElement extends BaseElement {
  type: 'text';
  width: number;
  height: number;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  align: TextAlign;
  bold?: boolean;
  italic?: boolean;
  backgroundColor?: string;
}

export type WhiteboardElement =
  | StrokeElement
  | ShapeElement
  | ImageElement
  | TextElement;

export interface PdfBackground {
  dataUrl: string;
  width: number;
  height: number;
  pageNumber: number;
  fileName: string;
}

export interface WhiteboardPage {
  id: string;
  name: string;
  width: number;
  height: number;
  background: BackgroundConfig;
  elements: WhiteboardElement[];
  pdfBackground?: PdfBackground;
  createdAt: number;
  updatedAt: number;
}

export interface WhiteboardProject {
  id: string;
  name: string;
  pages: WhiteboardPage[];
  activePageId: string;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export interface ViewState {
  offsetX: number; // screen X of world (0,0)
  offsetY: number; // screen Y of world (0,0)
  zoom: number;    // 0.15 .. 4.0
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RulerState {
  visible: boolean;
  x: number; // center world X
  y: number; // center world Y
  angle: number; // radians
  length: number; // world units
}

export interface CompassState {
  visible: boolean;
  x: number; // pivot/center world X
  y: number; // pivot/center world Y
  radius: number; // world units
  angle: number; // radians
}

export interface ProtractorState {
  visible: boolean;
  x: number; // center world X
  y: number; // center world Y
  radius: number; // world units
  angle: number; // base rotation radians
  measureAngle: number; // degrees 0..180 for guide ray
}

export interface GeometryToolsState {
  ruler: RulerState;
  compass: CompassState;
  protractor: ProtractorState;
  snapToGrid: boolean;
}

export interface BrushPreset {
  color: string;
  size: number;
  opacity: number;
  pressureSensitive: boolean;
}

export const DEFAULT_COLORS = [
  '#0f172a', // Slate Black
  '#1d4ed8', // Cobalt Blue
  '#dc2626', // Crimson Red
  '#059669', // Emerald Green
  '#7c3aed', // Royal Violet
  '#ea580c', // Burnt Orange
  '#0284c7', // Sky Azure
  '#be123c', // Rose
  '#475569', // Cool Gray
  '#ffffff', // White (for chalkboard)
];

export const HIGHLIGHTER_COLORS = [
  '#fef08a', // Soft Yellow
  '#bbf7d0', // Mint Green
  '#bae6fd', // Sky Blue
  '#fbcfe8', // Pink
  '#fed7aa', // Peach
  '#ddd6fe', // Lavender
];

export const BACKGROUND_PRESETS: Record<
  BackgroundPattern,
  { label: string; color: string; lineColor: string; spacing: number }
> = {
  whiteboard: {
    label: 'Bảng trắng',
    color: '#ffffff',
    lineColor: '#e2e8f0',
    spacing: 32,
  },
  chalkboard: {
    label: 'Bảng đen',
    color: '#1b3129',
    lineColor: 'rgba(255,255,255,0.12)',
    spacing: 32,
  },
  plain: {
    label: 'Giấy trơn',
    color: '#fdfbf7',
    lineColor: '#e7e2d9',
    spacing: 32,
  },
  ruled: {
    label: 'Kẻ ngang',
    color: '#ffffff',
    lineColor: '#cbd5e1',
    spacing: 36,
  },
  grid: {
    label: 'Ô vuông',
    color: '#ffffff',
    lineColor: '#dbeafe',
    spacing: 32,
  },
  dotted: {
    label: 'Giấy chấm',
    color: '#ffffff',
    lineColor: '#cbd5e1',
    spacing: 28,
  },
};

export const INITIAL_PAGE_WIDTH = 1920;
export const INITIAL_PAGE_HEIGHT = 1200;

export function generateId(prefix = 'el'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultPage(name = 'Trang 1', pattern: BackgroundPattern = 'grid'): WhiteboardPage {
  const preset = BACKGROUND_PRESETS[pattern];
  const now = Date.now();
  return {
    id: generateId('page'),
    name,
    width: INITIAL_PAGE_WIDTH,
    height: INITIAL_PAGE_HEIGHT,
    background: {
      pattern,
      color: preset.color,
      lineColor: preset.lineColor,
      spacing: preset.spacing,
      showMargin: pattern === 'ruled',
    },
    elements: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultProject(name = 'Ghi chú chưa đặt tên'): WhiteboardProject {
  const page = createDefaultPage('Trang 1', 'grid');
  const now = Date.now();
  return {
    id: generateId('proj'),
    name,
    pages: [page],
    activePageId: page.id,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}
