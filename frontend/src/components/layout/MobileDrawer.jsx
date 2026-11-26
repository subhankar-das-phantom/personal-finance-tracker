import React, { useEffect, useContext, useRef } from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

const MotionDiv = motion.div;
const MotionAside = motion.aside;
import {
  X,
  Wallet,
  Globe,
  LogOut,
  ChevronRight,
  ArrowLeftRight,
} from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatCurrency } from '../../utils/currency';
import { NAV_ITEMS } from './Sidebar';

export const MobileDrawer = ({ isOpen = false, onClose }) => {
  const { user, logout } = useContext(AuthContext);
  const { activeWallet, summary, setIsTransferModalOpen } = useWallet();
  const { currency } = useCurrency();
  const location = useLocation();
  const prevPathnameRef = useRef(location.pathname);

  // 1. Body Scroll Lock when Drawer is Open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // 2. Auto-close on Route Change
  useEffect(() => {
    if (prevPathnameRef.current !== location.pathname) {
      prevPathnameRef.current = location.pathname;
      if (isOpen && onClose) {
        onClose();
      }
    }
  }, [location.pathname, isOpen, onClose]);

  // 3. Escape Key Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const selectedBalance = activeWallet ? activeWallet.balance : summary.totalBalance;
  const selectedTitle = activeWallet ? activeWallet.name : 'All Wallets';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop Blur Overlay */}
          <MotionDiv
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs md:hidden"
            aria-hidden="true"
          />

          {/* Drawer Sheet */}
          <MotionAside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white dark:bg-[#0c101a] border-r border-slate-200/80 dark:border-white/[0.07] shadow-2xl flex flex-col md:hidden select-none"
            aria-label="Mobile navigation sheet"
          >
            {/* Sheet Header */}
            <div className="h-14 min-h-[56px] border-b border-slate-200/80 dark:border-white/[0.07] px-4 flex items-center justify-between shrink-0">
              <Link to="/" onClick={onClose} className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white">
                    FinanceTracker
                  </span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono tracking-wider uppercase">
                    Personal Finance
                  </span>
                </div>
              </Link>

              {/* Close Button with 44x44px minimum touch target */}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors flex items-center justify-center cursor-pointer"
                aria-label="Close navigation sheet"
              >
                <X className="w-5 h-5 pointer-events-none" />
              </button>
            </div>

            {/* Active Wallet Banner in Mobile Drawer */}
            <div className="p-3 pb-1 shrink-0">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121724] border border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-2">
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
                  onClick={() => {
                    onClose();
                    setIsTransferModalOpen(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/15 transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Transfer</span>
                </button>
              </div>
            </div>

            {/* Navigation Links with Min-44px Touch Targets */}
            <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto no-scrollbar">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.to === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.to);

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className={`min-h-[44px] h-11 px-3.5 rounded-xl flex items-center justify-between text-xs font-medium transition-colors cursor-pointer select-none active:scale-[0.98] ${
                      isActive
                        ? 'bg-blue-600/15 dark:bg-blue-500/15 border border-blue-500/30 text-blue-600 dark:text-blue-400 font-semibold'
                        : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 pointer-events-none ${
                          isActive
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 dark:text-zinc-400'
                        }`}
                      />
                      <span className="truncate pointer-events-none font-medium">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 uppercase">
                        {item.category}
                      </span>
                      <ChevronRight
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-300 dark:text-zinc-600'
                        }`}
                      />
                    </div>
                  </NavLink>
                );
              })}
            </nav>

            {/* Bottom Profile & Sign Out Bar with iOS Safe Area Padding */}
            <div className="p-3 border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-50/60 dark:bg-[#0a0e17]/80 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#121724] border border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-2 mb-2">
                <Link
                  to="/profile"
                  onClick={onClose}
                  className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-90 transition-opacity"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white font-bold text-xs uppercase shrink-0 shadow-sm">
                    {user?.username?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div className="min-w-0 flex flex-col select-none">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {user?.username || 'User'}
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-zinc-400 truncate font-mono">
                      {user?.email || 'Active Account'}
                    </span>
                  </div>
                </Link>
              </div>

              {/* 44px Full-width Logout Button */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  logout();
                }}
                className="w-full min-h-[44px] h-11 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/20 transition-colors flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <LogOut className="w-4 h-4 pointer-events-none" />
                <span>Sign Out</span>
              </button>
            </div>
          </MotionAside>
        </>
      )}
    </AnimatePresence>
  );
};

export default MobileDrawer;
