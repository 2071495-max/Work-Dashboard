import { useMemo, useState } from 'react';
import { AlertCircle, Clock, Lock, Plus } from 'lucide-react';
import type { Project, RiskKind, Task } from '../types/work';
import {
  buildAttentionQueue,
  computeOverallStats,
  getProjectProgress,
  PRIORITY_META,
  RISK_META,
  STATUS_META,
} from '../lib/progress';
import { formatDday, formatFullKoreanDate, formatKoreanDate, todayIso } from '../lib/date';
import { hasPrivateContent, stripPrivateContent } from '../lib/privacy';
import { ProjectProgressChart, StatusDistributionBar } from './Charts';

interface OverviewViewProps {
  projects: Project[];
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
  onJumpToProject: (projectId: string) => void;
  onCreateTask: () => void;
  onCreateProject: () => void;
  onOpenReport: () => void;
}

type QueueFilter = 'all' | RiskKind;

export function OverviewView({
  projects,
  tasks,
  onSelectTask,
  onJumpToProject,
  onCreateTask,
  onCreateProject,
  onOpenReport,
}: OverviewViewProps) {
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const today = todayIso();

  const stats = useMemo(() => computeOverallStats(projects, tasks, today), [projects, tasks, today]);
  const attentionQueue = useMemo(() => buildAttentionQueue(projects, tasks, today), [projects, tasks, today]);

  const filteredQueue = useMemo(() => {
    if (queueFilter === 'all') return attentionQueue;
    return attentionQueue.filter((item) => item.risks.includes(queueFilter));
  }, [attentionQueue, queueFilter]);

  const activeProjects = useMemo(() => projects.filter((p) => p.status === 'active'), [projects]);

  const recentLogs = useMemo(() => {
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const rows: {
      id: string;
      date: string;
      taskId: string;
      taskTitle: string;
      projectName: string;
      content: string;
      isPrivate: boolean;
    }[] = [];

    for (const task of tasks) {
      if (task.isArchived) continue;
      const projectName = projectMap.get(task.projectId)?.name ?? '미분류';
      for (const log of task.logs) {
        rows.push({
          id: log.id,
          date: log.date,
          taskId: task.id,
          taskTitle: task.title,
          projectName,
          content: log.content,
          isPrivate: hasPrivateContent(log.content),
        });
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  }, [projects, tasks]);

  if (activeProjects.length === 0 && tasks.length === 0) {
    return (
      <section className="sheet state-panel" aria-label="빈 대시보드 안내">
        <h1>업무 정리를 시작할 준비가 되었습니다</h1>
        <p className="state-panel__desc">
          아직 등록된 프로젝트와 업무가 없습니다. 첫 프로젝트를 만들면 진척률 집계, 주의 알림, 캘린더와 상사 보고서가 자동으로 구성됩니다.
        </p>
        <div className="page-head__actions">
          <button type="button" className="btn btn--primary" onClick={onCreateProject}>
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span>첫 프로젝트 만들기</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div>
      <div className="page-head">
        <div className="page-head__titles">
          <h1>업무 진척도 현황</h1>
          <p className="page-head__sub">
            기준일 <span className="fig">{formatFullKoreanDate(today)}</span>, 활성 프로젝트{' '}
            <span className="fig">{stats.activeProjects}</span>개와 업무{' '}
            <span className="fig">{stats.total}</span>건을 집계했습니다.
          </p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn--stock" onClick={onOpenReport}>
            <span>보고서 작성</span>
          </button>
          <button type="button" className="btn btn--primary" onClick={onCreateTask}>
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span>새 업무 등록</span>
          </button>
        </div>
      </div>

      {/* Hairline-parted tabular stat strip (Hallmark craft.md + data-viz.md) */}
      <section className="stat-strip" aria-label="핵심 지표 요약">
        <div className="stat-cell">
          <span className="stat-cell__label">전체 평균 진척률</span>
          <span className="stat-cell__value stat-cell__value--coral fig">{stats.avgProgress}%</span>
          <span className="stat-cell__note">활성 업무 {stats.total}건 평균</span>
        </div>
        <div className="stat-cell">
          <span className="stat-cell__label">진행 및 완료</span>
          <span className="stat-cell__value fig">
            {stats.inProgress} / {stats.done}
          </span>
          <span className="stat-cell__note">예정 {stats.todo}건, 보류 {stats.onHold}건</span>
        </div>
        <div className="stat-cell">
          <span className="stat-cell__label">일정 주의 (지연·임박)</span>
          <span className="stat-cell__value fig">{stats.overdue + stats.dueSoon}건</span>
          <span className="stat-cell__note">
            마감 초과 {stats.overdue}건, D-3 임박 {stats.dueSoon}건
          </span>
        </div>
        <div className="stat-cell">
          <span className="stat-cell__label">이슈 및 의사결정</span>
          <span className="stat-cell__value fig">{stats.hasIssues}건</span>
          <span className="stat-cell__note">
            의사결정 필요 {stats.needsDecision}건, 7일 미갱신 {stats.stale}건
          </span>
        </div>
      </section>

      <div className="overview-grid">
        <div className="overview-stack">
          {/* Signature object: Attention Queue ("지금 확인할 업무 큐") */}
          <section aria-label="지금 확인할 업무 큐">
            <div className="section-head">
              <h2>지금 확인할 업무</h2>
              <div className="groove" role="group" aria-label="주의 항목 필터">
                {(
                  [
                    { id: 'all', label: `전체 ${attentionQueue.length}` },
                    { id: 'overdue', label: `지연 ${stats.overdue}` },
                    { id: 'due_soon', label: `D-3 ${stats.dueSoon}` },
                    { id: 'decision', label: `의사결정 ${stats.needsDecision}` },
                    { id: 'stale', label: `미갱신 ${stats.stale}` },
                  ] as { id: QueueFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className="groove__btn"
                    aria-pressed={queueFilter === tab.id}
                    onClick={() => setQueueFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sheet sheet--flush">
              {filteredQueue.length === 0 ? (
                <div className="state-panel">
                  <p className="state-panel__desc">
                    선택한 조건에 해당하는 지연·이슈·미갱신 업무가 없습니다.
                  </p>
                </div>
              ) : (
                <div>
                  {filteredQueue.map((item) => {
                    const dday = formatDday(item.task.dueDate, today);
                    return (
                      <div
                        key={item.task.id}
                        className="ledger-row"
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectTask(item.task.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectTask(item.task.id);
                          }
                        }}
                      >
                        <div className="ledger-row__main">
                          <div className="ledger-row__title-line">
                            <span
                              className={`swatch-dot swatch--${item.projectSwatch}`}
                              aria-hidden="true"
                            />
                            <span className="ledger-row__title">{item.task.title}</span>
                          </div>
                          <div className="ledger-row__sub">
                            <span>{item.projectName}</span>
                            <span>{STATUS_META[item.task.status].label}</span>
                            <span>우선순위 {PRIORITY_META[item.task.priority].label}</span>
                            {item.task.dueDate ? (
                              <span className="fig">
                                {formatKoreanDate(item.task.dueDate)} ({dday.label})
                              </span>
                            ) : null}
                            {item.risks.includes('stale') ? (
                              <span className="fig">
                                <Clock size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                                {item.daysSinceUpdate}일 전 갱신
                              </span>
                            ) : null}
                          </div>
                          {item.task.issueNote.trim() ? (
                            <div className="ledger-row__issue">
                              <AlertCircle size={13} aria-hidden="true" />
                              <span>
                                {stripPrivateContent(item.task.issueNote).slice(0, 110) || '비공개 이슈 메모가 기록되어 있습니다.'}
                              </span>
                            </div>
                          ) : null}
                        </div>

                        <div className="ledger-row__right">
                          {item.risks.slice(0, 2).map((risk) => (
                            <span key={risk} className={`tag tag--${RISK_META[risk].tone}`}>
                              {RISK_META[risk].label}
                            </span>
                          ))}
                          <span className="fig" style={{ minWidth: '40px', textAlign: 'right' }}>
                            {item.effectiveProgress}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Focus Areas (Projects Summary) */}
          <section aria-label="프로젝트별 집중 영역">
            <div className="section-head">
              <h2>프로젝트별 진행 현황</h2>
              <button type="button" className="btn btn--quiet" onClick={onCreateProject}>
                <Plus size={14} strokeWidth={2} aria-hidden="true" />
                <span>프로젝트 추가</span>
              </button>
            </div>
            <div className="well">
              <div className="focus-list">
                {activeProjects.map((project) => {
                  const pStats = getProjectProgress(project.id, tasks);
                  return (
                    <div key={project.id} className="focus-item">
                      <div className="focus-item__head">
                        <button
                          type="button"
                          className="focus-item__title"
                          onClick={() => onJumpToProject(project.id)}
                        >
                          <span className={`swatch-dot swatch--${project.swatch}`} aria-hidden="true" />
                          <span>{project.name}</span>
                        </button>
                        <span className="fig">{pStats.progress}%</span>
                      </div>
                      {project.description ? (
                        <p className="focus-item__desc">{project.description}</p>
                      ) : null}
                      <div className="bar-track" aria-hidden="true">
                        <div
                          className={`bar-fill ${pStats.progress === 100 ? 'bar-fill--done' : ''}`}
                          style={{ transform: `scaleX(${pStats.progress / 100})` }}
                        />
                      </div>
                      <div className="focus-item__meta">
                        <span className="fig">
                          완료 {pStats.doneTasks} / 전체 {pStats.totalTasks}건
                        </span>
                        <span>
                          {pStats.issueTasks > 0 ? `이슈 ${pStats.issueTasks}건` : '정상 진행'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        <div className="overview-stack">
          {/* Project horizontal bar chart */}
          <section className="sheet" aria-label="프로젝트 진척 막대 차트">
            <div className="section-head">
              <h2>프로젝트별 달성률</h2>
              <span className="section-head__meta">체크리스트·수동 집계</span>
            </div>
            <ProjectProgressChart
              projects={projects}
              tasks={tasks}
              onSelectProject={onJumpToProject}
            />
          </section>

          {/* Status distribution stacked bar */}
          <section className="sheet" aria-label="업무 상태 분포">
            <div className="section-head">
              <h2>업무 상태 분포</h2>
              <span className="section-head__meta fig">총 {stats.total}건</span>
            </div>
            <StatusDistributionBar
              done={stats.done}
              inProgress={stats.pureInProgress}
              review={stats.review}
              todo={stats.todo}
              onHold={stats.onHold}
            />
          </section>

          {/* Recent Activity Timeline (Claude-Mem Build Story style) */}
          <section className="well" aria-label="최근 진척 메모 타임라인">
            <div className="section-head">
              <h2>최근 진척 메모</h2>
              <span className="section-head__meta">업무별 기록 이력</span>
            </div>
            {recentLogs.length === 0 ? (
              <p className="field-help">
                아직 기록된 진척 메모가 없습니다. 업무를 클릭해 오늘 진행한 내용을 한 줄 남겨 보세요.
              </p>
            ) : (
              <div className="timeline-list">
                {recentLogs.map((entry) => (
                  <div key={entry.id} className="timeline-entry">
                    <span className="timeline-entry__date fig">{entry.date}</span>
                    <div className="timeline-entry__body">
                      <button
                        type="button"
                        className="timeline-entry__task"
                        onClick={() => onSelectTask(entry.taskId)}
                      >
                        [{entry.projectName}] {entry.taskTitle}
                      </button>
                      <p className="timeline-entry__text">{entry.content}</p>
                      {entry.isPrivate ? (
                        <span className="field-help">
                          <Lock size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                          비공개 구간 포함 (보고서 자동 제외)
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
