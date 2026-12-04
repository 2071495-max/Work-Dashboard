import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  BookmarkPlus,
  ExternalLink,
  Lock,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Project,
  RecurrenceKind,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types/work';
import {
  clampProgress,
  getEffectiveProgress,
  PRIORITY_META,
  RECURRENCE_META,
  STATUS_META,
} from '../lib/progress';
import { formatDday, todayIso } from '../lib/date';
import { cryptoId } from '../lib/storage';
import { hasPrivateContent } from '../lib/privacy';
import {
  clearTempTaskDraft,
  hasTaskDraftChanges,
  mergePendingTaskInputs,
  saveTempTaskDraft,
  type PendingTaskInputs,
} from '../lib/draftGuard';

interface TaskDrawerProps {
  task: Task;
  projects: Project[];
  isNew: boolean;
  recoveredDraft?: Task;
  recoveredPending?: PendingTaskInputs;
  onClose: () => void;
  onSave: (task: Task) => void;
  onDelete: (taskId: string) => void;
  onCloneNextCycle: (task: Task) => void;
  onSaveAsTemplate: (task: Task) => void;
}

export function TaskDrawer({
  task,
  projects,
  isNew,
  recoveredDraft,
  recoveredPending,
  onClose,
  onSave,
  onDelete,
  onCloneNextCycle,
  onSaveAsTemplate,
}: TaskDrawerProps) {
  const [draft, setDraft] = useState<Task>(recoveredDraft ?? task);
  const [titleError, setTitleError] = useState('');
  const [newSubtaskTitle, setNewSubtaskTitle] = useState(recoveredPending?.subtask ?? '');
  const [newLogDate, setNewLogDate] = useState(recoveredPending?.logDate || todayIso());
  const [newLogContent, setNewLogContent] = useState(recoveredPending?.log ?? '');
  const [newLinkLabel, setNewLinkLabel] = useState(recoveredPending?.linkLabel ?? '');
  const [newLinkUrl, setNewLinkUrl] = useState(recoveredPending?.linkUrl ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(recoveredDraft ?? task);
    setConfirmDelete(false);
    setConfirmDiscard(false);
    setTitleError('');
    setNewSubtaskTitle(recoveredPending?.subtask ?? '');
    setNewLogDate(recoveredPending?.logDate || todayIso());
    setNewLogContent(recoveredPending?.log ?? '');
    setNewLinkLabel(recoveredPending?.linkLabel ?? '');
    setNewLinkUrl(recoveredPending?.linkUrl ?? '');
  }, [task, recoveredDraft, recoveredPending]);

  useEffect(() => {
    if (isNew) {
      titleInputRef.current?.focus();
    }
  }, [isNew, task.id]);

  const isDirty = useMemo(
    () =>
      hasTaskDraftChanges(task, draft, {
        subtask: newSubtaskTitle,
        log: newLogContent,
        linkLabel: newLinkLabel,
        linkUrl: newLinkUrl,
      }),
    [task, draft, newSubtaskTitle, newLogContent, newLinkLabel, newLinkUrl],
  );

  // Auto-save dirty draft locally so browser crash or reload never loses work
  useEffect(() => {
    if (!isDirty) {
      clearTempTaskDraft();
      return;
    }
    const timer = window.setTimeout(() => {
      saveTempTaskDraft({
        taskId: task.id,
        isNew,
        draft,
        pending: {
          subtask: newSubtaskTitle,
          logDate: newLogDate,
          log: newLogContent,
          linkLabel: newLinkLabel,
          linkUrl: newLinkUrl,
        },
        savedAt: new Date().toISOString(),
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    isDirty,
    task.id,
    isNew,
    draft,
    newSubtaskTitle,
    newLogDate,
    newLogContent,
    newLinkLabel,
    newLinkUrl,
  ]);

  const discardAndClose = useCallback(() => {
    clearTempTaskDraft();
    onClose();
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    clearTempTaskDraft();
    onClose();
  }, [isDirty, onClose]);

  const submitDraft = useCallback(() => {
    if (!draft.title.trim()) {
      setTitleError('업무명을 입력해 주세요.');
      titleInputRef.current?.focus();
      return;
    }
    const merged = mergePendingTaskInputs(draft, {
      subtask: newSubtaskTitle,
      logDate: newLogDate,
      log: newLogContent,
      linkLabel: newLinkLabel,
      linkUrl: newLinkUrl,
    });
    const now = new Date().toISOString();
    clearTempTaskDraft();
    onSave({
      ...merged,
      title: merged.title.trim(),
      progress: getEffectiveProgress(merged),
      updatedAt: now,
    });
  }, [draft, newSubtaskTitle, newLogDate, newLogContent, newLinkLabel, newLinkUrl, onSave]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDiscard) {
          setConfirmDiscard(false);
        } else {
          requestClose();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        submitDraft();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [confirmDiscard, requestClose, submitDraft]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const effectiveProgress = getEffectiveProgress(draft);
  const dday = formatDday(draft.dueDate);
  const hasSubtasks = draft.subtasks.length > 0;
  const privateActive =
    hasPrivateContent(draft.description) ||
    hasPrivateContent(draft.issueNote) ||
    draft.logs.some((l) => hasPrivateContent(l.content));

  const updateField = <K extends keyof Task>(key: K, value: Task[K]) => {
    setConfirmDiscard(false);
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'status') {
        if (value === 'done') {
          next.progress = 100;
          next.completedAt = prev.completedAt ?? new Date().toISOString();
        } else if (prev.status === 'done') {
          next.completedAt = null;
        }
      }
      return next;
    });
  };

  const handleAddSubtask = () => {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    setConfirmDiscard(false);
    setDraft((prev) => ({
      ...prev,
      subtasks: [...prev.subtasks, { id: cryptoId('sub'), title: trimmed, done: false }],
    }));
    setNewSubtaskTitle('');
  };

  const handleToggleSubtask = (id: string) => {
    setConfirmDiscard(false);
    setDraft((prev) => ({
      ...prev,
      subtasks: prev.subtasks.map((s) => (s.id === id ? { ...s, done: !s.done } : s)),
    }));
  };

  const handleDeleteSubtask = (id: string) => {
    setConfirmDiscard(false);
    setDraft((prev) => ({
      ...prev,
      subtasks: prev.subtasks.filter((s) => s.id !== id),
    }));
  };

  const handleAddLog = () => {
    const content = newLogContent.trim();
    if (!content) return;
    setConfirmDiscard(false);
    setDraft((prev) => ({
      ...prev,
      logs: [
        {
          id: cryptoId('log'),
          date: newLogDate || todayIso(),
          content,
          createdAt: new Date().toISOString(),
        },
        ...prev.logs,
      ],
    }));
    setNewLogContent('');
  };

  const handleDeleteLog = (id: string) => {
    setConfirmDiscard(false);
    setDraft((prev) => ({
      ...prev,
      logs: prev.logs.filter((l) => l.id !== id),
    }));
  };

  const handleAddLink = () => {
    const rawUrl = newLinkUrl.trim();
    if (!rawUrl) return;
    setConfirmDiscard(false);
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const label = newLinkLabel.trim() || normalizedUrl;
    setDraft((prev) => ({
      ...prev,
      links: [...prev.links, { id: cryptoId('lnk'), label, url: normalizedUrl }],
    }));
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handleDeleteLink = (id: string) => {
    setConfirmDiscard(false);
    setDraft((prev) => ({
      ...prev,
      links: prev.links.filter((l) => l.id !== id),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitDraft();
  };

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-drawer-heading"
    >
      <form className="drawer" onSubmit={handleSubmit} noValidate>
        <div className="drawer__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
            <h2 id="task-drawer-heading">{isNew ? '새 업무 등록' : '업무 상세 및 진척 기록'}</h2>
            {isDirty ? <span className="tag tag--warning">작성 중</span> : null}
          </div>
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={requestClose}
            aria-label="창 닫기"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="drawer__body">
          {/* Core metadata */}
          <div className="field-group">
            <label htmlFor="task-title" className="field-label">
              업무명
            </label>
            <input
              ref={titleInputRef}
              id="task-title"
              name="title"
              type="text"
              className="field"
              value={draft.title}
              placeholder="예: 본부별 핵심 KPI 초안 수합"
              onChange={(e) => {
                updateField('title', e.target.value);
                if (titleError) setTitleError('');
              }}
            />
            <span className={titleError ? 'field-error' : 'field-help'}>
              {titleError || (draft.dueDate ? `마감 기준 ${dday.label}` : '')}
            </span>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="task-project" className="field-label">
                프로젝트
              </label>
              <select
                id="task-project"
                className="field"
                value={draft.projectId}
                onChange={(e) => updateField('projectId', e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.status === 'archived' ? ' (보관)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="task-status" className="field-label">
                진행 상태
              </label>
              <select
                id="task-status"
                className="field"
                value={draft.status}
                onChange={(e) => updateField('status', e.target.value as TaskStatus)}
              >
                {(Object.keys(STATUS_META) as TaskStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="task-priority" className="field-label">
                우선순위
              </label>
              <select
                id="task-priority"
                className="field"
                value={draft.priority}
                onChange={(e) => updateField('priority', e.target.value as TaskPriority)}
              >
                {(Object.keys(PRIORITY_META) as TaskPriority[]).map((pr) => (
                  <option key={pr} value={pr}>
                    {PRIORITY_META[pr].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="task-recurrence" className="field-label">
                반복 주기
              </label>
              <select
                id="task-recurrence"
                className="field"
                value={draft.recurrence}
                onChange={(e) => updateField('recurrence', e.target.value as RecurrenceKind)}
              >
                {(Object.keys(RECURRENCE_META) as RecurrenceKind[]).map((rk) => (
                  <option key={rk} value={rk}>
                    {RECURRENCE_META[rk]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="task-start" className="field-label">
                시작일
              </label>
              <input
                id="task-start"
                type="date"
                className="field fig"
                value={draft.startDate}
                onChange={(e) => updateField('startDate', e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="task-due" className="field-label">
                마감일
              </label>
              <input
                id="task-due"
                type="date"
                className="field fig"
                value={draft.dueDate}
                onChange={(e) => updateField('dueDate', e.target.value)}
              />
            </div>
          </div>

          {/* Hybrid progress section */}
          <div className="well">
            <div className="section-head" style={{ marginBottom: 'var(--space-xs)' }}>
              <label htmlFor="task-progress-range" className="field-label">
                진척률 ({hasSubtasks && draft.progressMode === 'auto' ? '체크리스트 자동 계산' : '수동 조정'})
              </label>
              <span className="fig" style={{ fontWeight: 600 }}>
                {effectiveProgress}%
              </span>
            </div>
            <input
              id="task-progress-range"
              type="range"
              min={0}
              max={100}
              step={1}
              value={effectiveProgress}
              style={{ width: '100%', accentColor: 'var(--color-paid)' }}
              onChange={(e) => {
                const val = clampProgress(Number(e.target.value));
                setDraft((prev) => ({
                  ...prev,
                  progress: val,
                  progressMode: 'manual',
                }));
              }}
            />
            {hasSubtasks && draft.progressMode === 'manual' ? (
              <div style={{ marginTop: 'var(--space-xs)' }}>
                <button
                  type="button"
                  className="btn btn--quiet"
                  onClick={() => updateField('progressMode', 'auto')}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>체크리스트 비율 자동 계산으로 복귀</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Description */}
          <div className="field-group">
            <label htmlFor="task-desc" className="field-label">
              업무 개요
            </label>
            <textarea
              id="task-desc"
              className="field-textarea"
              value={draft.description}
              placeholder="핵심 목표와 범위, 산출물 기준을 간단히 적어 두세요."
              onChange={(e) => updateField('description', e.target.value)}
            />
          </div>

          {/* Subtasks / Checklist */}
          <div className="field-group">
            <span className="field-label">
              세부 체크리스트 (<span className="fig">{draft.subtasks.filter((s) => s.done).length}/{draft.subtasks.length}</span>)
            </span>
            <div>
              {draft.subtasks.map((sub) => (
                <div key={sub.id} className="check-row">
                  <label className="check-row__label">
                    <input
                      type="checkbox"
                      checked={sub.done}
                      style={{ accentColor: 'var(--color-paid)' }}
                      onChange={() => handleToggleSubtask(sub.id)}
                    />
                    <span className={sub.done ? 'check-row__done' : ''}>{sub.title}</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn--quiet btn--icon"
                    aria-label={`${sub.title} 삭제`}
                    onClick={() => handleDeleteSubtask(sub.id)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-xs)', marginTop: 'var(--space-xs)' }}>
              <input
                type="text"
                className="field"
                placeholder="세부 할 일을 입력 후 추가"
                aria-label="새 체크리스트 항목"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
              />
              <button type="button" className="btn btn--stock" onClick={handleAddSubtask}>
                <Plus size={14} aria-hidden="true" />
                <span>추가</span>
              </button>
            </div>
          </div>

          {/* Issues / Risk & Manager decision */}
          <div className="field-group">
            <div className="section-head" style={{ marginBottom: 'var(--space-2xs)' }}>
              <label htmlFor="task-issue" className="field-label">
                이슈·리스크 및 협조 요청
              </label>
              <label className="check-row__label" style={{ flex: 'none' }}>
                <input
                  type="checkbox"
                  checked={draft.needsDecision}
                  style={{ accentColor: 'var(--color-paid)' }}
                  onChange={(e) => updateField('needsDecision', e.target.checked)}
                />
                <span>상사 의사결정·협조 필요</span>
              </label>
            </div>
            <textarea
              id="task-issue"
              className="field-textarea"
              value={draft.issueNote}
              placeholder="지연 사유, 막힌 점, 타부서 협조가 필요한 사항을 적어 두세요. 보고서에서 숨길 개인 메모는 <private>내용</private>으로 감쌀 수 있습니다."
              onChange={(e) => updateField('issueNote', e.target.value)}
            />
            {privateActive ? (
              <span className="field-help">
                <Lock size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                &lt;private&gt; 태그가 감지되었습니다. 상사 보고서 복사 및 브리핑 모드에서 해당 구간이 자동 제외됩니다.
              </span>
            ) : (
              <span className="field-help">
                팁: &lt;private&gt;개인 참고 메모&lt;/private&gt; 형식은 상사 보고서에서 자동 제외됩니다.
              </span>
            )}
          </div>

          {/* Dated Progress Logs */}
          <div className="field-group">
            <span className="field-label">
              날짜별 진척 메모 (<span className="fig">{draft.logs.length}</span>건)
            </span>
            <div className="well" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  className="field fig"
                  aria-label="진척 메모 날짜"
                  style={{ width: '160px', flexShrink: 0 }}
                  value={newLogDate}
                  onChange={(e) => setNewLogDate(e.target.value)}
                />
                <input
                  type="text"
                  className="field"
                  style={{ flex: 1, minWidth: '200px' }}
                  placeholder="오늘 진행한 내용 한 줄 기록 (주간 보고서 자동 반영)"
                  aria-label="진척 메모 내용"
                  value={newLogContent}
                  onChange={(e) => setNewLogContent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLog();
                    }
                  }}
                />
                <button type="button" className="btn btn--stock" onClick={handleAddLog}>
                  <span>기록 추가</span>
                </button>
              </div>
              {draft.logs.length > 0 ? (
                <div className="timeline-list" style={{ marginTop: 'var(--space-xs)' }}>
                  {[...draft.logs]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((log) => (
                      <div key={log.id} className="check-row">
                        <div className="ledger-row__main">
                          <span className="fig" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                            {log.date}
                          </span>
                          <span style={{ fontSize: 'var(--text-sm)' }}>{log.content}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn--quiet btn--icon"
                          aria-label="진척 메모 삭제"
                          onClick={() => handleDeleteLog(log.id)}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* Resource Links */}
          <div className="field-group">
            <span className="field-label">산출물 및 참고 링크</span>
            {draft.links.map((lk) => (
              <div key={lk.id} className="check-row">
                <a
                  href={lk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-xs)', fontSize: 'var(--text-sm)' }}
                >
                  <ExternalLink size={13} aria-hidden="true" />
                  <span>{lk.label}</span>
                </a>
                <button
                  type="button"
                  className="btn btn--quiet btn--icon"
                  aria-label={`${lk.label} 링크 삭제`}
                  onClick={() => handleDeleteLink(lk.id)}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap', marginTop: 'var(--space-xs)' }}>
              <input
                type="text"
                className="field"
                style={{ flex: 1, minWidth: '140px' }}
                placeholder="문서 이름 (예: KPI 시트)"
                aria-label="참고 링크 이름"
                value={newLinkLabel}
                onChange={(e) => setNewLinkLabel(e.target.value)}
              />
              <input
                type="url"
                className="field"
                style={{ flex: 1.4, minWidth: '180px' }}
                placeholder="https://..."
                aria-label="참고 링크 주소"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
              />
              <button type="button" className="btn btn--stock" onClick={handleAddLink}>
                <span>링크 추가</span>
              </button>
            </div>
          </div>

          {/* Recurring / Template utilities for existing tasks */}
          {!isNew ? (
            <div className="well" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-xs)' }}>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => onCloneNextCycle(draft)}
              >
                <Repeat size={14} aria-hidden="true" />
                <span>다음 주기로 복제</span>
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => onSaveAsTemplate(draft)}
              >
                <BookmarkPlus size={14} aria-hidden="true" />
                <span>반복 템플릿 저장</span>
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => updateField('isArchived', !draft.isArchived)}
              >
                {draft.isArchived ? (
                  <ArchiveRestore size={14} aria-hidden="true" />
                ) : (
                  <Archive size={14} aria-hidden="true" />
                )}
                <span>{draft.isArchived ? '보관 해제' : '보관함으로 이동'}</span>
              </button>
            </div>
          ) : null}
        </div>

        {confirmDiscard ? (
          <div className="unsaved-bar" role="alert">
            <span className="unsaved-bar__text">저장하지 않은 변경 내용이 있습니다. 그대로 닫으시겠습니까?</span>
            <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
              <button
                type="button"
                className="btn btn--stock"
                onClick={() => setConfirmDiscard(false)}
              >
                <span>계속 작성</span>
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={discardAndClose}
              >
                <span>저장하지 않고 닫기</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="drawer__footer">
          <div>
            {!isNew ? (
              confirmDelete ? (
                <div style={{ display: 'flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={() => onDelete(draft.id)}
                  >
                    <span>삭제 확정</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => setConfirmDelete(false)}
                  >
                    <span>취소</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>삭제</span>
                </button>
              )
            ) : null}
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
            <button type="button" className="btn btn--quiet" onClick={requestClose}>
              <span>닫기</span>
            </button>
            <button type="submit" className="btn btn--primary" title="단축키: Ctrl+Enter 또는 ⌘+Enter">
              <span>{isNew ? '업무 등록' : '변경 저장'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
