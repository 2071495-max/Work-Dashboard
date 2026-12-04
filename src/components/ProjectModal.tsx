import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Project, ProjectSwatch } from '../types/work';
import { SWATCH_OPTIONS } from '../lib/progress';

interface ProjectModalProps {
  project: Project | null;
  taskCount: number;
  onClose: () => void;
  onSave: (payload: { id?: string; name: string; description: string; swatch: ProjectSwatch }) => void;
  onDelete?: (projectId: string) => void;
}

export function ProjectModal({
  project,
  taskCount,
  onClose,
  onSave,
  onDelete,
}: ProjectModalProps) {
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [swatch, setSwatch] = useState<ProjectSwatch>(project?.swatch ?? 'coral');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const isDirty =
    name !== (project?.name ?? '') ||
    description !== (project?.description ?? '') ||
    swatch !== (project?.swatch ?? 'coral');

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!project) {
      nameInputRef.current?.focus();
    }
  }, [project]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('프로젝트 이름을 입력해 주세요.');
      nameInputRef.current?.focus();
      return;
    }
    onSave({
      id: project?.id,
      name: name.trim(),
      description: description.trim(),
      swatch,
    });
  };

  return (
    <div
      className="overlay overlay--center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <form className="modal" onSubmit={handleSubmit} noValidate>
        <div className="modal__header">
          <h2 id="project-modal-title">{project ? '프로젝트 수정' : '새 프로젝트 만들기'}</h2>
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
          <div className="field-group">
            <label htmlFor="project-name" className="field-label">
              프로젝트명
            </label>
            <input
              ref={nameInputRef}
              id="project-name"
              type="text"
              className="field"
              placeholder="예: 2027 연간 사업계획 수립"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setConfirmDiscard(false);
                if (error) setError('');
              }}
            />
            <span className={error ? 'field-error' : 'field-help'}>{error}</span>
          </div>

          <div className="field-group">
            <label htmlFor="project-desc" className="field-label">
              설명
            </label>
            <textarea
              id="project-desc"
              className="field-textarea"
              placeholder="프로젝트 목표나 주요 산출물을 간단히 적어 두세요."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setConfirmDiscard(false);
              }}
            />
          </div>

          <div className="field-group">
            <span className="field-label">구분 색상</span>
            <div className="swatch-picker" role="group" aria-label="프로젝트 색상 선택">
              {SWATCH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="swatch-btn"
                  aria-pressed={swatch === opt.value}
                  onClick={() => {
                    setSwatch(opt.value);
                    setConfirmDiscard(false);
                  }}
                >
                  <span className={`swatch-dot swatch--${opt.value}`} aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {confirmDiscard ? (
          <div className="unsaved-bar" role="alert">
            <span className="unsaved-bar__text">저장하지 않은 입력 내용이 있습니다. 그대로 닫으시겠습니까?</span>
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

        <div className="modal__footer" style={{ justifyContent: 'space-between' }}>
          <div>
            {project && onDelete ? (
              confirmDelete ? (
                <div style={{ display: 'flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={() => onDelete(project.id)}
                  >
                    <span>하위 업무 {taskCount}건 포함 삭제</span>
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
                  <span>프로젝트 삭제</span>
                </button>
              )
            ) : null}
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
            <button type="button" className="btn btn--quiet" onClick={requestClose}>
              <span>취소</span>
            </button>
            <button type="submit" className="btn btn--primary">
              <span>{project ? '저장' : '프로젝트 생성'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
