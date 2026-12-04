import type { Project, Task } from '../types/work';
import { getProjectProgress } from '../lib/progress';

interface ProjectBarsProps {
  projects: Project[];
  tasks: Task[];
  onSelectProject?: (projectId: string) => void;
}

/**
 * Hallmark data-viz.md compliant inline SVG horizontal bar chart:
 * - baseline at 0, <= 24px bar height, <= 2px radius on data end
 * - restrained single accent hue, text always in --color-ink / --color-muted
 */
export function ProjectProgressChart({ projects, tasks, onSelectProject }: ProjectBarsProps) {
  const activeProjects = projects.filter((p) => p.status === 'active');

  if (activeProjects.length === 0) {
    return (
      <p className="field-help">진행 중인 프로젝트가 없어 진척률 막대를 표시할 수 없습니다.</p>
    );
  }

  return (
    <div className="chart-box" role="region" aria-label="프로젝트별 진척률 차트">
      {activeProjects.map((project) => {
        const stats = getProjectProgress(project.id, tasks);
        const pct = stats.progress;
        return (
          <div key={project.id} className="chart-row">
            <div className="chart-row__head">
              {onSelectProject ? (
                <button
                  type="button"
                  className="focus-item__title"
                  onClick={() => onSelectProject(project.id)}
                >
                  <span className={`swatch-dot swatch--${project.swatch}`} aria-hidden="true" />
                  <span>{project.name}</span>
                </button>
              ) : (
                <span className="chart-row__label">
                  <span className={`swatch-dot swatch--${project.swatch}`} aria-hidden="true" />
                  <span>{project.name}</span>
                </span>
              )}
              <span className="chart-row__sub fig">
                완료 {stats.doneTasks}/{stats.totalTasks}건
              </span>
            </div>

            <svg
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              width="100%"
              height="10"
              role="img"
              aria-label={`${project.name} 진척률 ${pct}%`}
            >
              <rect x="0" y="0" width="100" height="10" rx="2" fill="var(--color-paper-3)" />
              {pct > 0 ? (
                <rect
                  x="0"
                  y="0"
                  width={pct}
                  height="10"
                  rx="2"
                  fill={pct === 100 ? 'var(--color-success)' : 'var(--color-chart-1)'}
                />
              ) : null}
            </svg>

            <span className="chart-row__pct fig">{pct}%</span>
          </div>
        );
      })}
    </div>
  );
}

interface StatusStackedBarProps {
  done: number;
  inProgress: number;
  review: number;
  todo: number;
  onHold: number;
}

/**
 * Hallmark data-viz.md compliant parts-of-a-whole stacked horizontal bar
 * (replaces pie/donut charts).
 */
export function StatusDistributionBar({
  done,
  inProgress,
  review,
  todo,
  onHold,
}: StatusStackedBarProps) {
  const total = done + inProgress + review + todo + onHold;
  const segments = [
    { key: 'done', label: '완료', count: done, fill: 'var(--color-chart-1)', swatchClass: 'legend-swatch--done' },
    { key: 'progress', label: '진행중', count: inProgress, fill: 'var(--color-chart-2)', swatchClass: 'legend-swatch--progress' },
    { key: 'review', label: '검토대기', count: review, fill: 'var(--color-chart-3)', swatchClass: 'legend-swatch--review' },
    { key: 'todo', label: '예정', count: todo, fill: 'var(--color-chart-4)', swatchClass: 'legend-swatch--todo' },
    { key: 'hold', label: '보류', count: onHold, fill: 'var(--color-chart-5)', swatchClass: 'legend-swatch--hold' },
  ];

  let cursor = 0;

  return (
    <div className="chart-box" role="region" aria-label="업무 상태 분포 막대">
      <svg
        className="stacked-bar"
        viewBox="0 0 100 16"
        preserveAspectRatio="none"
        role="img"
        aria-label={`전체 ${total}건 중 완료 ${done}건, 진행중 ${inProgress}건, 검토대기 ${review}건, 예정 ${todo}건, 보류 ${onHold}건`}
      >
        <rect x="0" y="0" width="100" height="16" rx="2" fill="var(--color-paper-3)" />
        {total > 0
          ? segments.map((seg) => {
              if (seg.count <= 0) return null;
              const width = (seg.count / total) * 100;
              const x = cursor;
              cursor += width;
              return (
                <rect
                  key={seg.key}
                  x={x}
                  y="0"
                  width={Math.max(0.5, width - 0.4)}
                  height="16"
                  fill={seg.fill}
                />
              );
            })
          : null}
      </svg>

      <div className="chart-legend">
        {segments.map((seg) => (
          <span key={seg.key} className="chart-legend__item">
            <span className={`legend-swatch ${seg.swatchClass}`} aria-hidden="true" />
            <span>{seg.label}</span>
            <span className="fig">{seg.count}건</span>
          </span>
        ))}
      </div>
    </div>
  );
}
