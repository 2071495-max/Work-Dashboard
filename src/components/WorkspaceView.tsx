import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CopyPlus,
  Edit3,
  Link2,
  Plus,
  Repeat,
  Search,
} from 'lucide-react';
import type { Project, Task, TaskPriority, TaskStatus } from '../types/work';
import {
  evaluateTaskRisks,
  getEffectiveProgress,
  getProjectProgress,
  PRIORITY_META,
  RECURRENCE_META,
  STATUS_META,
} from '../lib/progress';
import { formatDday, formatKoreanDate, todayIso } from '../lib/date';

interface WorkspaceViewProps {
  projects: Project[];
  tasks: Task[];
  projectFilter: string;
  statusFilter: TaskStatus | 'all';
  priorityFilter: TaskPriority | 'all';
  riskOnly: boolean;
  showArchived: boolean;
  searchQuery: string;
  onChangeProjectFilter: (id: string) => void;
  onChangeStatusFilter: (status: TaskStatus | 'all') => void;
  onChangePriorityFilter: (priority: TaskPriority | 'all') => void;
  onToggleRiskOnly: () => void;
  onToggleShowArchived: () => void;
  onChangeSearchQuery: (q: string) => void;
  onSelectTask: (taskId: string) => void;
  onQuickUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onQuickUpdateProgress: (taskId: string, progress: number) => void;
  onCreateTask: (defaultProjectId?: string) => void;
  onCreateProject: () => void;
  onEditProject: (project: Project) => void;
  onToggleArchiveProject: (projectId: string) => void;
  onOpenTemplates: () => void;
}

export function WorkspaceView({
  projects,
  tasks,
  projectFilter,
  statusFilter,
  priorityFilter,
  riskOnly,
  showArchived,
  searchQuery,
  onChangeProjectFilter,
  onChangeStatusFilter,
  onChangePriorityFilter,
  onToggleRiskOnly,
  onToggleShowArchived,
  onChangeSearchQuery,
  onSelectTask,
  onQuickUpdateStatus,
  onQuickUpdateProgress,
  onCreateTask,
  onCreateProject,
  onEditProject,
  onToggleArchiveProject,
  onOpenTemplates,
}: WorkspaceViewProps) {
  const [groupByProject, setGroupByProject] = useState(true);
  const today = todayIso();

  const visibleProjects = useMemo(
    () => projects.filter((p) => (showArchived ? p.status === 'archived' : p.status === 'active')),
    [projects, showArchived],
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((task) => {
        const proj = projectMap.get(task.projectId);
        const taskIsArchived = task.isArchived || proj?.status === 'archived';
        if (showArchived ? !taskIsArchived : taskIsArchived) return false;
        if (projectFilter !== 'all' && task.projectId !== projectFilter) return false;
        if (statusFilter !== 'all' && task.status !== statusFilter) return false;
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
        if (riskOnly && evaluateTaskRisks(task, today).risks.length === 0) return false;
        if (q) {
          const hay = `${task.title} ${task.description} ${task.issueNote} ${proj?.name ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        const pDiff = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
        if (pDiff !== 0) return pDiff;
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
      });
  }, [tasks, projectMap, showArchived, projectFilter, statusFilter, priorityFilter, riskOnly, searchQuery, today]);

  const renderTaskTable = (rows: Task[], showProjectCol: boolean) => {
    if (rows.length === 0) {
      return (
        <div className="state-panel">
          <p className="state-panel__desc">표시할 업무가 없습니다.</p>
        </div>
      );
    }

    return (
      <div className="table-scroll">
        <table className="work-table">
          <thead>
            <tr>
              <th>업무명</th>
              {showProjectCol ? <th>프로젝트</th> : null}
              <th>상태</th>
              <th>우선순위</th>
              <th>진척률</th>
              <th>마감일</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((task) => {
              const effProgress = getEffectiveProgress(task);
              const dday = formatDday(task.dueDate, today);
              const { risks } = evaluateTaskRisks(task, today);
              const proj = projectMap.get(task.projectId);
              const completedSubs = task.subtasks.filter((s) => s.done).length;

              return (
                <tr key={task.id}>
                  <td data-label="업무명">
                    <div className="ledger-row__main">
                      <div className="ledger-row__title-line">
                        <button
                          type="button"
                          className="task-title-btn"
                          onClick={() => onSelectTask(task.id)}
                        >
                          <span>{task.title}</span>
                        </button>
                        {task.needsDecision ? (
                          <span className="tag tag--accent">의사결정</span>
                        ) : null}
                        {risks.includes('overdue') ? (
                          <span className="tag tag--error">지연</span>
                        ) : null}
                        {task.recurrence !== 'none' ? (
                          <span className="tag" title={RECURRENCE_META[task.recurrence]}>
                            <Repeat size={11} aria-hidden="true" />
                            <span>{task.recurrence === 'weekly' ? '주간' : '월간'}</span>
                          </span>
                        ) : null}
                      </div>
                      <div className="ledger-row__sub">
                        {task.subtasks.length > 0 ? (
                          <span className="fig">
                            체크리스트 {completedSubs}/{task.subtasks.length}
                          </span>
                        ) : null}
                        {task.logs.length > 0 ? (
                          <span className="fig">진척 메모 {task.logs.length}건</span>
                        ) : null}
                        {task.links.length > 0 ? (
                          <span className="fig">
                            <Link2 size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                            {task.links.length}
                          </span>
                        ) : null}
                        {task.issueNote.trim() ? (
                          <span>
                            <AlertTriangle size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                            이슈 기록됨
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </td>

                  {showProjectCol ? (
                    <td data-label="프로젝트">
                      <span className="chart-row__label">
                        <span className={`swatch-dot swatch--${proj?.swatch ?? 'coral'}`} aria-hidden="true" />
                        <span>{proj?.name ?? '미분류'}</span>
                      </span>
                    </td>
                  ) : null}

                  <td data-label="상태">
                    <select
                      className="inline-select"
                      aria-label={`${task.title} 상태 변경`}
                      value={task.status}
                      onChange={(e) => onQuickUpdateStatus(task.id, e.target.value as TaskStatus)}
                    >
                      {(Object.keys(STATUS_META) as TaskStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td data-label="우선순위">
                    <span
                      className={`tag ${
                        task.priority === 'urgent'
                          ? 'tag--error'
                          : task.priority === 'high'
                            ? 'tag--warning'
                            : ''
                      }`}
                    >
                      {PRIORITY_META[task.priority].label}
                    </span>
                  </td>

                  <td data-label="진척률">
                    <div className="inline-progress">
                      <input
                        type="range"
                        className="inline-slider"
                        min={0}
                        max={100}
                        step={1}
                        value={effProgress}
                        aria-label={`${task.title} 진척률 조절`}
                        onChange={(e) => onQuickUpdateProgress(task.id, Number(e.target.value))}
                      />
                      <span className="fig" style={{ minWidth: '38px', textAlign: 'right' }}>
                        {effProgress}%
                      </span>
                    </div>
                  </td>

                  <td data-label="마감일">
                    <span className="fig">
                      {task.dueDate ? `${formatKoreanDate(task.dueDate)} (${dday.label})` : '미정'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-head__titles">
          <h1>{showArchived ? '보관함 (종료된 프로젝트·업무)' : '프로젝트 및 업무 관리'}</h1>
          <p className="page-head__sub">
            목록에서 상태와 진척률을 바로 수정하거나 업무를 클릭해 체크리스트·이슈·진척 메모를 관리하세요.
          </p>
        </div>

        <div className="page-head__actions">
          <button type="button" className="btn btn--quiet" onClick={onOpenTemplates}>
            <CopyPlus size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>반복 템플릿</span>
          </button>
          <button type="button" className="btn btn--quiet" onClick={onToggleShowArchived}>
            {showArchived ? (
              <ArchiveRestore size={15} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Archive size={15} strokeWidth={1.8} aria-hidden="true" />
            )}
            <span>{showArchived ? '진행 업무 보기' : '보관함'}</span>
          </button>
          <button type="button" className="btn btn--stock" onClick={onCreateProject}>
            <span>새 프로젝트</span>
          </button>
          <button type="button" className="btn btn--primary" onClick={() => onCreateTask(projectFilter !== 'all' ? projectFilter : undefined)}>
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span>새 업무</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar" role="region" aria-label="업무 검색 및 필터">
        <div className="search-wrap">
          <Search size={15} className="search-wrap__icon" aria-hidden="true" />
          <input
            type="search"
            className="field search-wrap__input"
            placeholder="업무명, 설명, 이슈 검색"
            aria-label="업무 검색"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
          />
        </div>

        <select
          className="field"
          aria-label="프로젝트 필터"
          value={projectFilter}
          onChange={(e) => onChangeProjectFilter(e.target.value)}
        >
          <option value="all">모든 프로젝트</option>
          {visibleProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="상태 필터"
          value={statusFilter}
          onChange={(e) => onChangeStatusFilter(e.target.value as TaskStatus | 'all')}
        >
          <option value="all">모든 상태</option>
          {(Object.keys(STATUS_META) as TaskStatus[]).map((st) => (
            <option key={st} value={st}>
              {STATUS_META[st].label}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="우선순위 필터"
          value={priorityFilter}
          onChange={(e) => onChangePriorityFilter(e.target.value as TaskPriority | 'all')}
        >
          <option value="all">모든 우선순위</option>
          {(Object.keys(PRIORITY_META) as TaskPriority[]).map((pr) => (
            <option key={pr} value={pr}>
              {PRIORITY_META[pr].label}
            </option>
          ))}
        </select>

        <div className="page-head__actions">
          <button
            type="button"
            className={`btn ${riskOnly ? 'btn--stock' : 'btn--quiet'}`}
            aria-pressed={riskOnly}
            onClick={onToggleRiskOnly}
          >
            <span>주의 항목만</span>
          </button>

          <div className="groove" role="group" aria-label="보기 방식">
            <button
              type="button"
              className="groove__btn"
              aria-pressed={groupByProject}
              onClick={() => setGroupByProject(true)}
            >
              프로젝트별
            </button>
            <button
              type="button"
              className="groove__btn"
              aria-pressed={!groupByProject}
              onClick={() => setGroupByProject(false)}
            >
              통합 표
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {groupByProject ? (
        <div className="overview-stack">
          {visibleProjects
            .filter((p) => projectFilter === 'all' || p.id === projectFilter)
            .map((project) => {
              const pTasks = filteredTasks.filter((t) => t.projectId === project.id);
              const pStats = getProjectProgress(project.id, tasks);
              if (
                (searchQuery.trim() || statusFilter !== 'all' || priorityFilter !== 'all' || riskOnly) &&
                pTasks.length === 0
              ) {
                return null;
              }
              return (
                <section key={project.id} className="sheet sheet--flush" aria-label={project.name}>
                  <div className="project-group-head">
                    <div className="project-group-head__left">
                      <span className={`swatch-dot swatch--${project.swatch}`} aria-hidden="true" />
                      <h2>{project.name}</h2>
                      <span className="tag fig">{pStats.progress}%</span>
                      <span className="section-head__meta fig">
                        {pTasks.length}건
                      </span>
                    </div>
                    <div className="project-group-head__actions">
                      {!showArchived ? (
                        <button
                          type="button"
                          className="btn btn--quiet"
                          onClick={() => onCreateTask(project.id)}
                        >
                          <Plus size={14} strokeWidth={2} aria-hidden="true" />
                          <span>업무 추가</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn--quiet btn--icon"
                        aria-label={`${project.name} 정보 수정`}
                        title="프로젝트 수정"
                        onClick={() => onEditProject(project)}
                      >
                        <Edit3 size={14} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn--quiet btn--icon"
                        aria-label={project.status === 'archived' ? `${project.name} 복원` : `${project.name} 보관함으로 이동`}
                        title={project.status === 'archived' ? '보관 해제' : '보관함으로 이동'}
                        onClick={() => onToggleArchiveProject(project.id)}
                      >
                        {project.status === 'archived' ? (
                          <ArchiveRestore size={14} strokeWidth={1.8} aria-hidden="true" />
                        ) : (
                          <Archive size={14} strokeWidth={1.8} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  {renderTaskTable(pTasks, false)}
                </section>
              );
            })}

          {visibleProjects.length === 0 ? (
            <div className="sheet state-panel">
              <p className="state-panel__desc">
                {showArchived
                  ? '보관함에 이동된 프로젝트가 없습니다.'
                  : '활성 프로젝트가 없습니다. 새 프로젝트를 만들어 업무를 정리해 보세요.'}
              </p>
              {!showArchived ? (
                <button type="button" className="btn btn--primary" onClick={onCreateProject}>
                  <span>새 프로젝트 만들기</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <section className="sheet sheet--flush" aria-label="전체 업무 통합 표">
          {renderTaskTable(filteredTasks, true)}
        </section>
      )}
    </div>
  );
}
