import type {
  AppData,
  ProgressLog,
  Project,
  ProjectSwatch,
  RecurrenceKind,
  ResourceLink,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types/work';
import { getEffectiveProgress, PRIORITY_META, STATUS_META } from './progress';
import { todayIso } from './date';

const DB_NAME = 'work-dashboard-db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'primary';
const LS_BACKUP_KEY = 'wd-fallback-state-v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadAppData(): Promise<AppData | null> {
  try {
    const db = await openDatabase();
    const record = await new Promise<AppData | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve(req.result as AppData | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && Array.isArray(record.projects) && Array.isArray(record.tasks)) {
      return normalizeAppData(record);
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    const raw = localStorage.getItem(LS_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppData;
    if (parsed && Array.isArray(parsed.projects) && Array.isArray(parsed.tasks)) {
      return normalizeAppData(parsed);
    }
  } catch {
    return null;
  }
  return null;
}

export async function saveAppData(data: AppData): Promise<void> {
  const stamped: AppData = {
    ...data,
    schemaVersion: 1,
    lastUpdatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(stamped));
  } catch {
    // Ignore quota errors on fallback mirror
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(stamped, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // localStorage mirror already wrote state
  }
}

export function normalizeAppData(raw: Partial<AppData>): AppData {
  const now = new Date().toISOString();
  const projects: Project[] = Array.isArray(raw.projects)
    ? raw.projects.map((p) => ({
        id: String(p.id || cryptoId('prj')),
        name: String(p.name || '이름 없는 프로젝트'),
        description: String(p.description || ''),
        swatch: isValidSwatch(p.swatch) ? p.swatch : 'coral',
        status: p.status === 'archived' ? 'archived' : 'active',
        createdAt: String(p.createdAt || now),
        updatedAt: String(p.updatedAt || now),
      }))
    : [];

  const tasks: Task[] = Array.isArray(raw.tasks)
    ? raw.tasks.map((t) => ({
        id: String(t.id || cryptoId('tsk')),
        projectId: String(t.projectId || projects[0]?.id || ''),
        title: String(t.title || '제목 없는 업무'),
        description: String(t.description || ''),
        status: isValidStatus(t.status) ? t.status : 'todo',
        priority: isValidPriority(t.priority) ? t.priority : 'medium',
        startDate: String(t.startDate || ''),
        dueDate: String(t.dueDate || ''),
        progress: Number.isFinite(Number(t.progress)) ? Math.max(0, Math.min(100, Math.round(Number(t.progress)))) : 0,
        progressMode: t.progressMode === 'manual' ? 'manual' : 'auto',
        subtasks: Array.isArray(t.subtasks)
          ? t.subtasks.map((s) => ({
              id: String(s.id || cryptoId('sub')),
              title: String(s.title || ''),
              done: Boolean(s.done),
            }))
          : [],
        issueNote: String(t.issueNote || ''),
        needsDecision: Boolean(t.needsDecision),
        logs: Array.isArray(t.logs)
          ? t.logs.map((l) => ({
              id: String(l.id || cryptoId('log')),
              date: String(l.date || todayIso()),
              content: String(l.content || ''),
              createdAt: String(l.createdAt || now),
            }))
          : [],
        links: Array.isArray(t.links)
          ? t.links.map((lk) => ({
              id: String(lk.id || cryptoId('lnk')),
              label: String(lk.label || lk.url || '링크'),
              url: String(lk.url || ''),
            }))
          : [],
        recurrence: isValidRecurrence(t.recurrence) ? t.recurrence : 'none',
        isArchived: Boolean(t.isArchived),
        createdAt: String(t.createdAt || now),
        updatedAt: String(t.updatedAt || now),
        completedAt: t.completedAt ? String(t.completedAt) : null,
      }))
    : [];

  const templates = Array.isArray(raw.templates)
    ? raw.templates.map((tpl) => ({
        id: String(tpl.id || cryptoId('tpl')),
        name: String(tpl.name || '반복 템플릿'),
        projectId: String(tpl.projectId || projects[0]?.id || ''),
        title: String(tpl.title || ''),
        description: String(tpl.description || ''),
        priority: isValidPriority(tpl.priority) ? tpl.priority : 'medium',
        recurrence: isValidRecurrence(tpl.recurrence) ? tpl.recurrence : 'weekly',
        subtasks: Array.isArray(tpl.subtasks) ? tpl.subtasks.map(String) : [],
        links: Array.isArray(tpl.links)
          ? tpl.links.map((lk) => ({ label: String(lk.label || ''), url: String(lk.url || '') }))
          : [],
        createdAt: String(tpl.createdAt || now),
      }))
    : [];

  return {
    schemaVersion: 1,
    isSampleData: Boolean(raw.isSampleData),
    projects,
    tasks,
    templates,
    lastUpdatedAt: String(raw.lastUpdatedAt || now),
  };
}

export function cryptoId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function isValidSwatch(v: unknown): v is ProjectSwatch {
  return v === 'coral' || v === 'forest' || v === 'slate' || v === 'ochre' || v === 'plum' || v === 'teal';
}

function isValidStatus(v: unknown): v is TaskStatus {
  return v === 'todo' || v === 'in_progress' || v === 'review' || v === 'on_hold' || v === 'done';
}

function isValidPriority(v: unknown): v is TaskPriority {
  return v === 'urgent' || v === 'high' || v === 'medium' || v === 'low';
}

function isValidRecurrence(v: unknown): v is RecurrenceKind {
  return v === 'none' || v === 'weekly' || v === 'monthly';
}

export function exportJsonBackup(data: AppData): void {
  const payload = JSON.stringify(data, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `work-dashboard-backup-${todayIso()}.json`);
}

export function parseJsonBackup(text: string): AppData {
  const parsed = JSON.parse(text) as Partial<AppData>;
  if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
    throw new Error('올바른 Work-Dashboard JSON 백업 형식이 아닙니다.');
  }
  return normalizeAppData({ ...parsed, isSampleData: false });
}

export async function exportExcelWorkbook(data: AppData): Promise<void> {
  const XLSX = await import('xlsx');
  const projectMap = new Map(data.projects.map((p) => [p.id, p]));

  const projectRows = data.projects.map((p) => ({
    ID: p.id,
    프로젝트명: p.name,
    설명: p.description,
    색상: p.swatch,
    상태: p.status === 'archived' ? '보관' : '진행',
    생성일: p.createdAt.slice(0, 10),
  }));

  const taskRows = data.tasks.map((t) => ({
    ID: t.id,
    프로젝트ID: t.projectId,
    프로젝트명: projectMap.get(t.projectId)?.name ?? '',
    업무명: t.title,
    설명: t.description,
    상태코드: t.status,
    상태: STATUS_META[t.status].label,
    우선순위코드: t.priority,
    우선순위: PRIORITY_META[t.priority].label,
    시작일: t.startDate,
    마감일: t.dueDate,
    진척률: getEffectiveProgress(t),
    진척모드: t.progressMode,
    체크리스트: t.subtasks.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join(' | '),
    이슈메모: t.issueNote,
    의사결정필요: t.needsDecision ? 'Y' : 'N',
    반복주기: t.recurrence,
    참고링크: t.links.map((lk) => `${lk.label}::${lk.url}`).join(' | '),
    보관여부: t.isArchived ? 'Y' : 'N',
    완료일: t.completedAt ? t.completedAt.slice(0, 10) : '',
  }));

  const logRows: Record<string, string>[] = [];
  for (const t of data.tasks) {
    const projectName = projectMap.get(t.projectId)?.name ?? '';
    for (const log of t.logs) {
      logRows.push({
        로그ID: log.id,
        업무ID: t.id,
        프로젝트명: projectName,
        업무명: t.title,
        기록일자: log.date,
        내용: log.content,
      });
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(projectRows), 'Projects');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(taskRows), 'Tasks');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(logRows), 'ProgressLogs');

  const arrayBuffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `work-dashboard-backup-${todayIso()}.xlsx`);
}

export async function parseExcelWorkbook(file: File): Promise<AppData> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const now = new Date().toISOString();

  const projectSheet = wb.Sheets['Projects'];
  const taskSheet = wb.Sheets['Tasks'] ?? wb.Sheets[wb.SheetNames[0]];
  const logSheet = wb.Sheets['ProgressLogs'];

  if (!taskSheet) {
    throw new Error('엑셀 파일에서 업무(Tasks) 시트를 찾을 수 없습니다.');
  }

  const projects: Project[] = [];
  const projectByName = new Map<string, Project>();

  if (projectSheet) {
    const rawProjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(projectSheet);
    for (const row of rawProjects) {
      const name = String(row['프로젝트명'] ?? row['name'] ?? '').trim();
      if (!name) continue;
      const swatch = String(row['색상'] ?? 'coral');
      const project: Project = {
        id: String(row['ID'] || cryptoId('prj')),
        name,
        description: String(row['설명'] ?? ''),
        swatch: isValidSwatch(swatch) ? swatch : 'coral',
        status: String(row['상태'] ?? '') === '보관' ? 'archived' : 'active',
        createdAt: row['생성일'] ? `${String(row['생성일'])}T09:00:00.000Z` : now,
        updatedAt: now,
      };
      projects.push(project);
      projectByName.set(project.name, project);
    }
  }

  const rawLogs = logSheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(logSheet) : [];
  const logsByTaskId = new Map<string, ProgressLog[]>();
  for (const row of rawLogs) {
    const taskId = String(row['업무ID'] ?? '').trim();
    const content = String(row['내용'] ?? '').trim();
    if (!taskId || !content) continue;
    const list = logsByTaskId.get(taskId) ?? [];
    list.push({
      id: String(row['로그ID'] || cryptoId('log')),
      date: String(row['기록일자'] || todayIso()).slice(0, 10),
      content,
      createdAt: now,
    });
    logsByTaskId.set(taskId, list);
  }

  const rawTasks = XLSX.utils.sheet_to_json<Record<string, unknown>>(taskSheet);
  const tasks: Task[] = [];

  for (const row of rawTasks) {
    const title = String(row['업무명'] ?? row['title'] ?? '').trim();
    if (!title) continue;

    let projectId = String(row['프로젝트ID'] ?? '').trim();
    const projectName = String(row['프로젝트명'] ?? '기본 프로젝트').trim();

    if (!projectId || !projects.some((p) => p.id === projectId)) {
      let existing = projectByName.get(projectName);
      if (!existing) {
        existing = {
          id: projectId || cryptoId('prj'),
          name: projectName,
          description: '',
          swatch: 'coral',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        projects.push(existing);
        projectByName.set(existing.name, existing);
      }
      projectId = existing.id;
    }

    const statusCode = mapStatusFromExcel(row['상태코드'], row['상태']);
    const priorityCode = mapPriorityFromExcel(row['우선순위코드'], row['우선순위']);
    const subtaskRaw = String(row['체크리스트'] ?? '').trim();
    const subtasks: Subtask[] = subtaskRaw
      ? subtaskRaw
          .split('|')
          .map((item) => item.trim())
          .filter(Boolean)
          .map((item) => {
            const done = item.startsWith('[x]') || item.startsWith('[X]');
            const clean = item.replace(/^\[[xX ]\]\s*/, '');
            return { id: cryptoId('sub'), title: clean, done };
          })
      : [];

    const linkRaw = String(row['참고링크'] ?? '').trim();
    const links: ResourceLink[] = linkRaw
      ? linkRaw
          .split('|')
          .map((item) => item.trim())
          .filter(Boolean)
          .map((item) => {
            const [label, url] = item.split('::');
            return {
              id: cryptoId('lnk'),
              label: (label || url || '링크').trim(),
              url: (url || label || '').trim(),
            };
          })
          .filter((lk) => lk.url.length > 0)
      : [];

    const taskId = String(row['ID'] || cryptoId('tsk'));
    const completedDate = String(row['완료일'] ?? '').trim();
    const recurrenceRaw = String(row['반복주기'] ?? 'none');

    tasks.push({
      id: taskId,
      projectId,
      title,
      description: String(row['설명'] ?? ''),
      status: statusCode,
      priority: priorityCode,
      startDate: String(row['시작일'] ?? '').slice(0, 10),
      dueDate: String(row['마감일'] ?? '').slice(0, 10),
      progress: Number.isFinite(Number(row['진척률'])) ? Math.max(0, Math.min(100, Math.round(Number(row['진척률'])))) : 0,
      progressMode: String(row['진척모드'] ?? 'auto') === 'manual' ? 'manual' : 'auto',
      subtasks,
      issueNote: String(row['이슈메모'] ?? ''),
      needsDecision: String(row['의사결정필요'] ?? '').toUpperCase() === 'Y',
      logs: logsByTaskId.get(taskId) ?? [],
      links,
      recurrence: isValidRecurrence(recurrenceRaw) ? recurrenceRaw : 'none',
      isArchived: String(row['보관여부'] ?? '').toUpperCase() === 'Y',
      createdAt: now,
      updatedAt: now,
      completedAt: completedDate ? `${completedDate.slice(0, 10)}T18:00:00.000Z` : statusCode === 'done' ? now : null,
    });
  }

  return normalizeAppData({
    schemaVersion: 1,
    isSampleData: false,
    projects,
    tasks,
    templates: [],
    lastUpdatedAt: now,
  });
}

function mapStatusFromExcel(code: unknown, label: unknown): TaskStatus {
  const c = String(code ?? '').trim();
  if (isValidStatus(c)) return c;
  const l = String(label ?? '').trim();
  if (l === '완료') return 'done';
  if (l === '진행중') return 'in_progress';
  if (l === '검토대기' || l === '검토') return 'review';
  if (l === '보류') return 'on_hold';
  return 'todo';
}

function mapPriorityFromExcel(code: unknown, label: unknown): TaskPriority {
  const c = String(code ?? '').trim();
  if (isValidPriority(c)) return c;
  const l = String(label ?? '').trim();
  if (l === '긴급') return 'urgent';
  if (l === '높음') return 'high';
  if (l === '낮음') return 'low';
  return 'medium';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
