export type ProjectSwatch = 'coral' | 'forest' | 'slate' | 'ochre' | 'plum' | 'teal';

export type ProjectStatus = 'active' | 'archived';

export interface Project {
  id: string;
  name: string;
  description: string;
  swatch: ProjectSwatch;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'on_hold' | 'done';

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export type ProgressMode = 'auto' | 'manual';

export type RecurrenceKind = 'none' | 'weekly' | 'monthly';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface ProgressLog {
  id: string;
  date: string; // YYYY-MM-DD
  content: string;
  createdAt: string;
}

export interface ResourceLink {
  id: string;
  label: string;
  url: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  startDate: string; // YYYY-MM-DD or ''
  dueDate: string; // YYYY-MM-DD or ''
  progress: number; // 0..100 (stored value, overridden by subtask ratio when progressMode==='auto' && subtasks.length>0)
  progressMode: ProgressMode;
  subtasks: Subtask[];
  issueNote: string;
  needsDecision: boolean;
  logs: ProgressLog[];
  links: ResourceLink[];
  recurrence: RecurrenceKind;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskTemplate {
  id: string;
  name: string;
  projectId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  recurrence: RecurrenceKind;
  subtasks: string[];
  links: Omit<ResourceLink, 'id'>[];
  createdAt: string;
}

export interface AppData {
  schemaVersion: number;
  isSampleData: boolean;
  projects: Project[];
  tasks: Task[];
  templates: TaskTemplate[];
  lastUpdatedAt: string;
}

export type ActiveTab = 'overview' | 'workspace' | 'calendar' | 'report';

export type RiskKind = 'overdue' | 'due_soon' | 'stale' | 'decision' | 'blocked';

export interface TaskRiskSummary {
  task: Task;
  projectName: string;
  projectSwatch: ProjectSwatch;
  effectiveProgress: number;
  risks: RiskKind[];
  daysUntilDue: number | null;
  daysSinceUpdate: number;
}

export type ReportPeriodPreset = 'this_week' | 'last_week' | 'this_month' | 'custom';

export type ReportFormat = 'plain' | 'markdown';

export type MemoryRecordKind = 'task' | 'log' | 'issue' | 'link';

export interface MemoryObservation {
  id: string;
  kind: MemoryRecordKind;
  taskId: string;
  projectId: string;
  projectName: string;
  projectSwatch: ProjectSwatch;
  date: string; // YYYY-MM-DD
  timestamp: string;
  title: string;
  snippet: string;
  fullText: string;
  hasPrivateContent: boolean;
  url?: string;
}
