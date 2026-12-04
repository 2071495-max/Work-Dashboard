import type { AppData, MemoryObservation, MemoryRecordKind } from '../types/work';
import { hasPrivateContent } from './privacy';

/**
 * Claude-Mem inspired 3-step Progressive Disclosure Work Memory engine:
 * Step 1: searchMemoryIndex() -> compact index rows with observation IDs
 * Step 2: getMemoryTimeline() -> chronological context window around an observation
 * Step 3: getObservationFullDetail() -> full record + parent task details
 */
export function buildMemoryObservations(data: AppData): MemoryObservation[] {
  const projectMap = new Map(data.projects.map((p) => [p.id, p]));
  const items: MemoryObservation[] = [];

  for (const task of data.tasks) {
    const project = projectMap.get(task.projectId);
    const projectName = project?.name ?? '미분류';
    const projectSwatch = project?.swatch ?? 'coral';

    items.push({
      id: `obs-task-${task.id}`,
      kind: 'task',
      taskId: task.id,
      projectId: task.projectId,
      projectName,
      projectSwatch,
      date: task.updatedAt.slice(0, 10),
      timestamp: task.updatedAt,
      title: task.title,
      snippet: task.description ? task.description.slice(0, 96) : `${projectName} 업무 항목`,
      fullText: task.description || task.title,
      hasPrivateContent: hasPrivateContent(task.description),
    });

    if (task.issueNote.trim()) {
      items.push({
        id: `obs-issue-${task.id}`,
        kind: 'issue',
        taskId: task.id,
        projectId: task.projectId,
        projectName,
        projectSwatch,
        date: task.updatedAt.slice(0, 10),
        timestamp: task.updatedAt,
        title: `${task.title}: 이슈 및 협조 메모`,
        snippet: task.issueNote.slice(0, 96),
        fullText: task.issueNote,
        hasPrivateContent: hasPrivateContent(task.issueNote),
      });
    }

    for (const log of task.logs) {
      items.push({
        id: `obs-log-${log.id}`,
        kind: 'log',
        taskId: task.id,
        projectId: task.projectId,
        projectName,
        projectSwatch,
        date: log.date,
        timestamp: log.createdAt || `${log.date}T09:00:00.000Z`,
        title: task.title,
        snippet: log.content.slice(0, 96),
        fullText: log.content,
        hasPrivateContent: hasPrivateContent(log.content),
      });
    }

    for (const link of task.links) {
      items.push({
        id: `obs-link-${link.id}`,
        kind: 'link',
        taskId: task.id,
        projectId: task.projectId,
        projectName,
        projectSwatch,
        date: task.updatedAt.slice(0, 10),
        timestamp: task.updatedAt,
        title: `${link.label} (${task.title})`,
        snippet: link.url,
        fullText: `${link.label}\n${link.url}`,
        hasPrivateContent: false,
        url: link.url,
      });
    }
  }

  return items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.timestamp.localeCompare(a.timestamp);
  });
}

export function searchMemoryIndex(
  observations: MemoryObservation[],
  query: string,
  kindFilter: MemoryRecordKind | 'all' = 'all',
  limit = 24,
): MemoryObservation[] {
  const normalized = query.trim().toLowerCase();
  const terms = normalized ? normalized.split(/\s+/).filter(Boolean) : [];

  const filtered = observations.filter((obs) => {
    if (kindFilter !== 'all' && obs.kind !== kindFilter) return false;
    if (terms.length === 0) return true;
    const haystack = `${obs.title} ${obs.projectName} ${obs.fullText} ${obs.date} ${obs.url ?? ''}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });

  if (terms.length === 0) {
    return filtered.slice(0, limit);
  }

  const score = (obs: MemoryObservation): number => {
    let points = 0;
    const lowerTitle = obs.title.toLowerCase();
    for (const term of terms) {
      if (lowerTitle.includes(term)) points += 3;
      if (obs.projectName.toLowerCase().includes(term)) points += 2;
      if (obs.fullText.toLowerCase().includes(term)) points += 1;
    }
    if (obs.kind === 'log') points += 0.5;
    return points;
  };

  return filtered.sort((a, b) => score(b) - score(a) || b.date.localeCompare(a.date)).slice(0, limit);
}

export function getMemoryTimeline(
  observations: MemoryObservation[],
  anchorId: string,
  radius = 3,
): { before: MemoryObservation[]; anchor: MemoryObservation | null; after: MemoryObservation[] } {
  // Observations are sorted newest-first; reverse for chronological display
  const chronological = [...observations].reverse();
  const idx = chronological.findIndex((o) => o.id === anchorId);
  if (idx === -1) {
    return { before: [], anchor: null, after: [] };
  }
  const start = Math.max(0, idx - radius);
  const end = Math.min(chronological.length, idx + radius + 1);
  return {
    before: chronological.slice(start, idx),
    anchor: chronological[idx],
    after: chronological.slice(idx + 1, end),
  };
}

export const MEMORY_KIND_LABEL: Record<MemoryRecordKind, string> = {
  task: '업무',
  log: '진척 메모',
  issue: '이슈·협조',
  link: '산출물 링크',
};
