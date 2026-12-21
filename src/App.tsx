import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RotateCcw,
  Maximize2,
  Check,
  X,
} from 'lucide-react';
import {
  BackgroundConfig,
  BoundingBox,
  BrushPreset,
  createDefaultProject,
  EraserMode,
  generateId,
  GeometryToolsState,
  HIGHLIGHTER_COLORS,
  ShapeElement,
  ShapeKind,
  StrokeElement,
  TextElement,
  ToolType,
  ViewState,
  WhiteboardElement,
  WhiteboardPage,
  WhiteboardProject,
} from './types/whiteboard';
import {
  appendSmoothPoint,
  doesEraserHitStroke,
  drawPageBackground,
  drawStroke,
  eraseStrokeArea,
} from './engine/drawingEngine';
import {
  boxesIntersect,
  clampView,
  computeAutoScroll,
  computeExpandedPageSize,
  fitPageWidthView,
  MAX_ZOOM,
  MIN_ZOOM,
  screenToWorld,
  snapPointToBackground,
  zoomAtPoint,
} from './engine/canvasNavigation';
import {
  applyShapeShiftConstraint,
  ensureVertices,
  supportsVertexEdit,
} from './engine/shapeEngine';
import {
  createImageElement,
  drawImageElement,
  loadImageFile,
} from './engine/imageManager';
import {
  createBlankNotePage,
  drawElement,
  duplicatePage,
  getCombinedBounds,
  getElementBounds,
  hitTestElement,
  insertPageAfter,
} from './engine/pageManager';
import { importPdfAsPages } from './engine/pdfManager';
import {
  exportPageToPNG,
  exportProjectToPDF,
  ExportResolution,
  exportSinglePageToPDF,
} from './engine/exportManager';
import {
  deleteProject,
  exportProjectToFile,
  getLastProjectId,
  importProjectFromFile,
  listProjects,
  loadProject,
  ProjectSummary,
  saveProject,
} from './engine/storageManager';
import { TopToolbar } from './components/TopToolbar';
import { PageSidebar } from './components/PageSidebar';
import { ProjectsDrawer } from './components/ProjectsDrawer';
import { SelectionToolbar } from './components/SelectionToolbar';
import { GeometryOverlay } from './components/GeometryOverlay';

interface HistoryBucket {
  past: WhiteboardElement[][];
  future: WhiteboardElement[][];
}

interface ToastState {
  message: string;
  kind: 'info' | 'success' | 'error';
  id: number;
}

type DragAction =
  | { kind: 'none' }
  | { kind: 'draw'; stroke: StrokeElement; rulerSnap?: { cx: number; cy: number; nx: number; ny: number; ux: number; uy: number } }
  | { kind: 'erase'; modified: boolean; snapshot: WhiteboardElement[] }
  | { kind: 'pan'; startScreenX: number; startScreenY: number; origOffsetX: number; origOffsetY: number }
  | { kind: 'shape'; startX: number; startY: number; preview: ShapeElement }
  | { kind: 'marquee'; startX: number; startY: number; curX: number; curY: number }
  | { kind: 'lasso'; points: Array<{ x: number; y: number }> }
  | {
      kind: 'move';
      startX: number;
      startY: number;
      origElements: Map<string, WhiteboardElement>;
      snapshot: WhiteboardElement[];
      moved: boolean;
    }
  | {
      kind: 'resize';
      handle: 'nw' | 'ne' | 'se' | 'sw';
      elementId: string;
      origBounds: BoundingBox;
      origEl: WhiteboardElement;
      snapshot: WhiteboardElement[];
    }
  | {
      kind: 'rotate';
      elementId: string;
      centerX: number;
      centerY: number;
      startAngle: number;
      origRotation: number;
      snapshot: WhiteboardElement[];
    }
  | {
      kind: 'vertex';
      shapeId: string;
      vertexIndex: number;
      snapshot: WhiteboardElement[];
    }
  | {
      kind: 'space';
      lineY: number;
      curY: number;
      origElements: WhiteboardElement[];
      affectedIds: Set<string>;
      snapshot: WhiteboardElement[];
    };

function cloneElements(elements: WhiteboardElement[]): WhiteboardElement[] {
  return elements.map((el) => {
    if (el.type === 'stroke') {
      return { ...el, points: el.points.map((p) => ({ ...p })) };
    }
    if (el.type === 'shape' && el.vertices) {
      return { ...el, vertices: el.vertices.map((v) => ({ ...v })) };
    }
    if (el.type === 'image' && el.crop) {
      return { ...el, crop: { ...el.crop } };
    }
    return { ...el };
  });
}

function pointInPolygon(px: number, py: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export default function App() {
  // Core project state
  const [project, setProject] = useState<WhiteboardProject>(() => createDefaultProject());
  const [projectsList, setProjectsList] = useState<ProjectSummary[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Navigation & view state
  const [view, setView] = useState<ViewState>({ offsetX: 0, offsetY: 0, zoom: 1 });
  const viewRef = useRef<ViewState>(view);
  viewRef.current = view;

  // Tool state
  const [tool, setTool] = useState<ToolType>('pen');
  const [activeShapeKind, setActiveShapeKind] = useState<ShapeKind>('rect');
  const [penPreset, setPenPreset] = useState<BrushPreset>({
    color: '#0f172a',
    size: 3.5,
    opacity: 1,
    pressureSensitive: true,
  });
  const [highlighterPreset, setHighlighterPreset] = useState<BrushPreset>({
    color: HIGHLIGHTER_COLORS[0],
    size: 20,
    opacity: 0.42,
    pressureSensitive: false,
  });
  const [eraserMode, setEraserMode] = useState<EraserMode>('stroke');
  const [eraserSize, setEraserSize] = useState<number>(22);
  const [shapeFillColor, setShapeFillColor] = useState<string>('transparent');
  const [shapeStrokeWidth, setShapeStrokeWidth] = useState<number>(2.5);

  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);
  const [infiniteExpandEnabled, setInfiniteExpandEnabled] = useState(true);

  // Geometry instruments state
  const [geometryTools, setGeometryTools] = useState<GeometryToolsState>({
    ruler: { visible: false, x: 560, y: 360, angle: 0, length: 480 },
    compass: { visible: false, x: 560, y: 360, radius: 140, angle: 0 },
    protractor: { visible: false, x: 560, y: 420, radius: 165, angle: 0, measureAngle: 60 },
    snapToGrid: false,
  });

  // UI chrome state
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportResolution, setExportResolution] = useState<ExportResolution>(2);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  // Selection, clipboard, vertex edit, crop, text editing, recognition
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<WhiteboardElement[]>([]);
  const [vertexEditId, setVertexEditId] = useState<string | null>(null);
  const [cropImageId, setCropImageId] = useState<string | null>(null);
  const [cropDraft, setCropDraft] = useState<{ sx: number; sy: number; sw: number; sh: number } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);

  // History per page
  const historyRef = useRef<Map<string, HistoryBucket>>(new Map());
  const [, bumpHistoryVersion] = useState(0);

  // Canvas refs
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<DragAction>({ kind: 'none' });
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const cursorScreenRef = useRef<{ x: number; y: number } | null>(null);
  const projectRef = useRef<WhiteboardProject>(project);
  projectRef.current = project;

  // Derived active page
  const activePage = useMemo(() => {
    return project.pages.find((p) => p.id === project.activePageId) ?? project.pages[0];
  }, [project]);
  const activePageRef = useRef<WhiteboardPage>(activePage);
  activePageRef.current = activePage;

  const selectedElements = useMemo(() => {
    const idSet = new Set(selectedIds);
    return activePage.elements.filter((e) => idSet.has(e.id));
  }, [activePage.elements, selectedIds]);

  const showToast = useCallback((message: string, kind: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ message, kind, id });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  // Refresh projects list from IndexedDB
  const refreshProjectsList = useCallback(async () => {
    try {
      const list = await listProjects();
      setProjectsList(list);
    } catch {
      // ignore initial list failure
    }
  }, []);

  // Hydrate last project from IndexedDB on boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lastId = await getLastProjectId();
        if (lastId) {
          const loaded = await loadProject(lastId);
          if (!cancelled && loaded && loaded.pages.length > 0) {
            setProject(loaded);
            setLastSavedAt(loaded.updatedAt);
            setSavingState('saved');
          }
        }
        await refreshProjectsList();
      } catch (err) {
        if (!cancelled) {
          console.warn('IndexedDB load warning:', err);
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshProjectsList]);

  // Fit initial view cleanly once mounted
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setView(fitPageWidthView(activePageRef.current.width, activePageRef.current.height, rect.width, rect.height, 20));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced autosave to IndexedDB
  const autosaveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    setSavingState('saving');
    autosaveTimerRef.current = window.setTimeout(async () => {
      try {
        await saveProject(projectRef.current);
        setLastSavedAt(Date.now());
        setSavingState('saved');
        refreshProjectsList();
      } catch (err) {
        setSavingState('error');
        showToast(err instanceof Error ? err.message : 'Lỗi tự động lưu dữ liệu.', 'error');
      }
    }, 650);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [project, hydrated, refreshProjectsList, showToast]);

  const handleSaveNow = useCallback(async () => {
    try {
      setSavingState('saving');
      await saveProject(projectRef.current);
      setLastSavedAt(Date.now());
      setSavingState('saved');
      await refreshProjectsList();
      showToast('Đã lưu dự án thành công.', 'success');
    } catch (err) {
      setSavingState('error');
      showToast(err instanceof Error ? err.message : 'Không thể lưu dự án.', 'error');
    }
  }, [refreshProjectsList, showToast]);

  // History helpers
  const getHistoryBucket = useCallback((pageId: string): HistoryBucket => {
    let bucket = historyRef.current.get(pageId);
    if (!bucket) {
      bucket = { past: [], future: [] };
      historyRef.current.set(pageId, bucket);
    }
    return bucket;
  }, []);

  const pushHistory = useCallback(
    (pageId: string, snapshot: WhiteboardElement[]) => {
      const bucket = getHistoryBucket(pageId);
      bucket.past.push(snapshot);
      if (bucket.past.length > 80) bucket.past.shift();
      bucket.future = [];
      bumpHistoryVersion((v) => v + 1);
    },
    [getHistoryBucket]
  );

  const updateActivePageElements = useCallback(
    (updater: (elements: WhiteboardElement[]) => WhiteboardElement[], recordSnapshot?: WhiteboardElement[]) => {
      const pageId = activePageRef.current.id;
      if (recordSnapshot) {
        pushHistory(pageId, recordSnapshot);
      }
      setProject((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        pages: prev.pages.map((p) =>
          p.id === pageId
            ? { ...p, elements: updater(p.elements), updatedAt: Date.now() }
            : p
        ),
      }));
    },
    [pushHistory]
  );

  const updateActivePage = useCallback((updater: (page: WhiteboardPage) => WhiteboardPage) => {
    const pageId = activePageRef.current.id;
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      pages: prev.pages.map((p) => (p.id === pageId ? updater(p) : p)),
    }));
  }, []);

  const activeBucket = getHistoryBucket(activePage.id);
  const canUndo = activeBucket.past.length > 0;
  const canRedo = activeBucket.future.length > 0;

  const handleUndo = useCallback(() => {
    const page = activePageRef.current;
    const bucket = getHistoryBucket(page.id);
    if (bucket.past.length === 0) return;
    const prevSnapshot = bucket.past.pop()!;
    bucket.future.push(cloneElements(page.elements));
    setProject((proj) => ({
      ...proj,
      updatedAt: Date.now(),
      pages: proj.pages.map((p) =>
        p.id === page.id ? { ...p, elements: prevSnapshot, updatedAt: Date.now() } : p
      ),
    }));
    setSelectedIds([]);
    setVertexEditId(null);
    bumpHistoryVersion((v) => v + 1);
  }, [getHistoryBucket]);

  const handleRedo = useCallback(() => {
    const page = activePageRef.current;
    const bucket = getHistoryBucket(page.id);
    if (bucket.future.length === 0) return;
    const nextSnapshot = bucket.future.pop()!;
    bucket.past.push(cloneElements(page.elements));
    setProject((proj) => ({
      ...proj,
      updatedAt: Date.now(),
      pages: proj.pages.map((p) =>
        p.id === page.id ? { ...p, elements: nextSnapshot, updatedAt: Date.now() } : p
      ),
    }));
    setSelectedIds([]);
    setVertexEditId(null);
    bumpHistoryVersion((v) => v + 1);
  }, [getHistoryBucket]);

  // Helper to get next zIndex
  const nextZIndex = useCallback(() => {
    const els = activePageRef.current.elements;
    let maxZ = 0;
    for (const e of els) if (e.zIndex > maxZ) maxZ = e.zIndex;
    return maxZ + 1;
  }, []);

  // Main Canvas render function (called via requestAnimationFrame)
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const page = activePageRef.current;
    const v = viewRef.current;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Outer desk background around page sheet
    ctx.fillStyle = page.background.pattern === 'chalkboard' ? '#0f1d18' : '#e8edf3';
    ctx.fillRect(0, 0, rect.width, rect.height);

    // Visible world rectangle for fast clipped pattern drawing
    const visMinX = -v.offsetX / v.zoom;
    const visMinY = -v.offsetY / v.zoom;
    const visMaxX = (rect.width - v.offsetX) / v.zoom;
    const visMaxY = (rect.height - v.offsetY) / v.zoom;

    ctx.save();
    ctx.translate(v.offsetX, v.offsetY);
    ctx.scale(v.zoom, v.zoom);

    // Soft page shadow
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = page.background.color;
    ctx.fillRect(0, 0, page.width, page.height);
    ctx.restore();

    // Background pattern
    drawPageBackground(ctx, page.width, page.height, page.background, visMinX, visMinY, visMaxX, visMaxY);

    // Page subtle border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1 / v.zoom;
    ctx.strokeRect(0, 0, page.width, page.height);

    // PDF background layer if imported PDF page
    if (page.pdfBackground) {
      drawImageElement(
        ctx,
        {
          id: 'pdf_bg_layer',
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
          zIndex: -100,
        },
        () => scheduleRender()
      );
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 1 / v.zoom;
      ctx.strokeRect(0, 0, page.pdfBackground.width, page.pdfBackground.height);
    }

    // Committed elements sorted by zIndex
    const sorted = [...page.elements].sort((a, b) => a.zIndex - b.zIndex);
    for (const el of sorted) {
      if (editingTextId && el.id === editingTextId) continue;
      drawElement(ctx, el, () => scheduleRender());
    }

    // Live active drag preview (stroke, shape, marquee, lasso, space guide)
    const drag = dragRef.current;
    if (drag.kind === 'draw') {
      drawStroke(ctx, drag.stroke);
    } else if (drag.kind === 'shape') {
      drawElement(ctx, drag.preview);
    } else if (drag.kind === 'marquee') {
      const mx = Math.min(drag.startX, drag.curX);
      const my = Math.min(drag.startY, drag.curY);
      const mw = Math.abs(drag.curX - drag.startX);
      const mh = Math.abs(drag.curY - drag.startY);
      ctx.save();
      ctx.fillStyle = 'rgba(2, 132, 199, 0.08)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.5 / v.zoom;
      ctx.setLineDash([6 / v.zoom, 4 / v.zoom]);
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeRect(mx, my, mw, mh);
      ctx.restore();
    } else if (drag.kind === 'lasso' && drag.points.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(drag.points[0].x, drag.points[0].y);
      for (let i = 1; i < drag.points.length; i++) {
        ctx.lineTo(drag.points[i].x, drag.points[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 132, 199, 0.08)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.8 / v.zoom;
      ctx.setLineDash([5 / v.zoom, 4 / v.zoom]);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (drag.kind === 'space') {
      ctx.save();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2 / v.zoom;
      ctx.setLineDash([8 / v.zoom, 6 / v.zoom]);
      ctx.beginPath();
      ctx.moveTo(visMinX, drag.curY);
      ctx.lineTo(visMaxX, drag.curY);
      ctx.stroke();

      // Vertical gap highlight
      ctx.fillStyle = 'rgba(2, 132, 199, 0.09)';
      const topY = Math.min(drag.lineY, drag.curY);
      const gapH = Math.abs(drag.curY - drag.lineY);
      ctx.fillRect(visMinX, topY, visMaxX - visMinX, gapH);
      ctx.restore();
    }

    // Selection bounding boxes & handles
    if (selectedIds.length > 0 && drag.kind !== 'draw') {
      const selSet = new Set(selectedIds);
      const selEls = page.elements.filter((e) => selSet.has(e.id));
      const combined = getCombinedBounds(selEls);

      if (combined) {
        const invZ = 1 / v.zoom;
        ctx.save();
        ctx.strokeStyle = selEls.some((e) => e.locked) ? '#d97706' : '#0284c7';
        ctx.lineWidth = 1.5 * invZ;
        ctx.setLineDash([5 * invZ, 4 * invZ]);
        ctx.strokeRect(combined.x, combined.y, combined.width, combined.height);
        ctx.setLineDash([]);

        // Individual resize/rotate handles for single unlocked non-vertex-edit object
        if (selEls.length === 1 && !selEls[0].locked && vertexEditId !== selEls[0].id && cropImageId !== selEls[0].id) {
          const single = selEls[0];
          const hr = 5 * invZ;
          const corners = [
            [combined.x, combined.y],
            [combined.x + combined.width, combined.y],
            [combined.x + combined.width, combined.y + combined.height],
            [combined.x, combined.y + combined.height],
          ];
          for (const [cx, cy] of corners) {
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1.8 * invZ;
            ctx.beginPath();
            ctx.rect(cx - hr, cy - hr, hr * 2, hr * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Rotation knob for non-stroke objects
          if (single.type !== 'stroke') {
            const rx = combined.x + combined.width * 0.5;
            const ry = combined.y - 24 * invZ;
            ctx.beginPath();
            ctx.moveTo(rx, combined.y);
            ctx.lineTo(rx, ry);
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1.4 * invZ;
            ctx.stroke();

            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.arc(rx, ry, 5.5 * invZ, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5 * invZ;
            ctx.stroke();
          }
        }

        // Editable vertex handles
        if (vertexEditId && selEls.length === 1 && selEls[0].id === vertexEditId && selEls[0].type === 'shape') {
          const shp = selEls[0];
          const verts = ensureVertices(shp);
          for (const vt of verts) {
            const wx = shp.x + vt.x;
            const wy = shp.y + vt.y;
            ctx.fillStyle = '#0284c7';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 * invZ;
            ctx.beginPath();
            ctx.arc(wx, wy, 7 * invZ, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }

        ctx.restore();
      }
    }

    ctx.restore(); // end world transform

    // Eraser live cursor ring in screen space
    if (tool === 'eraser' && cursorScreenRef.current) {
      const { x, y } = cursorScreenRef.current;
      ctx.save();
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(6, (eraserSize * v.zoom) / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Space-line guide cursor
    if (tool === 'space' && cursorScreenRef.current && drag.kind !== 'space') {
      const { y } = cursorScreenRef.current;
      ctx.save();
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(rect.width, y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end dpr transform
  }, [cropImageId, editingTextId, eraserSize, selectedIds, tool, vertexEditId]);

  const scheduleRender = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      renderCanvas();
    });
  }, [renderCanvas]);

  useEffect(() => {
    scheduleRender();
  }, [activePage, view, selectedIds, vertexEditId, cropImageId, editingTextId, tool, scheduleRender]);

  // Keep canvas crisp on container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => scheduleRender());
    ro.observe(el);
    return () => ro.disconnect();
  }, [scheduleRender]);

  // Helpers to locate screen/world coordinates relative to canvas
  const getCanvasPoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wp = screenToWorld(sx, sy, viewRef.current);
    return { sx, sy, wx: wp.x, wy: wp.y, width: rect.width, height: rect.height };
  };

  // Hit-test selection resize/rotate handles for a single selected element
  const hitTestSelectionHandle = (
    wx: number,
    wy: number
  ): { kind: 'nw' | 'ne' | 'se' | 'sw' | 'rotate'; el: WhiteboardElement; bounds: BoundingBox } | null => {
    if (selectedIds.length !== 1 || vertexEditId || cropImageId) return null;
    const el = activePageRef.current.elements.find((e) => e.id === selectedIds[0]);
    if (!el || el.locked) return null;
    const bounds = getElementBounds(el);
    const tol = 11 / viewRef.current.zoom;

    if (el.type !== 'stroke') {
      const rx = bounds.x + bounds.width * 0.5;
      const ry = bounds.y - 24 / viewRef.current.zoom;
      if (Math.hypot(wx - rx, wy - ry) <= tol) {
        return { kind: 'rotate', el, bounds };
      }
    }

    const corners: Array<{ id: 'nw' | 'ne' | 'se' | 'sw'; x: number; y: number }> = [
      { id: 'nw', x: bounds.x, y: bounds.y },
      { id: 'ne', x: bounds.x + bounds.width, y: bounds.y },
      { id: 'se', x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      { id: 'sw', x: bounds.x, y: bounds.y + bounds.height },
    ];
    for (const c of corners) {
      if (Math.hypot(wx - c.x, wy - c.y) <= tol) {
        return { kind: c.id, el, bounds };
      }
    }
    return null;
  };

  // Pointer down handler
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return; // Ignore right click
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    // Multi-touch pinch/pan tracking
    if (e.pointerType === 'touch') {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2) {
        const pts = Array.from(touchPointersRef.current.values());
        lastPinchRef.current = {
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
          midX: (pts[0].x + pts[1].x) * 0.5,
          midY: (pts[0].y + pts[1].y) * 0.5,
        };
        dragRef.current = { kind: 'none' };
        return;
      }
    }

    const { sx, sy, wx, wy } = getCanvasPoint(e.clientX, e.clientY);
    cursorScreenRef.current = { x: sx, y: sy };

    // Middle mouse, Space key, or Pan tool
    if (e.button === 1 || spacePressed || tool === 'pan') {
      dragRef.current = {
        kind: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        origOffsetX: viewRef.current.offsetX,
        origOffsetY: viewRef.current.offsetY,
      };
      return;
    }

    // Active vertex edit dragging
    if (vertexEditId) {
      const shp = activePageRef.current.elements.find(
        (el) => el.id === vertexEditId && el.type === 'shape'
      ) as ShapeElement | undefined;
      if (shp) {
        const verts = ensureVertices(shp);
        const tol = 14 / viewRef.current.zoom;
        const idx = verts.findIndex((vt) => Math.hypot(wx - (shp.x + vt.x), wy - (shp.y + vt.y)) <= tol);
        if (idx !== -1) {
          dragRef.current = {
            kind: 'vertex',
            shapeId: shp.id,
            vertexIndex: idx,
            snapshot: cloneElements(activePageRef.current.elements),
          };
          return;
        }
      }
      setVertexEditId(null);
    }

    // Pen or Highlighter drawing
    if (tool === 'pen' || tool === 'highlighter') {
      if (selectedIds.length > 0) setSelectedIds([]);
      if (editingTextId) setEditingTextId(null);

      const preset = tool === 'highlighter' ? highlighterPreset : penPreset;
      let startX = wx;
      let startY = wy;
      let rulerSnap: { cx: number; cy: number; nx: number; ny: number; ux: number; uy: number } | undefined;

      // Snap drawing along Ruler top edge if close
      if (geometryTools.ruler.visible) {
        const r = geometryTools.ruler;
        const ux = Math.cos(r.angle);
        const uy = Math.sin(r.angle);
        const nx = -uy;
        const ny = ux;
        const halfH = Math.max(23 / viewRef.current.zoom, 28); // exact half height of ruler
        const topEdgeCenterX = r.x - nx * halfH;
        const topEdgeCenterY = r.y - ny * halfH;
        const dx = wx - topEdgeCenterX;
        const dy = wy - topEdgeCenterY;
        const along = dx * ux + dy * uy;
        const perp = dx * nx + dy * ny;
        if (Math.abs(along) <= r.length * 0.52 && Math.abs(perp) <= 22) {
          rulerSnap = { cx: topEdgeCenterX, cy: topEdgeCenterY, nx, ny, ux, uy };
          startX = topEdgeCenterX + ux * along;
          startY = topEdgeCenterY + uy * along;
        }
      }

      const stroke: StrokeElement = {
        id: generateId('str'),
        type: 'stroke',
        tool,
        x: 0,
        y: 0,
        rotation: 0,
        zIndex: nextZIndex(),
        color: preset.color,
        size: preset.size,
        opacity: preset.opacity,
        pressureSensitive: preset.pressureSensitive,
        points: appendSmoothPoint([], startX, startY, e.pressure, e.pointerType, e.timeStamp),
      };
      dragRef.current = { kind: 'draw', stroke, rulerSnap };
      scheduleRender();
      return;
    }

    // Eraser
    if (tool === 'eraser') {
      const snapshot = cloneElements(activePageRef.current.elements);
      dragRef.current = { kind: 'erase', modified: false, snapshot };
      performEraseAt(wx, wy);
      return;
    }

    // Insert space tool
    if (tool === 'space') {
      const origElements = cloneElements(activePageRef.current.elements);
      const affectedIds = new Set<string>();
      for (const el of origElements) {
        if (el.locked) continue;
        const b = getElementBounds(el);
        if (b.y + b.height * 0.35 >= wy) {
          affectedIds.add(el.id);
        }
      }
      dragRef.current = {
        kind: 'space',
        lineY: wy,
        curY: wy,
        origElements,
        affectedIds,
        snapshot: origElements,
      };
      scheduleRender();
      return;
    }

    // Shape creation
    if (tool === 'shape') {
      const snapped = snapPointToBackground(wx, wy, activePageRef.current.background, geometryTools.snapToGrid);
      const preview: ShapeElement = {
        id: generateId('shp'),
        type: 'shape',
        shapeKind: activeShapeKind,
        x: snapped.x,
        y: snapped.y,
        width: 1,
        height: 1,
        rotation: 0,
        zIndex: nextZIndex(),
        strokeColor: penPreset.color,
        strokeWidth: shapeStrokeWidth,
        fillColor: shapeFillColor,
        opacity: 1,
      };
      dragRef.current = { kind: 'shape', startX: snapped.x, startY: snapped.y, preview };
      scheduleRender();
      return;
    }

    // Text tool
    if (tool === 'text') {
      const snapped = snapPointToBackground(wx, wy, activePageRef.current.background, geometryTools.snapToGrid);
      const newText: TextElement = {
        id: generateId('txt'),
        type: 'text',
        x: snapped.x,
        y: snapped.y,
        width: 240,
        height: 48,
        rotation: 0,
        zIndex: nextZIndex(),
        text: '',
        fontFamily: '"Plus Jakarta Sans", sans-serif',
        fontSize: 22,
        color: penPreset.color,
        align: 'left',
      };
      updateActivePageElements(
        (els) => [...els, newText],
        cloneElements(activePageRef.current.elements)
      );
      setSelectedIds([newText.id]);
      setEditingTextId(newText.id);
      setTool('select');
      return;
    }

    // Lasso selection
    if (tool === 'lasso') {
      dragRef.current = { kind: 'lasso', points: [{ x: wx, y: wy }] };
      scheduleRender();
      return;
    }

    // Select & Move tool
    if (tool === 'select') {
      // Check handles first
      const handleHit = hitTestSelectionHandle(wx, wy);
      if (handleHit) {
        const snapshot = cloneElements(activePageRef.current.elements);
        if (handleHit.kind === 'rotate') {
          const cx = handleHit.bounds.x + handleHit.bounds.width * 0.5;
          const cy = handleHit.bounds.y + handleHit.bounds.height * 0.5;
          dragRef.current = {
            kind: 'rotate',
            elementId: handleHit.el.id,
            centerX: cx,
            centerY: cy,
            startAngle: Math.atan2(wy - cy, wx - cx),
            origRotation: handleHit.el.rotation || 0,
            snapshot,
          };
          return;
        }
        dragRef.current = {
          kind: 'resize',
          handle: handleHit.kind,
          elementId: handleHit.el.id,
          origBounds: handleHit.bounds,
          origEl: cloneElements([handleHit.el])[0],
          snapshot,
        };
        return;
      }

      // Hit test elements top-to-bottom
      const sorted = [...activePageRef.current.elements].sort((a, b) => b.zIndex - a.zIndex);
      const hitTol = 10 / viewRef.current.zoom;
      const hit = sorted.find((el) => hitTestElement(wx, wy, el, hitTol));

      if (hit) {
        // Select whole group if grouped
        const groupIds = hit.groupId
          ? activePageRef.current.elements.filter((e) => e.groupId === hit.groupId).map((e) => e.id)
          : [hit.id];

        let nextSel: string[];
        if (e.shiftKey) {
          const set = new Set(selectedIds);
          const allSelected = groupIds.every((id) => set.has(id));
          if (allSelected) groupIds.forEach((id) => set.delete(id));
          else groupIds.forEach((id) => set.add(id));
          nextSel = Array.from(set);
        } else if (groupIds.every((id) => selectedIds.includes(id))) {
          nextSel = selectedIds;
        } else {
          nextSel = groupIds;
        }

        setSelectedIds(nextSel);

        const origElements = new Map<string, WhiteboardElement>();
        const selSet = new Set(nextSel);
        for (const el of activePageRef.current.elements) {
          if (selSet.has(el.id) && !el.locked) {
            origElements.set(el.id, cloneElements([el])[0]);
          }
        }

        if (origElements.size > 0) {
          dragRef.current = {
            kind: 'move',
            startX: wx,
            startY: wy,
            origElements,
            snapshot: cloneElements(activePageRef.current.elements),
            moved: false,
          };
        }
        return;
      }

      // Empty canvas click → start marquee box
      if (!e.shiftKey) setSelectedIds([]);
      if (editingTextId) setEditingTextId(null);
      if (cropImageId) setCropImageId(null);
      dragRef.current = { kind: 'marquee', startX: wx, startY: wy, curX: wx, curY: wy };
      scheduleRender();
    }
  };

  // Erase helper (supports stroke erase and partial area erase)
  const performEraseAt = (wx: number, wy: number) => {
    const radius = eraserSize / 2;
    const els = activePageRef.current.elements;
    let changed = false;
    const nextEls: WhiteboardElement[] = [];

    for (const el of els) {
      if (el.locked || el.type !== 'stroke') {
        nextEls.push(el);
        continue;
      }
      if (eraserMode === 'stroke') {
        if (doesEraserHitStroke(wx, wy, radius, el)) {
          changed = true;
          continue;
        }
        nextEls.push(el);
      } else {
        const res = eraseStrokeArea(wx, wy, radius, el);
        if (res.changed) {
          changed = true;
          nextEls.push(...res.remaining);
        } else {
          nextEls.push(el);
        }
      }
    }

    if (changed) {
      if (dragRef.current.kind === 'erase') dragRef.current.modified = true;
      updateActivePageElements(() => nextEls);
    }
  };

  // Pointer move handler
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Handle 2-finger pinch zoom & pan on touchscreens
    if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2 && lastPinchRef.current) {
        const rect = canvasRef.current!.getBoundingClientRect();
        const pts = Array.from(touchPointersRef.current.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const scaleFactor = dist / Math.max(10, lastPinchRef.current.dist);
        const dx = midX - lastPinchRef.current.midX;
        const dy = midY - lastPinchRef.current.midY;

        setView((prev) => {
          const panned = { ...prev, offsetX: prev.offsetX + dx, offsetY: prev.offsetY + dy };
          return zoomAtPoint(panned, prev.zoom * scaleFactor, midX - rect.left, midY - rect.top);
        });
        lastPinchRef.current = { dist, midX, midY };
        return;
      }
    }

    const { sx, sy, wx, wy, width, height } = getCanvasPoint(e.clientX, e.clientY);
    cursorScreenRef.current = { x: sx, y: sy };

    const drag = dragRef.current;
    if (drag.kind === 'none') {
      if (tool === 'eraser' || tool === 'space') scheduleRender();
      return;
    }

    if (drag.kind === 'pan') {
      const dx = sx - drag.startScreenX;
      const dy = sy - drag.startScreenY;
      setView((prev) =>
        clampView(
          { ...prev, offsetX: drag.origOffsetX + dx, offsetY: drag.origOffsetY + dy },
          activePageRef.current.width,
          activePageRef.current.height,
          width,
          height
        )
      );
      return;
    }

    if (drag.kind === 'draw') {
      // Use coalesced events for ultra-smooth high-refresh stylus input
      const nativeEvent = e.nativeEvent as PointerEvent;
      const coalesced =
        typeof nativeEvent.getCoalescedEvents === 'function'
          ? nativeEvent.getCoalescedEvents()
          : [nativeEvent];

      for (const ce of coalesced.length > 0 ? [...coalesced, nativeEvent] : [nativeEvent]) {
        const pt = getCanvasPoint(ce.clientX, ce.clientY);
        let px = pt.wx;
        let py = pt.wy;
        if (drag.rulerSnap) {
          const rs = drag.rulerSnap;
          const along = (px - rs.cx) * rs.ux + (py - rs.cy) * rs.uy;
          px = rs.cx + rs.ux * along;
          py = rs.cy + rs.uy * along;
        }
        appendSmoothPoint(
          drag.stroke.points,
          px,
          py,
          ce.pressure,
          ce.pointerType || e.pointerType,
          ce.timeStamp
        );
      }

      // Infinite expansion when approaching right/bottom edge
      if (infiniteExpandEnabled) {
        const exp = computeExpandedPageSize(activePageRef.current, wx, wy);
        if (exp.changed) {
          updateActivePage((p) => ({ ...p, width: exp.width, height: exp.height }));
        }
      }

      // Auto-scroll when writing touches near right/bottom viewport edge
      if (autoScrollEnabled) {
        const auto = computeAutoScroll(sx, sy, width, height, viewRef.current, 96, 12);
        if (auto.scrolled) {
          viewRef.current = auto.view;
          setView(auto.view);
        }
      }

      scheduleRender();
      return;
    }

    if (drag.kind === 'erase') {
      performEraseAt(wx, wy);
      scheduleRender();
      return;
    }

    if (drag.kind === 'shape') {
      const snapped = snapPointToBackground(wx, wy, activePageRef.current.background, geometryTools.snapToGrid);
      const nextBox = applyShapeShiftConstraint(
        drag.preview.shapeKind,
        drag.startX,
        drag.startY,
        snapped.x,
        snapped.y,
        e.shiftKey
      );
      drag.preview.x = nextBox.x;
      drag.preview.y = nextBox.y;
      drag.preview.width = nextBox.width;
      drag.preview.height = nextBox.height;
      scheduleRender();
      return;
    }

    if (drag.kind === 'marquee') {
      drag.curX = wx;
      drag.curY = wy;
      scheduleRender();
      return;
    }

    if (drag.kind === 'lasso') {
      const last = drag.points[drag.points.length - 1];
      if (!last || Math.hypot(wx - last.x, wy - last.y) >= 4) {
        drag.points.push({ x: wx, y: wy });
      }
      scheduleRender();
      return;
    }

    if (drag.kind === 'move') {
      const rawDx = wx - drag.startX;
      const rawDy = wy - drag.startY;
      const step = activePageRef.current.background.spacing;
      const dx = geometryTools.snapToGrid ? Math.round(rawDx / step) * step : rawDx;
      const dy = geometryTools.snapToGrid ? Math.round(rawDy / step) * step : rawDy;
      if (Math.hypot(dx, dy) > 0.5) drag.moved = true;

      updateActivePageElements((els) =>
        els.map((el) => {
          const orig = drag.origElements.get(el.id);
          if (!orig) return el;
          return { ...el, x: orig.x + dx, y: orig.y + dy };
        })
      );
      return;
    }

    if (drag.kind === 'resize') {
      const ob = drag.origBounds;
      const origEl = drag.origEl;
      let nx = ob.x;
      let ny = ob.y;
      let nw = ob.width;
      let nh = ob.height;

      if (drag.handle.includes('e')) nw = Math.max(20, wx - ob.x);
      if (drag.handle.includes('s')) nh = Math.max(20, wy - ob.y);
      if (drag.handle.includes('w')) {
        const right = ob.x + ob.width;
        nx = Math.min(right - 20, wx);
        nw = right - nx;
      }
      if (drag.handle.includes('n')) {
        const bottom = ob.y + ob.height;
        ny = Math.min(bottom - 20, wy);
        nh = bottom - ny;
      }

      if (e.shiftKey && origEl.type === 'image') {
        const ratio = ob.width / Math.max(1, ob.height);
        nh = Math.max(20, nw / ratio);
      }

      const scaleX = nw / Math.max(1, ob.width);
      const scaleY = nh / Math.max(1, ob.height);

      updateActivePageElements((els) =>
        els.map((el) => {
          if (el.id !== drag.elementId) return el;
          if (el.type === 'stroke' && origEl.type === 'stroke') {
            return {
              ...el,
              x: 0,
              y: 0,
              points: origEl.points.map((p) => ({
                ...p,
                x: nx + (p.x + origEl.x - ob.x) * scaleX,
                y: ny + (p.y + origEl.y - ob.y) * scaleY,
              })),
            };
          }
          if (el.type === 'shape' && origEl.type === 'shape') {
            const signW = origEl.width >= 0 ? 1 : -1;
            const signH = origEl.height >= 0 ? 1 : -1;
            return {
              ...el,
              x: signW >= 0 ? nx : nx + nw,
              y: signH >= 0 ? ny : ny + nh,
              width: nw * signW,
              height: nh * signH,
              vertices: origEl.vertices
                ? origEl.vertices.map((vt) => ({
                    x: (vt.x + origEl.x - ob.x) * scaleX,
                    y: (vt.y + origEl.y - ob.y) * scaleY,
                  }))
                : undefined,
            };
          }
          if ((el.type === 'image' || el.type === 'text')) {
            return { ...el, x: nx, y: ny, width: nw, height: nh };
          }
          return el;
        })
      );
      return;
    }

    if (drag.kind === 'rotate') {
      const curAngle = Math.atan2(wy - drag.centerY, wx - drag.centerX);
      let nextRot = drag.origRotation + (curAngle - drag.startAngle);
      if (e.shiftKey) {
        nextRot = Math.round(nextRot / (Math.PI / 12)) * (Math.PI / 12);
      }
      updateActivePageElements((els) =>
        els.map((el) => (el.id === drag.elementId ? { ...el, rotation: nextRot } : el))
      );
      return;
    }

    if (drag.kind === 'vertex') {
      const snapped = snapPointToBackground(wx, wy, activePageRef.current.background, geometryTools.snapToGrid);
      updateActivePageElements((els) =>
        els.map((el) => {
          if (el.id !== drag.shapeId || el.type !== 'shape') return el;
          const verts = [...ensureVertices(el)];
          verts[drag.vertexIndex] = { x: snapped.x - el.x, y: snapped.y - el.y };
          return { ...el, vertices: verts };
        })
      );
      return;
    }

    if (drag.kind === 'space') {
      drag.curY = wy;
      const dy = wy - drag.lineY;
      if (infiniteExpandEnabled && dy > 0) {
        const exp = computeExpandedPageSize(activePageRef.current, 0, activePageRef.current.height + dy * 0.1);
        if (exp.changed) {
          updateActivePage((p) => ({ ...p, height: exp.height }));
        }
      }
      updateActivePageElements(() =>
        drag.origElements.map((el) =>
          drag.affectedIds.has(el.id) ? { ...el, y: el.y + dy } : el
        )
      );
      scheduleRender();
    }
  };

  // Pointer up handler
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    touchPointersRef.current.delete(e.pointerId);
    if (touchPointersRef.current.size < 2) {
      lastPinchRef.current = null;
    }

    const drag = dragRef.current;
    dragRef.current = { kind: 'none' };

    if (drag.kind === 'draw') {
      const finalPoint = getCanvasPoint(e.clientX, e.clientY);
      let finalX = finalPoint.wx;
      let finalY = finalPoint.wy;
      if (drag.rulerSnap) {
        const rs = drag.rulerSnap;
        const along = (finalX - rs.cx) * rs.ux + (finalY - rs.cy) * rs.uy;
        finalX = rs.cx + rs.ux * along;
        finalY = rs.cy + rs.uy * along;
      }
      appendSmoothPoint(
        drag.stroke.points,
        finalX,
        finalY,
        e.pressure,
        e.pointerType,
        e.timeStamp
      );

      if (drag.stroke.points.length > 0) {
        const snapshot = cloneElements(activePageRef.current.elements);
        updateActivePageElements((els) => [...els, drag.stroke], snapshot);
        if (infiniteExpandEnabled) {
          const last = drag.stroke.points[drag.stroke.points.length - 1];
          const exp = computeExpandedPageSize(activePageRef.current, last.x, last.y);
          if (exp.changed) {
            updateActivePage((p) => ({ ...p, width: exp.width, height: exp.height }));
          }
        }
      }
      scheduleRender();
      return;
    }

    if (drag.kind === 'erase' && drag.modified) {
      pushHistory(activePageRef.current.id, drag.snapshot);
      return;
    }

    if (drag.kind === 'shape') {
      const shp = drag.preview;
      if (Math.hypot(shp.width, shp.height) > 8) {
        // Initialize editable vertices for vertex-capable shapes
        if (supportsVertexEdit(shp)) {
          shp.vertices = ensureVertices(shp);
        }
        const snapshot = cloneElements(activePageRef.current.elements);
        updateActivePageElements((els) => [...els, shp], snapshot);
        setSelectedIds([shp.id]);
      }
      scheduleRender();
      return;
    }

    if (drag.kind === 'marquee') {
      const box: BoundingBox = {
        x: Math.min(drag.startX, drag.curX),
        y: Math.min(drag.startY, drag.curY),
        width: Math.abs(drag.curX - drag.startX),
        height: Math.abs(drag.curY - drag.startY),
      };
      if (box.width > 4 || box.height > 4) {
        const hits = activePageRef.current.elements
          .filter((el) => boxesIntersect(box, getElementBounds(el)))
          .map((el) => el.id);
        setSelectedIds(hits);
      }
      scheduleRender();
      return;
    }

    if (drag.kind === 'lasso') {
      if (drag.points.length >= 3) {
        const hits = activePageRef.current.elements
          .filter((el) => {
            const b = getElementBounds(el);
            const cx = b.x + b.width * 0.5;
            const cy = b.y + b.height * 0.5;
            return pointInPolygon(cx, cy, drag.points);
          })
          .map((el) => el.id);
        setSelectedIds(hits);
        if (hits.length > 0) setTool('select');
      }
      scheduleRender();
      return;
    }

    if (drag.kind === 'move' && drag.moved) {
      pushHistory(activePageRef.current.id, drag.snapshot);
      return;
    }

    if (drag.kind === 'resize' || drag.kind === 'rotate' || drag.kind === 'vertex') {
      pushHistory(activePageRef.current.id, drag.snapshot);
      return;
    }

    if (drag.kind === 'space') {
      if (Math.abs(drag.curY - drag.lineY) > 2) {
        pushHistory(activePageRef.current.id, drag.snapshot);
      }
      scheduleRender();
    }
  };

  // Double-click text element to edit inline
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { wx, wy } = getCanvasPoint(e.clientX, e.clientY);
    const hit = [...activePageRef.current.elements]
      .sort((a, b) => b.zIndex - a.zIndex)
      .find((el) => el.type === 'text' && hitTestElement(wx, wy, el, 6));
    if (hit && hit.type === 'text') {
      setSelectedIds([hit.id]);
      setEditingTextId(hit.id);
    }
  };

  // Wheel pan + cursor-centered zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (e.ctrlKey || e.metaKey) {
        const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
        setView((prev) => zoomAtPoint(prev, prev.zoom * factor, sx, sy));
      } else {
        setView((prev) =>
          clampView(
            {
              ...prev,
              offsetX: prev.offsetX - e.deltaX,
              offsetY: prev.offsetY - e.deltaY,
            },
            activePageRef.current.width,
            activePageRef.current.height,
            rect.width,
            rect.height
          )
        );
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  // Drag & drop image or PDF directly onto the board
  const handleInsertImageFile = useCallback(
    async (file: File, worldCenter?: { x: number; y: number }) => {
      try {
        const { dataUrl, naturalWidth, naturalHeight } = await loadImageFile(file);
        const rect = containerRef.current?.getBoundingClientRect();
        const center =
          worldCenter ??
          (rect
            ? screenToWorld(rect.width * 0.5, rect.height * 0.5, viewRef.current)
            : { x: 400, y: 300 });
        const el = createImageElement(
          dataUrl,
          naturalWidth,
          naturalHeight,
          center.x,
          center.y,
          nextZIndex()
        );
        updateActivePageElements((els) => [...els, el], cloneElements(activePageRef.current.elements));
        setSelectedIds([el.id]);
        setTool('select');
        showToast('Đã chèn hình ảnh vào bảng.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể tải hình ảnh.', 'error');
      }
    },
    [nextZIndex, showToast, updateActivePageElements]
  );

  const handleImportPdfFile = useCallback(
    async (file: File) => {
      try {
        setBusyLabel('Đang nhập tài liệu PDF...');
        const newPages = await importPdfAsPages(file, ({ currentPage, totalPages }) => {
          setBusyLabel(`Đang xử lý trang PDF ${currentPage}/${totalPages}...`);
        });
        if (newPages.length === 0) {
          throw new Error('File PDF không có trang nào.');
        }
        setProject((prev) => ({
          ...prev,
          updatedAt: Date.now(),
          pages: [...prev.pages, ...newPages],
          activePageId: newPages[0].id,
        }));
        setSelectedIds([]);
        setSidebarOpen(true);
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setView(fitPageWidthView(newPages[0].width, newPages[0].height, rect.width, rect.height, 24));
        }
        showToast(`Đã nhập ${newPages.length} trang PDF để ghi chú.`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Lỗi khi nhập file PDF.', 'error');
      } finally {
        setBusyLabel(null);
      }
    },
    [showToast]
  );

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    const rect = containerRef.current?.getBoundingClientRect();
    const center = rect
      ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top, viewRef.current)
      : undefined;

    for (const file of files) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        await handleImportPdfFile(file);
      } else if (file.type.startsWith('image/')) {
        await handleInsertImageFile(file, center);
      }
    }
  };

  // Clipboard image paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleInsertImageFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleInsertImageFile]);

  // Selection operations
  const handleCopy = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    const items = activePageRef.current.elements.filter((e) => set.has(e.id));
    setClipboard(cloneElements(items));
    showToast(`Đã sao chép ${items.length} đối tượng.`, 'info');
  }, [selectedIds, showToast]);

  const handlePaste = useCallback(() => {
    if (clipboard.length === 0) return;
    let z = nextZIndex();
    const pasted = cloneElements(clipboard).map((el) => ({
      ...el,
      id: generateId(el.type === 'stroke' ? 'str' : el.type === 'shape' ? 'shp' : el.type === 'image' ? 'img' : 'txt'),
      x: el.x + 28,
      y: el.y + 28,
      groupId: undefined,
      zIndex: z++,
    }));
    updateActivePageElements((els) => [...els, ...pasted], cloneElements(activePageRef.current.elements));
    setSelectedIds(pasted.map((p) => p.id));
    setClipboard(cloneElements(pasted));
    setTool('select');
  }, [clipboard, nextZIndex, updateActivePageElements]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    const snapshot = cloneElements(activePageRef.current.elements);
    updateActivePageElements((els) => els.filter((e) => !set.has(e.id) || e.locked), snapshot);
    setSelectedIds([]);
    setVertexEditId(null);
    setCropImageId(null);
  }, [selectedIds, updateActivePageElements]);

  const handleToggleLock = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    const allLocked = activePageRef.current.elements
      .filter((e) => set.has(e.id))
      .every((e) => e.locked);
    updateActivePageElements(
      (els) => els.map((e) => (set.has(e.id) ? { ...e, locked: !allLocked } : e)),
      cloneElements(activePageRef.current.elements)
    );
  }, [selectedIds, updateActivePageElements]);

  const handleGroup = useCallback(() => {
    if (selectedIds.length < 2) return;
    const gid = generateId('grp');
    const set = new Set(selectedIds);
    updateActivePageElements(
      (els) => els.map((e) => (set.has(e.id) ? { ...e, groupId: gid } : e)),
      cloneElements(activePageRef.current.elements)
    );
    showToast('Đã nhóm các đối tượng.', 'success');
  }, [selectedIds, showToast, updateActivePageElements]);

  const handleUngroup = useCallback(() => {
    const set = new Set(selectedIds);
    updateActivePageElements(
      (els) => els.map((e) => (set.has(e.id) ? { ...e, groupId: undefined } : e)),
      cloneElements(activePageRef.current.elements)
    );
  }, [selectedIds, updateActivePageElements]);

  const handleBringForward = useCallback(() => {
    const set = new Set(selectedIds);
    const top = nextZIndex();
    updateActivePageElements(
      (els) => els.map((e, i) => (set.has(e.id) ? { ...e, zIndex: top + i } : e)),
      cloneElements(activePageRef.current.elements)
    );
  }, [nextZIndex, selectedIds, updateActivePageElements]);

  const handleSendBackward = useCallback(() => {
    const set = new Set(selectedIds);
    const minZ = Math.min(0, ...activePageRef.current.elements.map((e) => e.zIndex));
    updateActivePageElements(
      (els) => els.map((e, i) => (set.has(e.id) ? { ...e, zIndex: minZ - 10 + i } : e)),
      cloneElements(activePageRef.current.elements)
    );
  }, [selectedIds, updateActivePageElements]);

  const handleRotateStep = useCallback(() => {
    const set = new Set(selectedIds);
    updateActivePageElements(
      (els) => els.map((e) => (set.has(e.id) && !e.locked ? { ...e, rotation: (e.rotation || 0) + Math.PI / 12 } : e)),
      cloneElements(activePageRef.current.elements)
    );
  }, [selectedIds, updateActivePageElements]);

  // Draw precise circle from Compass tool
  const handleDrawCompassCircle = useCallback(
    (cx: number, cy: number, radius: number) => {
      const circle: ShapeElement = {
        id: generateId('shp'),
        type: 'shape',
        shapeKind: 'circle',
        x: cx - radius,
        y: cy - radius,
        width: radius * 2,
        height: radius * 2,
        rotation: 0,
        zIndex: nextZIndex(),
        strokeColor: penPreset.color,
        strokeWidth: shapeStrokeWidth,
        fillColor: 'transparent',
        opacity: 1,
      };
      updateActivePageElements((els) => [...els, circle], cloneElements(activePageRef.current.elements));
      showToast('Đã vẽ đường tròn chính xác từ compa.', 'success');
    },
    [nextZIndex, penPreset.color, shapeStrokeWidth, showToast, updateActivePageElements]
  );

  // Draw measured angle rays from Protractor tool
  const handleDrawProtractorAngle = useCallback(
    (cx: number, cy: number, baseAngle: number, measureDeg: number, radius: number) => {
      const snapshot = cloneElements(activePageRef.current.elements);
      const rLen = radius * 0.95;
      const line1: ShapeElement = {
        id: generateId('shp'),
        type: 'shape',
        shapeKind: 'line',
        x: cx,
        y: cy,
        width: Math.cos(baseAngle) * rLen,
        height: Math.sin(baseAngle) * rLen,
        rotation: 0,
        zIndex: nextZIndex(),
        strokeColor: penPreset.color,
        strokeWidth: shapeStrokeWidth,
        fillColor: 'transparent',
        opacity: 1,
      };
      const secondAngle = baseAngle - (measureDeg * Math.PI) / 180;
      const line2: ShapeElement = {
        id: generateId('shp'),
        type: 'shape',
        shapeKind: 'line',
        x: cx,
        y: cy,
        width: Math.cos(secondAngle) * rLen,
        height: Math.sin(secondAngle) * rLen,
        rotation: 0,
        zIndex: nextZIndex() + 1,
        strokeColor: '#dc2626',
        strokeWidth: shapeStrokeWidth,
        fillColor: 'transparent',
        opacity: 1,
      };
      const label: TextElement = {
        id: generateId('txt'),
        type: 'text',
        x: cx + Math.cos((baseAngle + secondAngle) * 0.5) * 44 - 22,
        y: cy + Math.sin((baseAngle + secondAngle) * 0.5) * 44 - 14,
        width: 68,
        height: 30,
        rotation: 0,
        zIndex: nextZIndex() + 2,
        text: `${measureDeg}°`,
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: 16,
        color: '#dc2626',
        align: 'center',
        bold: true,
      };
      updateActivePageElements((els) => [...els, line1, line2, label], snapshot);
      showToast(`Đã vẽ góc ${measureDeg}° lên bảng.`, 'success');
    },
    [nextZIndex, penPreset.color, shapeStrokeWidth, showToast, updateActivePageElements]
  );

  // Handwriting recognition via server-side Gemini API
  const handleRecognizeHandwriting = useCallback(async () => {
    const strokes = selectedElements.filter((e) => e.type === 'stroke') as StrokeElement[];
    if (strokes.length === 0) return;

    const bounds = getCombinedBounds(strokes);
    if (!bounds) return;

    setRecognizing(true);
    try {
      const pad = 24;
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(64, Math.min(2400, Math.round((bounds.width + pad * 2) * scale)));
      canvas.height = Math.max(64, Math.min(2400, Math.round((bounds.height + pad * 2) * scale)));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Không thể khởi tạo ảnh nét viết.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(scale, scale);
      ctx.translate(-bounds.x + pad, -bounds.y + pad);
      for (const s of strokes) {
        // Ensure white ink on chalkboard renders darkly for OCR contrast
        const isLightInk = s.color.toLowerCase() === '#ffffff' || s.color.toLowerCase() === '#fff';
        drawStroke(ctx, isLightInk ? { ...s, color: '#0f172a' } : s);
      }
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/png');
      const res = await fetch('/api/recognize-handwriting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/png',
          languageHint: 'Vietnamese, English, and math expressions',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Không thể nhận diện chữ viết tay.');
      }

      const textEl: TextElement = {
        id: generateId('txt'),
        type: 'text',
        x: bounds.x,
        y: bounds.y + bounds.height + 16,
        width: Math.max(200, Math.min(680, bounds.width + 40)),
        height: Math.max(44, Math.ceil((json.text.split('\n').length) * 32) + 12),
        rotation: 0,
        zIndex: nextZIndex(),
        text: json.text,
        fontFamily: '"Plus Jakarta Sans", sans-serif',
        fontSize: 22,
        color: activePageRef.current.background.pattern === 'chalkboard' ? '#ffffff' : '#0f172a',
        align: 'left',
      };
      updateActivePageElements((els) => [...els, textEl], cloneElements(activePageRef.current.elements));
      setSelectedIds([textEl.id]);
      showToast('Đã chuyển chữ viết tay thành văn bản.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi nhận diện chữ viết tay.', 'error');
    } finally {
      setRecognizing(false);
    }
  }, [nextZIndex, selectedElements, showToast, updateActivePageElements]);

  // Page management handlers
  const handleAddPage = useCallback(() => {
    const newPage = createBlankNotePage(
      projectRef.current.pages.length + 1,
      activePageRef.current.background.pattern
    );
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      pages: [...prev.pages, newPage],
      activePageId: newPage.id,
    }));
    setSelectedIds([]);
    setVertexEditId(null);
    setCropImageId(null);
    setEditingTextId(null);
    showToast(`Đã tạo ${newPage.name}.`, 'success');
  }, [showToast]);

  const handleInsertPageAfter = useCallback(
    (afterId: string) => {
      const newPage = createBlankNotePage(projectRef.current.pages.length + 1, 'grid');
      setProject((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        pages: insertPageAfter(prev.pages, afterId, [newPage]),
        activePageId: newPage.id,
      }));
      setSelectedIds([]);
      showToast('Đã chèn trang ghi chú mới.', 'success');
    },
    [showToast]
  );

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      const target = projectRef.current.pages.find((p) => p.id === pageId);
      if (!target) return;
      const copy = duplicatePage(target);
      setProject((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        pages: insertPageAfter(prev.pages, pageId, [copy]),
        activePageId: copy.id,
      }));
      showToast('Đã nhân bản trang.', 'success');
    },
    [showToast]
  );

  const handleDeletePage = useCallback(
    (pageId: string) => {
      if (projectRef.current.pages.length <= 1) return;
      setProject((prev) => {
        const remaining = prev.pages.filter((p) => p.id !== pageId);
        const nextActive = prev.activePageId === pageId ? remaining[0].id : prev.activePageId;
        return { ...prev, updatedAt: Date.now(), pages: remaining, activePageId: nextActive };
      });
      setSelectedIds([]);
      historyRef.current.delete(pageId);
    },
    []
  );

  const handleRenamePage = useCallback((pageId: string, name: string) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      pages: prev.pages.map((p) => (p.id === pageId ? { ...p, name, updatedAt: Date.now() } : p)),
    }));
  }, []);

  const handleMovePage = useCallback((fromIndex: number, toIndex: number) => {
    setProject((prev) => {
      const pages = [...prev.pages];
      const [moved] = pages.splice(fromIndex, 1);
      pages.splice(toIndex, 0, moved);
      return { ...prev, updatedAt: Date.now(), pages };
    });
  }, []);

  const handleSelectPage = useCallback((pageId: string) => {
    setProject((prev) => ({ ...prev, activePageId: pageId }));
    setSelectedIds([]);
    setVertexEditId(null);
    setCropImageId(null);
    setEditingTextId(null);
  }, []);

  // Project management handlers
  const handleNewProject = useCallback(async () => {
    const fresh = createDefaultProject(`Dự án ${projectsList.length + 1}`);
    setProject(fresh);
    setSelectedIds([]);
    historyRef.current.clear();
    setDrawerOpen(false);
    await saveProject(fresh).catch(() => {});
    refreshProjectsList();
    showToast('Đã tạo dự án mới.', 'success');
  }, [projectsList.length, refreshProjectsList, showToast]);

  const handleOpenProject = useCallback(
    async (id: string) => {
      try {
        const loaded = await loadProject(id);
        if (loaded) {
          setProject(loaded);
          setSelectedIds([]);
          setLastSavedAt(loaded.updatedAt);
          setDrawerOpen(false);
          showToast(`Đã mở "${loaded.name}".`, 'success');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể mở dự án.', 'error');
      }
    },
    [showToast]
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      try {
        await deleteProject(id);
        const list = await listProjects();
        setProjectsList(list);
        if (id === projectRef.current.id && list.length > 0) {
          const loaded = await loadProject(list[0].id);
          if (loaded) setProject(loaded);
        }
        showToast('Đã xóa dự án.', 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể xóa dự án.', 'error');
      }
    },
    [showToast]
  );

  const handleImportJSON = useCallback(
    async (file: File) => {
      try {
        const imported = await importProjectFromFile(file);
        setProject(imported);
        await saveProject(imported);
        await refreshProjectsList();
        setDrawerOpen(false);
        showToast(`Đã nhập dự án "${imported.name}".`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể nhập file dự án.', 'error');
      }
    },
    [refreshProjectsList, showToast]
  );

  // Fullscreen
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Export handlers
  const handleExportPNG = useCallback(
    async (res: ExportResolution = exportResolution) => {
      try {
        setBusyLabel('Đang xuất ảnh PNG chất lượng cao...');
        await exportPageToPNG(activePageRef.current, res);
        showToast('Đã xuất trang hiện tại ra PNG.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Lỗi xuất PNG.', 'error');
      } finally {
        setBusyLabel(null);
      }
    },
    [exportResolution, showToast]
  );

  const handleExportPagePDF = useCallback(
    async (res: ExportResolution = exportResolution) => {
      try {
        setBusyLabel('Đang xuất trang PDF...');
        await exportSinglePageToPDF(activePageRef.current, res);
        showToast('Đã xuất trang ra PDF.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Lỗi xuất PDF.', 'error');
      } finally {
        setBusyLabel(null);
      }
    },
    [exportResolution, showToast]
  );

  const handleExportAllPDF = useCallback(
    async (res: ExportResolution = exportResolution) => {
      try {
        setBusyLabel('Đang xuất toàn bộ tài liệu PDF...');
        await exportProjectToPDF(projectRef.current, res, (cur, total) => {
          setBusyLabel(`Đang xuất trang PDF ${cur}/${total}...`);
        });
        showToast('Đã xuất toàn bộ tài liệu PDF.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Lỗi xuất PDF nhiều trang.', 'error');
      } finally {
        setBusyLabel(null);
      }
    },
    [exportResolution, showToast]
  );

  // Zoom controls
  const zoomCenter = useCallback((nextZoom: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setView((prev) => zoomAtPoint(prev, nextZoom, rect.width * 0.5, rect.height * 0.5));
  }, []);

  const handleResetView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setView(fitPageWidthView(activePageRef.current.width, activePageRef.current.height, rect.width, rect.height, 20));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.code === 'Space' && !isEditingInput && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (isEditingInput) {
        if (e.key === 'Escape' && editingTextId) {
          setEditingTextId(null);
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
      } else if (mod && e.key.toLowerCase() === 'v') {
        // Only intercept element paste when clipboard has internal elements; otherwise let native paste fire for images
        if (clipboard.length > 0) {
          e.preventDefault();
          handlePaste();
        }
      } else if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(activePageRef.current.elements.map((el) => el.id));
        setTool('select');
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveNow();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleAddPage();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomCenter(viewRef.current.zoom * 1.15);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomCenter(viewRef.current.zoom / 1.15);
      } else if (e.key === 'Escape') {
        setSelectedIds([]);
        setVertexEditId(null);
        setCropImageId(null);
        setEditingTextId(null);
        setDrawerOpen(false);
        setTool('pen');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    clipboard.length,
    editingTextId,
    handleAddPage,
    handleCopy,
    handleDeleteSelected,
    handlePaste,
    handleRedo,
    handleSaveNow,
    handleUndo,
    selectedIds.length,
    zoomCenter,
  ]);

  // Active inline editing text element
  const editingTextEl = useMemo(() => {
    if (!editingTextId) return null;
    const found = activePage.elements.find((e) => e.id === editingTextId && e.type === 'text');
    return found && found.type === 'text' ? found : null;
  }, [activePage.elements, editingTextId]);

  // Active crop image element
  const cropImageEl = useMemo(() => {
    if (!cropImageId) return null;
    const found = activePage.elements.find((e) => e.id === cropImageId && e.type === 'image');
    return found && found.type === 'image' ? found : null;
  }, [activePage.elements, cropImageId]);

  useEffect(() => {
    if (cropImageEl) {
      setCropDraft(cropImageEl.crop ? { ...cropImageEl.crop } : { sx: 0, sy: 0, sw: 1, sh: 1 });
    } else {
      setCropDraft(null);
    }
  }, [cropImageEl]);

  const applyCrop = () => {
    if (!cropImageEl || !cropDraft) return;
    const prevCrop = cropImageEl.crop ?? { sx: 0, sy: 0, sw: 1, sh: 1 };
    const wRatio = cropDraft.sw / Math.max(0.05, prevCrop.sw);
    const hRatio = cropDraft.sh / Math.max(0.05, prevCrop.sh);
    updateActivePageElements(
      (els) =>
        els.map((e) =>
          e.id === cropImageEl.id && e.type === 'image'
            ? {
                ...e,
                crop: { ...cropDraft },
                width: Math.max(40, Math.round(e.width * wRatio)),
                height: Math.max(40, Math.round(e.height * hRatio)),
              }
            : e
        ),
      cloneElements(activePageRef.current.elements)
    );
    setCropImageId(null);
    showToast('Đã cắt hình ảnh.', 'success');
  };

  // Cursor style based on active tool
  const canvasCursor = spacePressed || tool === 'pan'
    ? 'grab'
    : tool === 'eraser'
      ? 'none'
      : tool === 'space'
        ? 'ns-resize'
        : tool === 'text'
          ? 'text'
          : tool === 'select'
            ? 'default'
            : 'crosshair';

  const activePageIndex = project.pages.findIndex((p) => p.id === activePage.id);

  // Sync ink color when switching to/from chalkboard for effortless legibility
  const handleChangeBackground = (bg: BackgroundConfig) => {
    const wasDark = activePage.background.pattern === 'chalkboard';
    const isDark = bg.pattern === 'chalkboard';
    updateActivePage((p) => ({ ...p, background: bg, updatedAt: Date.now() }));
    if (!wasDark && isDark && penPreset.color === '#0f172a') {
      setPenPreset((p) => ({ ...p, color: '#ffffff' }));
    } else if (wasDark && !isDark && penPreset.color === '#ffffff') {
      setPenPreset((p) => ({ ...p, color: '#0f172a' }));
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-slate-100 overflow-hidden">
      {/* Hidden quick inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleInsertImageFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportPdfFile(f);
          e.target.value = '';
        }}
      />

      {/* Horizontal Top Toolbar */}
      <TopToolbar
        collapsed={toolbarCollapsed}
        onToggleCollapse={() => setToolbarCollapsed((c) => !c)}
        tool={tool}
        onSelectTool={(t) => {
          setTool(t);
          if (t !== 'select') {
            setVertexEditId(null);
            setCropImageId(null);
          }
        }}
        activeShapeKind={activeShapeKind}
        onSelectShapeKind={setActiveShapeKind}
        penPreset={penPreset}
        onChangePenPreset={setPenPreset}
        highlighterPreset={highlighterPreset}
        onChangeHighlighterPreset={setHighlighterPreset}
        eraserMode={eraserMode}
        onChangeEraserMode={setEraserMode}
        eraserSize={eraserSize}
        onChangeEraserSize={setEraserSize}
        shapeFillColor={shapeFillColor}
        onChangeShapeFillColor={setShapeFillColor}
        shapeStrokeWidth={shapeStrokeWidth}
        onChangeShapeStrokeWidth={setShapeStrokeWidth}
        background={activePage.background}
        onChangeBackground={handleChangeBackground}
        geometryTools={geometryTools}
        onChangeGeometryTools={setGeometryTools}
        autoScrollEnabled={autoScrollEnabled}
        onToggleAutoScroll={() => setAutoScrollEnabled((v) => !v)}
        infiniteExpandEnabled={infiniteExpandEnabled}
        onToggleInfiniteExpand={() => setInfiniteExpandEnabled((v) => !v)}
        canUndo={canUndo}
        canRedo={canRedo}
        hasSelection={selectedIds.length > 0}
        hasClipboard={clipboard.length > 0}
        savingState={savingState}
        pageCount={project.pages.length}
        sidebarOpen={sidebarOpen}
        isFullscreen={isFullscreen}
        onOpenMenu={() => setDrawerOpen(true)}
        onSaveNow={handleSaveNow}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onAddPage={handleAddPage}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onInsertImageClick={() => imageInputRef.current?.click()}
        onImportPdfClick={() => pdfInputRef.current?.click()}
        onQuickExportPng={() => handleExportPNG(exportResolution)}
        onToggleFullscreen={toggleFullscreen}
      />

      {/* Main workspace: Optional Page Sidebar + Full-bleed Interactive Canvas */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <PageSidebar
          open={sidebarOpen}
          pages={project.pages}
          activePageId={activePage.id}
          onClose={() => setSidebarOpen(false)}
          onSelectPage={handleSelectPage}
          onAddPage={handleAddPage}
          onInsertPageAfter={handleInsertPageAfter}
          onDuplicatePage={handleDuplicatePage}
          onDeletePage={handleDeletePage}
          onRenamePage={handleRenamePage}
          onMovePage={handleMovePage}
        />

        {/* Canvas viewport */}
        <div
          ref={containerRef}
          className="flex-1 relative overflow-hidden bg-slate-200"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          <canvas
            ref={canvasRef}
            className="block w-full h-full wb-canvas-surface"
            style={{ cursor: canvasCursor }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              cursorScreenRef.current = null;
              if (tool === 'eraser' || tool === 'space') scheduleRender();
            }}
            onDoubleClick={handleDoubleClick}
          />

          {/* Interactive Geometry Instruments (Ruler, Compass, Protractor) */}
          <GeometryOverlay
            geometryTools={geometryTools}
            view={view}
            containerRef={containerRef}
            onChange={setGeometryTools}
            onDrawCompassCircle={handleDrawCompassCircle}
            onDrawProtractorAngle={handleDrawProtractorAngle}
          />

          {/* Inline Text Box Editor */}
          {editingTextEl && (
            <textarea
              autoFocus
              value={editingTextEl.text}
              onChange={(e) => {
                const val = e.target.value;
                const lines = val.split('\n').length;
                updateActivePageElements((els) =>
                  els.map((el) =>
                    el.id === editingTextEl.id && el.type === 'text'
                      ? {
                          ...el,
                          text: val,
                          height: Math.max(44, lines * el.fontSize * 1.42 + 16),
                        }
                      : el
                  )
                );
              }}
              onBlur={() => {
                if (!editingTextEl.text.trim()) {
                  updateActivePageElements((els) => els.filter((el) => el.id !== editingTextEl.id));
                  setSelectedIds([]);
                }
                setEditingTextId(null);
              }}
              placeholder="Nhập văn bản..."
              style={{
                position: 'absolute',
                left: editingTextEl.x * view.zoom + view.offsetX,
                top: editingTextEl.y * view.zoom + view.offsetY,
                width: Math.max(120, editingTextEl.width * view.zoom),
                minHeight: Math.max(40, editingTextEl.height * view.zoom),
                fontSize: editingTextEl.fontSize * view.zoom,
                fontFamily: editingTextEl.fontFamily,
                fontWeight: editingTextEl.bold ? 600 : 400,
                fontStyle: editingTextEl.italic ? 'italic' : 'normal',
                color: editingTextEl.color,
                textAlign: editingTextEl.align,
                transform: editingTextEl.rotation ? `rotate(${editingTextEl.rotation}rad)` : undefined,
                transformOrigin: 'center center',
              }}
              className="z-30 px-2 py-1 rounded border-2 border-sky-500 bg-white/90 outline-none resize shadow-md leading-[1.42]"
            />
          )}

          {/* Compact Image Crop Bar when cropping */}
          {cropImageEl && cropDraft && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2 flex items-center gap-3 text-xs">
              <span className="font-semibold text-slate-800 whitespace-nowrap">Cắt ảnh:</span>
              <label className="flex items-center gap-1 text-slate-600">
                Trái
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.02}
                  value={cropDraft.sx}
                  onChange={(e) => {
                    const sx = Number(e.target.value);
                    setCropDraft((d) => d && { ...d, sx, sw: Math.min(1 - sx, d.sw) });
                  }}
                  className="w-16 wb-slider"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-600">
                Trên
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.02}
                  value={cropDraft.sy}
                  onChange={(e) => {
                    const sy = Number(e.target.value);
                    setCropDraft((d) => d && { ...d, sy, sh: Math.min(1 - sy, d.sh) });
                  }}
                  className="w-16 wb-slider"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-600">
                Rộng
                <input
                  type="range"
                  min={0.2}
                  max={1 - cropDraft.sx}
                  step={0.02}
                  value={cropDraft.sw}
                  onChange={(e) => setCropDraft((d) => d && { ...d, sw: Number(e.target.value) })}
                  className="w-16 wb-slider"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-600">
                Cao
                <input
                  type="range"
                  min={0.2}
                  max={1 - cropDraft.sy}
                  step={0.02}
                  value={cropDraft.sh}
                  onChange={(e) => setCropDraft((d) => d && { ...d, sh: Number(e.target.value) })}
                  className="w-16 wb-slider"
                />
              </label>
              <button
                type="button"
                onClick={applyCrop}
                className="px-2 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Áp dụng
              </button>
              <button
                type="button"
                onClick={() => setCropImageId(null)}
                className="p-1 rounded text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Bottom-left Quick Page Switcher */}
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 bg-white/92 backdrop-blur-sm border border-slate-200 rounded-lg shadow-sm px-1.5 py-1 text-xs">
            <button
              type="button"
              disabled={activePageIndex <= 0}
              onClick={() => handleSelectPage(project.pages[activePageIndex - 1].id)}
              title="Trang trước"
              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              className="px-1.5 font-mono tabular-nums text-slate-700 hover:text-sky-700 whitespace-nowrap"
              title="Mở danh sách trang"
            >
              {activePageIndex + 1} / {project.pages.length}
            </button>
            <button
              type="button"
              disabled={activePageIndex >= project.pages.length - 1}
              onClick={() => handleSelectPage(project.pages[activePageIndex + 1].id)}
              title="Trang sau"
              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bottom-right Zoom & View Controls */}
          <div className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5 bg-white/92 backdrop-blur-sm border border-slate-200 rounded-lg shadow-sm px-1.5 py-1 text-xs">
            <button
              type="button"
              disabled={view.zoom <= MIN_ZOOM + 0.01}
              onClick={() => zoomCenter(view.zoom / 1.15)}
              title="Thu nhỏ (-)"
              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoomCenter(1)}
              title="Về tỷ lệ 100%"
              className="px-1.5 min-w-[46px] text-center font-mono tabular-nums text-slate-800 hover:text-sky-700"
            >
              {Math.round(view.zoom * 100)}%
            </button>
            <button
              type="button"
              disabled={view.zoom >= MAX_ZOOM - 0.01}
              onClick={() => zoomCenter(view.zoom * 1.15)}
              title="Phóng to (+)"
              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-1" />
            <button
              type="button"
              onClick={handleResetView}
              title="Căn vừa khung nhìn"
              className="p-1 rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setView({ offsetX: 0, offsetY: 0, zoom: 1 })}
              title="Đưa về góc gốc"
              className="p-1 rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Contextual floating toolbar for selected objects */}
      <SelectionToolbar
        selectedElements={selectedElements}
        vertexEditId={vertexEditId}
        cropImageId={cropImageId}
        recognizing={recognizing}
        onCopy={handleCopy}
        onDelete={handleDeleteSelected}
        onToggleLock={handleToggleLock}
        onGroup={handleGroup}
        onUngroup={handleUngroup}
        onBringForward={handleBringForward}
        onSendBackward={handleSendBackward}
        onRotate90={handleRotateStep}
        onToggleVertexEdit={(id) => setVertexEditId((prev) => (prev === id ? null : id))}
        onToggleCropImage={(id) => setCropImageId((prev) => (prev === id ? null : id))}
        onUpdateShape={(patch) => {
          const set = new Set(selectedIds);
          updateActivePageElements(
            (els) => els.map((e) => (set.has(e.id) && e.type === 'shape' ? { ...e, ...patch } : e)),
            cloneElements(activePageRef.current.elements)
          );
        }}
        onUpdateText={(patch) => {
          const set = new Set(selectedIds);
          updateActivePageElements(
            (els) => els.map((e) => (set.has(e.id) && e.type === 'text' ? { ...e, ...patch } : e)),
            cloneElements(activePageRef.current.elements)
          );
        }}
        onRecognizeHandwriting={handleRecognizeHandwriting}
      />

      {/* Main menu & Projects drawer */}
      <ProjectsDrawer
        open={drawerOpen}
        projectName={project.name}
        activeProjectId={project.id}
        projects={projectsList}
        exportResolution={exportResolution}
        lastSavedAt={lastSavedAt}
        onClose={() => setDrawerOpen(false)}
        onRenameProject={(name) => setProject((prev) => ({ ...prev, name, updatedAt: Date.now() }))}
        onNewProject={handleNewProject}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
        onSaveNow={handleSaveNow}
        onExportJSON={() => {
          exportProjectToFile(projectRef.current);
          showToast('Đã xuất file sao lưu JSON.', 'success');
        }}
        onImportJSON={handleImportJSON}
        onImportImage={(file) => {
          setDrawerOpen(false);
          handleInsertImageFile(file);
        }}
        onImportPDF={(file) => {
          setDrawerOpen(false);
          handleImportPdfFile(file);
        }}
        onExportPagePNG={handleExportPNG}
        onExportPagePDF={handleExportPagePDF}
        onExportAllPDF={handleExportAllPDF}
        onChangeExportResolution={setExportResolution}
      />

      {/* Progress overlay during PDF import/export */}
      {busyLabel && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[1px] flex items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl px-5 py-3.5 text-sm font-medium text-slate-800 flex items-center gap-3">
            <span className="w-4 h-4 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
            <span>{busyLabel}</span>
          </div>
        </div>
      )}

      {/* Non-blocking Toast notifications */}
      {toast && (
        <div
          className={`fixed top-14 right-4 z-50 px-3.5 py-2 rounded-lg shadow-lg border text-xs font-medium transition-opacity ${
            toast.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : toast.kind === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
