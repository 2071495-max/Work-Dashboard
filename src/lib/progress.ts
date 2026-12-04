import type {
  Project,
  ProjectSwatch,
  RecurrenceKind,
  RiskKind,
  Task,
  TaskPriority,
  TaskRiskSummary,
  TaskStatus,
} from '../types/work';
import { diffCalendarDays, todayIso } from './date';

export const STATUS_META: Record<TaskStatus, { label: string; shortLabel: string; order: number }> = {
  todo: { label: '예정', shortLabel: '예정', order: 0 },
  in_progress: { label: '진행중', shortLabel: '진행중', order: 1 },
  review: { label: '검토대기', shortLabel: '검토', order: 2 },
  on_hold: { label: '보류', shortLabel: '보류', order: 3 },
  done: { label: '완료', shortLabel: '완료', order: 4 },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; weight: number }> = {
  urgent: { label: '긴급', weight: 4 },
  high: { label: '높음', weight: 3 },
  medium: { label: '보통', weight: 2 },
  low: { label: '낮음', weight: 1 },
};

export const RECURRENCE_META: Record<RecurrenceKind, string> = {
  none: '일회성',
  weekly: '매주 반복',
  monthly: '매월 반복',
};

export const SWATCH_OPTIONS: { value: ProjectSwatch; label: string }[] = [
  { value: 'coral', label: '코랄' },
  { value: 'forest', label: '포레스트' },
  { value: 'slate', label: '슬레이트' },
  { value: 'ochre', label: '오커' },
  { value: 'plum', label: '플럼' },
  { value: 'teal', label: '틸' },
];

export const RISK_META: Record<RiskKind, { label: string; tone: 'error' | 'warning' | 'accent' | 'neutral' }> = {
  overdue: { label: '마감 초과', tone: 'error' },
  due_soon: { label: '마감 임박', tone: 'warning' },
  stale: { label: '7일 미갱신', tone: 'neutral' },
  decision: { label: '의사결정 필요', tone: 'accent' },
  blocked: { label: '이슈·보류', tone: 'error' },
};

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Hybrid progress calculation:
 * - If status === 'done', effective progress is 100.
 * - If progressMode === 'auto' and subtasks exist, compute completed ratio.
 * - Otherwise use the manually entered progress value.
 */
export function getEffectiveProgress(task: Task): number {
  if (task.status === 'done') return 100;
  if (task.progressMode === 'auto' && task.subtasks.length > 0) {
    const completed = task.subtasks.filter((s) => s.done).length;
    return Math.round((completed / task.subtasks.length) * 100);
  }
  return clampProgress(task.progress);
}

export function getProjectProgress(projectId: string, tasks: Task[]): {
  progress: number;
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  issueTasks: number;
} {
  const active = tasks.filter((t) => t.projectId === projectId && !t.isArchived);
  if (active.length === 0) {
    return { progress: 0, totalTasks: 0, doneTasks: 0, inProgressTasks: 0, issueTasks: 0 };
  }
  const sum = active.reduce((acc, t) => acc + getEffectiveProgress(t), 0);
  const doneTasks = active.filter((t) => t.status === 'done').length;
  const inProgressTasks = active.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
  const issueTasks = active.filter(
    (t) => t.status !== 'done' && (t.needsDecision || t.status === 'on_hold' || t.issueNote.trim().length > 0),
  ).length;
  return {
    progress: Math.round(sum / active.length),
    totalTasks: active.length,
    doneTasks,
    inProgressTasks,
    issueTasks,
  };
}

export function getLatestActivityIso(task: Task): string {
  let latest = task.updatedAt.slice(0, 10);
  for (const log of task.logs) {
    if (log.date && log.date > latest) {
      latest = log.date;
    }
  }
  return latest;
}

export function evaluateTaskRisks(task: Task, today: string = todayIso()): {
  risks: RiskKind[];
  daysUntilDue: number | null;
  daysSinceUpdate: number;
} {
  if (task.isArchived || task.status === 'done') {
    return { risks: [], daysUntilDue: null, daysSinceUpdate: 0 };
  }
  const risks: RiskKind[] = [];
  const daysUntilDue = task.dueDate ? diffCalendarDays(today, task.dueDate) : null;
  if (daysUntilDue !== null) {
    if (daysUntilDue < 0) {
      risks.push('overdue');
    } else if (daysUntilDue <= 3) {
      risks.push('due_soon');
    }
  }
  const latestActivity = getLatestActivityIso(task);
  const daysSinceUpdate = Math.max(0, diffCalendarDays(latestActivity, today) ?? 0);
  if ((task.status === 'in_progress' || task.status === 'review') && daysSinceUpdate >= 7) {
    risks.push('stale');
  }
  if (task.needsDecision) {
    risks.push('decision');
  }
  if (task.status === 'on_hold' || task.issueNote.trim().length > 0) {
    risks.push('blocked');
  }
  return { risks, daysUntilDue, daysSinceUpdate };
}

export function buildAttentionQueue(
  projects: Project[],
  tasks: Task[],
  today: string = todayIso(),
): TaskRiskSummary[] {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const activeProjectIds = new Set(projects.filter((p) => p.status === 'active').map((p) => p.id));

  const items: TaskRiskSummary[] = [];
  for (const task of tasks) {
    if (task.isArchived || task.status === 'done' || !activeProjectIds.has(task.projectId)) continue;
    const { risks, daysUntilDue, daysSinceUpdate } = evaluateTaskRisks(task, today);
    if (risks.length === 0) continue;
    const project = projectMap.get(task.projectId);
    items.push({
      task,
      projectName: project?.name ?? '미분류',
      projectSwatch: project?.swatch ?? 'coral',
      effectiveProgress: getEffectiveProgress(task),
      risks,
      daysUntilDue,
      daysSinceUpdate,
    });
  }

  const score = (item: TaskRiskSummary): number => {
    let s = 0;
    if (item.risks.includes('overdue')) s += 200;
    if (item.risks.includes('decision')) s += 70;
    if (item.risks.includes('due_soon')) s += 50;
    if (item.risks.includes('blocked')) s += 35;
    if (item.risks.includes('stale')) s += 20;
    s += PRIORITY_META[item.task.priority].weight * 5;
    return s;
  };

  return items.sort((a, b) => score(b) - score(a));
}

export function computeOverallStats(projects: Project[], tasks: Task[], today: string = todayIso()) {
  const activeProjectIds = new Set(projects.filter((p) => p.status === 'active').map((p) => p.id));
  const activeTasks = tasks.filter((t) => !t.isArchived && activeProjectIds.has(t.projectId));

  const total = activeTasks.length;
  const done = activeTasks.filter((t) => t.status === 'done').length;
  const inProgress = activeTasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
  const todo = activeTasks.filter((t) => t.status === 'todo').length;
  const onHold = activeTasks.filter((t) => t.status === 'on_hold').length;
  const review = activeTasks.filter((t) => t.status === 'review').length;
  const pureInProgress = activeTasks.filter((t) => t.status === 'in_progress').length;

  const avgProgress =
    total === 0 ? 0 : Math.round(activeTasks.reduce((sum, t) => sum + getEffectiveProgress(t), 0) / total);

  let overdue = 0;
  let dueSoon = 0;
  let stale = 0;
  let needsDecision = 0;
  let hasIssues = 0;

  for (const task of activeTasks) {
    const { risks } = evaluateTaskRisks(task, today);
    if (risks.includes('overdue')) overdue += 1;
    if (risks.includes('due_soon')) dueSoon += 1;
    if (risks.includes('stale')) stale += 1;
    if (risks.includes('decision')) needsDecision += 1;
    if (risks.includes('blocked') || risks.includes('decision')) hasIssues += 1;
  }

  return {
    total,
    done,
    inProgress,
    pureInProgress,
    review,
    todo,
    onHold,
    avgProgress,
    overdue,
    dueSoon,
    stale,
    needsDecision,
    hasIssues,
    activeProjects: activeProjectIds.size,
  };
}

export type TaskSortKey = 'priority' | 'dueDate' | 'progressDesc' | 'progressAsc' | 'updatedAt';

export const TASK_SORT_LABELS: Record<TaskSortKey, string> = {
  priority: '우선순위순',
  dueDate: '마감일 임박순',
  progressDesc: '진척률 높은순',
  progressAsc: '진척률 낮은순',
  updatedAt: '최근 갱신순',
};

export function sortTasks(tasks: Task[], sortKey: TaskSortKey): Task[] {
  return [...tasks].sort((a, b) => {
    if (sortKey === 'priority') {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;
      const pDiff = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
      if (pDiff !== 0) return pDiff;
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    }

    if (sortKey === 'dueDate') {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;
      const dDiff = (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
      if (dDiff !== 0) return dDiff;
      return PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
    }

    if (sortKey === 'progressDesc') {
      const diff = getEffectiveProgress(b) - getEffectiveProgress(a);
      if (diff !== 0) return diff;
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    }

    if (sortKey === 'progressAsc') {
      const diff = getEffectiveProgress(a) - getEffectiveProgress(b);
      if (diff !== 0) return diff;
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    }

    // updatedAt (newest first)
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
