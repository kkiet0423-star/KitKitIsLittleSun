import { WhiteboardProject } from '../types/whiteboard';

const DB_NAME = 'bang_viet_dien_tu_pro';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';
const LAST_PROJECT_KEY = 'last_project_id';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Không thể mở cơ sở dữ liệu cục bộ.'));
    };
  });
  return dbPromise;
}

export interface ProjectSummary {
  id: string;
  name: string;
  pageCount: number;
  updatedAt: number;
  createdAt: number;
}

export async function saveProject(project: WhiteboardProject): Promise<void> {
  const db = await openDatabase();
  const payload: WhiteboardProject = {
    ...project,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(payload);
    tx.objectStore(STORE_META).put({ key: LAST_PROJECT_KEY, value: payload.id });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Không thể lưu dự án vào IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('Lưu dự án bị hủy.'));
  });
}

export async function loadProject(id: string): Promise<WhiteboardProject | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(id);
    req.onsuccess = () => resolve((req.result as WhiteboardProject) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Không thể đọc dự án.'));
  });
}

export async function getLastProjectId(): Promise<string | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(LAST_PROJECT_KEY);
    req.onsuccess = () => resolve(req.result?.value ?? null);
    req.onerror = () => reject(req.error ?? new Error('Không thể đọc metadata dự án.'));
  });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      const items = (req.result as WhiteboardProject[]) ?? [];
      items.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      resolve(
        items.map((p) => ({
          id: p.id,
          name: p.name,
          pageCount: p.pages.length,
          updatedAt: p.updatedAt,
          createdAt: p.createdAt,
        }))
      );
    };
    req.onerror = () => reject(req.error ?? new Error('Không thể liệt kê danh sách dự án.'));
  });
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Không thể xóa dự án.'));
  });
}

export function exportProjectToFile(project: WhiteboardProject): void {
  const safeName = project.name.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'du-an-bang-viet';
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importProjectFromFile(file: File): Promise<WhiteboardProject> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('File dự án JSON không hợp lệ.');
  }
  const obj = parsed as Partial<WhiteboardProject>;
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.pages) || obj.pages.length === 0) {
    throw new Error('Cấu trúc file dự án không đúng định dạng.');
  }
  return {
    id: obj.id || `proj_${Date.now().toString(36)}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Dự án đã nhập',
    pages: obj.pages,
    activePageId: obj.activePageId && obj.pages.some((p) => p.id === obj.activePageId)
      ? obj.activePageId
      : obj.pages[0].id,
    createdAt: obj.createdAt || Date.now(),
    updatedAt: Date.now(),
    version: obj.version || 1,
  };
}
