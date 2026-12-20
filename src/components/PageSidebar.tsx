import React, { useMemo, useState } from 'react';
import {
  Plus,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  FileText,
  X,
  Pencil,
  Check,
} from 'lucide-react';
import { WhiteboardPage } from '../types/whiteboard';
import { renderPageThumbnail } from '../engine/pageManager';

interface PageSidebarProps {
  open: boolean;
  pages: WhiteboardPage[];
  activePageId: string;
  onClose: () => void;
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onInsertPageAfter: (pageId: string) => void;
  onDuplicatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onRenamePage: (pageId: string, name: string) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
}

export const PageSidebar: React.FC<PageSidebarProps> = ({
  open,
  pages,
  activePageId,
  onClose,
  onSelectPage,
  onAddPage,
  onInsertPageAfter,
  onDuplicatePage,
  onDeletePage,
  onRenamePage,
  onMovePage,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const thumbnails = useMemo(() => {
    const map = new Map<string, string>();
    if (!open) return map;
    for (const p of pages) {
      map.set(p.id, renderPageThumbnail(p, 168, 105));
    }
    return map;
  }, [open, pages]);

  if (!open) return null;

  const commitRename = (pageId: string) => {
    const trimmed = editingName.trim();
    if (trimmed) onRenamePage(pageId, trimmed);
    setEditingId(null);
  };

  return (
    <aside className="w-60 shrink-0 h-full bg-white border-r border-slate-200 flex flex-col z-30 select-none">
      <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-slate-900 truncate">Trang ({pages.length})</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAddPage}
            title="Thêm trang mới"
            className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 hover:text-sky-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng danh sách trang"
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto wb-scroll p-2.5 space-y-2.5">
        {pages.map((page, index) => {
          const isActive = page.id === activePageId;
          const thumb = thumbnails.get(page.id);
          return (
            <div
              key={page.id}
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== index) {
                  onMovePage(dragIndex, index);
                }
                setDragIndex(null);
              }}
              onClick={() => onSelectPage(page.id)}
              className={`group rounded-lg border p-2 cursor-pointer transition-colors ${
                isActive
                  ? 'border-sky-600 bg-sky-50/70'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="relative w-full aspect-[16/10] rounded border border-slate-200 overflow-hidden bg-slate-100">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={page.name}
                    className="w-full h-full object-contain bg-white"
                    draggable={false}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <span className="absolute top-1 left-1 text-[10px] font-mono tabular-nums font-medium px-1.5 py-0.5 rounded bg-slate-900/75 text-white">
                  {index + 1}
                </span>
                {page.pdfBackground && (
                  <span className="absolute top-1 right-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-600/90 text-white">
                    PDF
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1">
                {editingId === page.id ? (
                  <div
                    className="flex items-center gap-1 flex-1 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(page.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full px-1.5 py-0.5 text-xs border border-sky-400 rounded bg-white text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(page.id)}
                      className="p-0.5 text-sky-700 hover:bg-sky-100 rounded"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-slate-800 truncate flex-1">
                    {page.name}
                  </span>
                )}
              </div>

              <div
                className="mt-1.5 flex items-center justify-between text-slate-500"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMovePage(index, index - 1)}
                    title="Di chuyển lên"
                    className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === pages.length - 1}
                    onClick={() => onMovePage(index, index + 1)}
                    title="Di chuyển xuống"
                    className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(page.id);
                      setEditingName(page.name);
                    }}
                    title="Đổi tên trang"
                    className="p-1 rounded hover:bg-slate-200 hover:text-slate-900"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onInsertPageAfter(page.id)}
                    title="Chèn trang ghi chú phía sau"
                    className="p-1 rounded hover:bg-slate-200 hover:text-sky-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicatePage(page.id)}
                    title="Nhân bản trang"
                    className="p-1 rounded hover:bg-slate-200 hover:text-slate-900"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={pages.length <= 1}
                    onClick={() => onDeletePage(page.id)}
                    title="Xóa trang"
                    className="p-1 rounded hover:bg-red-100 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-2.5 border-t border-slate-200">
        <button
          type="button"
          onClick={onAddPage}
          className="w-full py-2 px-3 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm trang mới
        </button>
      </div>
    </aside>
  );
};
