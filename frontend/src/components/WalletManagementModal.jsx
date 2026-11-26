import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Wallet,
  Plus,
  Edit2,
  Check,
  Archive,
  RotateCcw,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';

const WalletManagementModal = ({ isOpen, onClose }) => {
  const {
    activeWallets,
    archivedWallets,
    createWallet,
    renameWallet,
    archiveWallet,
    unarchiveWallet,
    deleteWallet,
  } = useWallet();

  const { currency } = useCurrency();

  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'archived'
  const [isCreating, setIsCreating] = useState(false);
  const [newWalletName, setNewWalletName] = useState('');
  const [newOpeningBalance, setNewOpeningBalance] = useState('');
  const [editingWalletId, setEditingWalletId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [confirmArchiveId, setConfirmArchiveId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !editingWalletId) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, editingWalletId]);

  const totalActiveBalance = useMemo(
    () => activeWallets.reduce((sum, w) => sum + (Number(w.balance) || 0), 0),
    [activeWallets]
  );

  if (!isOpen) return null;

  const handleCreateWallet = async (e) => {
    e.preventDefault();
    if (!newWalletName.trim()) {
      setError('Wallet name is required.');
      return;
    }
    const balanceNum = parseFloat(newOpeningBalance) || 0;
    if (balanceNum < 0) {
      setError('Opening balance cannot be negative.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError('');
      await createWallet({
        name: newWalletName.trim(),
        openingBalance: balanceNum,
        currency: currency?.code || 'INR',
      });
      setNewWalletName('');
      setNewOpeningBalance('');
      setIsCreating(false);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to create wallet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartRename = (wallet) => {
    setEditingWalletId(wallet._id);
    setEditingName(wallet.name);
    setConfirmArchiveId(null);
    setConfirmDeleteId(null);
    setError('');
  };

  const handleSaveRename = async (walletId) => {
    if (!editingName.trim()) {
      setError('Wallet name is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError('');
      await renameWallet(walletId, editingName.trim());
      setEditingWalletId(null);
      setEditingName('');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to rename wallet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchive = async (walletId) => {
    try {
      setIsSubmitting(true);
      setError('');
      await archiveWallet(walletId);
      setConfirmArchiveId(null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to archive wallet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnarchive = async (walletId) => {
    try {
      setIsSubmitting(true);
      setError('');
      await unarchiveWallet(walletId);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to restore wallet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (walletId) => {
    try {
      setIsSubmitting(true);
      setError('');
      await deleteWallet(walletId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to delete wallet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentList = activeTab === 'active' ? activeWallets : archivedWallets;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div
        className="fixed inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-wallets-title"
        className="relative w-full max-w-lg bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl shadow-xl z-10 max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="manage-wallets-title"
                className="text-base font-bold text-slate-900 dark:text-white tracking-tight truncate"
              >
                Wallets
              </h3>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 truncate">
                {activeWallets.length} active · {formatCurrency(totalActiveBalance, currency)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeTab === 'active' && !isCreating && (
              <button
                type="button"
                onClick={() => {
                  setIsCreating(true);
                  setConfirmArchiveId(null);
                  setError('');
                }}
                className="h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Wallet</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4 pointer-events-none" />
            </button>
          </div>
        </div>

        {/* Segmented Tab Strip */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-[#0c101a] shrink-0">
          <div className="grid grid-cols-2 p-0.5 rounded-xl bg-slate-100 dark:bg-[#151b29] border border-slate-200/70 dark:border-white/[0.06] text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('active');
                setConfirmDeleteId(null);
              }}
              className={`h-8 rounded-lg font-semibold transition-colors cursor-pointer ${
                activeTab === 'active'
                  ? 'bg-white dark:bg-[#1e2638] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              Active ({activeWallets.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('archived');
                setConfirmArchiveId(null);
                setIsCreating(false);
              }}
              className={`h-8 rounded-lg font-semibold transition-colors cursor-pointer ${
                activeTab === 'archived'
                  ? 'bg-white dark:bg-[#1e2638] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              Archived ({archivedWallets.length})
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mx-4 sm:mx-5 mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Create Wallet Form */}
        {isCreating && (
          <form
            onSubmit={handleCreateWallet}
            className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-[#0c101a] border-b border-slate-200/80 dark:border-white/[0.06] space-y-3 shrink-0"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  Wallet Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newWalletName}
                  onChange={(e) => setNewWalletName(e.target.value)}
                  placeholder="e.g., Cash, HDFC Savings"
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141e] text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  maxLength={100}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  Opening Balance ({currency?.code || 'INR'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newOpeningBalance}
                  onChange={(e) => setNewOpeningBalance(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141e] text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="h-8 px-3 text-xs font-medium rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Creating...' : 'Create Wallet'}
              </button>
            </div>
          </form>
        )}

        {/* Wallet Ledger List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.06]">
          {currentList.length === 0 ? (
            <div className="text-center py-12 px-5 text-slate-400 dark:text-zinc-500">
              <Wallet className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-xs sm:text-sm font-medium">
                {activeTab === 'active'
                  ? 'No active wallets yet. Create one to start tracking.'
                  : 'No archived wallets.'}
              </p>
            </div>
          ) : (
            currentList.map((wallet) => {
              const isEditing = editingWalletId === wallet._id;
              const isConfirmingArchive = confirmArchiveId === wallet._id;
              const isConfirmingDelete = confirmDeleteId === wallet._id;
              const txCount = wallet.transactionCount || 0;
              const trCount = wallet.transferCount || 0;

              return (
                <div
                  key={wallet._id}
                  className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    {/* Left: Name + Meta */}
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRename(wallet._id);
                              if (e.key === 'Escape') setEditingWalletId(null);
                            }}
                            className="h-8 px-2.5 text-xs sm:text-sm rounded-lg border border-blue-500 bg-white dark:bg-[#0c101a] text-slate-900 dark:text-white outline-none min-w-0 flex-1 max-w-[200px]"
                            autoFocus
                            maxLength={100}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(wallet._id)}
                            disabled={isSubmitting}
                            className="w-8 h-8 text-emerald-600 hover:bg-emerald-500/10 rounded-lg flex items-center justify-center cursor-pointer"
                            title="Save name"
                            aria-label="Save wallet name"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingWalletId(null)}
                            className="w-8 h-8 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg flex items-center justify-center cursor-pointer"
                            title="Cancel"
                            aria-label="Cancel rename"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {wallet.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleStartRename(wallet)}
                            className="p-1 text-slate-400 hover:text-blue-500 rounded transition-colors shrink-0 cursor-pointer"
                            title="Rename wallet"
                            aria-label={`Rename ${wallet.name}`}
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                        {txCount} {txCount === 1 ? 'txn' : 'txns'} · {trCount}{' '}
                        {trCount === 1 ? 'transfer' : 'transfers'}
                        {wallet.openingBalance > 0 && (
                          <span className="text-slate-400 dark:text-zinc-500">
                            {' '}
                            · Opening {formatCurrency(wallet.openingBalance, currency?.locale || 'en-IN', wallet.currency || 'INR')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Balance + Single Action */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${
                          wallet.balance >= 0
                            ? 'text-slate-900 dark:text-white'
                            : 'text-rose-500'
                        }`}
                      >
                        {formatCurrency(wallet.balance, currency?.locale || 'en-IN', wallet.currency || 'INR')}
                      </span>

                      {activeTab === 'active' ? (
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(isConfirmingArchive ? null : wallet._id)}
                          className={`h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1 cursor-pointer ${
                            isConfirmingArchive
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                              : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-400'
                          }`}
                          title="Archive wallet"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUnarchive(wallet._id)}
                            className="h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors flex items-center gap-1 cursor-pointer"
                            title="Restore wallet"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : wallet._id)}
                            className="w-8 h-8 rounded-lg text-rose-500/80 hover:text-rose-600 hover:bg-rose-500/10 transition-colors flex items-center justify-center cursor-pointer"
                            title="Delete wallet"
                            aria-label="Delete wallet"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Inline Archive Confirmation */}
                  {isConfirmingArchive && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span>
                        Archive <strong>{wallet.name}</strong>? Past records remain, new entries disabled.
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 justify-end">
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(null)}
                          className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#10141e] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchive(wallet._id)}
                          disabled={isSubmitting}
                          className="h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Delete Confirmation */}
                  {isConfirmingDelete && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span>
                        {txCount > 0 || trCount > 0
                          ? `Has ${txCount} txns and ${trCount} transfers. Keep archived to preserve history.`
                          : `Delete "${wallet.name}" permanently?`}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 justify-end">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#10141e] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                        {txCount === 0 && trCount === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDelete(wallet._id)}
                            disabled={isSubmitting}
                            className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Minimal Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-[#0c101a] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
            Combined net worth stays unchanged across wallets
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 dark:hover:bg-white/15 text-slate-800 dark:text-zinc-200 transition-colors shrink-0 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default WalletManagementModal;
