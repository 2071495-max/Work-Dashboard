# AGENTS.md — Work-Dashboard

이 저장소는 **개인 업무 진척도 관리 및 상사 보고용 정적 웹 대시보드**입니다.
향후 에이전트(Antigravity, Claude Code, Codex, Cursor, OpenCode 등)로 UI/기능을 수정할 때 아래 두 규칙을 준수합니다.

## 1. 디자인 시스템 (`Nutlope/hallmark` v2 · App Screen Scope)

- **선택된 테마**: `Coral` (`modern-minimal`, `light+dark` re-derived OKLCH tokens)
- **토큰 단일 출처**: 모든 색상·간격·폰트·그림자는 [`src/styles/tokens.css`](src/styles/tokens.css)에서만 정의합니다.
- **절대 금지 (Floor Gates)**:
  - `tokens.css` 바깥에 원시 색상(`#hex`, `rgb()`, `oklch()`) 또는 `font-family` 리터럴 작성 금지 (Gate 48, 7a)
  - `--space-*` 토큰이 있는 간격에 원시 `px` 작성 금지 (Gate 24a)
  - 라벨·테이블 헤더·배지·네비게이션에 `uppercase` 또는 과도한 자간(`> 0.03em`) 금지 (Gate 67)
  - `transition: all`, `width`/`height`/`top`/`left` 애니메이션 금지 — `transform`/`opacity`만 사용 (Gate 10a)
  - 카드 안의 카드 금지 (Gate 4) — `paper` → 1px `rule` → `paper-2` well → `cotton` sheet 계층 유지
  - 차트는 인라인 SVG 가로 막대 / 누적 막대만 사용 (파이·도넛·게이지 금지)
  - 이모지를 UI 아이콘 대신 사용 금지 (`lucide-react` 단일 라이브러리 사용, Gate 30a)
- **검증 명령**:
  ```bash
  npx skills add nutlope/hallmark
  node ~/.claude/skills/hallmark/scripts/sloplint.mjs src/styles/app.css src/components --scope app --genre modern-minimal
  ```
- **빌드 로그**: `.hallmark/log.json`에 테마·축·검증 결과를 기록합니다.

## 2. 세션 간 영속 기억 (`thedotmack/claude-mem`)

- 로컬 PC에서 개발을 이어갈 때 `claude-mem`을 설치해 세션 간 맥락을 자동 유지합니다:
  ```bash
  ./scripts/setup-local-agents.sh
  # 또는 개별 실행:
  npx claude-mem install
  ```
- **3단계 점진 조회 워크플로우** (`mem-search`):
  1. `search` — 관련 관찰 인덱스(ID·요약) 조회
  2. `timeline` — 선택된 관찰 전후 시간순 맥락 확인
  3. `get_observations` — 필요한 ID의 상세 원문만 선택 조회
- **민감 정보 보호**: 커밋·로그·메모에 민감한 개인/사내 정보를 기록할 때 `<private>...</private>` 태그로 감싸면 `claude-mem` 저장 및 대시보드 상사 보고서/브리핑 모드에서 모두 자동 제외됩니다.

## 3. 개발 및 검증 명령

```bash
npm install
npm run dev        # 로컬 개발 서버
npm run typecheck  # TypeScript 검사
npm test           # Vitest 핵심 로직 단위 테스트
npm run build      # 프로덕션 빌드
```
