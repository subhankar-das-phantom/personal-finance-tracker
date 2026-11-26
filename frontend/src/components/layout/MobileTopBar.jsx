import React from 'react';
import { Link } from 'react-router-dom';
import { Menu, Wallet } from 'lucide-react';
import WalletSelector from '../WalletSelector';

export const MobileTopBar = ({ onOpenDrawer }) => {
  return (
    <header className="md:hidden fixed top-0 inset-x-0 h-14 z-40 bg-white/95 dark:bg-[#080b11]/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/[0.07] px-2.5 flex items-center justify-between gap-2">
      {/* Left: 44px Hamburger Menu Button + Brand */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onOpenDrawer}
          className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all flex items-center justify-center cursor-pointer shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5 pointer-events-none" />
        </button>

        <Link to="/" className="flex items-center gap-2 group min-w-0">
          <div className="w-7 h-7 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold shrink-0">
            <Wallet className="w-3.5 h-3.5" />
          </div>
          <span className="font-extrabold text-[13px] sm:text-sm tracking-tight text-slate-900 dark:text-white truncate">
            FinanceTracker
          </span>
        </Link>
      </div>

      {/* Right: Compact Wallet Selector */}
      <div className="flex items-center shrink-0">
        <WalletSelector align="right" compact />
      </div>
    </header>
  );
};

export default MobileTopBar;
