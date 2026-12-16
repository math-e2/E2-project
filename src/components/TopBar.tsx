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

  // Inside a lesson, collapse the top bar automatically and reveal on hover/click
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
      {/* Top hover strip when collapsed */}
      {!isExpanded && (
        <div
          onMouseEnter={() => setHoverRevealed(true)}
          className="fixed top-0 inset-x-0 h-3 z-50 no-print"
        />
      )}

      {/* Centered "Everest Toán 6" collapsed pill matching reference screenshot */}
      {!isExpanded && (
        <div
          onMouseEnter={() => setHoverRevealed(true)}
          className="fixed top-0 left-1/2 -translate-x-1/2 z-50 no-print"
        >
          <button
            type="button"
            onClick={() => setHoverRevealed(true)}
            className="inline-flex items-center gap-2 px-4 py-1 rounded-b-xl bg-[#0F2942] text-white border-x-2 border-b-2 border-[#071E12] shadow-md text-xs font-extrabold hover:bg-[#163A5C] transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-[#FF6B00] shrink-0" />
            <span>Everest Toán 6</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-300" />
          </button>
        </div>
      )}

      {/* Full Top Bar (sticky outside lesson, hover-overlay inside lesson) */}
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
          } z-50 h-16 bg-[#0F2942] text-white border-b-2 border-[#071E12] shadow-lg transition-all no-print animate-fade-slide-up`}
        >
          <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2">
            {/* Brand Logo */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => onSelectTab('overview')}
                className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
              >
                <div className="bg-white rounded-xl px-2 py-1 border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] flex items-center justify-center">
                  <img
                    src="/assets/aistudio/image_f21c014b.png"
                    alt="Everest Education"
                    className="h-7 w-auto object-contain"
                  />
                </div>
                <div className="hidden sm:flex flex-col leading-tight">
                  <span className="text-sm font-extrabold text-white">Toán 6</span>
                </div>
              </button>
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1.5">
              {visibleNavItems.map((item) => {
                const isActive = !hasActiveLesson && activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectTab(item.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#FFD233] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12]'
                        : 'text-slate-100 hover:bg-white/10 border-2 border-transparent'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <BandwidthMonitorButton variant="header" />
              <PWAInstallButton variant="header" />

              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors cursor-pointer"
                  title="Tài khoản & Cài đặt"
                >
                  <span className="w-6 h-6 rounded-lg bg-[#FF6B00] text-white border border-[#071E12] flex items-center justify-center text-[11px] font-extrabold">
                    {currentAccount.initials}
                  </span>
                  <span className="hidden lg:inline max-w-[130px] truncate">
                    {currentAccount.name}
                  </span>
                  <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#FFD233] text-[#0C2332] text-[10px] font-extrabold uppercase">
                    {currentAccount.role === 'admin' ? 'Admin' : 'GV'}
                  </span>
                  <Settings className="w-3.5 h-3.5 text-slate-300" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FFF8EB] hover:bg-[#FFD233] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <img
                    src="/assets/aistudio/image_699635eb.png"
                    alt="Đăng nhập"
                    className="h-6 w-auto rounded object-cover"
                  />
                  <span>Đăng nhập</span>
                </button>
              )}

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Đăng xuất"
                  className="hidden sm:inline-flex items-center justify-center p-2 rounded-xl bg-white/10 hover:bg-rose-600 text-white transition-colors cursor-pointer"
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
                className="hidden md:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Mở menu"
                className="md:hidden inline-flex items-center justify-center p-2 rounded-xl bg-white/10 text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden bg-[#0F2942] border-b-2 border-[#071E12] px-4 py-3 space-y-2 shadow-xl">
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
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-extrabold cursor-pointer ${
                      isActive
                        ? 'bg-[#FFD233] text-[#0C2332] border-2 border-[#071E12]'
                        : 'text-white hover:bg-white/10'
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
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-extrabold text-rose-200 hover:bg-rose-600 hover:text-white cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              )}
            </div>
          )}
        </header>
      )}

      {/* Mobile Bottom Nav (only show outside active lesson or toggleable) */}
      {!hasActiveLesson && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0F2942] border-t-2 border-[#071E12] px-2 py-1.5 flex items-center justify-around no-print">
          {visibleNavItems.map((item) => {
            const isActive = !hasActiveLesson && activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                  isActive ? 'text-[#FFD233]' : 'text-slate-200'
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
