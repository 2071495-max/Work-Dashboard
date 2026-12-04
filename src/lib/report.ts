import type { Project, ReportFormat, ReportPeriodPreset, Task } from '../types/work';
import { formatKoreanDate, getPeriodRange, isIsoInRange } from './date';
import { countPrivateSegments, stripPrivateContent } from './privacy';
import { getEffectiveProgress, PRIORITY_META, STATUS_META } from './progress';

export interface ReportItem {
  id: string;
  section: 'achievements' | 'inProgress' | 'nextPlans' | 'issues';
  taskId: string;
  projectName: string;
  title: string;
  progress: number;
  statusLabel: string;
  dueDate: string;
  summary: string;
  needsDecision: boolean;
  privateRedactedCount: number;
}

export interface AggregatedReport {
  periodLabel: string;
  projectScopeName: string | null;
  start: string;
  end: string;
  nextStart: string;
  nextEnd: string;
  achievements: ReportItem[];
  inProgress: ReportItem[];
  nextPlans: ReportItem[];
  issues: ReportItem[];
  totalPrivateRedacted: number;
}

export interface ReportHeaderConfig {
  headerTemplate: string;
  footerNote: string;
}

const REPORT_HEADER_STORAGE_KEY = 'wd-report-header-config-v1';

export const DEFAULT_REPORT_HEADER_CONFIG: ReportHeaderConfig = {
  headerTemplate: '',
  footerNote: '',
};

export function loadReportHeaderConfig(): ReportHeaderConfig {
  try {
    const raw = localStorage.getItem(REPORT_HEADER_STORAGE_KEY);
    if (!raw) return DEFAULT_REPORT_HEADER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ReportHeaderConfig>;
    return {
      headerTemplate: String(parsed.headerTemplate ?? ''),
      footerNote: String(parsed.footerNote ?? ''),
    };
  } catch {
    return DEFAULT_REPORT_HEADER_CONFIG;
  }
}

export function saveReportHeaderConfig(config: ReportHeaderConfig): void {
  try {
    localStorage.setItem(REPORT_HEADER_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function aggregateManagerReport(
  projects: Project[],
  tasks: Task[],
  preset: ReportPeriodPreset,
  customStart: string,
  customEnd: string,
  reference: Date = new Date(),
  projectIdFilter: string = 'all',
): AggregatedReport {
  const period = getPeriodRange(preset, customStart, customEnd, reference);
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const activeProjectIds = new Set(projects.filter((p) => p.status === 'active').map((p) => p.id));

  const projectScopeName =
    projectIdFilter !== 'all' ? (projectMap.get(projectIdFilter)?.name ?? null) : null;

  const activeTasks = tasks.filter(
    (t) =>
      !t.isArchived &&
      activeProjectIds.has(t.projectId) &&
      (projectIdFilter === 'all' || t.projectId === projectIdFilter),
  );

  const achievements: ReportItem[] = [];
  const inProgress: ReportItem[] = [];
  const nextPlans: ReportItem[] = [];
  const issues: ReportItem[] = [];
  let totalPrivateRedacted = 0;

  for (const task of activeTasks) {
    const projectName = projectMap.get(task.projectId)?.name ?? '미분류';
    const progress = getEffectiveProgress(task);
    const statusLabel = STATUS_META[task.status].label;

    const periodLogs = task.logs
      .filter((log) => isIsoInRange(log.date, period.start, period.end))
      .sort((a, b) => a.date.localeCompare(b.date));

    const completedInPeriod =
      task.status === 'done' &&
      Boolean(task.completedAt && isIsoInRange(task.completedAt.slice(0, 10), period.start, period.end));

    // 1. 금주(기간 내) 주요 실적
    if (completedInPeriod || periodLogs.length > 0) {
      let redacted = 0;
      const sanitizedLogs: string[] = [];
      for (const log of periodLogs) {
        redacted += countPrivateSegments(log.content);
        const clean = stripPrivateContent(log.content);
        if (clean) {
          sanitizedLogs.push(`${formatKoreanDate(log.date)}: ${clean}`);
        }
      }
      totalPrivateRedacted += redacted;

      const summary =
        sanitizedLogs.length > 0
          ? sanitizedLogs.join(' / ')
          : completedInPeriod
            ? '기간 내 완료 처리'
            : '';

      if (completedInPeriod || summary) {
        achievements.push({
          id: `ach-${task.id}`,
          section: 'achievements',
          taskId: task.id,
          projectName,
          title: task.title,
          progress,
          statusLabel,
          dueDate: task.dueDate,
          summary,
          needsDecision: task.needsDecision,
          privateRedactedCount: redacted,
        });
      }
    }

    // 2. 진행 중 업무 현황
    if (task.status === 'in_progress' || task.status === 'review') {
      const latestLog = [...task.logs].sort((a, b) => b.date.localeCompare(a.date))[0];
      let redacted = 0;
      let summary = '';
      if (latestLog) {
        redacted = countPrivateSegments(latestLog.content);
        summary = stripPrivateContent(latestLog.content);
      } else if (task.description) {
        redacted = countPrivateSegments(task.description);
        summary = stripPrivateContent(task.description);
      }
      totalPrivateRedacted += redacted;
      inProgress.push({
        id: `prog-${task.id}`,
        section: 'inProgress',
        taskId: task.id,
        projectName,
        title: task.title,
        progress,
        statusLabel,
        dueDate: task.dueDate,
        summary,
        needsDecision: task.needsDecision,
        privateRedactedCount: redacted,
      });
    }

    // 3. 차주(다음 기간) 계획
    const dueNextPeriod = Boolean(task.dueDate && isIsoInRange(task.dueDate, period.nextStart, period.nextEnd));
    const startsNextPeriod = Boolean(task.startDate && isIsoInRange(task.startDate, period.nextStart, period.nextEnd));
    if (task.status !== 'done' && (task.status === 'todo' || dueNextPeriod || startsNextPeriod)) {
      const redacted = countPrivateSegments(task.description);
      const cleanDesc = stripPrivateContent(task.description);
      totalPrivateRedacted += redacted;
      nextPlans.push({
        id: `next-${task.id}`,
        section: 'nextPlans',
        taskId: task.id,
        projectName,
        title: task.title,
        progress,
        statusLabel,
        dueDate: task.dueDate,
        summary: cleanDesc || `우선순위: ${PRIORITY_META[task.priority].label}`,
        needsDecision: task.needsDecision,
        privateRedactedCount: redacted,
      });
    }

    // 4. 이슈·리스크 및 협조 요청
    if (task.status !== 'done' && (task.needsDecision || task.status === 'on_hold' || task.issueNote.trim().length > 0)) {
      const redacted = countPrivateSegments(task.issueNote);
      const cleanIssue = stripPrivateContent(task.issueNote);
      totalPrivateRedacted += redacted;
      if (cleanIssue || task.needsDecision || task.status === 'on_hold') {
        issues.push({
          id: `iss-${task.id}`,
          section: 'issues',
          taskId: task.id,
          projectName,
          title: task.title,
          progress,
          statusLabel,
          dueDate: task.dueDate,
          summary: cleanIssue || (task.needsDecision ? '상사 검토 및 의사결정 필요' : '현재 보류 상태'),
          needsDecision: task.needsDecision,
          privateRedactedCount: redacted,
        });
      }
    }
  }

  return {
    periodLabel: period.label,
    projectScopeName,
    start: period.start,
    end: period.end,
    nextStart: period.nextStart,
    nextEnd: period.nextEnd,
    achievements,
    inProgress,
    nextPlans,
    issues,
    totalPrivateRedacted,
  };
}

function resolveHeaderLine(
  report: AggregatedReport,
  format: ReportFormat,
  headerTemplate?: string,
): string {
  const scopeLabel = report.projectScopeName ?? '전체 프로젝트';
  const trimmed = headerTemplate?.trim() ?? '';
  if (trimmed) {
    const interpolated = trimmed
      .replace(/\{기간\}/g, report.periodLabel)
      .replace(/\{프로젝트\}/g, scopeLabel);
    if (format === 'markdown') {
      return interpolated.startsWith('#') ? interpolated : `# ${interpolated}`;
    }
    return interpolated;
  }

  const scopeSuffix = report.projectScopeName ? ` - ${report.projectScopeName}` : '';
  if (format === 'markdown') {
    return `# 업무 진척도 보고${scopeSuffix} (${report.periodLabel})`;
  }
  return `[업무 진척도 보고${scopeSuffix}] ${report.periodLabel}`;
}

export function formatReportText(
  report: AggregatedReport,
  excludedIds: Set<string>,
  format: ReportFormat,
  headerConfig?: ReportHeaderConfig,
): string {
  const pick = (items: ReportItem[]) => items.filter((item) => !excludedIds.has(item.id));
  const ach = pick(report.achievements);
  const prog = pick(report.inProgress);
  const next = pick(report.nextPlans);
  const iss = pick(report.issues);

  const lines: string[] = [];
  lines.push(resolveHeaderLine(report, format, headerConfig?.headerTemplate));
  lines.push('');

  if (format === 'markdown') {
    lines.push('## 1. 주요 실적');
    if (ach.length === 0) {
      lines.push('- 해당 기간 기록된 주요 실적이 없습니다.');
    } else {
      for (const item of ach) {
        const detail = item.summary ? ` (${item.summary})` : '';
        lines.push(`- **[${item.projectName}]** ${item.title} [${item.statusLabel}, ${item.progress}%]${detail}`);
      }
    }
    lines.push('');

    lines.push('## 2. 진행 중 업무 현황');
    if (prog.length === 0) {
      lines.push('- 현재 진행 중인 업무가 없습니다.');
    } else {
      for (const item of prog) {
        const due = item.dueDate ? `, 마감 ${formatKoreanDate(item.dueDate)}` : '';
        const note = item.summary ? ` | 최근 내용: ${item.summary}` : '';
        lines.push(`- **[${item.projectName}]** ${item.title} (${item.progress}%, ${item.statusLabel}${due})${note}`);
      }
    }
    lines.push('');

    lines.push('## 3. 다음 기간 계획');
    if (next.length === 0) {
      lines.push('- 예정된 다음 기간 업무가 없습니다.');
    } else {
      for (const item of next) {
        const due = item.dueDate ? ` (마감 ${formatKoreanDate(item.dueDate)})` : '';
        lines.push(`- **[${item.projectName}]** ${item.title}${due}`);
      }
    }
    lines.push('');

    lines.push('## 4. 이슈·리스크 및 협조 요청');
    if (iss.length === 0) {
      lines.push('- 특이 이슈 및 협조 요청 사항 없음');
    } else {
      for (const item of iss) {
        const tag = item.needsDecision ? '[의사결정 필요] ' : '';
        lines.push(`- ${tag}**[${item.projectName}]** ${item.title}: ${item.summary}`);
      }
    }
  } else {
    lines.push('1. 주요 실적');
    if (ach.length === 0) {
      lines.push('  - 해당 기간 기록된 주요 실적이 없습니다.');
    } else {
      for (const item of ach) {
        const detail = item.summary ? ` : ${item.summary}` : '';
        lines.push(`  - [${item.projectName}] ${item.title} (${item.statusLabel}, ${item.progress}%)${detail}`);
      }
    }
    lines.push('');

    lines.push('2. 진행 중 업무 현황');
    if (prog.length === 0) {
      lines.push('  - 현재 진행 중인 업무가 없습니다.');
    } else {
      for (const item of prog) {
        const due = item.dueDate ? `, 마감 ${formatKoreanDate(item.dueDate)}` : '';
        const note = item.summary ? ` | ${item.summary}` : '';
        lines.push(`  - [${item.projectName}] ${item.title} (${item.progress}%, ${item.statusLabel}${due})${note}`);
      }
    }
    lines.push('');

    lines.push('3. 다음 기간 계획');
    if (next.length === 0) {
      lines.push('  - 예정된 다음 기간 업무가 없습니다.');
    } else {
      for (const item of next) {
        const due = item.dueDate ? ` (마감 ${formatKoreanDate(item.dueDate)})` : '';
        lines.push(`  - [${item.projectName}] ${item.title}${due}`);
      }
    }
    lines.push('');

    lines.push('4. 이슈·리스크 및 협조 요청');
    if (iss.length === 0) {
      lines.push('  - 특이 이슈 및 협조 요청 사항 없음');
    } else {
      for (const item of iss) {
        const tag = item.needsDecision ? '[의사결정 필요] ' : '';
        lines.push(`  - ${tag}[${item.projectName}] ${item.title}: ${item.summary}`);
      }
    }
  }

  const footer = headerConfig?.footerNote.trim();
  if (footer) {
    lines.push('');
    lines.push(footer);
  }

  return lines.join('\n');
}
