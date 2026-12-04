import { describe, expect, it } from 'vitest';
import { getEffectiveProgress, getProjectProgress, evaluateTaskRisks, buildAttentionQueue } from '../progress';
import { stripPrivateContent, countPrivateSegments, hasPrivateContent } from '../privacy';
import { buildMemoryObservations, searchMemoryIndex, getMemoryTimeline } from '../memory';
import { aggregateManagerReport, formatReportText } from '../report';
import { getNextRecurrenceDates } from '../date';
import { createSampleAppData } from '../seed';
import type { Task } from '../../types/work';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't-1',
    projectId: 'p-1',
    title: '테스트 업무',
    description: '',
    status: 'in_progress',
    priority: 'medium',
    startDate: '2026-12-01',
    dueDate: '2026-12-10',
    progress: 35,
    progressMode: 'auto',
    subtasks: [],
    issueNote: '',
    needsDecision: false,
    logs: [],
    links: [],
    recurrence: 'none',
    isArchived: false,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-03T09:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

describe('Hybrid progress & project rollup', () => {
  it('computes subtask ratio in auto mode when subtasks exist', () => {
    const task = makeTask({
      progress: 10,
      progressMode: 'auto',
      subtasks: [
        { id: 's1', title: 'A', done: true },
        { id: 's2', title: 'B', done: true },
        { id: 's3', title: 'C', done: false },
      ],
    });
    expect(getEffectiveProgress(task)).toBe(67);
  });

  it('respects manual override even when subtasks exist', () => {
    const task = makeTask({
      progress: 45,
      progressMode: 'manual',
      subtasks: [{ id: 's1', title: 'A', done: true }],
    });
    expect(getEffectiveProgress(task)).toBe(45);
  });

  it('returns 100 when task status is done', () => {
    const task = makeTask({ status: 'done', progress: 20, progressMode: 'manual' });
    expect(getEffectiveProgress(task)).toBe(100);
  });

  it('excludes archived tasks from project progress rollup', () => {
    const tasks = [
      makeTask({ id: '1', progress: 80, progressMode: 'manual' }),
      makeTask({ id: '2', progress: 40, progressMode: 'manual' }),
      makeTask({ id: '3', progress: 100, status: 'done', isArchived: true }),
    ];
    const stats = getProjectProgress('p-1', tasks);
    expect(stats.totalTasks).toBe(2);
    expect(stats.progress).toBe(60);
  });
});

describe('Risk detection & attention queue', () => {
  it('detects overdue, due_soon, stale, decision, and blocked flags', () => {
    const overdueTask = makeTask({
      dueDate: '2026-12-01',
      updatedAt: '2026-11-20T09:00:00.000Z',
      needsDecision: true,
      issueNote: '타팀 회신 지연',
    });
    const res = evaluateTaskRisks(overdueTask, '2026-12-03');
    expect(res.risks).toContain('overdue');
    expect(res.risks).toContain('stale');
    expect(res.risks).toContain('decision');
    expect(res.risks).toContain('blocked');

    const dueSoonTask = makeTask({ dueDate: '2026-12-05', updatedAt: '2026-12-03T09:00:00.000Z' });
    expect(evaluateTaskRisks(dueSoonTask, '2026-12-03').risks).toEqual(['due_soon']);
  });

  it('orders attention queue with overdue and decision items first', () => {
    const sample = createSampleAppData(new Date('2026-12-03T10:00:00Z'));
    const queue = buildAttentionQueue(sample.projects, sample.tasks, '2026-12-03');
    expect(queue.length).toBeGreaterThanOrEqual(3);
    expect(queue[0].risks).toContain('overdue');
  });
});

describe('Claude-Mem <private> guard & progressive memory search', () => {
  it('strips <private> segments cleanly while counting redactions', () => {
    const raw = '예산안 정리 완료. <private>내부 이견은 내일 오전 조율</private> 추가 검토 예정.';
    expect(hasPrivateContent(raw)).toBe(true);
    expect(countPrivateSegments(raw)).toBe(1);
    expect(stripPrivateContent(raw)).toBe('예산안 정리 완료. 추가 검토 예정.');
  });

  it('indexes observations, searches them, and builds chronological timeline context', () => {
    const sample = createSampleAppData(new Date('2026-12-03T10:00:00Z'));
    const observations = buildMemoryObservations(sample);
    const hits = searchMemoryIndex(observations, 'KPI');
    expect(hits.length).toBeGreaterThan(0);

    const timeline = getMemoryTimeline(observations, hits[0].id, 2);
    expect(timeline.anchor?.id).toBe(hits[0].id);
    expect(timeline.before.length + timeline.after.length).toBeGreaterThan(0);
  });
});

describe('Manager report generator & recurrence', () => {
  it('redacts <private> blocks in both plain and markdown reports', () => {
    const ref = new Date('2026-12-03T10:00:00Z');
    const sample = createSampleAppData(ref);
    const report = aggregateManagerReport(sample.projects, sample.tasks, 'this_week', '', '', ref);
    expect(report.totalPrivateRedacted).toBeGreaterThan(0);

    const plain = formatReportText(report, new Set(), 'plain');
    const md = formatReportText(report, new Set(), 'markdown');
    expect(plain).not.toContain('<private>');
    expect(plain).not.toContain('내일 오전 사전 조율');
    expect(md).toContain('# 업무 진척도 보고');
    expect(md).not.toContain('<private>');
  });

  it('shifts dates by 7 days for weekly and 1 month for monthly recurrence', () => {
    expect(getNextRecurrenceDates('2026-12-01', '2026-12-04', 'weekly')).toEqual({
      startDate: '2026-12-08',
      dueDate: '2026-12-11',
    });
    expect(getNextRecurrenceDates('2026-01-31', '2026-01-31', 'monthly')).toEqual({
      startDate: '2026-02-28',
      dueDate: '2026-02-28',
    });
  });
});

import {
  clearTempTaskDraft,
  evaluateBackupReminder,
  hasTaskDraftChanges,
  loadTempTaskDraft,
  mergePendingTaskInputs,
  saveTempTaskDraft,
} from '../draftGuard';
import { sortTasks } from '../progress';

describe('Task draft data-loss guard & auto-recovery', () => {
  it('detects dirty state on field edits and pending sub-inputs', () => {
    const base = makeTask();
    const emptyPending = { subtask: '', log: '', linkLabel: '', linkUrl: '' };
    expect(hasTaskDraftChanges(base, { ...base }, emptyPending)).toBe(false);
    expect(hasTaskDraftChanges(base, { ...base, title: '수정됨' }, emptyPending)).toBe(true);
    expect(hasTaskDraftChanges(base, { ...base }, { ...emptyPending, subtask: '체크 항목' })).toBe(true);
  });

  it('auto-merges pending subtask, log, and link on save', () => {
    const base = makeTask();
    const merged = mergePendingTaskInputs(base, {
      subtask: '장비 점검 체크',
      logDate: '2026-12-04',
      log: 'PM 사전 준비 완료',
      linkLabel: '점검표',
      linkUrl: 'example.com/pm-check',
    });
    expect(merged.subtasks).toHaveLength(1);
    expect(merged.subtasks[0].title).toBe('장비 점검 체크');
    expect(merged.logs).toHaveLength(1);
    expect(merged.logs[0].content).toBe('PM 사전 준비 완료');
    expect(merged.links).toHaveLength(1);
    expect(merged.links[0].url).toBe('https://example.com/pm-check');
  });

  it('persists, recovers, and clears temporary drafts in localStorage', () => {
    const base = makeTask({ title: '임시 저장 업무' });
    saveTempTaskDraft({
      taskId: base.id,
      isNew: true,
      draft: base,
      pending: { subtask: '세부항목', logDate: '2026-12-04', log: '', linkLabel: '', linkUrl: '' },
      savedAt: '2026-12-04T00:00:00.000Z',
    });
    const loaded = loadTempTaskDraft();
    expect(loaded?.draft.title).toBe('임시 저장 업무');
    expect(loaded?.pending.subtask).toBe('세부항목');
    clearTempTaskDraft();
    expect(loadTempTaskDraft()).toBeNull();
  });

  it('triggers 7-day backup reminder only for real unsnoozed data past threshold', () => {
    expect(
      evaluateBackupReminder({
        isSampleData: true,
        taskCount: 5,
        lastBackupDate: '2026-11-01',
        firstEditDate: '2026-11-01',
        snoozedDate: null,
        today: '2026-12-04',
      }).shouldRemind,
    ).toBe(false);

    expect(
      evaluateBackupReminder({
        isSampleData: false,
        taskCount: 3,
        lastBackupDate: '2026-11-25',
        firstEditDate: '2026-11-01',
        snoozedDate: null,
        today: '2026-12-04',
      }),
    ).toEqual({ shouldRemind: true, daysElapsed: 9, hasBackedUpBefore: true });

    expect(
      evaluateBackupReminder({
        isSampleData: false,
        taskCount: 3,
        lastBackupDate: '2026-11-25',
        firstEditDate: '2026-11-01',
        snoozedDate: '2026-12-04',
        today: '2026-12-04',
      }).shouldRemind,
    ).toBe(false);
  });
});

describe('Report filtering, custom headers & task sorting', () => {
  it('filters report by project and interpolates custom header template', () => {
    const ref = new Date('2026-12-03T10:00:00Z');
    const sample = createSampleAppData(ref);
    const scoped = aggregateManagerReport(sample.projects, sample.tasks, 'this_week', '', '', ref, 'prj-plan');
    expect(scoped.projectScopeName).toBe('2027 연간 사업계획 수립');
    expect(scoped.inProgress.every((item) => item.projectName === '2027 연간 사업계획 수립')).toBe(true);

    const text = formatReportText(scoped, new Set(), 'plain', {
      headerTemplate: '[주간보고] 홍길동 / {프로젝트} ({기간})',
      footerNote: '이상 보고드립니다.',
    });
    expect(text).toContain('[주간보고] 홍길동 / 2027 연간 사업계획 수립');
    expect(text).toContain('이상 보고드립니다.');
  });

  it('sorts tasks by dueDate, progressDesc, progressAsc, and updatedAt', () => {
    const t1 = makeTask({ id: 'a', dueDate: '2026-12-10', progress: 20, progressMode: 'manual', updatedAt: '2026-12-01T00:00:00Z' });
    const t2 = makeTask({ id: 'b', dueDate: '2026-12-05', progress: 80, progressMode: 'manual', updatedAt: '2026-12-04T00:00:00Z' });
    expect(sortTasks([t1, t2], 'dueDate').map((t) => t.id)).toEqual(['b', 'a']);
    expect(sortTasks([t1, t2], 'progressDesc').map((t) => t.id)).toEqual(['b', 'a']);
    expect(sortTasks([t1, t2], 'progressAsc').map((t) => t.id)).toEqual(['a', 'b']);
    expect(sortTasks([t1, t2], 'updatedAt').map((t) => t.id)).toEqual(['b', 'a']);
  });
});
