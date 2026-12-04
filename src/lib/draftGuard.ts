import type { Task } from '../types/work';
import { todayIso } from './date';
import { cryptoId } from './storage';

export interface PendingTaskInputs {
  subtask: string;
  logDate: string;
  log: string;
  linkLabel: string;
  linkUrl: string;
}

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
