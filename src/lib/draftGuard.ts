import type { Task } from '../types/work';
import { diffCalendarDays, todayIso } from './date';
import { cryptoId } from './storage';

export interface PendingTaskInputs {
  subtask: string;
  logDate: string;
  log: string;
  linkLabel: string;
  linkUrl: string;
}

export interface SavedTaskDraft {
  taskId: string;
  isNew: boolean;
  draft: Task;
  pending: PendingTaskInputs;
  savedAt: string;
}

const TEMP_DRAFT_KEY = 'wd-unsaved-task-draft-v1';
const LAST_BACKUP_KEY = 'wd-last-backup-at-v1';
const FIRST_EDIT_KEY = 'wd-first-edit-at-v1';
const BACKUP_SNOOZE_KEY = 'wd-backup-snooze-date-v1';

export function hasTaskDraftChanges(
  initial: Task,
  draft: Task,
  pending: Pick<PendingTaskInputs, 'subtask' | 'log' | 'linkLabel' | 'linkUrl'>,
): boolean {
  if (
    pending.subtask.trim().length > 0 ||
    pending.log.trim().length > 0 ||
    pending.linkLabel.trim().length > 0 ||
    pending.linkUrl.trim().length > 0
  ) {
    return true;
  }

  return (
    initial.title !== draft.title ||
    initial.projectId !== draft.projectId ||
    initial.description !== draft.description ||
    initial.status !== draft.status ||
    initial.priority !== draft.priority ||
    initial.startDate !== draft.startDate ||
    initial.dueDate !== draft.dueDate ||
    initial.progress !== draft.progress ||
    initial.progressMode !== draft.progressMode ||
    initial.issueNote !== draft.issueNote ||
    initial.needsDecision !== draft.needsDecision ||
    initial.recurrence !== draft.recurrence ||
    initial.isArchived !== draft.isArchived ||
    JSON.stringify(initial.subtasks) !== JSON.stringify(draft.subtasks) ||
    JSON.stringify(initial.logs) !== JSON.stringify(draft.logs) ||
    JSON.stringify(initial.links) !== JSON.stringify(draft.links)
  );
}

/**
 * Automatically includes any un-clicked subtask, progress log, or resource link
 * that the user typed before clicking Save so typed content is never silently dropped.
 */
export function mergePendingTaskInputs(draft: Task, pending: PendingTaskInputs): Task {
  let subtasks = draft.subtasks;
  let logs = draft.logs;
  let links = draft.links;

  const trimmedSub = pending.subtask.trim();
  if (trimmedSub) {
    subtasks = [...subtasks, { id: cryptoId('sub'), title: trimmedSub, done: false }];
  }

  const trimmedLog = pending.log.trim();
  if (trimmedLog) {
    logs = [
      {
        id: cryptoId('log'),
        date: pending.logDate || todayIso(),
        content: trimmedLog,
        createdAt: new Date().toISOString(),
      },
      ...logs,
    ];
  }

  const trimmedUrl = pending.linkUrl.trim();
  if (trimmedUrl) {
    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
    const label = pending.linkLabel.trim() || normalizedUrl;
    links = [...links, { id: cryptoId('lnk'), label, url: normalizedUrl }];
  }

  return {
    ...draft,
    subtasks,
    logs,
    links,
  };
}

export function saveTempTaskDraft(payload: SavedTaskDraft): void {
  try {
    localStorage.setItem(TEMP_DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTempTaskDraft(): SavedTaskDraft | null {
  try {
    const raw = localStorage.getItem(TEMP_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedTaskDraft;
    if (!parsed || !parsed.draft || typeof parsed.taskId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearTempTaskDraft(): void {
  try {
    localStorage.removeItem(TEMP_DRAFT_KEY);
  } catch {
    // Ignore
  }
}

export function recordBackupTimestamp(isoDate: string = todayIso()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, isoDate);
    localStorage.removeItem(BACKUP_SNOOZE_KEY);
  } catch {
    // Ignore
  }
}

export function getLastBackupDate(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function recordFirstRealEdit(isoDate: string = todayIso()): void {
  try {
    if (!localStorage.getItem(FIRST_EDIT_KEY)) {
      localStorage.setItem(FIRST_EDIT_KEY, isoDate);
    }
  } catch {
    // Ignore
  }
}

export function snoozeBackupReminderToday(today: string = todayIso()): void {
  try {
    localStorage.setItem(BACKUP_SNOOZE_KEY, today);
  } catch {
    // Ignore
  }
}

export function evaluateBackupReminder(params: {
  isSampleData: boolean;
  taskCount: number;
  lastBackupDate: string | null;
  firstEditDate: string | null;
  snoozedDate: string | null;
  today?: string;
  thresholdDays?: number;
}): { shouldRemind: boolean; daysElapsed: number; hasBackedUpBefore: boolean } {
  const today = params.today ?? todayIso();
  const threshold = params.thresholdDays ?? 7;

  if (params.isSampleData || params.taskCount === 0) {
    return { shouldRemind: false, daysElapsed: 0, hasBackedUpBefore: Boolean(params.lastBackupDate) };
  }
  if (params.snoozedDate === today) {
    return { shouldRemind: false, daysElapsed: 0, hasBackedUpBefore: Boolean(params.lastBackupDate) };
  }

  const anchor = params.lastBackupDate ?? params.firstEditDate;
  if (!anchor) {
    return { shouldRemind: false, daysElapsed: 0, hasBackedUpBefore: false };
  }

  const daysElapsed = Math.max(0, diffCalendarDays(anchor, today) ?? 0);
  return {
    shouldRemind: daysElapsed >= threshold,
    daysElapsed,
    hasBackedUpBefore: Boolean(params.lastBackupDate),
  };
}

export function getBackupReminderFromStorage(
  isSampleData: boolean,
  taskCount: number,
  today: string = todayIso(),
) {
  let lastBackupDate: string | null = null;
  let firstEditDate: string | null = null;
  let snoozedDate: string | null = null;
  try {
    lastBackupDate = localStorage.getItem(LAST_BACKUP_KEY);
    firstEditDate = localStorage.getItem(FIRST_EDIT_KEY);
    snoozedDate = localStorage.getItem(BACKUP_SNOOZE_KEY);
  } catch {
    // Ignore
  }
  return evaluateBackupReminder({
    isSampleData,
    taskCount,
    lastBackupDate,
    firstEditDate,
    snoozedDate,
    today,
  });
}
