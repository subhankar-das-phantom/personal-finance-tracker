import React, { useState, useEffect, useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import Sidebar from './Sidebar';
import MobileTopBar from './MobileTopBar';
import MobileDrawer from './MobileDrawer';
import WalletManagementModal from '../WalletManagementModal';
import TransferModal from '../TransferModal';

export const AppLayout = ({ children }) => {
  const { token } = useContext(AuthContext);
  const { isManageWalletsOpen, setIsManageWalletsOpen, isTransferModalOpen, setIsTransferModalOpen } = useWallet();
  const location = useLocation();

  // Desktop Collapsed State with LocalStorage Persistence
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  // Mobile Drawer Open State
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar_collapsed', String(next));
      } catch (err) {
        console.error('Failed to save sidebar state to localStorage:', err);
      }
      return next;
    });
  };

  // Keyboard shortcut: Ctrl+B or Cmd+B to toggle sidebar collapse
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const target = e.target;
        const isInputField =
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable;

        if (!isInputField) {
          e.preventDefault();
          toggleCollapse();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Determine if on unauthenticated route (Login or Register)
  const isAuthRoute = ['/login', '/register'].includes(location.pathname);

  // If user is not authenticated or viewing auth pages, render clean standalone view
  if (!token || isAuthRoute) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] text-slate-900 dark:text-slate-100 flex flex-col">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* ── Fixed Desktop Sidebar ── */}
      <Sidebar isCollapsed={isCollapsed} onToggleCollapse={toggleCollapse} />

      {/* ── Pinned Mobile Top Bar ── */}
      <MobileTopBar onOpenDrawer={() => setIsMobileDrawerOpen(true)} />

      {/* ── Mobile Sheet Drawer ── */}
      <MobileDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
      />

      {/* ── Dynamic Content Container ── */}
      <div
        className={`flex-1 flex flex-col transition-[padding] duration-300 ease-in-out ${
          isCollapsed ? 'md:pl-[68px]' : 'md:pl-64'
        }`}
      >
        <main className="flex-1 w-full">{children}</main>
      </div>

      {/* ── Global Multi-Wallet Modals ── */}
      <WalletManagementModal
        isOpen={isManageWalletsOpen}
        onClose={() => setIsManageWalletsOpen(false)}
      />
      <TransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
      />
    </div>
  );
};

export default AppLayout;
