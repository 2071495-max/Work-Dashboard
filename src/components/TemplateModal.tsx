import { useCallback, useEffect, useState } from 'react';
import { CopyPlus, Plus, Repeat, Trash2, X } from 'lucide-react';
import type { Project, RecurrenceKind, TaskPriority, TaskTemplate } from '../types/work';
import { PRIORITY_META, RECURRENCE_META } from '../lib/progress';
import { cryptoId } from '../lib/storage';

interface TemplateModalProps {
  templates: TaskTemplate[];
  projects: Project[];
  onClose: () => void;
  onInstantiate: (template: TaskTemplate) => void;
  onAddTemplate: (template: TaskTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
}

export function TemplateModal({
  templates,
  projects,
  onClose,
  onInstantiate,
  onAddTemplate,
  onDeleteTemplate,
}: TemplateModalProps) {
  const activeProjects = projects.filter((p) => p.status === 'active');
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(activeProjects[0]?.id ?? projects[0]?.id ?? '');
  const [recurrence, setRecurrence] = useState<RecurrenceKind>('weekly');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [subtasksText, setSubtasksText] = useState('');
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const hasUnsavedTemplate =
    showForm && (name.trim().length > 0 || title.trim().length > 0 || subtasksText.trim().length > 0);

  const requestClose = useCallback(() => {
    if (hasUnsavedTemplate) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [hasUnsavedTemplate, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDiscard) setConfirmDiscard(false);
        else requestClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDiscard, requestClose]);

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !title.trim()) {
      setError('템플릿 이름과 생성될 업무명을 모두 입력해 주세요.');
      return;
    }
    const subtasks = subtasksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    onAddTemplate({
      id: cryptoId('tpl'),
      name: name.trim(),
      projectId: projectId || projects[0]?.id || '',
      title: title.trim(),
      description: '',
      priority,
      recurrence,
      subtasks,
      links: [],
      createdAt: new Date().toISOString(),
    });
    setName('');
    setTitle('');
    setSubtasksText('');
    setError('');
    setConfirmDiscard(false);
    setShowForm(false);
  };

  return (
    <div
      className="overlay overlay--center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !showForm) onClose();
      }}
    >
      <div className="modal">
        <div className="modal__header">
          <h2 id="template-modal-title">정기·반복 업무 템플릿</h2>
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={requestClose}
            aria-label="창 닫기"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="modal__body">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="section-head__meta">
              주간·월간 반복 업무를 템플릿으로 저장해 원클릭으로 새 주기를 등록하세요.
            </span>
            <button
              type="button"
              className="btn btn--stock"
              onClick={() => setShowForm((prev) => !prev)}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{showForm ? '입력 닫기' : '새 템플릿'}</span>
            </button>
          </div>

          {showForm ? (
            <form className="well" onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="tpl-name" className="field-label">
                    템플릿 이름
                  </label>
                  <input
                    id="tpl-name"
                    type="text"
                    className="field"
                    placeholder="예: 주간 보고 정리 (매주)"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="tpl-project" className="field-label">
                    대상 프로젝트
                  </label>
                  <select
                    id="tpl-project"
                    className="field"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="tpl-title" className="field-label">
                  생성될 업무명
                </label>
                <input
                  id="tpl-title"
                  type="text"
                  className="field"
                  placeholder="예: 주간 업무 실적 취합 및 보고서 공유"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="tpl-rec" className="field-label">
                    반복 주기
                  </label>
                  <select
                    id="tpl-rec"
                    className="field"
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as RecurrenceKind)}
                  >
                    <option value="weekly">{RECURRENCE_META.weekly}</option>
                    <option value="monthly">{RECURRENCE_META.monthly}</option>
                    <option value="none">{RECURRENCE_META.none}</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="tpl-prio" className="field-label">
                    기본 우선순위
                  </label>
                  <select
                    id="tpl-prio"
                    className="field"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  >
                    {(Object.keys(PRIORITY_META) as TaskPriority[]).map((pr) => (
                      <option key={pr} value={pr}>
                        {PRIORITY_META[pr].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="tpl-subs" className="field-label">
                  기본 체크리스트 (줄바꿈으로 구분)
                </label>
                <textarea
                  id="tpl-subs"
                  className="field-textarea"
                  placeholder={'자료 수합\n초안 검토\n최종 공유'}
                  value={subtasksText}
                  onChange={(e) => setSubtasksText(e.target.value)}
                />
                {error ? <span className="field-error">{error}</span> : null}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn--primary">
                  <span>템플릿 저장</span>
                </button>
              </div>
            </form>
          ) : null}

          {templates.length === 0 ? (
            <div className="state-panel">
              <p className="state-panel__desc">
                저장된 반복 템플릿이 없습니다. 새 템플릿을 만들거나 기존 업무 상세 화면에서 바로 저장할 수 있습니다.
              </p>
            </div>
          ) : (
            <div>
              {templates.map((tpl) => (
                <div key={tpl.id} className="ledger-row" style={{ cursor: 'default' }}>
                  <div className="ledger-row__main">
                    <div className="ledger-row__title-line">
                      <span className="ledger-row__title">{tpl.name}</span>
                      <span className="tag">
                        <Repeat size={11} aria-hidden="true" />
                        <span>{RECURRENCE_META[tpl.recurrence]}</span>
                      </span>
                    </div>
                    <div className="ledger-row__sub">
                      <span>{projectMap.get(tpl.projectId)?.name ?? '기본 프로젝트'}</span>
                      <span>{tpl.title}</span>
                      <span className="fig">체크리스트 {tpl.subtasks.length}개</span>
                    </div>
                  </div>
                  <div className="ledger-row__right">
                    <button
                      type="button"
                      className="btn btn--stock"
                      onClick={() => onInstantiate(tpl)}
                    >
                      <CopyPlus size={14} aria-hidden="true" />
                      <span>업무 생성</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--quiet btn--icon"
                      aria-label={`${tpl.name} 템플릿 삭제`}
                      onClick={() => onDeleteTemplate(tpl.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {confirmDiscard ? (
          <div className="unsaved-bar" role="alert">
            <span className="unsaved-bar__text">작성 중인 템플릿 내용이 있습니다. 그대로 닫으시겠습니까?</span>
            <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
              <button
                type="button"
                className="btn btn--stock"
                onClick={() => setConfirmDiscard(false)}
              >
                <span>계속 작성</span>
              </button>
              <button type="button" className="btn btn--danger" onClick={onClose}>
                <span>저장하지 않고 닫기</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="modal__footer">
          <button type="button" className="btn btn--quiet" onClick={requestClose}>
            <span>닫기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
