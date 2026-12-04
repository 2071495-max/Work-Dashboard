import { Fragment, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  Edit3,
  Link2,
  MessageSquarePlus,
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
  sortTasks,
  STATUS_META,
  TASK_SORT_LABELS,
  type TaskSortKey,
} from '../lib/progress';
import { formatDday, formatKoreanDate, todayIso } from '../lib/date';

interface WorkspaceViewProps {
  projects: Project[];
  tasks: Task[];
  projectFilter: string;
  statusFilter: TaskStatus | 'all';
  priorityFilter: TaskPriority | 'all';
  sortKey: TaskSortKey;
  riskOnly: boolean;
  showArchived: boolean;
  searchQuery: string;
  onChangeProjectFilter: (id: string) => void;
  onChangeStatusFilter: (status: TaskStatus | 'all') => void;
  onChangePriorityFilter: (priority: TaskPriority | 'all') => void;
  onChangeSortKey: (sort: TaskSortKey) => void;
  onToggleRiskOnly: () => void;
  onToggleShowArchived: () => void;
  onChangeSearchQuery: (q: string) => void;
  onSelectTask: (taskId: string) => void;
  onQuickUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onQuickUpdateProgress: (taskId: string, progress: number) => void;
  onQuickAddTask: (projectId: string, title: string) => void;
  onQuickToggleSubtask: (taskId: string, subtaskId: string) => void;
  onQuickAddSubtask: (taskId: string, title: string) => void;
  onQuickAddLog: (taskId: string, date: string, content: string) => void;
  onCreateTask: (defaultProjectId?: string) => void;
  onCreateProject: () => void;
  onEditProject: (project: Project) => void;
  onToggleArchiveProject: (projectId: string) => void;
  onOpenTemplates: () => void;
}

type ExpandedMode = { taskId: string; mode: 'checklist' | 'log' } | null;

export function WorkspaceView({
  projects,
  tasks,
  projectFilter,
  statusFilter,
  priorityFilter,
  sortKey,
  riskOnly,
  showArchived,
  searchQuery,
  onChangeProjectFilter,
  onChangeStatusFilter,
  onChangePriorityFilter,
  onChangeSortKey,
  onToggleRiskOnly,
  onToggleShowArchived,
  onChangeSearchQuery,
  onSelectTask,
  onQuickUpdateStatus,
  onQuickUpdateProgress,
  onQuickAddTask,
  onQuickToggleSubtask,
  onQuickAddSubtask,
  onQuickAddLog,
  onCreateTask,
  onCreateProject,
  onEditProject,
  onToggleArchiveProject,
  onOpenTemplates,
}: WorkspaceViewProps) {
  const [groupByProject, setGroupByProject] = useState(true);
  const [quickTitles, setQuickTitles] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<ExpandedMode>(null);
  const [inlineSubtaskText, setInlineSubtaskText] = useState('');
  const [inlineLogDate, setInlineLogDate] = useState(todayIso());
  const [inlineLogText, setInlineLogText] = useState('');
  const today = todayIso();

  const visibleProjects = useMemo(
    () => projects.filter((p) => (showArchived ? p.status === 'archived' : p.status === 'active')),
    [projects, showArchived],
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = tasks.filter((task) => {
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
    });
    return sortTasks(matched, sortKey);
  }, [tasks, projectMap, showArchived, projectFilter, statusFilter, priorityFilter, sortKey, riskOnly, searchQuery, today]);

  const toggleExpanded = (taskId: string, mode: 'checklist' | 'log') => {
    setExpanded((prev) => {
      if (prev && prev.taskId === taskId && prev.mode === mode) return null;
      setInlineSubtaskText('');
      setInlineLogText('');
      setInlineLogDate(today);
      return { taskId, mode };
    });
  };

  const handleQuickAddSubmit = (projectId: string) => {
    const title = (quickTitles[projectId] ?? '').trim();
    if (!title) return;
    onQuickAddTask(projectId, title);
    setQuickTitles((prev) => ({ ...prev, [projectId]: '' }));
  };

  const handleColumnSort = (col: 'priority' | 'progress' | 'dueDate') => {
    if (col === 'priority') {
      onChangeSortKey('priority');
    } else if (col === 'dueDate') {
      onChangeSortKey('dueDate');
    } else {
      onChangeSortKey(sortKey === 'progressDesc' ? 'progressAsc' : 'progressDesc');
    }
  };

  const renderSortIcon = (col: 'priority' | 'progress' | 'dueDate') => {
    if (col === 'priority' && sortKey === 'priority') return <ArrowDown size={12} aria-hidden="true" />;
    if (col === 'dueDate' && sortKey === 'dueDate') return <ArrowUp size={12} aria-hidden="true" />;
    if (col === 'progress' && sortKey === 'progressDesc') return <ArrowDown size={12} aria-hidden="true" />;
    if (col === 'progress' && sortKey === 'progressAsc') return <ArrowUp size={12} aria-hidden="true" />;
    return <ArrowUpDown size={12} aria-hidden="true" />;
  };

  const renderTaskTable = (rows: Task[], showProjectCol: boolean) => {
    if (rows.length === 0) {
      return (
        <div className="state-panel">
          <p className="state-panel__desc">표시할 업무가 없습니다.</p>
        </div>
      );
    }

    const colSpan = showProjectCol ? 6 : 5;

    return (
      <div className="table-scroll">
        <table className="work-table">
          <thead>
            <tr>
              <th>업무명</th>
              {showProjectCol ? <th>프로젝트</th> : null}
              <th>상태</th>
              <th>
                <button
                  type="button"
                  className="th-sort-btn"
                  aria-pressed={sortKey === 'priority'}
                  onClick={() => handleColumnSort('priority')}
                >
                  <span>우선순위</span>
                  {renderSortIcon('priority')}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="th-sort-btn"
                  aria-pressed={sortKey === 'progressDesc' || sortKey === 'progressAsc'}
                  onClick={() => handleColumnSort('progress')}
                >
                  <span>진척률</span>
                  {renderSortIcon('progress')}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="th-sort-btn"
                  aria-pressed={sortKey === 'dueDate'}
                  onClick={() => handleColumnSort('dueDate')}
                >
                  <span>마감일</span>
                  {renderSortIcon('dueDate')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((task) => {
              const effProgress = getEffectiveProgress(task);
              const dday = formatDday(task.dueDate, today);
              const { risks } = evaluateTaskRisks(task, today);
              const proj = projectMap.get(task.projectId);
              const completedSubs = task.subtasks.filter((s) => s.done).length;
              const isChecklistOpen = expanded?.taskId === task.id && expanded.mode === 'checklist';
              const isLogOpen = expanded?.taskId === task.id && expanded.mode === 'log';

              return (
                <Fragment key={task.id}>
                  <tr>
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
                          <button
                            type="button"
                            className="row-mini-btn fig"
                            aria-expanded={isChecklistOpen}
                            onClick={() => toggleExpanded(task.id, 'checklist')}
                          >
                            {isChecklistOpen ? (
                              <ChevronDown size={12} aria-hidden="true" />
                            ) : (
                              <ChevronRight size={12} aria-hidden="true" />
                            )}
                            <span>
                              체크리스트 {completedSubs}/{task.subtasks.length}
                            </span>
                          </button>

                          {!showArchived ? (
                            <button
                              type="button"
                              className="row-mini-btn"
                              aria-expanded={isLogOpen}
                              onClick={() => toggleExpanded(task.id, 'log')}
                            >
                              <MessageSquarePlus size={12} aria-hidden="true" />
                              <span>
                                메모 <span className="fig">{task.logs.length}</span>
                              </span>
                            </button>
                          ) : task.logs.length > 0 ? (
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

                  {isChecklistOpen ? (
                    <tr className="subrow-tr">
                      <td colSpan={colSpan}>
                        <div className="subrow-panel">
                          {task.subtasks.length === 0 ? (
                            <span className="field-help">등록된 체크리스트가 없습니다. 아래에서 바로 추가해 보세요.</span>
                          ) : (
                            task.subtasks.map((sub) => (
                              <label key={sub.id} className="check-row__label">
                                <input
                                  type="checkbox"
                                  checked={sub.done}
                                  style={{ accentColor: 'var(--color-paid)' }}
                                  onChange={() => onQuickToggleSubtask(task.id, sub.id)}
                                />
                                <span className={sub.done ? 'check-row__done' : ''}>{sub.title}</span>
                              </label>
                            ))
                          )}
                          {!showArchived ? (
                            <div style={{ display: 'flex', gap: 'var(--space-xs)', marginTop: 'var(--space-2xs)' }}>
                              <input
                                type="text"
                                className="field"
                                placeholder="체크리스트 항목 입력 후 Enter"
                                aria-label={`${task.title} 체크리스트 빠른 추가`}
                                value={inlineSubtaskText}
                                onChange={(e) => setInlineSubtaskText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const trimmed = inlineSubtaskText.trim();
                                    if (!trimmed) return;
                                    onQuickAddSubtask(task.id, trimmed);
                                    setInlineSubtaskText('');
                                  }
                                }}
                              />
                              <button
                                type="button"
                                className="btn btn--stock"
                                onClick={() => {
                                  const trimmed = inlineSubtaskText.trim();
                                  if (!trimmed) return;
                                  onQuickAddSubtask(task.id, trimmed);
                                  setInlineSubtaskText('');
                                }}
                              >
                                <Plus size={14} aria-hidden="true" />
                                <span>항목 추가</span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : null}

                  {isLogOpen ? (
                    <tr className="subrow-tr">
                      <td colSpan={colSpan}>
                        <div className="subrow-panel">
                          <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                            <input
                              type="date"
                              className="field fig"
                              aria-label="빠른 진척 메모 날짜"
                              style={{ width: '154px', flexShrink: 0 }}
                              value={inlineLogDate}
                              onChange={(e) => setInlineLogDate(e.target.value)}
                            />
                            <input
                              type="text"
                              className="field"
                              style={{ flex: 1, minWidth: '220px' }}
                              placeholder="오늘 진행한 내용을 한 줄 기록 후 Enter (상사 보고서 자동 반영)"
                              aria-label={`${task.title} 빠른 진척 메모`}
                              value={inlineLogText}
                              onChange={(e) => setInlineLogText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const trimmed = inlineLogText.trim();
                                  if (!trimmed) return;
                                  onQuickAddLog(task.id, inlineLogDate || today, trimmed);
                                  setInlineLogText('');
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn--stock"
                              onClick={() => {
                                const trimmed = inlineLogText.trim();
                                if (!trimmed) return;
                                onQuickAddLog(task.id, inlineLogDate || today, trimmed);
                                setInlineLogText('');
                              }}
                            >
                              <span>메모 저장</span>
                            </button>
                          </div>
                          {task.logs.length > 0 ? (
                            <span className="field-help">
                              최근 기록 (<span className="fig">{task.logs[0].date}</span>): {task.logs[0].content}
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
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
            목록에서 상태·진척률·체크리스트·진척 메모를 바로 수정하거나 업무를 클릭해 상세 정보를 관리하세요.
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
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => onCreateTask(projectFilter !== 'all' ? projectFilter : undefined)}
          >
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span>새 업무</span>
          </button>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="filter-bar" role="region" aria-label="업무 검색, 필터 및 정렬">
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

        <select
          className="field"
          aria-label="정렬 기준"
          value={sortKey}
          onChange={(e) => onChangeSortKey(e.target.value as TaskSortKey)}
        >
          {(Object.keys(TASK_SORT_LABELS) as TaskSortKey[]).map((key) => (
            <option key={key} value={key}>
              {TASK_SORT_LABELS[key]}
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
                      <span className="section-head__meta fig">{pTasks.length}건</span>
                    </div>
                    <div className="project-group-head__actions">
                      {!showArchived ? (
                        <button
                          type="button"
                          className="btn btn--quiet"
                          onClick={() => onCreateTask(project.id)}
                        >
                          <Plus size={14} strokeWidth={2} aria-hidden="true" />
                          <span>상세 등록</span>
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
                        aria-label={
                          project.status === 'archived'
                            ? `${project.name} 복원`
                            : `${project.name} 보관함으로 이동`
                        }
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
                  {!showArchived ? (
                    <div className="quick-add-row">
                      <input
                        type="text"
                        className="field"
                        placeholder={`${project.name}에 빠른 업무 추가 (제목 입력 후 Enter)`}
                        aria-label={`${project.name} 빠른 업무 추가`}
                        value={quickTitles[project.id] ?? ''}
                        onChange={(e) =>
                          setQuickTitles((prev) => ({ ...prev, [project.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleQuickAddSubmit(project.id);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn--stock"
                        onClick={() => handleQuickAddSubmit(project.id)}
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span>빠른 추가</span>
                      </button>
                    </div>
                  ) : null}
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
