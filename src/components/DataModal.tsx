import { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import type { AppData } from '../types/work';
import {
  exportExcelWorkbook,
  exportJsonBackup,
  parseExcelWorkbook,
  parseJsonBackup,
} from '../lib/storage';
import { getLastBackupDate, recordBackupTimestamp } from '../lib/draftGuard';

interface DataModalProps {
  data: AppData;
  onClose: () => void;
  onReplaceData: (next: AppData, message: string) => void;
  onResetEmpty: () => void;
  onLoadSample: () => void;
  onBackupRecorded: () => void;
}

export function DataModal({
  data,
  onClose,
  onReplaceData,
  onResetEmpty,
  onLoadSample,
  onBackupRecorded,
}: DataModalProps) {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [statusError, setStatusError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(() => getLastBackupDate());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleJsonExport = () => {
    exportJsonBackup(data);
    recordBackupTimestamp();
    setLastBackup(getLastBackupDate());
    onBackupRecorded();
  };

  const handleExcelExport = async () => {
    await exportExcelWorkbook(data);
    recordBackupTimestamp();
    setLastBackup(getLastBackupDate());
    onBackupRecorded();
  };

  const handleJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError('');
    try {
      const text = await file.text();
      const restored = parseJsonBackup(text);
      onReplaceData(
        restored,
        `JSON 백업에서 프로젝트 ${restored.projects.length}개와 업무 ${restored.tasks.length}건을 복원했습니다.`,
      );
      onClose();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'JSON 복원 중 오류가 발생했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError('');
    try {
      const restored = await parseExcelWorkbook(file);
      onReplaceData(
        restored,
        `엑셀 파일에서 프로젝트 ${restored.projects.length}개와 업무 ${restored.tasks.length}건을 불러왔습니다.`,
      );
      onClose();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : '엑셀 파일 해석 중 오류가 발생했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="overlay overlay--center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <div className="modal__header">
          <h2 id="data-modal-title">로컬 데이터 백업 및 복원</h2>
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={onClose}
            aria-label="창 닫기"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="modal__body">
          <p className="state-panel__desc" style={{ textAlign: 'left', maxWidth: 'none' }}>
            모든 업무 데이터는 외부 서버로 전송되지 않고 현재 브라우저의 IndexedDB에 저장됩니다. 사내 PC 교체나 백업 시 JSON 또는 엑셀(.xlsx) 파일로 보관하고 복원할 수 있습니다.
          </p>

          <p className="field-help">
            마지막 백업 일자:{' '}
            <strong className="fig">{lastBackup ?? '기록 없음 (7일 주기로 백업 안내가 표시됩니다)'}</strong>
          </p>

          <div className="well" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            <h3>JSON 전체 백업 (권장)</h3>
            <p className="field-help">프로젝트, 업무, 체크리스트, 진척 메모, 템플릿 전체를 손실 없이 백업하고 복원합니다.</p>
            <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--primary" onClick={handleJsonExport}>
                <Download size={14} aria-hidden="true" />
                <span>JSON 백업 저장</span>
              </button>
              <button
                type="button"
                className="btn btn--stock"
                onClick={() => jsonInputRef.current?.click()}
              >
                <Upload size={14} aria-hidden="true" />
                <span>JSON 파일 불러오기</span>
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                aria-label="JSON 백업 파일 선택"
                onChange={handleJsonImport}
              />
            </div>
          </div>

          <div className="well" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            <h3>엑셀 (.xlsx) 내보내기 및 불러오기</h3>
            <p className="field-help">Projects, Tasks, ProgressLogs 3개 시트로 정리된 엑셀 파일을 저장하거나 다시 불러옵니다.</p>
            <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--stock" onClick={() => void handleExcelExport()}>
                <FileSpreadsheet size={14} aria-hidden="true" />
                <span>엑셀(.xlsx) 다운로드</span>
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => excelInputRef.current?.click()}
              >
                <Upload size={14} aria-hidden="true" />
                <span>엑셀(.xlsx) 불러오기</span>
              </button>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="visually-hidden"
                aria-label="엑셀 파일 선택"
                onChange={handleExcelImport}
              />
            </div>
          </div>

          <div className="well" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            <h3>샘플 데이터 및 초기화</h3>
            <p className="field-help">
              현재 프로젝트 <span className="fig">{data.projects.length}</span>개, 업무{' '}
              <span className="fig">{data.tasks.length}</span>건이 저장되어 있습니다.
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className="btn btn--quiet" onClick={onLoadSample}>
                <RotateCcw size={14} aria-hidden="true" />
                <span>사무·기획 샘플 다시 불러오기</span>
              </button>

              {confirmClear ? (
                <>
                  <button type="button" className="btn btn--danger" onClick={onResetEmpty}>
                    <span>전체 비우기 확정</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => setConfirmClear(false)}
                  >
                    <span>취소</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>모든 데이터 비우고 새로 시작</span>
                </button>
              )}
            </div>
          </div>

          {statusError ? <p className="field-error" role="alert">{statusError}</p> : null}
        </div>

        <div className="modal__footer">
          <button type="button" className="btn btn--quiet" onClick={onClose}>
            <span>닫기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
