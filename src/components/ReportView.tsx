import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Lock, Presentation, RotateCcw } from 'lucide-react';
import type { Project, ReportFormat, ReportPeriodPreset, Task } from '../types/work';
import { aggregateManagerReport, formatReportText, type ReportItem } from '../lib/report';
import { addDays, todayIso } from '../lib/date';

interface ReportViewProps {
  projects: Project[];
  tasks: Task[];
  onToggleBriefing: () => void;
  onNotify: (message: string) => void;
}

export function ReportView({ projects, tasks, onToggleBriefing, onNotify }: ReportViewProps) {
  const today = todayIso();
  const [preset, setPreset] = useState<ReportPeriodPreset>('this_week');
  const [customStart, setCustomStart] = useState(addDays(today, -6));
  const [customEnd, setCustomEnd] = useState(today);
  const [format, setFormat] = useState<ReportFormat>('plain');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  const [editedText, setEditedText] = useState('');
  const [isManuallyEdited, setIsManuallyEdited] = useState(false);
  const [copied, setCopied] = useState(false);

  const report = useMemo(
    () => aggregateManagerReport(projects, tasks, preset, customStart, customEnd),
    [projects, tasks, preset, customStart, customEnd],
  );

  const generatedText = useMemo(
    () => formatReportText(report, excludedIds, format),
    [report, excludedIds, format],
  );

  useEffect(() => {
    if (!isManuallyEdited) {
      setEditedText(generatedText);
    }
  }, [generatedText, isManuallyEdited]);

  const toggleItem = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setIsManuallyEdited(false);
  };

  const handleResetText = () => {
    setIsManuallyEdited(false);
    setEditedText(generatedText);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(editedText);
      setCopied(true);
      onNotify('보고서 내용을 클립보드에 복사했습니다.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('클립보드 복사에 실패했습니다. 텍스트 영역에서 직접 복사해 주세요.');
    }
  };

  const renderChecklistSection = (title: string, items: ReportItem[]) => (
    <div className="report-section">
      <div className="section-head" style={{ marginBottom: 'var(--space-xs)' }}>
        <h3>{title}</h3>
        <span className="section-head__meta fig">
          {items.filter((i) => !excludedIds.has(i.id)).length} / {items.length}건 포함
        </span>
      </div>
      {items.length === 0 ? (
        <p className="field-help">자동 집계된 항목이 없습니다.</p>
      ) : (
        items.map((item) => {
          const checked = !excludedIds.has(item.id);
          return (
            <label key={item.id} className="report-check-row">
              <input type="checkbox" checked={checked} onChange={() => toggleItem(item.id)} />
              <div className="ledger-row__main">
                <div className="ledger-row__title-line">
                  <span className="ledger-row__title">
                    [{item.projectName}] {item.title}
                  </span>
                  <span className="tag fig">{item.progress}%</span>
                  {item.needsDecision ? <span className="tag tag--accent">의사결정</span> : null}
                  {item.privateRedactedCount > 0 ? (
                    <span className="tag" title="비공개 구간이 자동 제외되었습니다">
                      <Lock size={11} aria-hidden="true" />
                      <span>비공개 제외</span>
                    </span>
                  ) : null}
                </div>
                {item.summary ? <span className="ledger-row__sub">{item.summary}</span> : null}
              </div>
            </label>
          );
        })
      )}
    </div>
  );

  return (
    <div>
      <div className="page-head">
        <div className="page-head__titles">
          <h1>상사 보고서 자동 생성</h1>
          <p className="page-head__sub">
            기간별 실적·진행 현황·차주 계획·이슈를 자동 집계하고, 항목 선택 및 문구 수정 후 메신저나 이메일에 바로 붙여넣으세요.
          </p>
        </div>

        <div className="page-head__actions">
          <button type="button" className="btn btn--stock" onClick={onToggleBriefing}>
            <Presentation size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>브리핑 모드로 열기</span>
          </button>
          <button type="button" className="btn btn--primary" onClick={handleCopy}>
            {copied ? (
              <Check size={15} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
            )}
            <span>{copied ? '복사 완료' : '보고서 복사'}</span>
          </button>
        </div>
      </div>

      {/* Period & Format controls */}
      <div
        className="well"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-md)',
          flexWrap: 'wrap',
          marginBottom: 'var(--space-md)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <div className="groove" role="group" aria-label="보고 기간 선택">
            {(
              [
                { id: 'this_week', label: '이번 주' },
                { id: 'last_week', label: '지난 주' },
                { id: 'this_month', label: '이번 달' },
                { id: 'custom', label: '직접 지정' },
              ] as { id: ReportPeriodPreset; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="groove__btn"
                aria-pressed={preset === opt.id}
                onClick={() => {
                  setPreset(opt.id);
                  setIsManuallyEdited(false);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
              <input
                type="date"
                className="field fig"
                aria-label="보고 시작일"
                value={customStart}
                onChange={(e) => {
                  setCustomStart(e.target.value);
                  setIsManuallyEdited(false);
                }}
              />
              <span>~</span>
              <input
                type="date"
                className="field fig"
                aria-label="보고 종료일"
                value={customEnd}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  setIsManuallyEdited(false);
                }}
              />
            </div>
          ) : null}
        </div>

        <div className="groove" role="group" aria-label="출력 포맷 선택">
          <button
            type="button"
            className="groove__btn"
            aria-pressed={format === 'plain'}
            onClick={() => {
              setFormat('plain');
              setIsManuallyEdited(false);
            }}
          >
            일반 텍스트 (이메일·메신저)
          </button>
          <button
            type="button"
            className="groove__btn"
            aria-pressed={format === 'markdown'}
            onClick={() => {
              setFormat('markdown');
              setIsManuallyEdited(false);
            }}
          >
            마크다운 (노션·슬랙)
          </button>
        </div>
      </div>

      {report.totalPrivateRedacted > 0 ? (
        <div className="privacy-notice" role="status">
          <Lock size={15} aria-hidden="true" />
          <span>
            &lt;private&gt; 태그로 보호된 개인 메모 <strong className="fig">{report.totalPrivateRedacted}</strong>건이 상사 보고서에서 자동 제외되었습니다.
          </span>
        </div>
      ) : null}

      <div className="report-layout">
        <section className="sheet" aria-label="보고 항목 선택">
          <div className="section-head">
            <h2>포함할 항목 선택</h2>
            <span className="section-head__meta">{report.periodLabel}</span>
          </div>
          {renderChecklistSection('1. 주요 실적', report.achievements)}
          {renderChecklistSection('2. 진행 중 업무 현황', report.inProgress)}
          {renderChecklistSection('3. 다음 기간 계획', report.nextPlans)}
          {renderChecklistSection('4. 이슈·리스크 및 협조 요청', report.issues)}
        </section>

        <section className="sheet" aria-label="보고서 미리보기 및 편집">
          <div className="section-head">
            <h2>보고문 미리보기 및 편집</h2>
            {isManuallyEdited ? (
              <button type="button" className="btn btn--quiet" onClick={handleResetText}>
                <RotateCcw size={13} aria-hidden="true" />
                <span>자동 생성본으로 되돌리기</span>
              </button>
            ) : (
              <span className="section-head__meta">직접 수정 후 복사 가능</span>
            )}
          </div>
          <label htmlFor="report-editor" className="visually-hidden">
            보고서 본문 편집기
          </label>
          <textarea
            id="report-editor"
            className="field-textarea report-editor"
            value={editedText}
            onChange={(e) => {
              setEditedText(e.target.value);
              setIsManuallyEdited(true);
            }}
          />
        </section>
      </div>
    </div>
  );
}
