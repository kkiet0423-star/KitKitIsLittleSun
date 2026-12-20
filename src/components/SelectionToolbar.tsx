import React from 'react'; 
import {
  Copy,
  Trash2,
  Lock,
  Unlock,
  Group,
  Ungroup,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Crop,
  GitCommitHorizontal,
  ScanText,
  RotateCw,
  ArrowUp,
  ArrowDown,
  Loader2,
} from 'lucide-react';
import {
  DEFAULT_COLORS,
  ShapeElement,
  TextElement,
  WhiteboardElement,
} from '../types/whiteboard';
import { supportsVertexEdit } from '../engine/shapeEngine';

interface SelectionToolbarProps {
  selectedElements: WhiteboardElement[];
  vertexEditId: string | null;
  cropImageId: string | null;
  recognizing: boolean;
  onCopy: () => void;
  onDelete: () => void;
  onToggleLock: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onRotate90: () => void;
  onToggleVertexEdit: (shapeId: string) => void;
  onToggleCropImage: (imgId: string) => void;
  onUpdateShape: (patch: Partial<ShapeElement>) => void;
  onUpdateText: (patch: Partial<TextElement>) => void;
  onRecognizeHandwriting: () => void;
}

export const SelectionToolbar: React.FC<SelectionToolbarProps> = ({
  selectedElements,
  vertexEditId,
  cropImageId,
  recognizing,
  onCopy,
  onDelete,
  onToggleLock,
  onGroup,
  onUngroup,
  onBringForward,
  onSendBackward,
  onRotate90,
  onToggleVertexEdit,
  onToggleCropImage,
  onUpdateShape,
  onUpdateText,
  onRecognizeHandwriting,
}) => {
  if (selectedElements.length === 0) return null;

  const single = selectedElements.length === 1 ? selectedElements[0] : null;
  const allLocked = selectedElements.every((e) => e.locked);
  const hasGrouped = selectedElements.some((e) => Boolean(e.groupId));
  const hasStrokes = selectedElements.some((e) => e.type === 'stroke');
  const isShape = single?.type === 'shape';
  const isText = single?.type === 'text';
  const isImage = single?.type === 'image';

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-lg px-2 py-1.5 max-w-[96vw] overflow-x-auto wb-scroll whitespace-nowrap">
      <span className="text-[11px] font-mono tabular-nums text-slate-500 px-1.5 border-r border-slate-200 mr-0.5">
        {selectedElements.length} mục
      </span>

      {/* Shape style controls */}
      {isShape && single && (
        <div className="flex items-center gap-1.5 pr-1.5 mr-0.5 border-r border-slate-200">
          <label title="Màu viền" className="flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
            Viền
            <input
              type="color"
              value={single.strokeColor}
              onChange={(e) => onUpdateShape({ strokeColor: e.target.value })}
              className="w-5 h-5 rounded border border-slate-200 cursor-pointer bg-transparent"
            />
          </label>
          <label title="Màu tô" className="flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
            Tô
            <input
              type="color"
              value={single.fillColor && single.fillColor !== 'transparent' ? single.fillColor : '#bae6fd'}
              onChange={(e) => onUpdateShape({ fillColor: e.target.value })}
              className="w-5 h-5 rounded border border-slate-200 cursor-pointer bg-transparent"
            />
          </label>
          <button
            type="button"
            title="Bỏ màu tô"
            onClick={() => onUpdateShape({ fillColor: 'transparent' })}
            className="text-[11px] px-1.5 py-0.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            Trong suốt
          </button>
          <select
            title="Độ dày viền"
            value={single.strokeWidth}
            onChange={(e) => onUpdateShape({ strokeWidth: Number(e.target.value) })}
            className="text-[11px] font-mono border border-slate-200 rounded px-1 py-0.5 bg-white text-slate-700"
          >
            {[1, 2, 3, 4, 6, 8, 12].map((w) => (
              <option key={w} value={w}>{w}px</option>
            ))}
          </select>
          <button
            type="button"
            title="Nét đứt / liền"
            onClick={() => onUpdateShape({ dashed: !single.dashed })}
            className={`text-[11px] px-1.5 py-0.5 rounded border ${
              single.dashed ? 'bg-sky-50 border-sky-400 text-sky-700' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Đứt
          </button>
          {supportsVertexEdit(single) && (
            <button
              type="button"
              title="Chỉnh sửa đỉnh hình"
              onClick={() => onToggleVertexEdit(single.id)}
              className={`p-1.5 rounded border flex items-center gap-1 text-[11px] font-medium ${
                vertexEditId === single.id
                  ? 'bg-sky-600 border-sky-600 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <GitCommitHorizontal className="w-3.5 h-3.5" />
              Đỉnh
            </button>
          )}
        </div>
      )}

      {/* Text controls */}
      {isText && single && (
        <div className="flex items-center gap-1 pr-1.5 mr-0.5 border-r border-slate-200">
          <select
            title="Font chữ"
            value={single.fontFamily}
            onChange={(e) => onUpdateText({ fontFamily: e.target.value })}
            className="text-[11px] border border-slate-200 rounded px-1.5 py-1 bg-white text-slate-700 max-w-[110px]"
          >
            <option value='"Plus Jakarta Sans", sans-serif'>Sans (Hiện đại)</option>
            <option value='"Lora", Georgia, serif'>Serif (Sách)</option>
            <option value='"IBM Plex Mono", monospace'>Mono (Toán)</option>
          </select>
          <select
            title="Cỡ chữ"
            value={single.fontSize}
            onChange={(e) => onUpdateText({ fontSize: Number(e.target.value) })}
            className="text-[11px] font-mono border border-slate-200 rounded px-1 py-1 bg-white text-slate-700"
          >
            {[14, 16, 18, 20, 24, 28, 32, 40, 48, 60].map((sz) => (
              <option key={sz} value={sz}>{sz}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onUpdateText({ bold: !single.bold })}
            className={`p-1.5 rounded ${single.bold ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            title="In đậm"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateText({ italic: !single.italic })}
            className={`p-1.5 rounded ${single.italic ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            title="In nghiêng"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateText({ align: 'left' })}
            className={`p-1.5 rounded ${single.align === 'left' ? 'bg-sky-100 text-sky-700' : 'text-slate-600 hover:bg-slate-100'}`}
            title="Căn trái"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateText({ align: 'center' })}
            className={`p-1.5 rounded ${single.align === 'center' ? 'bg-sky-100 text-sky-700' : 'text-slate-600 hover:bg-slate-100'}`}
            title="Căn giữa"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateText({ align: 'right' })}
            className={`p-1.5 rounded ${single.align === 'right' ? 'bg-sky-100 text-sky-700' : 'text-slate-600 hover:bg-slate-100'}`}
            title="Căn phải"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <input
            type="color"
            title="Màu chữ"
            value={DEFAULT_COLORS.includes(single.color) ? single.color : single.color}
            onChange={(e) => onUpdateText({ color: e.target.value })}
            className="w-5 h-5 rounded border border-slate-200 cursor-pointer ml-0.5"
          />
        </div>
      )}

      {/* Image crop control */}
      {isImage && single && (
        <button
          type="button"
          onClick={() => onToggleCropImage(single.id)}
          className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 mr-0.5 border ${
            cropImageId === single.id
              ? 'bg-sky-600 text-white border-sky-600'
              : 'border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
          title="Cắt hình ảnh"
        >
          <Crop className="w-3.5 h-3.5" />
          Cắt ảnh
        </button>
      )}

      {/* Handwriting recognition button when strokes selected */}
      {hasStrokes && (
        <button
          type="button"
          disabled={recognizing}
          onClick={onRecognizeHandwriting}
          title="Chuyển chữ viết tay thành văn bản"
          className="px-2.5 py-1 rounded bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-60 flex items-center gap-1.5 mr-0.5"
        >
          {recognizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanText className="w-3.5 h-3.5" />}
          {recognizing ? 'Đang nhận diện…' : 'Nhận diện chữ'}
        </button>
      )}

      {/* Common object controls */}
      <button
        type="button"
        onClick={onRotate90}
        title="Xoay 15°"
        className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
      >
        <RotateCw className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onBringForward}
        title="Đưa lên trên"
        className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
      >
        <ArrowUp className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onSendBackward}
        title="Đưa xuống dưới"
        className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
      >
        <ArrowDown className="w-4 h-4" />
      </button>
      {selectedElements.length >= 2 && (
        <button
          type="button"
          onClick={onGroup}
          title="Nhóm đối tượng"
          className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
        >
          <Group className="w-4 h-4" />
        </button>
      )}
      {hasGrouped && (
        <button
          type="button"
          onClick={onUngroup}
          title="Bỏ nhóm"
          className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
        >
          <Ungroup className="w-4 h-4" />
        </button>
      )}
      <button
        type="button"
        onClick={onToggleLock}
        title={allLocked ? 'Mở khóa đối tượng' : 'Khóa đối tượng'}
        className={`p-1.5 rounded ${allLocked ? 'bg-amber-100 text-amber-700' : 'text-slate-700 hover:bg-slate-100'}`}
      >
        {allLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
      </button>
      <button
        type="button"
        onClick={onCopy}
        title="Sao chép (Ctrl+C)"
        className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
      >
        <Copy className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        title="Xóa (Delete)"
        className="p-1.5 rounded text-red-600 hover:bg-red-50"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
};
