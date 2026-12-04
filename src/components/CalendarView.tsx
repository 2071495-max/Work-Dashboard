import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Project, Task } from '../types/work';
import { formatFullKoreanDate, getMonthGrid, todayIso } from '../lib/date';
import { getEffectiveProgress, STATUS_META } from '../lib/progress';

interface CalendarViewProps {
  projects: Project[];
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
  onCreateTaskForDate: (dueDate: string) => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function CalendarView({
  projects,
  tasks,
  onSelectTask,
  onCreateTaskForDate,
}: CalendarViewProps) {
  const today = todayIso();
  const initialDate = new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const activeProjectIds = useMemo(
    () => new Set(projects.filter((p) => p.status === 'active').map((p) => p.id)),
    [projects],
  );

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.isArchived && activeProjectIds.has(t.projectId)),
    [tasks, activeProjectIds],
  );

  const tasksByDueDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of activeTasks) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    return map;
  }, [activeTasks]);

  const cells = useMemo(() => getMonthGrid(viewYear, viewMonth, today), [viewYear, viewMonth, today]);

  const selectedDueTasks = tasksByDueDate.get(selectedDate) ?? [];
  const selectedSpanTasks = useMemo(
    () =>
      activeTasks.filter(
        (t) =>
          t.dueDate !== selectedDate &&
          t.startDate &&
          t.dueDate &&
          t.startDate <= selectedDate &&
          selectedDate <= t.dueDate,
      ),
    [activeTasks, selectedDate],
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const jumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(today);
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-head__titles">
          <h1>월간 일정 캘린더</h1>
          <p className="page-head__sub">
            마감일 기준으로 업무 일정을 확인하고 날짜를 눌러 세부 내역을 바로 열어볼 수 있습니다.
          </p>
        </div>

        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            aria-label="이전 달"
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span className="fig" style={{ fontWeight: 600, minWidth: '104px', textAlign: 'center' }}>
            {viewYear}년 {String(viewMonth + 1).padStart(2, '0')}월
          </span>
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            aria-label="다음 달"
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn--stock" onClick={jumpToday}>
            <span>오늘</span>
          </button>
        </div>
      </div>

      <div className="calendar-layout">
        <section className="sheet sheet--flush" aria-label="월간 달력">
          <div className="calendar-grid">
            {WEEKDAYS.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}

            {cells.map((cell) => {
              const dueHere = tasksByDueDate.get(cell.iso) ?? [];
              const isSelected = cell.iso === selectedDate;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={`calendar-cell ${!cell.inCurrentMonth ? 'calendar-cell--muted' : ''} ${
                    isSelected ? 'calendar-cell--selected' : ''
                  }`}
                  aria-label={`${cell.iso} 마감 업무 ${dueHere.length}건`}
                  onClick={() => setSelectedDate(cell.iso)}
                >
                  <span className="calendar-cell__day fig">
                    <span className={cell.isToday ? 'calendar-cell__today' : ''}>{cell.dayNumber}</span>
                    {dueHere.length > 0 ? <span>{dueHere.length}</span> : null}
                  </span>

                  {dueHere.slice(0, 3).map((task) => {
                    const proj = projectMap.get(task.projectId);
                    const isOverdue = task.status !== 'done' && task.dueDate < today;
                    return (
                      <span
                        key={task.id}
                        className={`calendar-chip ${
                          task.status === 'done'
                            ? 'calendar-chip--done'
                            : isOverdue
                              ? 'calendar-chip--overdue'
                              : ''
                        }`}
                      >
                        <span className={`swatch-dot swatch--${proj?.swatch ?? 'coral'}`} aria-hidden="true" />
                        <span>{task.title}</span>
                      </span>
                    );
                  })}

                  {dueHere.length > 3 ? (
                    <span className="field-help fig">+{dueHere.length - 3}건 더</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        <aside className="sheet" aria-label="선택한 날짜 업무 목록">
          <div className="section-head">
            <h2>{formatFullKoreanDate(selectedDate)}</h2>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onCreateTaskForDate(selectedDate)}
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              <span>이 날짜에 등록</span>
            </button>
          </div>

          <div className="field-group">
            <span className="field-label">
              당일 마감 업무 (<span className="fig">{selectedDueTasks.length}</span>건)
            </span>
            {selectedDueTasks.length === 0 ? (
              <p className="field-help">이 날짜에 마감 예정인 업무가 없습니다.</p>
            ) : (
              <div>
                {selectedDueTasks.map((task) => {
                  const proj = projectMap.get(task.projectId);
                  return (
                    <div
                      key={task.id}
                      className="ledger-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectTask(task.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTask(task.id);
                        }
                      }}
                    >
                      <div className="ledger-row__main">
                        <div className="ledger-row__title-line">
                          <span className={`swatch-dot swatch--${proj?.swatch ?? 'coral'}`} aria-hidden="true" />
                          <span className="ledger-row__title">{task.title}</span>
                        </div>
                        <div className="ledger-row__sub">
                          <span>{proj?.name ?? '미분류'}</span>
                          <span>{STATUS_META[task.status].label}</span>
                        </div>
                      </div>
                      <span className="fig">{getEffectiveProgress(task)}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedSpanTasks.length > 0 ? (
            <div className="field-group" style={{ marginTop: 'var(--space-lg)' }}>
              <span className="field-label">
                진행 기간에 걸친 업무 (<span className="fig">{selectedSpanTasks.length}</span>건)
              </span>
              <div>
                {selectedSpanTasks.map((task) => {
                  const proj = projectMap.get(task.projectId);
                  return (
                    <div
                      key={task.id}
                      className="ledger-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectTask(task.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTask(task.id);
                        }
                      }}
                    >
                      <div className="ledger-row__main">
                        <span className="ledger-row__title">{task.title}</span>
                        <span className="ledger-row__sub">
                          <span>{proj?.name}</span>
                          <span className="fig" style={{ whiteSpace: 'nowrap' }}>
                            {task.startDate} ~ {task.dueDate}
                          </span>
                        </span>
                      </div>
                      <span className="fig">{getEffectiveProgress(task)}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
