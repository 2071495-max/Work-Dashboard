import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, ExternalLink, FileSearch, Lock, Search, X } from 'lucide-react';
import type { AppData, MemoryRecordKind } from '../types/work';
import {
  buildMemoryObservations,
  getMemoryTimeline,
  MEMORY_KIND_LABEL,
  searchMemoryIndex,
} from '../lib/memory';

interface MemoryPaletteProps {
  data: AppData;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
}

const KIND_TABS: { id: MemoryRecordKind | 'all'; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'log', label: '진척 메모' },
  { id: 'issue', label: '이슈·협조' },
  { id: 'task', label: '업무' },
  { id: 'link', label: '링크' },
];

export function MemoryPalette({ data, onClose, onOpenTask }: MemoryPaletteProps) {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<MemoryRecordKind | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedDetailId, setExpandedDetailId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const allObservations = useMemo(() => buildMemoryObservations(data), [data]);

  const indexResults = useMemo(
    () => searchMemoryIndex(allObservations, query, kindFilter, 24),
    [allObservations, query, kindFilter],
  );

  const activeSelectionId = useMemo(() => {
    if (selectedId && indexResults.some((item) => item.id === selectedId)) {
      return selectedId;
    }
    return indexResults[0]?.id ?? null;
  }, [selectedId, indexResults]);

  const timeline = useMemo(() => {
    if (!activeSelectionId) return { before: [], anchor: null, after: [] };
    return getMemoryTimeline(allObservations, activeSelectionId, 1);
  }, [allObservations, activeSelectionId]);

  const activeObservation = timeline.anchor;
  const isDetailExpanded = Boolean(activeObservation && expandedDetailId === activeObservation.id);

  return (
    <div
      className="overlay overlay--center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-palette-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal modal--wide">
        <div className="modal__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
            <FileSearch size={17} aria-hidden="true" />
            <h2 id="memory-palette-title">업무 기억 검색 (3단계 점진 조회)</h2>
          </div>
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={onClose}
            aria-label="검색 창 닫기"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="memory-search-head">
          <div className="search-wrap">
            <Search size={15} className="search-wrap__icon" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              className="field search-wrap__input"
              placeholder="키워드, 프로젝트명, 날짜(YYYY-MM-DD), 이슈 내용 검색"
              aria-label="업무 기억 검색어 입력"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setExpandedDetailId(null);
              }}
            />
          </div>

          <div className="groove" role="group" aria-label="기억 기록 유형 필터">
            {KIND_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="groove__btn"
                aria-pressed={kindFilter === tab.id}
                onClick={() => {
                  setKindFilter(tab.id);
                  setExpandedDetailId(null);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="modal__body">
          <div className="memory-grid">
            {/* Step 1: Compact Search Index */}
            <div className="memory-col">
              <div className="memory-step-title">
                <span>1단계: 검색 인덱스</span>
                <span className="fig">{indexResults.length}건</span>
              </div>
              <div style={{ overflowY: 'auto', maxHeight: '360px', display: 'flex', flexDirection: 'column', gap: 'var(--space-2xs)' }}>
                {indexResults.length === 0 ? (
                  <p className="field-help" style={{ padding: 'var(--space-md) 0' }}>
                    일치하는 업무 기록이 없습니다. 다른 키워드나 전체 유형으로 검색해 보세요.
                  </p>
                ) : (
                  indexResults.map((obs) => (
                    <button
                      key={obs.id}
                      type="button"
                      className="memory-hit"
                      aria-selected={obs.id === activeSelectionId}
                      onClick={() => {
                        setSelectedId(obs.id);
                        setExpandedDetailId(null);
                      }}
                    >
                      <div className="memory-hit__top">
                        <span>
                          {MEMORY_KIND_LABEL[obs.kind]} ({obs.projectName})
                        </span>
                        <span className="fig">{obs.date}</span>
                      </div>
                      <span className="memory-hit__title">{obs.title}</span>
                      <span className="memory-hit__snippet">{obs.snippet}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Step 2: Timeline Context & Step 3: On-Demand Full Observation Detail */}
            <div className="memory-col">
              <div className="memory-step-title">
                <span>2단계: 전후 타임라인 맥락</span>
                {activeObservation ? <span className="fig">{activeObservation.date}</span> : null}
              </div>

              {!activeObservation ? (
                <p className="field-help" style={{ padding: 'var(--space-md) 0' }}>
                  왼쪽 인덱스에서 항목을 선택하면 해당 시점 전후의 활동 흐름을 확인할 수 있습니다.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                  <div className="well" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
                    {[...timeline.before, activeObservation, ...timeline.after].map((entry) => {
                      const isAnchor = entry.id === activeObservation.id;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          className="memory-hit"
                          aria-selected={isAnchor}
                          onClick={() => {
                            setSelectedId(entry.id);
                            setExpandedDetailId(null);
                          }}
                        >
                          <div className="memory-hit__top">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2xs)' }}>
                              <Clock size={11} aria-hidden="true" />
                              <span className="fig">{entry.date}</span>
                              <span>{MEMORY_KIND_LABEL[entry.kind]}</span>
                            </span>
                            {isAnchor ? <span className="tag tag--accent">선택됨</span> : null}
                          </div>
                          <span className="memory-hit__title">{entry.title}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Step 3: Full Observation Detail */}
                  <div>
                    <div className="memory-step-title" style={{ marginBottom: 'var(--space-xs)' }}>
                      <span>3단계: 상세 원문 조회</span>
                      {activeObservation.hasPrivateContent ? (
                        <span className="tag">
                          <Lock size={11} aria-hidden="true" />
                          <span>비공개 구간 포함</span>
                        </span>
                      ) : null}
                    </div>

                    {isDetailExpanded ? (
                      <div className="well" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
                        <strong style={{ fontSize: 'var(--text-sm)' }}>{activeObservation.title}</strong>
                        <p style={{ fontSize: 'var(--text-sm)', whiteSpace: 'pre-wrap' }}>
                          {activeObservation.fullText}
                        </p>
                        {activeObservation.url ? (
                          <a
                            href={activeObservation.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-xs)', fontSize: 'var(--text-xs)' }}
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                            <span>참고 링크 열기</span>
                          </a>
                        ) : null}
                      </div>
                    ) : (
                      <p className="field-help">
                        필요한 기록만 원문을 펼쳐 확인하거나 해당 업무 서랍으로 바로 이동할 수 있습니다.
                      </p>
                    )}

                    <div style={{ display: 'flex', gap: 'var(--space-xs)', marginTop: 'var(--space-sm)', flexWrap: 'wrap' }}>
                      {!isDetailExpanded ? (
                        <button
                          type="button"
                          className="btn btn--stock"
                          onClick={() => setExpandedDetailId(activeObservation.id)}
                        >
                          <span>상세 원문 펼치기</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          onClose();
                          onOpenTask(activeObservation.taskId);
                        }}
                      >
                        <span>해당 업무 열기</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
