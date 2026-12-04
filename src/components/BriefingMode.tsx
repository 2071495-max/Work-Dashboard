import { useEffect, useMemo } from 'react';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import type { Project, Task } from '../types/work';
import { computeOverallStats, getEffectiveProgress, STATUS_META } from '../lib/progress';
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

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onExit]);

  const stats = useMemo(() => computeOverallStats(projects, tasks, today), [projects, tasks, today]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const activeProjectIds = useMemo(
    () => new Set(projects.filter((p) => p.status === 'active').map((p) => p.id)),
    [projects],
  );

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.isArchived && activeProjectIds.has(t.projectId)),
    [tasks, activeProjectIds],
  );

  const decisionAndIssueTasks = useMemo(
    () =>
      activeTasks.filter(
        (t) => t.status !== 'done' && (t.needsDecision || t.status === 'on_hold' || stripPrivateContent(t.issueNote).length > 0),
      ),
    [activeTasks],
  );

  const recentPublicUpdates = useMemo(() => {
    const rows: { id: string; date: string; projectName: string; taskTitle: string; content: string }[] = [];
    for (const task of activeTasks) {
      const projectName = projectMap.get(task.projectId)?.name ?? '미분류';
      for (const log of task.logs) {
        const clean = stripPrivateContent(log.content);
        if (!clean) continue;
        rows.push({
          id: log.id,
          date: log.date,
          projectName,
          taskTitle: task.title,
          content: clean,
        });
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [activeTasks, projectMap]);

  return (
    <div className="briefing-shell">
      <div className="briefing-container">
        <header className="briefing-header">
          <div className="page-head__titles">
            <h1>업무 진척도 브리핑</h1>
            <p className="page-head__sub">
              보고 기준일 <span className="fig">{formatFullKoreanDate(today)}</span> (비공개 메모 자동 제외)
            </p>
          </div>
          <div className="page-head__actions">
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
            <ProjectProgressChart projects={projects} tasks={tasks} />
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
                    <div key={task.id} className="ledger-row" style={{ cursor: 'default' }}>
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
                    <span className="timeline-entry__task" style={{ cursor: 'default' }}>
                      [{row.projectName}] {row.taskTitle}
                    </span>
                    <p className="timeline-entry__text">{row.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
