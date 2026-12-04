import { useState } from 'react';
import {
  Calendar,
  Database,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Moon,
  Presentation,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { ActiveTab } from '../types/work';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenMemory: () => void;
  onToggleBriefing: () => void;
  onOpenData: () => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  attentionCount: number;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: '종합 요약', icon: LayoutDashboard },
  { id: 'workspace', label: '업무 관리', icon: FolderKanban },
  { id: 'calendar', label: '캘린더', icon: Calendar },
  { id: 'report', label: '상사 보고서', icon: FileText },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onOpenMemory,
  onToggleBriefing,
  onOpenData,
  themeMode,
  onToggleTheme,
  attentionCount,
}: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (tab: ActiveTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <header className="topbar">
      <div className="topbar__inner">
        <a
          href="?tab=overview"
          className="brand"
          aria-label="업무 진척도 대시보드 홈으로 이동"
          onClick={(e) => {
            e.preventDefault();
            handleNav('overview');
          }}
        >
          <span className="brand__mark" aria-hidden="true">
            <FolderKanban size={15} strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="brand__name">Work Ledger</span>
        </a>

        <nav className="nav-tabs" aria-label="주요 화면">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className="nav-tab"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => handleNav(item.id)}
              >
                <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === 'overview' && attentionCount > 0 ? (
                  <span className="tag tag--accent fig" aria-label={`주의 필요 업무 ${attentionCount}건`}>
                    {attentionCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="topbar__actions">
          <button
            type="button"
            className="btn btn--quiet"
            onClick={onOpenMemory}
            aria-label="업무 기억 검색 열기 (단축키 Ctrl+K)"
            title="업무 기억 검색 (⌘K)"
          >
            <Search size={15} strokeWidth={1.8} aria-hidden="true" />
            <span className="topbar__wide-only">기억 검색</span>
            <span className="kbd-hint topbar__wide-only" aria-hidden="true">
              ⌘ K
            </span>
          </button>

          <button
            type="button"
            className="btn btn--stock topbar__desktop-only"
            onClick={onToggleBriefing}
          >
            <Presentation size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>브리핑 모드</span>
          </button>

          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={onOpenData}
            aria-label="데이터 백업 및 복원"
            title="데이터 백업 및 복원"
          >
            <Database size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={onToggleTheme}
            aria-label={themeMode === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            title={themeMode === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
          >
            {themeMode === 'dark' ? (
              <Sun size={16} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Moon size={16} strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="btn btn--quiet btn--icon mobile-menu-btn"
            aria-label={mobileOpen ? '메뉴 닫기' : '메뉴 열기'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X size={16} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Menu size={16} strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="mobile-drawer" role="region" aria-label="모바일 탐색 메뉴">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="nav-tab"
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => handleNav(item.id)}
              >
                <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            className="btn btn--stock"
            onClick={() => {
              setMobileOpen(false);
              onToggleBriefing();
            }}
          >
            <Presentation size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>브리핑 모드</span>
          </button>
        </div>
      ) : null}
    </header>
  );
}
