import React, { useState, useContext, useMemo } from 'react';
import {
  HandCoins,
  Plus,
  RefreshCw,
  Search,
  Calendar,
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';
import { useApi } from '../hooks/useApi';
import debtService from '../services/debtService';
import DebtSummaryCards from '../components/debt/DebtSummaryCards';
import DebtCard from '../components/debt/DebtCard';
import DebtModal from '../components/debt/DebtModal';
import RepaymentModal from '../components/debt/RepaymentModal';
import AmortizationScheduleModal from '../components/debt/AmortizationScheduleModal';
import Button from '../components/common/Button';

export const DebtPage = () => {
  const { token } = useContext(AuthContext);
  const { refreshAllFinancialData } = useWallet();

  // Filter States
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'emi' | 'gold_loan' | 'borrowed' | 'lent'
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'settled' | 'all'
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [payingDebt, setPayingDebt] = useState(null);
  const [viewingDebt, setViewingDebt] = useState(null);

  // SWR Queries (Single-pass $facet summary and debts list)
  const {
    data: summaryData,
    isLoading: isLoadingSummary,
    mutate: mutateSummary,
  } = useApi(token ? 'debts/summary' : null);

  const {
    data: debtsData,
    isLoading: isLoadingDebts,
    isValidating: isValidatingDebts,
    mutate: mutateDebts,
  } = useApi(token ? 'debts' : null);

  const debts = useMemo(() => {
    const list = debtsData?.debts || debtsData;
    return Array.isArray(list) ? list : [];
  }, [debtsData]);

  const refreshData = () => {
    mutateSummary();
    mutateDebts();
    refreshAllFinancialData();
  };

  // Filter and Search logic in-memory
  const filteredDebts = useMemo(() => {
    return debts.filter((d) => {
      // Tab filter
      if (activeTab === 'emi' && (!d.isEmi || d.repaymentType === 'interest_only' || d.categoryType === 'gold_loan')) return false;
      if (activeTab === 'gold_loan' && d.repaymentType !== 'interest_only' && d.categoryType !== 'gold_loan') return false;
      if (activeTab === 'borrowed' && d.type !== 'borrowed') return false;
      if (activeTab === 'lent' && d.type !== 'lent') return false;

      // Status filter
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;

      // Search filter
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchTitle = d.title?.toLowerCase().includes(query);
        const matchParty = d.counterparty?.toLowerCase().includes(query);
        if (!matchTitle && !matchParty) return false;
      }

      return true;
    });
  }, [debts, activeTab, statusFilter, searchTerm]);

  // Handlers
  const handleCreateOrUpdate = async (formData) => {
    if (editingDebt) {
      await debtService.updateDebt(editingDebt._id, formData);
    } else {
      await debtService.createDebt(formData);
    }
    refreshData();
  };

  const handleDeleteDebt = async (debt) => {
    if (!window.confirm(`Are you sure you want to delete "${debt.title}"? Any logged payment history will also be removed.`)) {
      return;
    }
    try {
      await debtService.deleteDebt(debt._id);
      refreshData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete debt');
    }
  };

  const handleRecordPayment = async (debtId, paymentData) => {
    await debtService.recordPayment(debtId, paymentData);
    refreshData();
  };

  const today = new Date();
  const formattedDate = today.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-16 md:pt-6 px-4 sm:px-6 lg:px-8 pb-16 font-sans antialiased text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* ── Top Hero Card ── */}
        <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-6 shadow-xs relative z-20">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <HandCoins className="w-5 h-5 sm:w-6 sm:h-6 text-blue-500 shrink-0" />
                <span>Debts, Loans & EMIs</span>
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-slate-600 dark:text-zinc-300">
                  <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span>{formattedDate}</span>
                </span>
                <span className="text-slate-300 dark:text-zinc-700 hidden sm:inline">•</span>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                  Loans, EMIs, and repayments in one place.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={refreshData}
                disabled={isValidatingDebts}
                className="w-9 h-9 rounded-xl text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-[#151c2a] hover:bg-slate-200 dark:hover:bg-[#1c2538] border border-slate-200/80 dark:border-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title="Refresh debt metrics"
                aria-label="Refresh data"
              >
                <RefreshCw className={`h-4 w-4 ${isValidatingDebts ? 'animate-spin' : ''}`} />
              </button>

              <Button
                variant="primary"
                size="sm"
                icon={Plus}
                className="flex-1 sm:flex-initial !min-h-0 h-9 px-3.5 whitespace-nowrap"
                onClick={() => {
                  setEditingDebt(null);
                  setIsDebtModalOpen(true);
                }}
              >
                Add Debt or EMI
              </Button>
            </div>
          </div>
        </div>

        {/* ── KPI Summary Cards ── */}
        <DebtSummaryCards summary={summaryData} isLoading={isLoadingSummary} />

        {/* ── Filters & Search Controls ── */}
        <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Tab Filter */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b0e17] border border-slate-200 dark:border-white/[0.06] text-xs overflow-x-auto no-scrollbar">
              {[
                { key: 'all', label: `All (${debts.length})` },
                { key: 'emi', label: 'EMIs' },
                { key: 'gold_loan', label: 'Gold Loans' },
                { key: 'borrowed', label: 'Borrowed (I Owe)' },
                { key: 'lent', label: 'Lent (Owed to Me)' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`min-h-[36px] h-9 px-3 rounded-lg font-medium transition-all duration-150 whitespace-nowrap cursor-pointer flex items-center justify-center ${
                    activeTab === tab.key
                      ? 'bg-white dark:bg-[#161c2b] text-slate-900 dark:text-white shadow-xs border border-slate-200/60 dark:border-white/10 font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Status Filter Toggle */}
            <div className="flex items-center gap-2 self-start lg:self-auto">
              <span className="text-[11px] font-mono text-slate-400 uppercase">Status:</span>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b0e17] border border-slate-200 dark:border-white/[0.06] text-xs">
                {[
                  { key: 'active', label: 'Active' },
                  { key: 'settled', label: 'Settled' },
                  { key: 'all', label: 'All' },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStatusFilter(st.key)}
                    className={`min-h-[34px] h-[34px] px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center ${
                      statusFilter === st.key
                        ? 'bg-white dark:bg-[#161c2b] text-slate-900 dark:text-white shadow-xs border border-slate-200/60 dark:border-white/10'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by person, bank, or loan name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[38px] sm:min-h-[40px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs sm:text-sm focus:border-blue-500 focus:outline-none placeholder-slate-400"
            />
          </div>
        </div>

        {/* ── Debts Grid ── */}
        {isLoadingDebts && debts.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-64 rounded-2xl bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] p-5 animate-pulse"
              />
            ))}
          </div>
        ) : filteredDebts.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-8 shadow-xs">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-500 mb-3">
              <HandCoins className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              No debts or loans found
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
              {searchTerm || activeTab !== 'all' || statusFilter !== 'active'
                ? 'Try adjusting your filters or search keywords.'
                : 'Keep track of personal loans, bank EMIs, and money lent out organized in one place.'}
            </p>
            <div className="mt-5">
              <Button
                variant="primary"
                size="sm"
                icon={Plus}
                className="!min-h-0 h-9 px-4 whitespace-nowrap"
                onClick={() => {
                  setEditingDebt(null);
                  setIsDebtModalOpen(true);
                }}
              >
                Log Your First Loan / EMI
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDebts.map((debt) => (
              <DebtCard
                key={debt._id}
                debt={debt}
                onRecordPayment={(d) => setPayingDebt(d)}
                onViewSchedule={(d) => setViewingDebt(d)}
                onEdit={(d) => {
                  setEditingDebt(d);
                  setIsDebtModalOpen(true);
                }}
                onDelete={handleDeleteDebt}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── Modals ── */}
      <DebtModal
        isOpen={isDebtModalOpen}
        onClose={() => {
          setIsDebtModalOpen(false);
          setEditingDebt(null);
        }}
        debt={editingDebt}
        onSave={handleCreateOrUpdate}
      />

      <RepaymentModal
        isOpen={Boolean(payingDebt)}
        onClose={() => setPayingDebt(null)}
        debt={payingDebt}
        onPaymentRecorded={handleRecordPayment}
      />

      <AmortizationScheduleModal
        isOpen={Boolean(viewingDebt)}
        onClose={() => setViewingDebt(null)}
        debt={viewingDebt}
        onPaymentDeleted={refreshData}
      />
    </div>
  );
};

export default DebtPage;
