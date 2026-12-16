import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Layers,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { ActiveTab, UserAccount } from '../types';
import { BandwidthMonitorButton } from './BandwidthMonitor';
import { PWAInstallButton } from './PWAControls';

interface TopBarProps {
  activeTab: ActiveTab;
  hasActiveLesson: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  currentAccount: UserAccount;
  isAuthenticated: boolean;
  onOpenSettings: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  hasActiveLesson,
  onSelectTab,
  currentAccount,
  isAuthenticated,
  onOpenSettings,
  onOpenLogin,
  onLogout,
}) => {
  const [pinnedOpen, setPinnedOpen] = useState(true);
  const [hoverRevealed, setHoverRevealed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (hasActiveLesson) {
      setPinnedOpen(false);
      setHoverRevealed(false);
    } else {
      setPinnedOpen(true);
      setHoverRevealed(false);
    }
  }, [hasActiveLesson]);

  const navItems: { key: ActiveTab; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { key: 'topics', label: 'Chương trình', icon: <Layers className="w-4 h-4" /> },
    { key: 'lessons', label: '48 Bài học', icon: <BookOpen className="w-4 h-4" /> },
    {
      key: 'library',
      label: 'Thư viện',
      icon: <FolderOpen className="w-4 h-4" />,
      adminOnly: true,
    },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.adminOnly || currentAccount.role === 'admin'
  );

  const isExpanded = pinnedOpen || hoverRevealed;

  return (
    <>
      {!isExpanded && (
        <div
          onMouseEnter={() => setHoverRevealed(true)}
          className="fixed top-0 inset-x-0 h-3 z-50 no-print"
        />
      )}

      {!isExpanded && (
        <div
          onMouseEnter={() => setHoverRevealed(true)}
          className="fixed top-0 left-1/2 -translate-x-1/2 z-50 no-print"
        >
          <button
            type="button"
            onClick={() => setHoverRevealed(true)}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-b-2xl bg-[#FAF7F3]/95 backdrop-blur-md text-[#222220] border-x border-b border-[#E6DDD3] shadow-[0_6px_18px_rgba(38,32,26,0.08)] text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="text-[#C24E0E] font-bold">Everest Toán 6</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#6E665E]" />
          </button>
        </div>
      )}

      {isExpanded && (
        <header
          onMouseLeave={() => {
            if (!pinnedOpen) {
              setHoverRevealed(false);
              setMobileMenuOpen(false);
            }
          }}
          className={`${
            hasActiveLesson ? 'fixed top-0 inset-x-0' : 'sticky top-0'
          } z-50 h-16 bg-[#FAF7F3]/95 backdrop-blur-md text-[#222220] border-b border-[#E6DDD3] shadow-[0_4px_20px_rgba(38,32,26,0.04)] transition-all no-print animate-fade-slide-up`}
        >
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            {/* Brand Logo */}
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTab('overview')}
                className="flex items-center gap-3 text-left cursor-pointer group shrink-0"
              >
                <div className="bg-white rounded-xl px-2.5 py-1.5 border border-[#E6DDD3] shadow-[0_2px_8px_rgba(38,32,26,0.04)] flex items-center justify-center group-hover:border-[#C24E0E]/40 transition-colors">
                  <img
                    src="/assets/aistudio/image_f21c014b.png"
                    alt="Everest Education"
                    className="h-6 w-auto object-contain"
                  />
                </div>
                <span className="hidden sm:inline text-sm font-bold tracking-tight text-[#222220] group-hover:text-[#C24E0E] transition-colors whitespace-nowrap">
                  Toán 6
                </span>
              </button>
            </div>

            {/* Desktop Navigation — Amber underline tabs matching reference */}
            <nav className="hidden md:flex items-center gap-7 h-full">
              {visibleNavItems.map((item) => {
                const isActive = !hasActiveLesson && activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectTab(item.key)}
                    className={`relative h-full inline-flex items-center gap-2 px-1 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-[#C24E0E]'
                        : 'text-[#6E665E] hover:text-[#222220]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {isActive && (
                      <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#C24E0E]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {isAuthenticated && currentAccount.role === 'admin' && (
                <BandwidthMonitorButton variant="header" canOpen={true} />
              )}
              <PWAInstallButton variant="header" />

              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#E6DDD3] text-xs font-semibold text-[#222220] shadow-[0_2px_8px_rgba(38,32,26,0.03)] transition-colors cursor-pointer whitespace-nowrap"
                  title="Tài khoản & Cài đặt"
                >
                  <span className="w-6 h-6 rounded-lg bg-[#C24E0E] text-white flex items-center justify-center text-[11px] font-bold">
                    {currentAccount.initials}
                  </span>
                  <span className="hidden lg:inline max-w-[130px] truncate">
                    {currentAccount.name}
                  </span>
                  <span className="hidden sm:inline text-[11px] font-medium text-[#6E665E]">
                    · {currentAccount.role === 'admin' ? 'Admin' : 'GV'}
                  </span>
                  <Settings className="w-3.5 h-3.5 text-[#6E665E]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold shadow-[0_4px_12px_rgba(194,78,14,0.2)] cursor-pointer whitespace-nowrap"
                >
                  <span>Đăng nhập</span>
                </button>
              )}

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Đăng xuất"
                  className="hidden sm:inline-flex items-center justify-center p-2 rounded-xl bg-white hover:bg-[#FCE9D6] hover:text-[#C24E0E] border border-[#E6DDD3] text-[#6E665E] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPinnedOpen(false);
                  setHoverRevealed(false);
                }}
                title="Thu gọn thanh tiêu đề"
                className="hidden md:inline-flex items-center justify-center p-1.5 rounded-lg text-[#6E665E] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Mở menu"
                className="md:hidden inline-flex items-center justify-center p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#222220] cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden bg-[#FAF7F3] border-b border-[#E6DDD3] px-4 py-3 space-y-1.5 shadow-[0_12px_28px_rgba(38,32,26,0.08)]">
              {visibleNavItems.map((item) => {
                const isActive = !hasActiveLesson && activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.key);
                      setMobileMenuOpen(false);
                      setHoverRevealed(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                      isActive
                        ? 'bg-[#FCE9D6] text-[#C24E0E]'
                        : 'text-[#222220] hover:bg-[#F4EEE7]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setHoverRevealed(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              )}
            </div>
          )}
        </header>
      )}

      {/* Mobile Bottom Nav */}
      {!hasActiveLesson && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FAF7F3]/95 backdrop-blur-md border-t border-[#E6DDD3] px-2 py-1.5 flex items-center justify-around no-print">
          {visibleNavItems.map((item) => {
            const isActive = !hasActiveLesson && activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-semibold cursor-pointer ${
                  isActive ? 'text-[#C24E0E]' : 'text-[#6E665E]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
};
