import type { ActiveTab, TaskPriority, TaskStatus } from '../types/work';
import type { TaskSortKey } from './progress';

export interface UrlViewState {
  tab: ActiveTab;
  projectId: string;
  status: TaskStatus | 'all';
  priority: TaskPriority | 'all';
  sort: TaskSortKey;
  riskOnly: boolean;
  showArchived: boolean;
  query: string;
  briefing: boolean;
}

const VALID_TABS: ActiveTab[] = ['overview', 'workspace', 'calendar', 'report'];
const VALID_STATUSES: (TaskStatus | 'all')[] = ['all', 'todo', 'in_progress', 'review', 'on_hold', 'done'];
const VALID_PRIORITIES: (TaskPriority | 'all')[] = ['all', 'urgent', 'high', 'medium', 'low'];
const VALID_SORTS: TaskSortKey[] = ['priority', 'dueDate', 'progressDesc', 'progressAsc', 'updatedAt'];

export function readUrlState(): UrlViewState {
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab') as ActiveTab | null;
  const rawStatus = params.get('status') as (TaskStatus | 'all') | null;
  const rawPriority = params.get('priority') as (TaskPriority | 'all') | null;
  const rawSort = params.get('sort') as TaskSortKey | null;

  return {
    tab: rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'overview',
    projectId: params.get('project') || 'all',
    status: rawStatus && VALID_STATUSES.includes(rawStatus) ? rawStatus : 'all',
    priority: rawPriority && VALID_PRIORITIES.includes(rawPriority) ? rawPriority : 'all',
    sort: rawSort && VALID_SORTS.includes(rawSort) ? rawSort : 'priority',
    riskOnly: params.get('risk') === '1',
    showArchived: params.get('archived') === '1',
    query: params.get('q') || '',
    briefing: params.get('briefing') === '1',
  };
}

export function writeUrlState(state: UrlViewState): void {
  const params = new URLSearchParams();
  if (state.tab !== 'overview') params.set('tab', state.tab);
  if (state.projectId !== 'all') params.set('project', state.projectId);
  if (state.status !== 'all') params.set('status', state.status);
  if (state.priority !== 'all') params.set('priority', state.priority);
  if (state.sort !== 'priority') params.set('sort', state.sort);
  if (state.riskOnly) params.set('risk', '1');
  if (state.showArchived) params.set('archived', '1');
  if (state.query.trim()) params.set('q', state.query.trim());
  if (state.briefing) params.set('briefing', '1');

  const queryString = params.toString();
  const nextUrl = queryString ? `${window.location.pathname}?${queryString}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}
