import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wallet,
  Globe,
  ChevronDown,
  ArrowLeftRight,
  Settings,
  Check,
  X,
} from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { formatCurrency } from '../utils/currency';
import { useCurrency } from '../context/CurrencyContext';

const MotionDiv = motion.div;

const DROPDOWN_WIDTH = 352; // 22rem (sm:w-88)
const VIEWPORT_MARGIN = 12;

const WalletSelector = ({ className = '', align = 'auto', compact = false }) => {
  const {
    activeWallets,
    activeWallet,
    activeWalletId,
    setActiveWalletId,
    summary,
    setIsManageWalletsOpen,
    setIsTransferModalOpen,
  } = useWallet();

  const { currency } = useCurrency();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [desktopPos, setDesktopPos] = useState({ top: 0, left: 12 });

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mobile = vw < 640;
    setIsMobile(mobile);

    if (!mobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const maxLeft = Math.max(VIEWPORT_MARGIN, vw - DROPDOWN_WIDTH - VIEWPORT_MARGIN);

      let preferRight = align === 'right';
      if (align === 'auto') {
        const spaceRight = vw - rect.left;
        preferRight = spaceRight < DROPDOWN_WIDTH + VIEWPORT_MARGIN || rect.left > vw / 2;
      }

      const rawLeft = preferRight ? rect.right - DROPDOWN_WIDTH : rect.left;
      const clampedLeft = Math.min(Math.max(VIEWPORT_MARGIN, rawLeft), maxLeft);

      const estimatedHeight = 360;
      const spaceBelow = vh - rect.bottom - 8;
      const top =
        spaceBelow < 220 && rect.top > estimatedHeight
          ? Math.max(VIEWPORT_MARGIN, rect.top - estimatedHeight - 8)
          : Math.min(rect.bottom + 8, vh - 160);

      setDesktopPos({ top, left: clampedLeft });
    }
  }, [align]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      const inTrigger = dropdownRef.current?.contains(e.target);
      const inMenu = menuRef.current?.contains(e.target);
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  const selectedTitle = activeWallet ? activeWallet.name : 'All Wallets';
  const selectedBalance = activeWallet ? activeWallet.balance : summary.totalBalance;

  const menuContent = (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Mobile Backdrop */}
          {isMobile && (
            <MotionDiv
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-[60] sm:hidden"
              aria-hidden="true"
            />
          )}

          {/* Dropdown Panel: inset-x-3 fixed on mobile, viewport-clamped fixed on sm+ */}
          <MotionDiv
            ref={menuRef}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            style={
              isMobile
                ? undefined
                : { top: `${desktopPos.top}px`, left: `${desktopPos.left}px`, width: `${DROPDOWN_WIDTH}px` }
            }
            className={
              isMobile
                ? 'fixed inset-x-3 top-16 z-[70] w-auto rounded-2xl bg-white dark:bg-[#10141e] border border-slate-200 dark:border-white/10 shadow-2xl shadow-black/40 overflow-hidden font-sans'
                : 'fixed z-[70] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white dark:bg-[#10141e] border border-slate-200 dark:border-white/10 shadow-2xl shadow-black/40 overflow-hidden font-sans'
            }
            role="dialog"
            aria-label="Wallet selector menu"
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-[#161c2b] border-b border-slate-200 dark:border-white/[0.06] flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5 text-[11px]">
                <Wallet className="w-3.5 h-3.5 text-blue-500" />
                <span>Wallets ({activeWallets.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="sm:hidden min-w-[36px] min-h-[36px] -mr-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center"
                aria-label="Close wallet menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Wallets List */}
            <div className="max-h-64 overflow-y-auto p-2 space-y-1 custom-scrollbar">
              {/* Option: All Wallets Combined Overview */}
              <button
                type="button"
                onClick={() => {
                  setActiveWalletId('all');
                  setIsOpen(false);
                }}
                className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
                  activeWalletId === 'all'
                    ? 'bg-blue-500/10 border border-blue-500/20 text-blue-500'
                    : 'hover:bg-slate-50 dark:hover:bg-[#161c2b] text-slate-700 dark:text-zinc-200 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      activeWalletId === 'all'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-[#161c2b] text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      All Wallets Overview
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                      Combined total balance
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0 ml-2">
                  <span className="text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatCurrency(summary.totalBalance, currency)}
                  </span>
                  {activeWalletId === 'all' && (
                    <Check className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                  )}
                </div>
              </button>

              {/* Individual Active Wallets */}
              {activeWallets.map((wallet) => {
                const isSelected = activeWalletId === wallet._id;
                return (
                  <button
                    key={wallet._id}
                    type="button"
                    onClick={() => {
                      setActiveWalletId(wallet._id);
                      setIsOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
                      isSelected
                        ? 'bg-blue-500/10 border border-blue-500/20 text-blue-500'
                        : 'hover:bg-slate-50 dark:hover:bg-[#161c2b] text-slate-700 dark:text-zinc-200 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-[#161c2b] text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {wallet.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                          {wallet.transactionCount || 0} txns • {wallet.currency}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 flex-shrink-0 ml-2">
                      <span
                        className={`text-xs font-mono font-bold tabular-nums ${
                          wallet.balance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-500'
                        }`}
                      >
                        {formatCurrency(wallet.balance, {
                          code: wallet.currency,
                          locale: currency?.locale,
                        })}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick Actions Footer */}
            <div className="p-2 border-t border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#161c2b] flex items-center justify-between space-x-2">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsTransferModalOpen(true);
                }}
                className="flex-1 min-h-[44px] flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-200/50 dark:hover:bg-white/5 border border-slate-200 dark:border-white/10 transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-blue-500" />
                <span>Transfer</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsManageWalletsOpen(true);
                }}
                className="flex-1 min-h-[44px] flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-200/50 dark:hover:bg-white/5 border border-slate-200 dark:border-white/10 transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-slate-400" />
                <span>Manage</span>
              </button>
            </div>
          </MotionDiv>
        </>
      )}
    </AnimatePresence>
  );

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={
          compact
            ? 'flex items-center gap-2 px-2.5 py-1.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#161c2b] hover:bg-slate-100 dark:hover:bg-[#1f273d] transition-colors duration-150 text-left group'
            : 'flex items-center space-x-3 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#161c2b] hover:bg-slate-100 dark:hover:bg-[#1f273d] transition-colors duration-150 text-left group'
        }
        aria-label="Select wallet"
        aria-expanded={isOpen}
      >
        <div
          className={`${
            compact ? 'w-6 h-6 rounded-md' : 'w-7 h-7 rounded-lg'
          } bg-blue-600 flex items-center justify-center text-white flex-shrink-0`}
        >
          {activeWallet ? (
            <Wallet className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          ) : (
            <Globe className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          )}
        </div>

        {compact ? (
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-bold leading-tight text-slate-900 dark:text-white truncate max-w-[82px]">
              {selectedTitle}
            </span>
            <span className="text-[11px] font-mono font-bold tabular-nums leading-tight text-blue-500 truncate">
              {formatCurrency(selectedBalance, currency)}
            </span>
          </div>
        ) : (
          <div className="flex flex-col min-w-0 pr-1">
            <div className="flex items-center space-x-1.5">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-zinc-400 uppercase tracking-wider">
                {activeWallet ? 'Wallet' : 'Overview'}
              </span>
              {activeWallet?.isArchived && (
                <span className="text-[9px] px-1.5 py-0.2 bg-amber-500/10 text-amber-500 border border-amber-500/20 rounded font-medium">
                  Archived
                </span>
              )}
            </div>
            <div className="flex items-baseline space-x-2 truncate">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-[120px] sm:max-w-[160px]">
                {selectedTitle}
              </span>
              <span className="text-xs font-mono font-bold tabular-nums text-blue-500">
                {formatCurrency(selectedBalance, currency)}
              </span>
            </div>
          </div>
        )}

        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-transform duration-150 flex-shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Portal Dropdown Menu to escape backdrop-filter / transform / overflow ancestors */}
      {typeof document !== 'undefined' ? createPortal(menuContent, document.body) : menuContent}
    </div>
  );
};

export default WalletSelector;
