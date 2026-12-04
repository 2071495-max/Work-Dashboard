import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ActiveTab,
  AppData,
  Project,
  ProjectSwatch,
  Task,
  TaskPriority,
  TaskStatus,
  TaskTemplate,
} from './types/work';
import { createEmptyAppData, createSampleAppData } from './lib/seed';
import { cryptoId, loadAppData, saveAppData } from './lib/storage';
import { buildAttentionQueue, clampProgress, getEffectiveProgress, type TaskSortKey } from './lib/progress';
import { addDays, getNextRecurrenceDates, todayIso } from './lib/date';
import { readUrlState, writeUrlState } from './lib/urlState';
import {
  clearTempTaskDraft,
  getBackupReminderFromStorage,
  loadTempTaskDraft,
  recordFirstRealEdit,
  snoozeBackupReminderToday,
  type PendingTaskInputs,
  type SavedTaskDraft,
} from './lib/draftGuard';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { WorkspaceView } from './components/WorkspaceView';
import { CalendarView } from './components/CalendarView';
import { ReportView } from './components/ReportView';
import { BriefingMode } from './components/BriefingMode';
import { TaskDrawer } from './components/TaskDrawer';
import { MemoryPalette } from './components/MemoryPalette';
import { ProjectModal } from './components/ProjectModal';
import { TemplateModal } from './components/TemplateModal';
import { DataModal } from './components/DataModal';

function resolveInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('wd-theme-mode');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read failure
  }
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

interface ToastState {
  message: string;
  undoSnapshot?: AppData;
}

interface EditingTaskState {
  task: Task;
  isNew: boolean;
  recoveredDraft?: Task;
  recoveredPending?: PendingTaskInputs;
}

export function App() {
  const initialUrl = useMemo(() => readUrlState(), []);

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<AppData>(() => createSampleAppData());

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialUrl.tab);
  const [projectFilter, setProjectFilter] = useState(initialUrl.projectId);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>(initialUrl.status);
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>(initialUrl.priority);
  const [sortKey, setSortKey] = useState<TaskSortKey>(initialUrl.sort);
  const [riskOnly, setRiskOnly] = useState(initialUrl.riskOnly);
  const [showArchived, setShowArchived] = useState(initialUrl.showArchived);
  const [searchQuery, setSearchQuery] = useState(initialUrl.query);
  const [briefingMode, setBriefingMode] = useState(initialUrl.briefing);

  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(resolveInitialTheme);

  const [editingTask, setEditingTask] = useState<EditingTaskState | null>(null);
  const [editingProject, setEditingProject] = useState<{ project: Project | null } | null>(null);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [recoveredDraft, setRecoveredDraft] = useState<SavedTaskDraft | null>(() => loadTempTaskDraft());
  const [backupCheckVersion, setBackupCheckVersion] = useState(0);

  const notify = useCallback((message: string, undoSnapshot?: AppData) => {
    setToast({ message, undoSnapshot });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const duration = toast.undoSnapshot ? 6000 : 3200;
    const id = window.setTimeout(() => setToast(null), duration);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Apply explicit theme mode attribute
  useEffect(() => {
    document.documentElement.dataset.mode = themeMode;
    try {
      localStorage.setItem('wd-theme-mode', themeMode);
    } catch {
      // Ignore storage error
    }
  }, [themeMode]);

  // Sync view state to URL query params (Hallmark app screen rule)
  useEffect(() => {
    writeUrlState({
      tab: activeTab,
      projectId: projectFilter,
      status: statusFilter,
      priority: priorityFilter,
      sort: sortKey,
      riskOnly,
      showArchived,
      query: searchQuery,
      briefing: briefingMode,
    });
  }, [
    activeTab,
    projectFilter,
    statusFilter,
    priorityFilter,
    sortKey,
    riskOnly,
    showArchived,
    searchQuery,
    briefingMode,
  ]);

  // Reset viewport scroll on view switch
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab, briefingMode]);

  // Initial load from IndexedDB (with LocalStorage fallback)
  const initializeStorage = useCallback(async () => {
    setLoadState('loading');
    setLoadError('');
    try {
      const existing = await loadAppData();
      if (existing) {
        setData(existing);
      } else {
        const seeded = createSampleAppData();
        setData(seeded);
        await saveAppData(seeded);
      }
      setLoadState('ready');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '로컬 저장소를 불러오지 못했습니다.');
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    void initializeStorage();
  }, [initializeStorage]);

  // Global Cmd+K / Ctrl+K shortcut for Claude-Mem 3-step progressive memory palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!briefingMode) {
          setMemoryOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [briefingMode]);

  const commitData = useCallback((updater: (prev: AppData) => AppData) => {
    setData((prev) => {
      const next = updater(prev);
      if (!next.isSampleData && next.tasks.length > 0) {
        recordFirstRealEdit();
      }
      void saveAppData(next);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    if (!toast?.undoSnapshot) return;
    const restored = toast.undoSnapshot;
    setData(restored);
    void saveAppData(restored);
    setToast({ message: '방금 작업을 원래대로 되돌렸습니다.' });
  }, [toast]);

  const attentionCount = useMemo(
    () => buildAttentionQueue(data.projects, data.tasks).length,
    [data.projects, data.tasks],
  );

  const backupReminder = useMemo(() => {
    void backupCheckVersion;
    return getBackupReminderFromStorage(data.isSampleData, data.tasks.length);
  }, [data.isSampleData, data.tasks.length, backupCheckVersion]);

  const openNewTaskDrawer = useCallback(
    (defaultProjectId?: string, defaultDueDate?: string) => {
      const activeProjects = data.projects.filter((p) => p.status === 'active');
      if (activeProjects.length === 0) {
        setEditingProject({ project: null });
        notify('먼저 프로젝트를 하나 만들어 주세요.');
        return;
      }
      const today = todayIso();
      const now = new Date().toISOString();
      const task: Task = {
        id: cryptoId('tsk'),
        projectId: defaultProjectId || activeProjects[0].id,
        title: '',
        description: '',
        status: 'todo',
        priority: 'medium',
        startDate: today,
        dueDate: defaultDueDate || addDays(today, 5),
        progress: 0,
        progressMode: 'auto',
        subtasks: [],
        issueNote: '',
        needsDecision: false,
        logs: [],
        links: [],
        recurrence: 'none',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      setEditingTask({ task, isNew: true });
    },
    [data.projects, notify],
  );

  const openExistingTask = useCallback(
    (taskId: string) => {
      const found = data.tasks.find((t) => t.id === taskId);
      if (found) {
        setEditingTask({ task: found, isNew: false });
      }
    },
    [data.tasks],
  );

  const handleResumeRecoveredDraft = useCallback(() => {
    if (!recoveredDraft) return;
    const existing = data.tasks.find((t) => t.id === recoveredDraft.taskId);
    const fallbackProjectId =
      data.projects.find((p) => p.id === recoveredDraft.draft.projectId)?.id ??
      data.projects.find((p) => p.status === 'active')?.id ??
      '';
    const patchedDraft: Task = {
      ...recoveredDraft.draft,
      projectId: fallbackProjectId || recoveredDraft.draft.projectId,
    };
    const baseTask: Task = existing ?? {
      ...patchedDraft,
      title: '',
      description: '',
      subtasks: [],
      logs: [],
      links: [],
      issueNote: '',
    };
    setEditingTask({
      task: baseTask,
      isNew: !existing,
      recoveredDraft: patchedDraft,
      recoveredPending: recoveredDraft.pending,
    });
    setRecoveredDraft(null);
  }, [recoveredDraft, data.tasks, data.projects]);

  const handleDiscardRecoveredDraft = useCallback(() => {
    clearTempTaskDraft();
    setRecoveredDraft(null);
  }, []);

  const handleSaveTask = useCallback(
    (saved: Task) => {
      commitData((prev) => {
        const exists = prev.tasks.some((t) => t.id === saved.id);
        const tasks = exists
          ? prev.tasks.map((t) => (t.id === saved.id ? saved : t))
          : [saved, ...prev.tasks];
        return { ...prev, isSampleData: false, tasks };
      });
      setEditingTask(null);
      setRecoveredDraft(null);
    },
    [commitData],
  );

  const handleDeleteTask = useCallback(
    (taskId: string) => {
      const snapshot = data;
      const target = data.tasks.find((t) => t.id === taskId);
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
      clearTempTaskDraft();
      setEditingTask(null);
      notify(`'${target?.title ?? '업무'}' 항목을 삭제했습니다.`, snapshot);
    },
    [commitData, data, notify],
  );

  const handleQuickAddTask = useCallback(
    (projectId: string, title: string) => {
      const today = todayIso();
      const now = new Date().toISOString();
      const created: Task = {
        id: cryptoId('tsk'),
        projectId,
        title,
        description: '',
        status: 'todo',
        priority: 'medium',
        startDate: today,
        dueDate: addDays(today, 5),
        progress: 0,
        progressMode: 'auto',
        subtasks: [],
        issueNote: '',
        needsDecision: false,
        logs: [],
        links: [],
        recurrence: 'none',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: [created, ...prev.tasks],
      }));
    },
    [commitData],
  );

  const handleQuickToggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      const now = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const subtasks = t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s));
          const updated: Task = { ...t, subtasks, updatedAt: now };
          const nextProgress = getEffectiveProgress(updated);
          return { ...updated, progress: nextProgress };
        }),
      }));
    },
    [commitData],
  );

  const handleQuickAddSubtask = useCallback(
    (taskId: string, title: string) => {
      const now = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const subtasks = [...t.subtasks, { id: cryptoId('sub'), title, done: false }];
          const updated: Task = { ...t, subtasks, updatedAt: now };
          return { ...updated, progress: getEffectiveProgress(updated) };
        }),
      }));
    },
    [commitData],
  );

  const handleQuickAddLog = useCallback(
    (taskId: string, date: string, content: string) => {
      const now = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            logs: [{ id: cryptoId('log'), date, content, createdAt: now }, ...t.logs],
            updatedAt: now,
          };
        }),
      }));
    },
    [commitData],
  );

  const handleQuickUpdateStatus = useCallback(
    (taskId: string, status: TaskStatus) => {
      const now = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            status,
            progress: status === 'done' ? 100 : t.progress,
            completedAt: status === 'done' ? t.completedAt ?? now : null,
            updatedAt: now,
          };
        }),
      }));
    },
    [commitData],
  );

  const handleQuickUpdateProgress = useCallback(
    (taskId: string, progress: number) => {
      const clamped = clampProgress(progress);
      const now = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextStatus: TaskStatus =
            clamped === 100 ? 'done' : t.status === 'done' ? 'in_progress' : t.status;
          return {
            ...t,
            progress: clamped,
            progressMode: 'manual',
            status: nextStatus,
            completedAt: nextStatus === 'done' ? t.completedAt ?? now : null,
            updatedAt: now,
          };
        }),
      }));
    },
    [commitData],
  );

  const handleCloneNextCycle = useCallback(
    (source: Task) => {
      const cycle = source.recurrence === 'none' ? 'weekly' : source.recurrence;
      const dates = getNextRecurrenceDates(source.startDate, source.dueDate, cycle);
      const now = new Date().toISOString();
      const cloned: Task = {
        ...source,
        id: cryptoId('tsk'),
        status: 'todo',
        startDate: dates.startDate,
        dueDate: dates.dueDate,
        progress: 0,
        progressMode: source.subtasks.length > 0 ? 'auto' : 'manual',
        subtasks: source.subtasks.map((s) => ({ ...s, id: cryptoId('sub'), done: false })),
        issueNote: '',
        needsDecision: false,
        logs: [],
        links: source.links.map((lk) => ({ ...lk, id: cryptoId('lnk') })),
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: [cloned, ...prev.tasks],
      }));
      setEditingTask({ task: cloned, isNew: false });
      notify(`다음 주기(${dates.dueDate} 마감) 업무를 복제했습니다.`);
    },
    [commitData, notify],
  );

  const handleSaveAsTemplate = useCallback(
    (source: Task) => {
      const tpl: TaskTemplate = {
        id: cryptoId('tpl'),
        name: `${source.title} (${source.recurrence === 'monthly' ? '매월' : '매주'})`,
        projectId: source.projectId,
        title: source.title,
        description: source.description,
        priority: source.priority,
        recurrence: source.recurrence === 'none' ? 'weekly' : source.recurrence,
        subtasks: source.subtasks.map((s) => s.title),
        links: source.links.map((lk) => ({ label: lk.label, url: lk.url })),
        createdAt: new Date().toISOString(),
      };
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        templates: [tpl, ...prev.templates],
      }));
      notify('반복 업무 템플릿으로 저장했습니다.');
    },
    [commitData, notify],
  );

  const handleInstantiateTemplate = useCallback(
    (tpl: TaskTemplate) => {
      const today = todayIso();
      const due = tpl.recurrence === 'monthly' ? addDays(today, 25) : addDays(today, 5);
      const now = new Date().toISOString();
      const fallbackProject =
        data.projects.find((p) => p.id === tpl.projectId)?.id ??
        data.projects.find((p) => p.status === 'active')?.id ??
        '';
      if (!fallbackProject) {
        notify('먼저 활성 프로젝트를 하나 만들어 주세요.');
        return;
      }
      const created: Task = {
        id: cryptoId('tsk'),
        projectId: fallbackProject,
        title: tpl.title,
        description: tpl.description,
        status: 'todo',
        priority: tpl.priority,
        startDate: today,
        dueDate: due,
        progress: 0,
        progressMode: tpl.subtasks.length > 0 ? 'auto' : 'manual',
        subtasks: tpl.subtasks.map((title) => ({ id: cryptoId('sub'), title, done: false })),
        issueNote: '',
        needsDecision: false,
        logs: [],
        links: tpl.links.map((lk) => ({ id: cryptoId('lnk'), ...lk })),
        recurrence: tpl.recurrence,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        tasks: [created, ...prev.tasks],
      }));
      setTemplatesOpen(false);
      setEditingTask({ task: created, isNew: false });
      notify(`'${tpl.name}' 템플릿으로 새 업무를 생성했습니다.`);
    },
    [commitData, data.projects, notify],
  );

  const handleSaveProject = useCallback(
    (payload: { id?: string; name: string; description: string; swatch: ProjectSwatch }) => {
      const now = new Date().toISOString();
      commitData((prev) => {
        if (payload.id) {
          return {
            ...prev,
            isSampleData: false,
            projects: prev.projects.map((p) =>
              p.id === payload.id
                ? {
                    ...p,
                    name: payload.name,
                    description: payload.description,
                    swatch: payload.swatch,
                    updatedAt: now,
                  }
                : p,
            ),
          };
        }
        const created: Project = {
          id: cryptoId('prj'),
          name: payload.name,
          description: payload.description,
          swatch: payload.swatch,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          isSampleData: false,
          projects: [...prev.projects, created],
        };
      });
      setEditingProject(null);
    },
    [commitData],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      const snapshot = data;
      const target = data.projects.find((p) => p.id === projectId);
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        projects: prev.projects.filter((p) => p.id !== projectId),
        tasks: prev.tasks.filter((t) => t.projectId !== projectId),
      }));
      if (projectFilter === projectId) setProjectFilter('all');
      setEditingProject(null);
      notify(`'${target?.name ?? '프로젝트'}' 프로젝트를 삭제했습니다.`, snapshot);
    },
    [commitData, data, projectFilter, notify],
  );

  const handleToggleArchiveProject = useCallback(
    (projectId: string) => {
      const snapshot = data;
      const target = data.projects.find((p) => p.id === projectId);
      const willArchive = target?.status !== 'archived';
      const now = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        isSampleData: false,
        projects: prev.projects.map((p) =>
          p.id === projectId
            ? { ...p, status: willArchive ? 'archived' : 'active', updatedAt: now }
            : p,
        ),
      }));
      notify(
        willArchive
          ? `'${target?.name ?? '프로젝트'}'를 보관함으로 이동했습니다.`
          : `'${target?.name ?? '프로젝트'}'를 보관 해제했습니다.`,
        snapshot,
      );
    },
    [commitData, data, notify],
  );

  const handleResetEmpty = useCallback(() => {
    const empty = createEmptyAppData();
    setData(empty);
    void saveAppData(empty);
    clearTempTaskDraft();
    setRecoveredDraft(null);
    setProjectFilter('all');
    setShowArchived(false);
    setDataModalOpen(false);
    notify('샘플 데이터를 비웠습니다. 새 프로젝트부터 시작해 보세요.');
  }, [notify]);

  const handleLoadSample = useCallback(() => {
    const sample = createSampleAppData();
    setData(sample);
    void saveAppData(sample);
    clearTempTaskDraft();
    setRecoveredDraft(null);
    setProjectFilter('all');
    setShowArchived(false);
    setDataModalOpen(false);
    notify('일반 사무·기획 기준 샘플 데이터를 불러왔습니다.');
  }, [notify]);

  if (briefingMode && loadState === 'ready') {
    return (
      <BriefingMode
        projects={data.projects}
        tasks={data.tasks}
        themeMode={themeMode}
        onToggleTheme={() => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onExit={() => setBriefingMode(false)}
      />
    );
  }

  return (
    <div className="app-shell">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenMemory={() => setMemoryOpen(true)}
        onToggleBriefing={() => setBriefingMode(true)}
        onOpenData={() => setDataModalOpen(true)}
        themeMode={themeMode}
        onToggleTheme={() => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        attentionCount={attentionCount}
      />

      {loadState === 'ready' && recoveredDraft && !editingTask ? (
        <div className="notice-banner" role="status">
          <div className="sample-banner__inner">
            <span className="sample-banner__text">
              저장되지 않은 임시 작성 업무({recoveredDraft.draft.title.trim() || '제목 미입력'})가 발견되었습니다. 이어서 작성하시겠습니까?
            </span>
            <div className="page-head__actions">
              <button type="button" className="btn btn--stock" onClick={handleResumeRecoveredDraft}>
                <span>이어서 작성</span>
              </button>
              <button type="button" className="btn btn--quiet" onClick={handleDiscardRecoveredDraft}>
                <span>임시본 삭제</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {loadState === 'ready' && backupReminder.shouldRemind ? (
        <div className="notice-banner notice-banner--accent" role="status">
          <div className="sample-banner__inner">
            <span className="sample-banner__text">
              {backupReminder.hasBackedUpBefore
                ? `마지막 로컬 백업 이후 ${backupReminder.daysElapsed}일이 지났습니다. 브라우저 캐시 삭제에 대비해 JSON 또는 엑셀 백업을 권장합니다.`
                : `실사용 기록을 시작한 지 ${backupReminder.daysElapsed}일이 지났습니다. 안전을 위해 JSON 또는 엑셀 파일로 백업해 두세요.`}
            </span>
            <div className="page-head__actions">
              <button type="button" className="btn btn--stock" onClick={() => setDataModalOpen(true)}>
                <span>지금 백업하기</span>
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => {
                  snoozeBackupReminderToday();
                  setBackupCheckVersion((v) => v + 1);
                }}
              >
                <span>오늘은 숨기기</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {loadState === 'ready' && data.isSampleData ? (
        <div className="sample-banner" role="status">
          <div className="sample-banner__inner">
            <span className="sample-banner__text">
              현재 일반 사무·기획 기준 샘플 데이터가 표시되고 있습니다. 직접 체험한 뒤 원클릭으로 비우고 실사용을 시작할 수 있습니다.
            </span>
            <button type="button" className="btn btn--quiet" onClick={handleResetEmpty}>
              <span>샘플 비우고 새로 시작</span>
            </button>
          </div>
        </div>
      ) : null}

      <main className="main-content">
        {loadState === 'loading' ? (
          <section className="sheet skeleton-grid" aria-label="데이터 불러오는 중" aria-busy="true">
            <div className="skeleton-line" style={{ width: '32%' }} />
            <div className="skeleton-line" style={{ width: '100%', height: '72px' }} />
            <div className="skeleton-line" style={{ width: '100%', height: '240px' }} />
          </section>
        ) : loadState === 'error' ? (
          <section className="sheet state-panel" role="alert">
            <h1>저장소 데이터를 불러오지 못했습니다</h1>
            <p className="state-panel__desc">
              {loadError || '브라우저 로컬 저장소에 일시적인 접근 오류가 발생했습니다.'}
            </p>
            <button type="button" className="btn btn--primary" onClick={() => void initializeStorage()}>
              <span>다시 시도</span>
            </button>
          </section>
        ) : activeTab === 'overview' ? (
          <OverviewView
            projects={data.projects}
            tasks={data.tasks}
            onSelectTask={openExistingTask}
            onJumpToProject={(pid) => {
              setProjectFilter(pid);
              setShowArchived(false);
              setActiveTab('workspace');
            }}
            onCreateTask={() => openNewTaskDrawer()}
            onCreateProject={() => setEditingProject({ project: null })}
            onOpenReport={() => setActiveTab('report')}
          />
        ) : activeTab === 'workspace' ? (
          <WorkspaceView
            projects={data.projects}
            tasks={data.tasks}
            projectFilter={projectFilter}
            statusFilter={statusFilter}
            priorityFilter={priorityFilter}
            sortKey={sortKey}
            riskOnly={riskOnly}
            showArchived={showArchived}
            searchQuery={searchQuery}
            onChangeProjectFilter={setProjectFilter}
            onChangeStatusFilter={setStatusFilter}
            onChangePriorityFilter={setPriorityFilter}
            onChangeSortKey={setSortKey}
            onToggleRiskOnly={() => setRiskOnly((prev) => !prev)}
            onToggleShowArchived={() => {
              setShowArchived((prev) => !prev);
              setProjectFilter('all');
            }}
            onChangeSearchQuery={setSearchQuery}
            onSelectTask={openExistingTask}
            onQuickUpdateStatus={handleQuickUpdateStatus}
            onQuickUpdateProgress={handleQuickUpdateProgress}
            onQuickAddTask={handleQuickAddTask}
            onQuickToggleSubtask={handleQuickToggleSubtask}
            onQuickAddSubtask={handleQuickAddSubtask}
            onQuickAddLog={handleQuickAddLog}
            onCreateTask={(pid) => openNewTaskDrawer(pid)}
            onCreateProject={() => setEditingProject({ project: null })}
            onEditProject={(proj) => setEditingProject({ project: proj })}
            onToggleArchiveProject={handleToggleArchiveProject}
            onOpenTemplates={() => setTemplatesOpen(true)}
          />
        ) : activeTab === 'calendar' ? (
          <CalendarView
            projects={data.projects}
            tasks={data.tasks}
            onSelectTask={openExistingTask}
            onCreateTaskForDate={(due) => openNewTaskDrawer(undefined, due)}
          />
        ) : (
          <ReportView
            projects={data.projects}
            tasks={data.tasks}
            onToggleBriefing={() => setBriefingMode(true)}
            onNotify={(msg) => notify(msg)}
          />
        )}
      </main>

      {editingTask ? (
        <TaskDrawer
          task={editingTask.task}
          projects={data.projects}
          isNew={editingTask.isNew}
          recoveredDraft={editingTask.recoveredDraft}
          recoveredPending={editingTask.recoveredPending}
          onClose={() => setEditingTask(null)}
          onSave={handleSaveTask}
          onDelete={handleDeleteTask}
          onCloneNextCycle={handleCloneNextCycle}
          onSaveAsTemplate={handleSaveAsTemplate}
        />
      ) : null}

      {editingProject ? (
        <ProjectModal
          project={editingProject.project}
          taskCount={
            editingProject.project
              ? data.tasks.filter((t) => t.projectId === editingProject.project?.id).length
              : 0
          }
          onClose={() => setEditingProject(null)}
          onSave={handleSaveProject}
          onDelete={handleDeleteProject}
        />
      ) : null}

      {memoryOpen ? (
        <MemoryPalette
          data={data}
          onClose={() => setMemoryOpen(false)}
          onOpenTask={openExistingTask}
        />
      ) : null}

      {templatesOpen ? (
        <TemplateModal
          templates={data.templates}
          projects={data.projects}
          onClose={() => setTemplatesOpen(false)}
          onInstantiate={handleInstantiateTemplate}
          onAddTemplate={(tpl) => {
            commitData((prev) => ({
              ...prev,
              isSampleData: false,
              templates: [tpl, ...prev.templates],
            }));
          }}
          onDeleteTemplate={(tplId) => {
            commitData((prev) => ({
              ...prev,
              templates: prev.templates.filter((t) => t.id !== tplId),
            }));
          }}
        />
      ) : null}

      {dataModalOpen ? (
        <DataModal
          data={data}
          onClose={() => setDataModalOpen(false)}
          onReplaceData={(next, message) => {
            setData(next);
            void saveAppData(next);
            setProjectFilter('all');
            setShowArchived(false);
            notify(message);
          }}
          onResetEmpty={handleResetEmpty}
          onLoadSample={handleLoadSample}
          onBackupRecorded={() => {
            setBackupCheckVersion((v) => v + 1);
            notify('백업 파일을 저장했습니다.');
          }}
        />
      ) : null}

      {toast ? (
        <div className="toast-bar" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undoSnapshot ? (
            <button type="button" className="toast-bar__undo" onClick={handleUndo}>
              실행 취소
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
export default App;
