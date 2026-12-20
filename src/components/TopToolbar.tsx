import React, { useEffect, useRef, useState } from 'react';
import {
  Menu,
  Save,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  FilePlus2,
  Settings2,
  PenTool,
  Highlighter,
  Eraser,
  MousePointer2,
  Lasso,
  Hand,
  Shapes,
  Type,
  ImagePlus,
  Ruler,
  Compass,
  MoveVertical,
  ArrowRightToLine,
  ChevronUp,
  ChevronDown,
  Maximize,
  Minimize,
  Layers,
  Grid3x3,
  FileText,
  Download,
} from 'lucide-react';
import {
  BACKGROUND_PRESETS,
  BackgroundConfig,
  BackgroundPattern,
  BrushPreset,
  DEFAULT_COLORS,
  EraserMode,
  GeometryToolsState,
  HIGHLIGHTER_COLORS,
  ShapeKind,
  ToolType,
} from '../types/whiteboard';
import { SHAPE_CATALOG } from '../engine/shapeEngine';
import { ShapeIcon } from './ShapeIcons';

interface TopToolbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  tool: ToolType;
  onSelectTool: (t: ToolType) => void;
  activeShapeKind: ShapeKind;
  onSelectShapeKind: (k: ShapeKind) => void;
  penPreset: BrushPreset;
  onChangePenPreset: (p: BrushPreset) => void;
  highlighterPreset: BrushPreset;
  onChangeHighlighterPreset: (p: BrushPreset) => void;
  eraserMode: EraserMode;
  onChangeEraserMode: (m: EraserMode) => void;
  eraserSize: number;
  onChangeEraserSize: (s: number) => void;
  shapeFillColor: string;
  onChangeShapeFillColor: (c: string) => void;
  shapeStrokeWidth: number;
  onChangeShapeStrokeWidth: (w: number) => void;
  background: BackgroundConfig;
  onChangeBackground: (bg: BackgroundConfig) => void;
  geometryTools: GeometryToolsState;
  onChangeGeometryTools: (g: GeometryToolsState) => void;
  autoScrollEnabled: boolean;
  onToggleAutoScroll: () => void;
  infiniteExpandEnabled: boolean;
  onToggleInfiniteExpand: () => void;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  hasClipboard: boolean;
  savingState: 'idle' | 'saving' | 'saved' | 'error';
  pageCount: number;
  sidebarOpen: boolean;
  isFullscreen: boolean;
  onOpenMenu: () => void;
  onSaveNow: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onAddPage: () => void;
  onToggleSidebar: () => void;
  onInsertImageClick: () => void;
  onImportPdfClick: () => void;
  onQuickExportPng: () => void;
  onToggleFullscreen: () => void;
}

type PopoverId = 'pen' | 'highlighter' | 'eraser' | 'color' | 'shape' | 'board' | 'math' | null;

export const TopToolbar: React.FC<TopToolbarProps> = ({
  collapsed,
  onToggleCollapse,
  tool,
  onSelectTool,
  activeShapeKind,
  onSelectShapeKind,
  penPreset,
  onChangePenPreset,
  highlighterPreset,
  onChangeHighlighterPreset,
  eraserMode,
  onChangeEraserMode,
  eraserSize,
  onChangeEraserSize,
  shapeFillColor,
  onChangeShapeFillColor,
  shapeStrokeWidth,
  onChangeShapeStrokeWidth,
  background,
  onChangeBackground,
  geometryTools,
  onChangeGeometryTools,
  autoScrollEnabled,
  onToggleAutoScroll,
  infiniteExpandEnabled,
  onToggleInfiniteExpand,
  canUndo,
  canRedo,
  hasSelection,
  hasClipboard,
  savingState,
  pageCount,
  sidebarOpen,
  isFullscreen,
  onOpenMenu,
  onSaveNow,
  onUndo,
  onRedo,
  onCopy,
  onPaste,
  onAddPage,
  onToggleSidebar,
  onInsertImageClick,
  onImportPdfClick,
  onQuickExportPng,
  onToggleFullscreen,
}) => {
  const [popover, setPopover] = useState<PopoverId>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    window.addEventListener('mousedown', onDocDown);
    return () => window.removeEventListener('mousedown', onDocDown);
  }, []);

  const togglePopover = (id: PopoverId) => {
    setPopover((prev) => (prev === id ? null : id));
  };

  const activeColor = tool === 'highlighter' ? highlighterPreset.color : penPreset.color;
  const setActiveColor = (color: string) => {
    if (tool === 'highlighter') {
      onChangeHighlighterPreset({ ...highlighterPreset, color });
    } else {
      onChangePenPreset({ ...penPreset, color });
    }
  };

  if (collapsed) {
    return (
      <div className="fixed top-2.5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-md px-2 py-1">
        <button
          type="button"
          onClick={() => onSelectTool('pen')}
          title="Bút viết"
          className={`p-1.5 rounded ${tool === 'pen' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
        >
          <PenTool className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('highlighter')}
          title="Bút đánh dấu"
          className={`p-1.5 rounded ${tool === 'highlighter' ? 'bg-amber-400 text-slate-900' : 'text-slate-700 hover:bg-slate-100'}`}
        >
          <Highlighter className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('eraser')}
          title="Tẩy"
          className={`p-1.5 rounded ${tool === 'eraser' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
        >
          <Eraser className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('select')}
          title="Chọn đối tượng"
          className={`p-1.5 rounded ${tool === 'select' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
        >
          <MousePointer2 className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-slate-200 mx-0.5" />
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          title="Hoàn tác"
          className="p-1.5 rounded text-slate-700 hover:bg-slate-100 disabled:opacity-30"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Mở rộng thanh công cụ"
          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 flex items-center gap-1 whitespace-nowrap"
        >
          <ChevronDown className="w-3.5 h-3.5" />
          Công cụ
        </button>
      </div>
    );
  }

  const btnBase =
    'p-1.5 rounded-md transition-colors flex items-center justify-center shrink-0 cursor-pointer';
  const btnIdle = 'text-slate-700 hover:bg-slate-100 hover:text-slate-950';
  const btnActive = 'bg-sky-600 text-white hover:bg-sky-700';

  return (
    <div ref={toolbarRef} className="relative z-40 shrink-0 bg-white border-b border-slate-200">
      <div className="flex items-center justify-between gap-2 px-2.5 h-12 overflow-x-auto wb-scroll">
        {/* Left group: Menu, Save, Undo/Redo, Copy/Paste, Pages, Settings */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenMenu}
            title="Menu chính & Quản lý dự án"
            className={`${btnBase} ${btnIdle}`}
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onSaveNow}
            title={
              savingState === 'saving'
                ? 'Đang lưu...'
                : savingState === 'error'
                  ? 'Lỗi lưu trữ'
                  : 'Lưu dự án (Ctrl+S)'
            }
            className={`${btnBase} ${
              savingState === 'error' ? 'text-red-600 hover:bg-red-50' : btnIdle
            }`}
          >
            <Save className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 mx-0.5" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Hoàn tác (Ctrl+Z)"
            className={`${btnBase} ${btnIdle} disabled:opacity-30 disabled:pointer-events-none`}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Làm lại (Ctrl+Y)"
            className={`${btnBase} ${btnIdle} disabled:opacity-30 disabled:pointer-events-none`}
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 mx-0.5" />

          <button
            type="button"
            disabled={!hasSelection}
            onClick={onCopy}
            title="Sao chép (Ctrl+C)"
            className={`${btnBase} ${btnIdle} disabled:opacity-30 disabled:pointer-events-none`}
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!hasClipboard}
            onClick={onPaste}
            title="Dán (Ctrl+V)"
            className={`${btnBase} ${btnIdle} disabled:opacity-30 disabled:pointer-events-none`}
          >
            <ClipboardPaste className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 mx-0.5" />

          <button
            type="button"
            onClick={onToggleSidebar}
            title="Quản lý danh sách trang"
            className={`${btnBase} ${sidebarOpen ? 'bg-slate-900 text-white' : btnIdle} px-2 gap-1 text-xs font-mono tabular-nums`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{pageCount}</span>
          </button>
          <button
            type="button"
            onClick={onAddPage}
            title="Thêm trang mới (Ctrl+Shift+N)"
            className={`${btnBase} ${btnIdle}`}
          >
            <FilePlus2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => togglePopover('board')}
            title="Cài đặt nền bảng & lưới"
            className={`${btnBase} ${popover === 'board' ? 'bg-slate-200 text-slate-900' : btnIdle}`}
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>

        {/* Center group: Writing, Colors, Eraser, Select, Shapes, Math, Media */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Pen */}
          <button
            type="button"
            onClick={() => {
              if (tool === 'pen') togglePopover('pen');
              else {
                onSelectTool('pen');
                setPopover(null);
              }
            }}
            title="Bút viết (nhấn lại để chỉnh độ dày / độ mờ / lực nhấn)"
            className={`${btnBase} ${tool === 'pen' ? btnActive : btnIdle}`}
          >
            <PenTool className="w-4 h-4" />
          </button>

          {/* Highlighter */}
          <button
            type="button"
            onClick={() => {
              if (tool === 'highlighter') togglePopover('highlighter');
              else {
                onSelectTool('highlighter');
                setPopover(null);
              }
            }}
            title="Bút đánh dấu (Highlighter)"
            className={`${btnBase} ${
              tool === 'highlighter' ? 'bg-amber-400 text-slate-900 hover:bg-amber-500' : btnIdle
            }`}
          >
            <Highlighter className="w-4 h-4" />
          </button>

          {/* Active Color Swatch + Picker */}
          <button
            type="button"
            onClick={() => togglePopover('color')}
            title="Chọn màu mực"
            className={`${btnBase} ${popover === 'color' ? 'bg-slate-100' : 'hover:bg-slate-100'} px-1.5 gap-1`}
          >
            <span
              className="w-4 h-4 rounded-full border border-slate-300 shadow-inner block"
              style={{ backgroundColor: activeColor }}
            />
          </button>

          {/* Eraser */}
          <button
            type="button"
            onClick={() => {
              if (tool === 'eraser') togglePopover('eraser');
              else {
                onSelectTool('eraser');
                setPopover(null);
              }
            }}
            title="Tẩy (nhấn lại để đổi chế độ xóa nét / xóa vùng)"
            className={`${btnBase} ${tool === 'eraser' ? btnActive : btnIdle}`}
          >
            <Eraser className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 mx-0.5" />

          {/* Selection & Lasso & Space Insert & Pan */}
          <button
            type="button"
            onClick={() => {
              onSelectTool('select');
              setPopover(null);
            }}
            title="Chọn & di chuyển đối tượng"
            className={`${btnBase} ${tool === 'select' ? btnActive : btnIdle}`}
          >
            <MousePointer2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTool('lasso');
              setPopover(null);
            }}
            title="Khoanh chọn nhiều nét (Lasso)"
            className={`${btnBase} ${tool === 'lasso' ? btnActive : btnIdle}`}
          >
            <Lasso className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTool('space');
              setPopover(null);
            }}
            title="Chèn khoảng trống / giãn dòng"
            className={`${btnBase} ${tool === 'space' ? btnActive : btnIdle}`}
          >
            <MoveVertical className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTool('pan');
              setPopover(null);
            }}
            title="Kéo di chuyển bảng (hoặc giữ phím Space)"
            className={`${btnBase} ${tool === 'pan' ? btnActive : btnIdle}`}
          >
            <Hand className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 mx-0.5" />

          {/* Shapes */}
          <button
            type="button"
            onClick={() => togglePopover('shape')}
            title="Hình học 2D & 3D"
            className={`${btnBase} ${tool === 'shape' || popover === 'shape' ? btnActive : btnIdle}`}
          >
            <Shapes className="w-4 h-4" />
          </button>

          {/* Math instruments */}
          <button
            type="button"
            onClick={() => togglePopover('math')}
            title="Dụng cụ học tập (Thước thẳng, Compa, Thước đo góc)"
            className={`${btnBase} ${
              geometryTools.ruler.visible ||
              geometryTools.compass.visible ||
              geometryTools.protractor.visible ||
              popover === 'math'
                ? 'bg-slate-900 text-white'
                : btnIdle
            }`}
          >
            <Ruler className="w-4 h-4" />
          </button>

          {/* Text */}
          <button
            type="button"
            onClick={() => {
              onSelectTool('text');
              setPopover(null);
            }}
            title="Thêm hộp văn bản"
            className={`${btnBase} ${tool === 'text' ? btnActive : btnIdle}`}
          >
            <Type className="w-4 h-4" />
          </button>

          {/* Insert Image & PDF */}
          <button
            type="button"
            onClick={onInsertImageClick}
            title="Chèn hình ảnh (PNG, JPG, WEBP)"
            className={`${btnBase} ${btnIdle}`}
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onImportPdfClick}
            title="Nhập file PDF để viết chú thích"
            className={`${btnBase} ${btnIdle}`}
          >
            <FileText className="w-4 h-4" />
          </button>
        </div>

        {/* Right group: Auto-scroll / Infinite, Export PNG, Fullscreen, Collapse */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoScroll}
            title={
              autoScrollEnabled
                ? 'Tự động cuộn khi chạm mép phải/dưới: BẬT'
                : 'Tự động cuộn khi chạm mép phải/dưới: TẮT'
            }
            className={`${btnBase} px-2 gap-1 text-xs font-medium whitespace-nowrap ${
              autoScrollEnabled
                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                : 'text-slate-500 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <ArrowRightToLine className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Tự cuộn</span>
          </button>

          <button
            type="button"
            onClick={onQuickExportPng}
            title="Xuất nhanh trang hiện tại ra PNG"
            className={`${btnBase} ${btnIdle}`}
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            className={`${btnBase} ${btnIdle}`}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title="Thu gọn thanh công cụ"
            className={`${btnBase} ${btnIdle}`}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Popovers */}
      {popover === 'pen' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3.5 z-50 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>Cài đặt bút viết</span>
            <span className="font-mono tabular-nums text-sky-700">{penPreset.size}px</span>
          </div>
          <input
            type="range"
            min={1}
            max={24}
            step={1}
            value={penPreset.size}
            onChange={(e) => onChangePenPreset({ ...penPreset, size: Number(e.target.value) })}
            className="w-full wb-slider"
          />
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Độ đậm / trong suốt</span>
            <span className="font-mono tabular-nums">{Math.round(penPreset.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={penPreset.opacity}
            onChange={(e) => onChangePenPreset({ ...penPreset, opacity: Number(e.target.value) })}
            className="w-full wb-slider"
          />
          <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-1">
            <span>Nhận diện lực nhấn</span>
            <input
              type="checkbox"
              checked={penPreset.pressureSensitive}
              onChange={(e) =>
                onChangePenPreset({ ...penPreset, pressureSensitive: e.target.checked })
              }
              className="accent-sky-600 w-4 h-4"
            />
          </label>
          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
            {[2, 3.5, 6, 10, 14].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onChangePenPreset({ ...penPreset, size: sz })}
                className={`flex-1 h-8 rounded border flex items-center justify-center ${
                  penPreset.size === sz
                    ? 'border-sky-500 bg-sky-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span
                  className="rounded-full block"
                  style={{
                    width: Math.min(18, sz + 2),
                    height: Math.min(18, sz + 2),
                    backgroundColor: penPreset.color,
                  }}
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {popover === 'highlighter' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3.5 z-50 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>Bút đánh dấu</span>
            <span className="font-mono tabular-nums text-amber-700">{highlighterPreset.size}px</span>
          </div>
          <input
            type="range"
            min={8}
            max={48}
            step={2}
            value={highlighterPreset.size}
            onChange={(e) =>
              onChangeHighlighterPreset({ ...highlighterPreset, size: Number(e.target.value) })
            }
            className="w-full wb-slider"
          />
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Độ trong suốt</span>
            <span className="font-mono tabular-nums">
              {Math.round(highlighterPreset.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.15}
            max={0.65}
            step={0.05}
            value={highlighterPreset.opacity}
            onChange={(e) =>
              onChangeHighlighterPreset({ ...highlighterPreset, opacity: Number(e.target.value) })
            }
            className="w-full wb-slider"
          />
          <div className="grid grid-cols-6 gap-1.5 pt-1 border-t border-slate-100">
            {HIGHLIGHTER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChangeHighlighterPreset({ ...highlighterPreset, color: c })}
                className={`w-7 h-7 rounded-md border ${
                  highlighterPreset.color === c ? 'ring-2 ring-sky-500 border-white' : 'border-slate-200'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}

      {popover === 'color' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-60 bg-white border border-slate-200 rounded-lg shadow-xl p-3.5 z-50 space-y-3">
          <p className="text-xs font-semibold text-slate-900">
            {tool === 'highlighter' ? 'Màu đánh dấu' : 'Màu mực bút'}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {(tool === 'highlighter' ? HIGHLIGHTER_COLORS : DEFAULT_COLORS).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setActiveColor(c);
                  setPopover(null);
                }}
                className={`w-8 h-8 rounded-full border transition-transform hover:scale-105 ${
                  activeColor.toLowerCase() === c.toLowerCase()
                    ? 'ring-2 ring-offset-1 ring-sky-500 border-slate-300'
                    : 'border-slate-300'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <label className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-700 cursor-pointer">
            <span>Màu tùy chỉnh</span>
            <input
              type="color"
              value={activeColor}
              onChange={(e) => setActiveColor(e.target.value)}
              className="w-8 h-6 rounded border border-slate-200 cursor-pointer"
            />
          </label>
        </div>
      )}

      {popover === 'eraser' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-60 bg-white border border-slate-200 rounded-lg shadow-xl p-3.5 z-50 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>Cài đặt tẩy</span>
            <span className="font-mono tabular-nums text-sky-700">{eraserSize}px</span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-md text-xs font-medium">
            <button
              type="button"
              onClick={() => onChangeEraserMode('stroke')}
              className={`py-1.5 rounded transition-colors ${
                eraserMode === 'stroke' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Xóa nét
            </button>
            <button
              type="button"
              onClick={() => onChangeEraserMode('area')}
              className={`py-1.5 rounded transition-colors ${
                eraserMode === 'area' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Xóa vùng
            </button>
          </div>
          <input
            type="range"
            min={8}
            max={64}
            step={2}
            value={eraserSize}
            onChange={(e) => onChangeEraserSize(Number(e.target.value))}
            className="w-full wb-slider"
          />
        </div>
      )}

      {popover === 'shape' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-80 bg-white border border-slate-200 rounded-lg shadow-xl p-3.5 z-50 space-y-3">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Hình học phẳng (2D)</p>
            <div className="grid grid-cols-3 gap-1.5">
              {SHAPE_CATALOG.filter((s) => s.group === '2d').map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => {
                    onSelectShapeKind(item.kind);
                    onSelectTool('shape');
                    setPopover(null);
                  }}
                  className={`p-2 rounded-md border flex flex-col items-center gap-1 text-[11px] transition-colors ${
                    tool === 'shape' && activeShapeKind === item.kind
                      ? 'border-sky-600 bg-sky-50 text-sky-800 font-medium'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ShapeIcon kind={item.kind} className="w-5 h-5" />
                  <span className="truncate w-full text-center">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-2.5">
            <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Hình không gian (3D)</p>
            <div className="grid grid-cols-3 gap-1.5">
              {SHAPE_CATALOG.filter((s) => s.group === '3d').map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => {
                    onSelectShapeKind(item.kind);
                    onSelectTool('shape');
                    setPopover(null);
                  }}
                  className={`p-2 rounded-md border flex flex-col items-center gap-1 text-[11px] transition-colors ${
                    tool === 'shape' && activeShapeKind === item.kind
                      ? 'border-sky-600 bg-sky-50 text-sky-800 font-medium'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ShapeIcon kind={item.kind} className="w-5 h-5" />
                  <span className="truncate w-full text-center">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>Nét</span>
              <select
                value={shapeStrokeWidth}
                onChange={(e) => onChangeShapeStrokeWidth(Number(e.target.value))}
                className="font-mono border border-slate-200 rounded px-1 py-0.5 bg-white"
              >
                {[1.5, 2, 3, 4, 6].map((w) => (
                  <option key={w} value={w}>{w}px</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <span>Màu tô</span>
              <input
                type="color"
                value={shapeFillColor === 'transparent' ? '#bae6fd' : shapeFillColor}
                onChange={(e) => onChangeShapeFillColor(e.target.value)}
                className="w-5 h-5 rounded border border-slate-200"
              />
            </label>
            <button
              type="button"
              onClick={() => onChangeShapeFillColor('transparent')}
              className={`px-1.5 py-0.5 rounded border text-[11px] ${
                shapeFillColor === 'transparent'
                  ? 'border-sky-500 bg-sky-50 text-sky-700'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              Không tô
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Mẹo: Giữ phím <kbd className="font-mono px-1 bg-slate-100 rounded border border-slate-200">Shift</kbd> khi kéo để tạo hình có tỷ lệ chuẩn.
          </p>
        </div>
      )}

      {popover === 'math' && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3 z-50 space-y-2">
          <p className="text-xs font-semibold text-slate-900">Dụng cụ hình học</p>
          <button
            type="button"
            onClick={() =>
              onChangeGeometryTools({
                ...geometryTools,
                ruler: { ...geometryTools.ruler, visible: !geometryTools.ruler.visible },
              })
            }
            className={`w-full px-3 py-2 rounded-md border text-xs font-medium flex items-center justify-between transition-colors ${
              geometryTools.ruler.visible
                ? 'border-sky-600 bg-sky-50 text-sky-800'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2">
              <Ruler className="w-4 h-4" /> Thước thẳng
            </span>
            <span>{geometryTools.ruler.visible ? 'Bật' : 'Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeGeometryTools({
                ...geometryTools,
                compass: { ...geometryTools.compass, visible: !geometryTools.compass.visible },
              })
            }
            className={`w-full px-3 py-2 rounded-md border text-xs font-medium flex items-center justify-between transition-colors ${
              geometryTools.compass.visible
                ? 'border-sky-600 bg-sky-50 text-sky-800'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2">
              <Compass className="w-4 h-4" /> Compa vẽ đường tròn
            </span>
            <span>{geometryTools.compass.visible ? 'Bật' : 'Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeGeometryTools({
                ...geometryTools,
                protractor: {
                  ...geometryTools.protractor,
                  visible: !geometryTools.protractor.visible,
                },
              })
            }
            className={`w-full px-3 py-2 rounded-md border text-xs font-medium flex items-center justify-between transition-colors ${
              geometryTools.protractor.visible
                ? 'border-sky-600 bg-sky-50 text-sky-800'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2">
              <Grid3x3 className="w-4 h-4" /> Thước đo góc
            </span>
            <span>{geometryTools.protractor.visible ? 'Bật' : 'Tắt'}</span>
          </button>

          <label className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-700 cursor-pointer">
            <span>Bắt điểm theo lưới (Snap to Grid)</span>
            <input
              type="checkbox"
              checked={geometryTools.snapToGrid}
              onChange={(e) =>
                onChangeGeometryTools({ ...geometryTools, snapToGrid: e.target.checked })
              }
              className="accent-sky-600 w-4 h-4"
            />
          </label>
        </div>
      )}

      {popover === 'board' && (
        <div className="absolute left-4 top-full mt-1.5 w-72 bg-white border border-slate-200 rounded-lg shadow-xl p-3.5 z-50 space-y-3">
          <p className="text-xs font-semibold text-slate-900">Nền bảng & không gian viết</p>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(BACKGROUND_PRESETS) as BackgroundPattern[]).map((key) => {
              const preset = BACKGROUND_PRESETS[key];
              const active = background.pattern === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    onChangeBackground({
                      pattern: key,
                      color: preset.color,
                      lineColor: preset.lineColor,
                      spacing: preset.spacing,
                      showMargin: key === 'ruled',
                    })
                  }
                  className={`p-2 rounded-md border text-[11px] font-medium flex flex-col items-center gap-1.5 transition-colors ${
                    active ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span
                    className="w-full h-6 rounded border border-slate-300 block"
                    style={{
                      backgroundColor: preset.color,
                      backgroundImage:
                        key === 'grid'
                          ? `linear-gradient(to right, ${preset.lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${preset.lineColor} 1px, transparent 1px)`
                          : key === 'ruled'
                            ? `linear-gradient(to bottom, ${preset.lineColor} 1px, transparent 1px)`
                            : key === 'dotted'
                              ? `radial-gradient(${preset.lineColor} 1px, transparent 1px)`
                              : 'none',
                      backgroundSize: key === 'grid' || key === 'dotted' ? '8px 8px' : '100% 6px',
                    }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <span>Màu nền</span>
              <input
                type="color"
                value={background.color.startsWith('#') ? background.color : '#ffffff'}
                onChange={(e) => onChangeBackground({ ...background, color: e.target.value })}
                className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <span>Màu kẻ</span>
              <input
                type="color"
                value={background.lineColor.startsWith('#') ? background.lineColor : '#cbd5e1'}
                onChange={(e) => onChangeBackground({ ...background, lineColor: e.target.value })}
                className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Khoảng cách đường kẻ</span>
              <span className="font-mono tabular-nums">{background.spacing}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={64}
              step={2}
              value={background.spacing}
              onChange={(e) => onChangeBackground({ ...background, spacing: Number(e.target.value) })}
              className="w-full wb-slider"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
              <span>Tự động mở rộng trang vô tận</span>
              <input
                type="checkbox"
                checked={infiniteExpandEnabled}
                onChange={onToggleInfiniteExpand}
                className="accent-sky-600 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
              <span>Tự cuộn khi chạm mép</span>
              <input
                type="checkbox"
                checked={autoScrollEnabled}
                onChange={onToggleAutoScroll}
                className="accent-sky-600 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
              <span>Bắt điểm lưới (Snap to Grid)</span>
              <input
                type="checkbox"
                checked={geometryTools.snapToGrid}
                onChange={(e) =>
                  onChangeGeometryTools({ ...geometryTools, snapToGrid: e.target.checked })
                }
                className="accent-sky-600 w-4 h-4"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
