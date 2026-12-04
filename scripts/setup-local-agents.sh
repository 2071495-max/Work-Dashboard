#!/usr/bin/env bash
set -euo pipefail

echo "=== Work-Dashboard 로컬 에이전트 환경 설정 (Hallmark + Claude-Mem) ==="
echo ""
echo "[1/2] Nutlope/hallmark 디자인 스킬 설치"
npx --yes skills add nutlope/hallmark -g || echo "hallmark 설치를 건너뛰었습니다. 필요 시 'npx skills add nutlope/hallmark -g'를 직접 실행하세요."

echo ""
echo "[2/2] thedotmack/claude-mem 세션 기억 플러그인 설치"
echo "특정 IDE만 지정하려면 예: npx claude-mem install --ide antigravity (또는 claude-code, cursor, opencode)"
npx --yes claude-mem install

echo ""
echo "설치가 완료되었습니다. IDE/에이전트를 재시작하면 새 세션부터 claude-mem과 hallmark가 활성화됩니다."
