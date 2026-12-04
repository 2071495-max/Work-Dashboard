# Work-Dashboard (Work Ledger)

개인 업무 진척도를 **프로젝트 → 주요 업무 → 세부 체크리스트** 구조로 정리하고, 상사 보고서(메신저·이메일 텍스트 복사)와 미팅 화면 공유(브리핑 모드)까지 한 번에 처리하는 정적 웹 대시보드입니다.

## 주요 기능

- **완전 로컬 저장 및 백업·복원**: 별도 서버 없이 브라우저 `IndexedDB`(LocalStorage 자동 폴백)에 저장되며, **JSON 전체 백업/복원** 및 **엑셀(`.xlsx`) 내보내기/불러오기**를 지원합니다.
- **하이브리드 진척도 집계**: 체크리스트 완료 비율로 자동 계산하되, 필요 시 0~100% 슬라이더로 수동 덮어쓰기 및 자동 복귀가 가능합니다. 프로젝트 진척률은 활성 하위 업무 평균으로 자동 집계됩니다.
- **자동 리스크·주의 감지 (`지금 확인할 업무`)**: 마감 초과(지연), 마감 임박(D-3), 7일 이상 미갱신, 상사 의사결정·협조 필요 항목을 우선순위 순으로 대시보드 상단에 자동 정렬합니다.
- **4개 핵심 화면 + 브리핑 모드**:
  1. **종합 요약**: 핵심 지표 스트립, 주의 업무 큐, 인라인 SVG 진척 차트, 프로젝트 포커스 영역, 최근 진척 메모 타임라인
  2. **업무 관리**: 프로젝트별 그룹/통합 표 전환, 인라인 상태·진척률 수정, 우측 상세 서랍(체크리스트·이슈·진척 메모·참고 링크), **정기/반복 업무 템플릿 및 다음 주기 복제**, **보관함(아카이브)**
  3. **캘린더**: 월간 마감 일정 조회 및 선택한 날짜 즉시 등록
  4. **상사 보고서**: 주간·월간·지정 기간 자동 집계, 포함 항목 체크/해제, 일반 텍스트 vs 마크다운 전환, 복사 전 문구 수정, 원클릭 복사
  5. **브리핑 모드**: 편집 UI를 모두 숨긴 화상회의·대면 보고 전용 읽기 화면 (`ESC`로 종료)
- **Claude-Mem 패턴 내재화**:
  - **`Cmd+K` / `Ctrl+K` 3단계 점진 기억 검색**: 1단계 인덱스 검색 → 2단계 전후 타임라인 맥락 → 3단계 상세 원문 조회
  - **`<private>...</private>` 보호 태그**: 개인 참고 메모를 감싸두면 상사 보고서와 브리핑 모드에서 자동 제외
- **Hallmark v2 (`Coral` 테마, App Screen Scope)**:
  - 따뜻한 스톤/코튼 페이퍼 톤과 다크모드 재유도 OKLCH 토큰(`light+dark`), 인라인 SVG 차트, URL 상태 동기화

## 실행 방법

```bash
npm install
npm run dev
```

테스트 및 프로덕션 빌드:

```bash
npm run typecheck
npm test
npm run build
```

## GitHub Pages 자동 배포

`main` 브랜치에 푸시하면 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)이 타입 검사·테스트·빌드 후 GitHub Pages로 자동 배포합니다.
GitHub 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정해 주세요.

## 로컬 PC 개발 환경 (Hallmark + Claude-Mem)

로컬 PC에서 Claude Code, Cursor, Antigravity CLI 등으로 이어서 작업할 때 아래 스크립트로 `Nutlope/hallmark`와 `thedotmack/claude-mem`을 한 번에 설치할 수 있습니다:

```bash
chmod +x scripts/setup-local-agents.sh
./scripts/setup-local-agents.sh
```