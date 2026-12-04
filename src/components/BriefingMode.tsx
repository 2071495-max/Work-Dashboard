import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckSquare, ExternalLink, Moon, Square, Sun, X } from 'lucide-react';
import type { Project, Task } from '../types/work';
import { computeOverallStats, getEffectiveProgress, PRIORITY_META, STATUS_META } from '../lib/progress';
import { formatDday, formatFullKoreanDate, formatKoreanDate, todayIso } from '../lib/date';
import { stripPrivateContent } from '../lib/privacy';
import { ProjectProgressChart, StatusDistributionBar } from './Charts';

interface BriefingModeProps {
  projects: Project[];
  tasks: Task[];
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onExit: () => void;
}

export function BriefingMode({
  projects,
  tasks,
  themeMode,
  onToggleTheme,
  onExit,
}: BriefingModeProps) {
  const today = todayIso();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [inspectedTaskId, setInspectedTaskId] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedTaskId) {
          setInspectedTaskId(null);
        } else {
          onExit();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [inspectedTaskId, onExit]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const activeProjects = useMemo(() => projects.filter((p) => p.status === 'active'), [projects]);
  const activeProjectIds = useMemo(() => new Set(activeProjects.map((p) => p.id)), [activeProjects]);

  const scopedProjects = useMemo(
    () => (selectedProjectId === 'all' ? activeProjects : activeProjects.filter((p) => p.id === selectedProjectId)),
    [activeProjects, selectedProjectId],
  );

  const activeTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.isArchived &&
          activeProjectIds.has(t.projectId) &&
          (selectedProjectId === 'all' || t.projectId === selectedProjectId),
      ),
    [tasks, activeProjectIds, selectedProjectId],
  );

  const stats = useMemo(
    () => computeOverallStats(scopedProjects, activeTasks, today),
    [scopedProjects, activeTasks, today],
  );

  const decisionAndIssueTasks = useMemo(
    () =>
      activeTasks.filter(
        (t) =>
          t.status !== 'done' &&
          (t.needsDecision || t.status === 'on_hold' || stripPrivateContent(t.issueNote).length > 0),
      ),
    [activeTasks],
  );

  const recentPublicUpdates = useMemo(() => {
    const rows: {
      id: string;
      taskId: string;
      date: string;
      projectName: string;
      taskTitle: string;
      content: string;
    }[] = [];
    for (const task of activeTasks) {
      const projectName = projectMap.get(task.projectId)?.name ?? '미분류';
      for (const log of task.logs) {
        const clean = stripPrivateContent(log.content);
        if (!clean) continue;
        rows.push({
          id: log.id,
          taskId: task.id,
          date: log.date,
          projectName,
          taskTitle: task.title,
          content: clean,
        });
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [activeTasks, projectMap]);

  const inspectedTask = useMemo(
    () => (inspectedTaskId ? activeTasks.find((t) => t.id === inspectedTaskId) ?? null : null),
    [activeTasks, inspectedTaskId],
  );

  return (
    <div className="briefing-shell">
      <div className="briefing-container">
        <header className="briefing-header">
          <div className="page-head__titles">
            <h1>업무 진척도 브리핑</h1>
            <p className="page-head__sub">
              보고 기준일 <span className="fig">{formatFullKoreanDate(today)}</span> (항목 클릭 시 상세 조회, 비공개 메모 자동 제외)
            </p>
          </div>
          <div className="page-head__actions">
            <select
              className="field"
              style={{ width: 'auto', minWidth: '170px' }}
              aria-label="브리핑 프로젝트 범위 선택"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
            >
              <option value="all">모든 프로젝트</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="briefing-stamp">화면 공유 전용</span>
            <button
              type="button"
              className="btn btn--stock btn--icon"
              onClick={onToggleTheme}
              aria-label={themeMode === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            >
              {themeMode === 'dark' ? (
                <Sun size={16} aria-hidden="true" />
              ) : (
                <Moon size={16} aria-hidden="true" />
              )}
            </button>
            <button type="button" className="btn btn--primary" onClick={onExit}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>브리핑 종료</span>
            </button>
          </div>
        </header>

        <section className="sheet" aria-label="전체 진척 요약">
          <div className="stat-strip" style={{ marginBottom: 'var(--space-lg)' }}>
            <div className="stat-cell">
              <span className="stat-cell__label">전체 평균 진척률</span>
              <span className="stat-cell__value stat-cell__value--coral fig">{stats.avgProgress}%</span>
              <span className="stat-cell__note">활성 업무 {stats.total}건</span>
            </div>
            <div className="stat-cell">
              <span className="stat-cell__label">완료 업무</span>
              <span className="stat-cell__value fig">{stats.done}건</span>
              <span className="stat-cell__note">진행·검토 {stats.inProgress}건</span>
            </div>
            <div className="stat-cell">
              <span className="stat-cell__label">마감 주의</span>
              <span className="stat-cell__value fig">{stats.overdue + stats.dueSoon}건</span>
              <span className="stat-cell__note">지연 {stats.overdue}건, D-3 {stats.dueSoon}건</span>
            </div>
            <div className="stat-cell">
              <span className="stat-cell__label">의사결정·이슈</span>
              <span className="stat-cell__value fig">{decisionAndIssueTasks.length}건</span>
              <span className="stat-cell__note">의사결정 필요 {stats.needsDecision}건</span>
            </div>
          </div>

          <StatusDistributionBar
            done={stats.done}
            inProgress={stats.pureInProgress}
            review={stats.review}
            todo={stats.todo}
            onHold={stats.onHold}
          />
        </section>

        <div className="briefing-grid">
          <section className="sheet" aria-label="프로젝트별 진행 현황">
            <div className="section-head">
              <h2>프로젝트별 달성률</h2>
              <span className="section-head__meta fig">{stats.activeProjects}개 프로젝트</span>
            </div>
            <ProjectProgressChart
              projects={scopedProjects}
              tasks={activeTasks}
              onSelectProject={(pid) =>
                setSelectedProjectId((prev) => (prev === pid ? 'all' : pid))
              }
            />
          </section>

          <section className="sheet" aria-label="의사결정 및 협조 요청 사항">
            <div className="section-head">
              <h2>의사결정 및 협조 필요</h2>
              <span className="section-head__meta fig">{decisionAndIssueTasks.length}건</span>
            </div>
            {decisionAndIssueTasks.length === 0 ? (
              <p className="field-help">현재 보고가 필요한 지연·이슈 또는 의사결정 대기 건이 없습니다.</p>
            ) : (
              <div>
                {decisionAndIssueTasks.map((task) => {
                  const proj = projectMap.get(task.projectId);
                  const cleanIssue = stripPrivateContent(task.issueNote);
                  const dday = formatDday(task.dueDate, today);
                  return (
                    <div
                      key={task.id}
                      className="ledger-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => setInspectedTaskId(task.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectedTaskId(task.id);
                        }
                      }}
                    >
                      <div className="ledger-row__main">
                        <div className="ledger-row__title-line">
                          <span className={`swatch-dot swatch--${proj?.swatch ?? 'coral'}`} aria-hidden="true" />
                          <span className="ledger-row__title">{task.title}</span>
                          {task.needsDecision ? <span className="tag tag--accent">의사결정</span> : null}
                        </div>
                        <span className="ledger-row__sub">
                          {cleanIssue || `${STATUS_META[task.status].label} 상태 확인 필요`}
                        </span>
                      </div>
                      <span className="fig">
                        {task.dueDate ? `${formatKoreanDate(task.dueDate)} (${dday.label})` : `${getEffectiveProgress(task)}%`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Clickable Executive Task Overview */}
        <section className="sheet sheet--flush" aria-label="주요 업무 현황">
          <div className="project-group-head">
            <div className="project-group-head__left">
              <h2>주요 업무 현황</h2>
              <span className="section-head__meta fig">{activeTasks.length}건 (클릭하여 상세 보기)</span>
            </div>
          </div>
          {activeTasks.length === 0 ? (
            <div className="state-panel">
              <p className="state-panel__desc">표시할 활성 업무가 없습니다.</p>
            </div>
          ) : (
            <div>
              {activeTasks.map((task) => {
                const proj = projectMap.get(task.projectId);
                const eff = getEffectiveProgress(task);
                const dday = formatDday(task.dueDate, today);
                const doneSubs = task.subtasks.filter((s) => s.done).length;
                return (
                  <div
                    key={task.id}
                    className="ledger-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => setInspectedTaskId(task.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setInspectedTaskId(task.id);
                      }
                    }}
                  >
                    <div className="ledger-row__main">
                      <div className="ledger-row__title-line">
                        <span className={`swatch-dot swatch--${proj?.swatch ?? 'coral'}`} aria-hidden="true" />
                        <span className="ledger-row__title">{task.title}</span>
                        <span className="tag">{STATUS_META[task.status].label}</span>
                        {task.needsDecision ? <span className="tag tag--accent">의사결정</span> : null}
                      </div>
                      <div className="ledger-row__sub">
                        <span>{proj?.name ?? '미분류'}</span>
                        <span>우선순위 {PRIORITY_META[task.priority].label}</span>
                        {task.subtasks.length > 0 ? (
                          <span className="fig">
                            체크리스트 {doneSubs}/{task.subtasks.length}
                          </span>
                        ) : null}
                        {task.dueDate ? (
                          <span className="fig">
                            마감 {formatKoreanDate(task.dueDate)} ({dday.label})
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="fig" style={{ fontWeight: 600 }}>
                      {eff}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="sheet" aria-label="최근 주요 진행 내역">
          <div className="section-head">
            <h2>최근 주요 진행 내역</h2>
            <span className="section-head__meta">최근 6건 요약</span>
          </div>
          {recentPublicUpdates.length === 0 ? (
            <p className="field-help">기록된 최근 진행 내역이 없습니다.</p>
          ) : (
            <div className="timeline-list">
              {recentPublicUpdates.map((row) => (
                <div key={row.id} className="timeline-entry">
                  <span className="timeline-entry__date fig">{row.date}</span>
                  <div className="timeline-entry__body">
                    <button
                      type="button"
                      className="timeline-entry__task"
                      onClick={() => setInspectedTaskId(row.taskId)}
                    >
                      [{row.projectName}] {row.taskTitle}
                    </button>
                    <p className="timeline-entry__text">{row.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Read-only Briefing Task Detail Modal */}
      {inspectedTask ? (
        <div
          className="overlay overlay--center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="briefing-detail-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setInspectedTaskId(null);
          }}
        >
          <div className="modal">
            <div className="modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', minWidth: 0 }}>
                <span
                  className={`swatch-dot swatch--${projectMap.get(inspectedTask.projectId)?.swatch ?? 'coral'}`}
                  aria-hidden="true"
                />
                <h2 id="briefing-detail-title">{inspectedTask.title}</h2>
              </div>
              <button
                type="button"
                className="btn btn--quiet btn--icon"
                onClick={() => setInspectedTaskId(null)}
                aria-label="상세 창 닫기"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="modal__body">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-xs)', alignItems: 'center' }}>
                <span className="tag">{projectMap.get(inspectedTask.projectId)?.name ?? '미분류'}</span>
                <span className="tag">{STATUS_META[inspectedTask.status].label}</span>
                <span className="tag">우선순위 {PRIORITY_META[inspectedTask.priority].label}</span>
                {inspectedTask.needsDecision ? <span className="tag tag--accent">의사결정 필요</span> : null}
                {inspectedTask.dueDate ? (
                  <span className="tag fig">
                    {inspectedTask.startDate ? `${inspectedTask.startDate} ~ ` : ''}
                    {inspectedTask.dueDate} ({formatDday(inspectedTask.dueDate, today).label})
                  </span>
                ) : null}
              </div>

              <div className="well">
                <div className="section-head" style={{ marginBottom: 'var(--space-xs)' }}>
                  <span className="field-label">현재 진척률</span>
                  <span className="fig" style={{ fontWeight: 600 }}>
                    {getEffectiveProgress(inspectedTask)}%
                  </span>
                </div>
                <div className="bar-track" aria-hidden="true">
                  <div
                    className={`bar-fill ${getEffectiveProgress(inspectedTask) === 100 ? 'bar-fill--done' : ''}`}
                    style={{ transform: `scaleX(${getEffectiveProgress(inspectedTask) / 100})` }}
                  />
                </div>
              </div>

              {stripPrivateContent(inspectedTask.description) ? (
                <div className="field-group">
                  <span className="field-label">업무 개요</span>
                  <p style={{ fontSize: 'var(--text-sm)', whiteSpace: 'pre-wrap' }}>
                    {stripPrivateContent(inspectedTask.description)}
                  </p>
                </div>
              ) : null}

              {stripPrivateContent(inspectedTask.issueNote) ? (
                <div className="well">
                  <span className="field-label">이슈 및 협조 요청</span>
                  <p style={{ fontSize: 'var(--text-sm)', marginTop: 'var(--space-2xs)', whiteSpace: 'pre-wrap' }}>
                    {stripPrivateContent(inspectedTask.issueNote)}
                  </p>
                </div>
              ) : null}

              {inspectedTask.subtasks.length > 0 ? (
                <div className="field-group">
                  <span className="field-label">
                    세부 체크리스트 (
                    <span className="fig">
                      {inspectedTask.subtasks.filter((s) => s.done).length}/{inspectedTask.subtasks.length}
                    </span>
                    )
                  </span>
                  {inspectedTask.subtasks.map((sub) => (
                    <div key={sub.id} className="check-row">
                      <span className="check-row__label" style={{ cursor: 'default' }}>
                        {sub.done ? (
                          <CheckSquare size={15} aria-hidden="true" />
                        ) : (
                          <Square size={15} aria-hidden="true" />
                        )}
                        <span className={sub.done ? 'check-row__done' : ''}>{sub.title}</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {inspectedTask.logs.some((l) => stripPrivateContent(l.content)) ? (
                <div className="field-group">
                  <span className="field-label">진행 이력</span>
                  <div className="timeline-list">
                    {[...inspectedTask.logs]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((log) => {
                        const clean = stripPrivateContent(log.content);
                        if (!clean) return null;
                        return (
                          <div key={log.id} className="timeline-entry">
                            <span className="timeline-entry__date fig">{log.date}</span>
                            <p className="timeline-entry__text">{clean}</p>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ) : null}

              {inspectedTask.links.length > 0 ? (
                <div className="field-group">
                  <span className="field-label">산출물 및 참고 링크</span>
                  {inspectedTask.links.map((lk) => (
                    <a
                      key={lk.id}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-xs)', fontSize: 'var(--text-sm)' }}
                    >
                      <ExternalLink size={13} aria-hidden="true" />
                      <span>{lk.label}</span>
                    </a>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="modal__footer">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setInspectedTaskId(null)}
              >
                <span>닫기</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
