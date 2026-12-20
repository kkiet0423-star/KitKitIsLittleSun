import React, { useRef, useState } from 'react';
import {
  X,
  FolderOpen,
  FilePlus2,
  Trash2,
  Download,
  Upload,
  FileImage,
  FileText,
  Image as ImageIcon,
  Keyboard,
  Save,
} from 'lucide-react';
import { ProjectSummary } from '../engine/storageManager';
import { ExportResolution } from '../engine/exportManager';

interface ProjectsDrawerProps {
  open: boolean;
  projectName: string;
  activeProjectId: string;
  projects: ProjectSummary[];
  exportResolution: ExportResolution;
  lastSavedAt: number | null;
  onClose: () => void;
  onRenameProject: (name: string) => void;
  onNewProject: () => void;
  onOpenProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onSaveNow: () => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => void;
  onImportImage: (file: File) => void;
  onImportPDF: (file: File) => void;
  onExportPagePNG: (res: ExportResolution) => void;
  onExportPagePDF: (res: ExportResolution) => void;
  onExportAllPDF: (res: ExportResolution) => void;
  onChangeExportResolution: (res: ExportResolution) => void;
}

export const ProjectsDrawer: React.FC<ProjectsDrawerProps> = ({
  open,
  projectName,
  activeProjectId,
  projects,
  exportResolution,
  lastSavedAt,
  onClose,
  onRenameProject,
  onNewProject,
  onOpenProject,
  onDeleteProject,
  onSaveNow,
  onExportJSON,
  onImportJSON,
  onImportImage,
  onImportPDF,
  onExportPagePNG,
  onExportPagePDF,
  onExportAllPDF,
  onChangeExportResolution,
}) => {
  const [nameInput, setNameInput] = useState(projectName);
  const [tab, setTab] = useState<'files' | 'export' | 'shortcuts'>('files');
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setNameInput(projectName);
  }, [projectName, open]);

  if (!open) return null;

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative w-80 max-w-[90vw] h-full bg-white border-r border-slate-200 shadow-xl flex flex-col z-10">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">Bảng Viết Điện Tử</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Project Name */}
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Tên dự án hiện tại
          </label>
          <div className="flex items-center gap-1.5">
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onBlur={() => {
                const t = nameInput.trim();
                if (t && t !== projectName) onRenameProject(t);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const t = nameInput.trim();
                  if (t) onRenameProject(t);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-sm font-medium rounded-md border border-slate-200 bg-white text-slate-900 focus:border-sky-500 outline-none"
            />
            <button
              type="button"
              onClick={onSaveNow}
              title="Lưu ngay (Ctrl+S)"
              className="p-2 rounded-md bg-sky-600 text-white hover:bg-sky-700 transition-colors shrink-0"
            >
              <Save className="w-4 h-4" />
            </button>
          </div>
          {lastSavedAt && (
            <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
              Đã lưu lúc {formatTime(lastSavedAt)}
            </p>
          )}
        </div>

        {/* Segmented tabs */}
        <div className="px-4 pt-3 pb-2">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab('files')}
              className={`py-1.5 rounded-md transition-colors ${
                tab === 'files' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dự án
            </button>
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`py-1.5 rounded-md transition-colors ${
                tab === 'export' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Nhập / Xuất
            </button>
            <button
              type="button"
              onClick={() => setTab('shortcuts')}
              className={`py-1.5 rounded-md transition-colors ${
                tab === 'shortcuts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Phím tắt
            </button>
          </div>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportJSON(f);
            e.target.value = '';
          }}
        />
        <input
          ref={imgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportImage(f);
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
            if (f) onImportPDF(f);
            e.target.value = '';
          }}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto wb-scroll px-4 py-2 space-y-3">
          {tab === 'files' && (
            <>
              <button
                type="button"
                onClick={onNewProject}
                className="w-full py-2 px-3 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                <FilePlus2 className="w-4 h-4" />
                Tạo dự án mới
              </button>

              <div className="pt-1">
                <p className="text-xs font-medium text-slate-500 mb-2">
                  Đã lưu trên thiết bị ({projects.length})
                </p>
                <div className="space-y-1.5">
                  {projects.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Chưa có dự án nào được lưu.
                    </p>
                  ) : (
                    projects.map((p) => {
                      const active = p.id === activeProjectId;
                      return (
                        <div
                          key={p.id}
                          onClick={() => onOpenProject(p.id)}
                          className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                            active
                              ? 'border-sky-500 bg-sky-50'
                              : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-slate-900 truncate flex items-center gap-1.5">
                              <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{p.name}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                              {p.pageCount} trang · {formatTime(p.updatedAt)}
                            </div>
                          </div>
                          {projects.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteProject(p.id);
                              }}
                              title="Xóa dự án"
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'export' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-800 mb-2">Chèn nội dung</p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => imgInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 text-sky-600" />
                    Chèn hình ảnh (PNG, JPG, WEBP)
                  </button>
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 transition-colors"
                  >
                    <FileText className="w-4 h-4 text-amber-600" />
                    Nhập file PDF để ghi chú
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <p className="text-xs font-semibold text-slate-800 mb-2">Xuất hình ảnh / PDF</p>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-slate-600">Độ phân giải</span>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {([1, 2, 3] as ExportResolution[]).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => onChangeExportResolution(res)}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors ${
                          exportResolution === res
                            ? 'bg-white text-slate-900 shadow-sm font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {res}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onExportPagePNG(exportResolution)}
                    className="w-full py-2 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 transition-colors"
                  >
                    <FileImage className="w-4 h-4 text-emerald-600" />
                    Xuất trang hiện tại (PNG)
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportPagePDF(exportResolution)}
                    className="w-full py-2 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-2 transition-colors"
                  >
                    <FileText className="w-4 h-4 text-sky-600" />
                    Xuất trang hiện tại (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportAllPDF(exportResolution)}
                    className="w-full py-2 px-3 rounded-md bg-sky-600 hover:bg-sky-700 text-xs font-medium text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Xuất toàn bộ tài liệu (PDF)
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <p className="text-xs font-semibold text-slate-800 mb-2">Sao lưu dữ liệu dự án</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onExportJSON}
                    className="py-2 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Xuất JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="py-2 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Nhập JSON
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500 mb-2">
                <Keyboard className="w-4 h-4" />
                <span>Danh sách phím tắt nhanh</span>
              </div>
              {[
                ['Ctrl + Z', 'Hoàn tác (Undo)'],
                ['Ctrl + Y', 'Làm lại (Redo)'],
                ['Ctrl + C', 'Sao chép đối tượng'],
                ['Ctrl + V', 'Dán đối tượng / ảnh'],
                ['Ctrl + A', 'Chọn tất cả'],
                ['Delete', 'Xóa đối tượng đã chọn'],
                ['Space + Kéo', 'Di chuyển bảng (Pan)'],
                ['Cuộn chuột', 'Cuộn bảng'],
                ['Ctrl + Cuộn', 'Phóng to / Thu nhỏ tại con trỏ'],
                ['+ / -', 'Phóng to / Thu nhỏ'],
                ['Shift + Vẽ hình', 'Khóa tỷ lệ / góc chuẩn'],
                ['Ctrl + S', 'Lưu dự án'],
                ['Ctrl + Shift + N', 'Thêm trang mới'],
                ['Esc', 'Thoát chọn / Bỏ công cụ'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0"
                >
                  <span className="text-slate-600">{desc}</span>
                  <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 shrink-0 ml-2">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
