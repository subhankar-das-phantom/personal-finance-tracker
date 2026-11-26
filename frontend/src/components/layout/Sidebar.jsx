import React, { useContext } from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  CreditCard,
  PieChart,
  PiggyBank,
  HandCoins,
  User,
  LogOut,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Wallet,
  Globe,
} from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatCurrency } from '../../utils/currency';

const MotionDiv = motion.div;

// eslint-disable-next-line react-refresh/only-export-components
export const NAV_ITEMS = [
  {
    name: 'Dashboard',
    to: '/',
    icon: LayoutDashboard,
    category: 'Overview',
    shortcut: 'G D',
  },
  {
    name: 'Transactions',
    to: '/transactions',
    icon: CreditCard,
    category: 'Activity',
    shortcut: 'G T',
  },
  {
    name: 'Analytics',
    to: '/analytics',
    icon: PieChart,
    category: 'Insights',
    shortcut: 'G A',
  },
  {
    name: 'Budget Goals',
    to: '/budget',
    icon: PiggyBank,
    category: 'Planning',
    shortcut: 'G B',
  },
  {
    name: 'Debts & EMIs',
    to: '/debts',
    icon: HandCoins,
    category: 'Loans & Debts',
    shortcut: 'G E',
  },
  {
    name: 'Profile & Settings',
    to: '/profile',
    icon: User,
    category: 'Account',
    shortcut: 'G P',
  },
];

export const Sidebar = ({ isCollapsed = false, onToggleCollapse }) => {
  const { user, logout } = useContext(AuthContext);
  const { activeWallet, summary, setIsTransferModalOpen } = useWallet();
  const { currency } = useCurrency();
  const location = useLocation();

  // Active wallet display calculation
  const selectedBalance = activeWallet ? activeWallet.balance : summary.totalBalance;
  const selectedTitle = activeWallet ? activeWallet.name : 'All Wallets';

  return (
    <aside
      className={`hidden md:flex fixed inset-y-0 left-0 z-40 bg-white dark:bg-[#0c101a] border-r border-slate-200/80 dark:border-white/[0.07] flex-col transition-[width] duration-300 ease-in-out select-none shadow-sm ${
        isCollapsed ? 'w-[68px]' : 'w-64'
      }`}
      aria-label="Application navigation"
    >
      {/* ── Brand Header & Collapse Toggle ── */}
      <div className="h-16 min-h-[64px] border-b border-slate-200/80 dark:border-white/[0.07] px-3.5 flex items-center justify-between shrink-0 overflow-hidden">
        <Link
          to="/"
          className={`flex items-center gap-3 min-w-0 group ${
            isCollapsed ? 'mx-auto' : ''
          }`}
          title="FinanceTracker Dashboard"
        >
          {/* Logo Mark */}
          <div className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold text-sm shadow-xs shrink-0 group-hover:border-blue-400/60 transition-colors">
            <Wallet className="w-4 h-4" />
          </div>

          {/* Logo Title (hidden in collapsed state) */}
          {!isCollapsed && (
            <div className="flex flex-col min-w-0 select-none animate-in fade-in duration-200">
              <span className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                FinanceTracker
              </span>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono tracking-wider truncate uppercase">
                Personal Finance
              </span>
            </div>
          )}
        </Link>

        {/* Desktop Collapse Toggle Button */}
        {!isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
            title="Collapse Sidebar (Ctrl+B)"
            aria-label="Collapse navigation sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ── Active Scope / Wallet Balance Pill (Expanded State) ── */}
      {!isCollapsed && (
        <div className="px-3 pt-3 pb-1 shrink-0 animate-in fade-in duration-200">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121724] border border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                {activeWallet ? (
                  <Wallet className="w-3 h-3 text-blue-500 shrink-0" />
                ) : (
                  <Globe className="w-3 h-3 text-blue-500 shrink-0" />
                )}
                <span className="truncate">{selectedTitle}</span>
              </div>
              <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate mt-0.5">
                {formatCurrency(selectedBalance, currency)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsTransferModalOpen(true)}
              className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500 px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 shrink-0 hover:bg-blue-500/15 transition-colors"
              title="Quick Transfer Funds"
            >
              Transfer
            </button>
          </div>
        </div>
      )}

      {/* ── Collapsed Re-expand Button (Icon Only) ── */}
      {isCollapsed && (
        <div className="p-2 shrink-0 flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
            title="Expand Sidebar (Ctrl+B)"
            aria-label="Expand navigation sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Navigation Links ── */}
      <nav className="flex-1 px-2.5 py-2.5 space-y-1.5 overflow-y-auto no-scrollbar overflow-x-visible">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.to);

          return (
            <div key={item.to} className="relative group">
              <NavLink
                to={item.to}
                className={`relative flex items-center rounded-xl text-xs font-medium transition-colors cursor-pointer select-none h-11 ${
                  isCollapsed
                    ? 'justify-center px-0 w-full'
                    : 'justify-between px-3'
                } ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400 font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/5'
                }`}
              >
                {/* Framer-Motion Active Pill Indicator (Desktop only) */}
                {isActive && (
                  <MotionDiv
                    layoutId="sidebarActiveIndicator"
                    className="absolute inset-0 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 border border-blue-500/30 pointer-events-none"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}

                {/* Left region: Icon + Label */}
                <div
                  className={`relative z-10 flex items-center min-w-0 ${
                    isCollapsed ? 'justify-center' : 'gap-3'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors pointer-events-none ${
                      isActive
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                    }`}
                  />
                  {!isCollapsed && (
                    <span className="truncate pointer-events-none font-medium">
                      {item.name}
                    </span>
                  )}
                </div>

                {/* Active Chevron Indicator (Expanded state only) */}
                {isActive && !isCollapsed && (
                  <ChevronRight className="relative z-10 w-3.5 h-3.5 text-blue-500/80 shrink-0 pointer-events-none" />
                )}
              </NavLink>

              {/* Collapsed Rail Hover Tooltip (Desktop Only, Right-aligned, GPU-accelerated) */}
              {isCollapsed && (
                <div className="absolute left-[calc(100%+10px)] top-1/2 -translate-y-1/2 px-3 py-2 bg-slate-900 dark:bg-[#10141e] border border-slate-700/80 dark:border-white/10 rounded-xl shadow-2xl shadow-black/80 text-left pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50 whitespace-nowrap min-w-[140px]">
                  <div className="text-xs font-semibold text-slate-100 flex items-center justify-between gap-3">
                    <span>{item.name}</span>
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 text-[9px] font-mono bg-slate-800 text-slate-300 border border-slate-700 rounded">
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                  {item.category && (
                    <div className="text-[10px] text-blue-400 font-mono mt-0.5">
                      {item.category}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ── User Profile & Sign Out Bar ── */}
      <div className="p-3 border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-50/60 dark:bg-[#0a0e17]/80 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2 relative group">
            <Link
              to="/profile"
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 border border-blue-500/40 flex items-center justify-center text-white font-bold text-xs uppercase shadow-sm cursor-pointer hover:scale-105 transition-transform"
              title={`${user?.username || 'User'} (Profile)`}
            >
              {user?.username?.charAt(0).toUpperCase() || 'U'}
            </Link>
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Sign Out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4 pointer-events-none" />
            </button>

            {/* Collapsed Tooltip for Profile */}
            <div className="absolute left-[calc(100%+10px)] bottom-2 px-3 py-2 bg-slate-900 dark:bg-[#10141e] border border-slate-700/80 dark:border-white/10 rounded-xl shadow-2xl text-left pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50 whitespace-nowrap">
              <div className="text-xs font-semibold text-slate-100">{user?.username}</div>
              <div className="text-[10px] text-slate-400 font-mono">View Profile</div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-[#121724] border border-slate-200/80 dark:border-white/[0.06]">
            <Link to="/profile" className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-90 transition-opacity">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white font-bold text-xs uppercase shrink-0 shadow-sm">
                {user?.username?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="min-w-0 flex flex-col select-none">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user?.username || 'User'}
                </span>
                <span className="text-[10px] text-slate-400 dark:text-zinc-400 truncate font-mono">
                  Personal Account
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
              title="Sign Out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4 pointer-events-none" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
