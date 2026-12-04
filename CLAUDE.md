# CLAUDE.md

이 프로젝트의 에이전트 공통 규칙은 [`AGENTS.md`](AGENTS.md)를 따릅니다.

## 빠른 요약

- **앱 스택**: React 19 + TypeScript + Vite (정적 배포: GitHub Pages), 브라우저 로컬 IndexedDB + JSON/Excel(`.xlsx`) 백업·복원
- **디자인 가드 (`Nutlope/hallmark`)**:
  - `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/app.css`의 Coral 테마 토큰과 상단 Hallmark 스탬프를 유지합니다.
  - UI 변경 후 `sloplint.mjs --scope app`로 Floor 0 FAIL을 확인합니다.
- **기억 관리 (`thedotmack/claude-mem`)**:
  - 새 세션 시작 시 `claude-mem`이 주입한 이전 맥락 인덱스를 우선 확인하고, 필요 시 `search → timeline → get_observations` 3단계로 세부 기록만 조회합니다.
  - 보고용 텍스트나 메모의 비공개 구간은 `<private>...</private>` 태그를 사용합니다.
- **검증**: 코드 수정 후 반드시 `npm run typecheck && npm test && npm run build`를 실행합니다.
