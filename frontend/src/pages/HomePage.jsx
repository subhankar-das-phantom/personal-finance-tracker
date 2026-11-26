import React, { useState, useEffect, useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { useApi } from "../hooks/useApi";
import { motion, AnimatePresence } from "framer-motion";

const MotionDiv = motion.div;
import {
  Plus,
  TrendingUp,
  TrendingDown,
  Target,
  PieChart,
  BarChart3,
  RefreshCw,
  Wallet,
  Globe,
  ArrowLeftRight,
  Settings,
  CreditCard,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  AlertCircle,
} from "lucide-react";

const CATEGORY_COLORS = [
  "#3b82f6", // blue
  "#10b981", // emerald
  "#f59e0b", // amber
  "#8b5cf6", // purple
  "#ec4899", // pink
  "#06b6d4", // cyan
];

import Chart from "../components/Chart";
import TransactionList from "../components/TransactionList";
import TransactionForm from "../components/TransactionForm";
import WalletSelector from "../components/WalletSelector";
import { AuthContext } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";
import { useTimeFilter } from "../context/TimeFilterContext";
import { useWallet } from "../context/WalletContext";
import { formatCurrency } from "../utils/currency";

const HomePage = () => {
  const { token } = useContext(AuthContext);
  const { timeFilter, setTimeFilter } = useTimeFilter();
  const {
    activeWalletId,
    activeWallets,
    activeWallet,
    setActiveWalletId,
    summary,
    setIsManageWalletsOpen,
    setIsTransferModalOpen,
    refreshAllFinancialData,
  } = useWallet();

  // Dynamic SWR endpoints based on active wallet selection
  const transactionsEndpoint = token
    ? activeWalletId !== "all"
      ? `transactions?walletId=${activeWalletId}`
      : "transactions"
    : null;

  const statsEndpoint = token
    ? activeWalletId !== "all"
      ? `transactions/stats?walletId=${activeWalletId}`
      : "transactions/stats"
    : null;

  const {
    data: allTransactionsRaw,
    error: transactionsError,
    isLoading: isLoadingTransactions,
    isValidating: isValidatingTransactions,
    mutate: mutateTransactions,
  } = useApi(transactionsEndpoint);

  const {
    data: statsRaw,
    error: statsError,
    isLoading: isLoadingStats,
    isValidating: isValidatingStats,
    mutate: mutateStats,
  } = useApi(statsEndpoint);

  const {
    data: budgetProgressRaw,
    error: budgetError,
    isLoading: isLoadingBudgetProgress,
    isValidating: isValidatingBudgetProgress,
    mutate: mutateBudgetProgress,
  } = useApi(token ? "budget/progress" : null, { refreshInterval: 30000 });

  const budgetProgress = budgetProgressRaw || null;

  const allTransactions = useMemo(() => {
    const raw = allTransactionsRaw?.transactions || allTransactionsRaw;
    return Array.isArray(raw) ? raw : [];
  }, [allTransactionsRaw]);

  const stats = statsRaw || {
    totalIncomeAllTime: 0,
    totalExpensesAllTime: 0,
    netBalanceAllTime: 0,
    transactionCount: 0,
    openingBalance: 0,
    transfersIn: 0,
    transfersOut: 0,
    currentMonth: { income: 0, expenses: 0, netBalance: 0 },
    previousMonth: { income: 0, expenses: 0, netBalance: 0 },
  };

  const isLoading =
    isLoadingTransactions ||
    isLoadingStats ||
    isLoadingBudgetProgress;
  const isRefreshing =
    isValidatingTransactions ||
    isValidatingStats ||
    isValidatingBudgetProgress;

  const [showAddForm, setShowAddForm] = useState(false);
  const [editTransaction, setEditTransaction] = useState(null);
  const [submitError, setSubmitError] = useState("");

  // Prevent background scroll jitter when modal is open
  useEffect(() => {
    if (showAddForm) {
      const orig = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = orig;
      };
    }
  }, [showAddForm]);

  // Helper to calculate percentage change
  const calculatePercentageChange = (current, previous) => {
    if (previous === 0) {
      if (current === 0) return "0%";
      return "New";
    }

    const change = ((current - previous) / previous) * 100;
    return Math.abs(change) >= 1000
      ? change > 0
        ? "+999%+"
        : "-999%+"
      : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`;
  };

  const incomeChange =
    stats.currentMonth && stats.previousMonth
      ? calculatePercentageChange(
          stats.currentMonth.income,
          stats.previousMonth.income
        )
      : "N/A";

  const expensesChange =
    stats.currentMonth && stats.previousMonth
      ? calculatePercentageChange(
          stats.currentMonth.expenses,
          stats.previousMonth.expenses
        )
      : "N/A";

  const netBalanceChange =
    stats.currentMonth && stats.previousMonth
      ? calculatePercentageChange(
          stats.currentMonth.netBalance,
          stats.previousMonth.netBalance
        )
      : "N/A";

  // Refresh data
  const refreshData = async () => {
    await Promise.all([
      mutateTransactions(),
      mutateStats(),
      mutateBudgetProgress(),
    ]);
    refreshAllFinancialData();
  };

  // Handle form submission
  const handleAddTransaction = async (transactionData) => {
    try {
      setSubmitError("");
      if (editTransaction) {
        await api.put(`transactions/${editTransaction._id}`, transactionData);
        setEditTransaction(null);
      } else {
        await api.post("transactions", transactionData);
      }

      setShowAddForm(false);
      refreshData();
    } catch (error) {
      console.error("Error saving transaction:", error);
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        "Failed to save transaction. Please check your entries and try again.";
      setSubmitError(message);
      throw error;
    }
  };

  // Handle transaction edit
  const handleEditTransaction = (transaction) => {
    setSubmitError("");
    setEditTransaction(transaction);
    setShowAddForm(true);
  };

  // Handle transaction delete
  const handleDeleteTransaction = async (id) => {
    try {
      await api.delete(`transactions/${id}`);
      refreshData();
    } catch (error) {
      console.error("Error deleting transaction:", error);
    }
  };

  // Filter transactions consistently by timeFilter
  const filteredTransactions = useMemo(() => {
    const now = new Date();
    switch (timeFilter) {
      case "today": {
        const startOfToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate()
        );
        return allTransactions.filter((t) => new Date(t.date) >= startOfToday);
      }
      case "7D":
      case "thisWeek": {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return allTransactions.filter((t) => new Date(t.date) >= weekAgo);
      }
      case "30D": {
        const thirtyDaysAgo = new Date(
          now.getTime() - 30 * 24 * 60 * 60 * 1000
        );
        return allTransactions.filter((t) => new Date(t.date) >= thirtyDaysAgo);
      }
      case "thisMonth": {
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        return allTransactions.filter((t) => new Date(t.date) >= monthStart);
      }
      case "thisYear": {
        const yearStart = new Date(now.getFullYear(), 0, 1);
        return allTransactions.filter((t) => new Date(t.date) >= yearStart);
      }
      case "all":
      default:
        return allTransactions;
    }
  }, [allTransactions, timeFilter]);

  const recentTransactions = useMemo(
    () => filteredTransactions.slice(0, 5),
    [filteredTransactions]
  );

  // Category breakdown derived from active timeFilter scope
  const chartData = useMemo(() => {
    const map = {};
    filteredTransactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        const cat = t.category || "General";
        map[cat] = (map[cat] || 0) + parseFloat(t.amount || 0);
      });

    return Object.entries(map)
      .map(([name, value]) => ({
        name,
        value: Math.round(value * 100) / 100,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTransactions]);

  // Chronological trend series grouped by hour/day/month depending on timeFilter
  const trendData = useMemo(() => {
    if (!filteredTransactions.length) return [];
    const buckets = new Map();
    const useHourly = timeFilter === "today";
    const useMonthly = timeFilter === "thisYear" || timeFilter === "all";

    filteredTransactions.forEach((t) => {
      const d = new Date(t.date);
      if (Number.isNaN(d.getTime())) return;

      let sortKey;
      let label;

      if (useHourly) {
        const hour = d.getHours();
        sortKey = `${String(hour).padStart(2, "0")}:00`;
        label = d.toLocaleTimeString("en-US", {
          hour: "numeric",
          hour12: true,
        });
      } else if (useMonthly) {
        const yr = d.getFullYear();
        const mo = d.getMonth();
        sortKey = `${yr}-${String(mo + 1).padStart(2, "0")}`;
        label = d.toLocaleDateString("en-US", {
          month: "short",
          ...(timeFilter === "all" ? { year: "2-digit" } : {}),
        });
      } else {
        const yr = d.getFullYear();
        const mo = d.getMonth();
        const day = d.getDate();
        sortKey = `${yr}-${String(mo + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        label = d.toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
        });
      }

      if (!buckets.has(sortKey)) {
        buckets.set(sortKey, { sortKey, label, income: 0, expense: 0, net: 0 });
      }
      const entry = buckets.get(sortKey);
      const amt = parseFloat(t.amount || 0);
      if (t.type === "income") {
        entry.income += amt;
      } else {
        entry.expense += amt;
      }
      entry.net = entry.income - entry.expense;
    });

    return Array.from(buckets.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map(({ label, income, expense, net }) => ({
        label,
        income: Math.round(income * 100) / 100,
        expense: Math.round(expense * 100) / 100,
        net: Math.round(net * 100) / 100,
      }));
  }, [filteredTransactions, timeFilter]);

  // Aggregate stats based on active scope
  const filteredStats = useMemo(() => {
    const income = filteredTransactions
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);

    const expenses = filteredTransactions
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);

    return {
      income,
      expenses,
      netBalance:
        timeFilter === "all" ? stats.netBalanceAllTime : income - expenses,
      count: filteredTransactions.length,
    };
  }, [filteredTransactions, timeFilter, stats.netBalanceAllTime]);

  // Top Spending Categories Breakdown
  const topCategories = useMemo(() => {
    const expenseTxns = filteredTransactions.filter((t) => t.type === "expense");
    const totalExp = expenseTxns.reduce(
      (sum, t) => sum + parseFloat(t.amount || 0),
      0
    );

    const map = {};
    expenseTxns.forEach((t) => {
      const cat = t.category || "General";
      if (!map[cat]) {
        map[cat] = { category: cat, amount: 0, count: 0 };
      }
      map[cat].amount += parseFloat(t.amount || 0);
      map[cat].count += 1;
    });

    const items = Object.values(map)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4)
      .map((item) => ({
        ...item,
        percentage:
          totalExp > 0 ? ((item.amount / totalExp) * 100).toFixed(1) : "0",
      }));

    return {
      items,
      totalExpenses: totalExp,
    };
  }, [filteredTransactions]);

  // Monthly Budget Health & Pacing
  const budgetHealth = useMemo(() => {
    if (!budgetProgress || !budgetProgress.budgetProgress) {
      return null;
    }
    const goals = budgetProgress.budgetProgress;
    const totalBudget = goals.reduce((sum, g) => sum + (g.budgetAmount || 0), 0);
    const totalSpent = goals.reduce((sum, g) => sum + (g.actualSpent || 0), 0);
    const percentage = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

    const now = new Date();
    const lastDayOfMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0
    ).getDate();
    const currentDay = now.getDate();
    const daysRemaining = Math.max(0, lastDayOfMonth - currentDay);
    const monthProgress = (currentDay / lastDayOfMonth) * 100;

    const isOverBudget = totalSpent > totalBudget;
    const isPaceHigh = percentage > monthProgress + 10;

    return {
      goalsCount: goals.length,
      totalBudget,
      totalSpent,
      remaining: Math.max(0, totalBudget - totalSpent),
      percentage,
      daysRemaining,
      monthProgress,
      isOverBudget,
      isPaceHigh,
      goals: goals.slice(0, 2),
    };
  }, [budgetProgress]);

  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      navigate("/login");
    }
  }, [token, navigate]);

  const currentDateFormatted = useMemo(() => {
    return new Date().toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }, []);

  const currentMonthName = useMemo(() => {
    return new Date().toLocaleDateString("en-US", { month: "long" });
  }, []);

  const fiscalQuarter = useMemo(() => {
    const month = new Date().getMonth();
    const year = new Date().getFullYear();
    let q = "Q3";
    let fy = `FY${year}-${String(year + 1).slice(-2)}`;
    if (month >= 3 && month <= 5) q = "Q1";
    else if (month >= 6 && month <= 8) q = "Q2";
    else if (month >= 9 && month <= 11) q = "Q3";
    else {
      q = "Q4";
      fy = `FY${year - 1}-${String(year).slice(-2)}`;
    }
    return `${q} ${fy}`;
  }, []);

  const timePresets = [
    { id: "today", label: "Today", shortLabel: "Today" },
    { id: "7D", label: "7D", shortLabel: "7D" },
    { id: "30D", label: "30D", shortLabel: "30D" },
    { id: "thisMonth", label: "This Month", shortLabel: "Month" },
    { id: "thisYear", label: "This Year", shortLabel: "Year" },
    { id: "all", label: "All Time", shortLabel: "All" },
  ];

  const hasPrimaryError = Boolean(transactionsError || statsError);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-20 md:pt-6 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse space-y-6">
            <div className="h-36 bg-slate-200 dark:bg-[#121724] rounded-2xl"></div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-28 sm:h-32 bg-slate-200 dark:bg-[#121724] rounded-2xl"
                ></div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-96 bg-slate-200 dark:bg-[#121724] rounded-2xl"></div>
              <div className="h-96 bg-slate-200 dark:bg-[#121724] rounded-2xl"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hasPrimaryError && !allTransactionsRaw && !statsRaw) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-24 px-4 flex items-center justify-center">
        <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-6 sm:p-8 text-center max-w-md w-full shadow-lg">
          <div className="w-11 h-11 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mx-auto mb-3">
            <AlertCircle className="w-5 h-5" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Unable to load dashboard data
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1 mb-5">
            We couldn&apos;t fetch your transactions or account summary. Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={refreshData}
            disabled={isRefreshing}
            className="min-h-[36px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "Retrying..." : "Retry"}</span>
          </button>
        </div>
      </div>
    );
  }

  const isMonthlyScope = timeFilter === "thisMonth";
  const periodContextLabel = timeFilter === "all" ? "All time" : "In period";
  const activePresetLabel =
    timePresets.find((p) => p.id === timeFilter)?.label || "All Time";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-18 md:pt-6 px-4 pb-12 transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-5">
        {hasPrimaryError && (
          <div className="bg-rose-500/10 border border-rose-500/25 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Some dashboard data failed to refresh. Showing last available values.</span>
            </div>
            <button
              type="button"
              onClick={refreshData}
              disabled={isRefreshing}
              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white transition-colors shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Dashboard Hero Header Card */}
        <section className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-5 relative z-20">
          {/* Top Row: Heading + Single-line Context on left, Actions on right */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                {currentDateFormatted} • {fiscalQuarter} •{" "}
                <span className="text-slate-700 dark:text-zinc-300 font-medium">
                  {activeWallet ? activeWallet.name : "All Wallets Overview"}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 w-full lg:w-auto">
              {/* Desktop Wallet Selector (MobileTopBar handles < md) */}
              <div className="hidden md:block">
                <WalletSelector />
              </div>

              {/* Refresh Button */}
              <button
                type="button"
                onClick={refreshData}
                disabled={isRefreshing}
                className="min-w-[36px] min-h-[36px] w-9 h-9 rounded-xl text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-[#151c2a] hover:bg-slate-200 dark:hover:bg-[#1c2538] border border-slate-200/80 dark:border-white/5 transition-colors flex items-center justify-center shrink-0"
                aria-label="Refresh data"
                title="Refresh data"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                />
              </button>

              {/* Transfer Funds Button */}
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(true)}
                className="min-h-[36px] h-9 flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-[#151c2a] text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-[#1c2538] border border-slate-200/80 dark:border-white/5 transition-colors shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Transfer</span>
              </button>

              {/* Primary Add Transaction Button */}
              <button
                type="button"
                onClick={() => {
                  setSubmitError("");
                  setEditTransaction(null);
                  setShowAddForm(true);
                }}
                className="min-h-[36px] h-9 flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Transaction</span>
              </button>
            </div>
          </div>

          {/* Bottom Row: Segmented Time Filter + Desktop Quick Wallets Ribbon */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mt-3.5 pt-3.5 border-t border-slate-100 dark:border-white/[0.05]">
            {/* Segmented Time Filter (all 6 fit cleanly on 360px+ mobile with zero clipping) */}
            <div
              className="grid grid-cols-6 sm:inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0c101a] border border-slate-200/80 dark:border-white/5 gap-0.5 sm:gap-1 w-full sm:w-auto"
              role="group"
              aria-label="Timeframe filter"
            >
              {timePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setTimeFilter(preset.id)}
                  className={`h-8 sm:h-9 px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors duration-150 flex items-center justify-center ${
                    timeFilter === preset.id
                      ? "bg-white dark:bg-[#1a2233] text-slate-900 dark:text-white border border-slate-200/80 dark:border-white/10"
                      : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-transparent"
                  }`}
                >
                  <span className="sm:hidden">{preset.shortLabel}</span>
                  <span className="hidden sm:inline">{preset.label}</span>
                </button>
              ))}
            </div>

            {/* Desktop-only Quick Wallets Ribbon */}
            {activeWallets.length > 1 && (
              <div
                className="hidden md:flex items-center space-x-1.5 overflow-x-auto pb-0.5 no-scrollbar"
                style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
              >
                <button
                  type="button"
                  onClick={() => setActiveWalletId("all")}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors border ${
                    activeWalletId === "all"
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-slate-50 dark:bg-[#151c2a] text-slate-600 dark:text-zinc-300 border-slate-200/80 dark:border-white/5 hover:bg-slate-100 dark:hover:bg-[#1a2436]"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>All</span>
                  <span className="font-mono font-bold tabular-nums opacity-90 text-[11px]">
                    {formatCurrency(summary.totalBalance)}
                  </span>
                </button>

                {activeWallets.map((w) => {
                  const isSelected = activeWalletId === w._id;
                  return (
                    <button
                      key={w._id}
                      type="button"
                      onClick={() => setActiveWalletId(w._id)}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors border ${
                        isSelected
                          ? "bg-slate-900 dark:bg-[#182030] text-white border-slate-700 dark:border-white/10"
                          : "bg-slate-50 dark:bg-[#151c2a] text-slate-600 dark:text-zinc-300 border-slate-200/80 dark:border-white/5 hover:bg-slate-100 dark:hover:bg-[#1a2436]"
                      }`}
                    >
                      <span className="truncate max-w-[100px]">{w.name}</span>
                      <span
                        className={`font-mono font-bold tabular-nums text-[11px] ${
                          isSelected
                            ? "text-white"
                            : w.balance >= 0
                            ? "text-slate-900 dark:text-white"
                            : "text-rose-500"
                        }`}
                      >
                        {formatCurrency(w.balance, { code: w.currency })}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setIsManageWalletsOpen(true)}
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-dashed border-slate-300 dark:border-zinc-700 hover:border-slate-400 whitespace-nowrap"
                  title="Manage wallets"
                >
                  <Settings className="w-3 h-3" />
                  <span>Manage</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Stats Cards (4-Card Metric Grid) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
          <StatsCard
            title="Total Income"
            value={filteredStats.income}
            icon={TrendingUp}
            color={isMonthlyScope ? "green" : "neutral"}
            change={
              isMonthlyScope ? `${incomeChange} vs last month` : periodContextLabel
            }
            isDelta={isMonthlyScope}
            badgeText="Inflow"
          />
          <StatsCard
            title="Total Expenses"
            value={filteredStats.expenses}
            icon={TrendingDown}
            color={isMonthlyScope ? "red" : "neutral"}
            change={
              isMonthlyScope
                ? `${expensesChange} vs last month`
                : periodContextLabel
            }
            isDelta={isMonthlyScope}
            badgeText="Outflow"
          />
          <StatsCard
            title={
              activeWallet
                ? `${activeWallet.name} Balance`
                : "Net Balance"
            }
            value={filteredStats.netBalance}
            icon={Wallet}
            color={
              isMonthlyScope
                ? filteredStats.netBalance >= 0
                  ? "green"
                  : "red"
                : "neutral"
            }
            change={
              isMonthlyScope
                ? `${netBalanceChange} vs last month`
                : periodContextLabel
            }
            isDelta={isMonthlyScope}
            badgeText={activeWallet ? activeWallet.currency : "Combined"}
          />
          <StatsCard
            title="Transactions"
            value={filteredStats.count}
            icon={BarChart3}
            color="blue"
            change={activePresetLabel}
            badgeText={`${filteredStats.count} txns`}
            isCount={true}
          />
        </div>

        {/* Main Content Grid: Chart & Recent Transactions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
          {/* Chart Section */}
          <div>
            <Chart
              data={chartData}
              trendData={trendData}
              title="Income & Expense Breakdown"
            />
          </div>

          {/* Recent Transactions Section */}
          <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-white/[0.05]">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#161c2b] border border-blue-200/60 dark:border-white/5 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Recent Transactions
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {recentTransactions.length} recorded items in this scope
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/transactions")}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline px-2.5 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="text-center py-10 text-slate-400 dark:text-zinc-500 text-xs">
                <p>No transactions found for this scope.</p>
              </div>
            ) : (
              <TransactionList
                transactions={recentTransactions}
                onEdit={handleEditTransaction}
                onDelete={handleDeleteTransaction}
                showHeader={false}
              />
            )}
          </div>
        </div>

        {/* Secondary 2-Column Row: Top Spending Categories + Budget Health */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
          {/* 1. Top Spending Categories Card */}
          <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-white/[0.05]">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <PieChart className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                      Top Categories
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Primary cost centers this period
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/analytics")}
                  className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline px-2 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                >
                  <span>Analytics</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {topCategories.items.length === 0 ? (
                <div className="text-center py-8 text-slate-400 dark:text-zinc-500 text-xs">
                  <p>No expense data recorded in this period.</p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {topCategories.items.map((cat, idx) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center space-x-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{
                              backgroundColor:
                                CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                            }}
                          />
                          <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                            {cat.category}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono tabular-nums">
                            ({cat.count})
                          </span>
                        </div>
                        <div className="flex items-center space-x-2 flex-shrink-0 ml-2">
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrency(cat.amount)}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#161c2b] text-slate-600 dark:text-zinc-400 font-medium">
                            {cat.percentage}%
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-[#161c2b] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${cat.percentage}%`,
                            backgroundColor:
                              CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 mt-4 border-t border-slate-100 dark:border-white/[0.05] flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-zinc-400 text-[11px]">
                Total Outflow
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(topCategories.totalExpenses)}
              </span>
            </div>
          </div>

          {/* 2. Monthly Budget Health & Pacing Card */}
          <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-white/[0.05]">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                    <Target className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                      Budget Health
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {currentMonthName} pace & limits
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/budget")}
                  className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline px-2 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                >
                  <span>Manage</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {budgetError && !budgetProgress ? (
                <div className="text-center py-6">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mx-auto mb-2">
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                    Unable to load budget progress
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 mb-3">
                    Retry fetching monthly limits.
                  </p>
                  <button
                    type="button"
                    onClick={() => mutateBudgetProgress()}
                    className="min-h-[36px] inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : budgetHealth && budgetHealth.goalsCount > 0 ? (
                <div className="space-y-3.5">
                  {/* Spent vs Budget Gauge */}
                  <div>
                    <div className="flex items-baseline justify-between mb-1.5">
                      <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-zinc-300">
                        {formatCurrency(budgetHealth.totalSpent)} spent
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-zinc-500">
                        of {formatCurrency(budgetHealth.totalBudget)}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-[#161c2b] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          budgetHealth.isOverBudget
                            ? "bg-rose-500"
                            : budgetHealth.isPaceHigh
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{
                          width: `${Math.min(100, budgetHealth.percentage)}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] mt-1.5">
                      <span
                        className={`font-semibold ${
                          budgetHealth.isOverBudget
                            ? "text-rose-500"
                            : budgetHealth.isPaceHigh
                            ? "text-amber-500"
                            : "text-emerald-500"
                        }`}
                      >
                        {budgetHealth.isOverBudget
                          ? "Over Budget"
                          : budgetHealth.isPaceHigh
                          ? "Pace Warning"
                          : "On Track"}
                      </span>
                      <span className="text-slate-400 dark:text-zinc-500">
                        {budgetHealth.daysRemaining} days remaining
                      </span>
                    </div>
                  </div>

                  {/* Preview of top budget targets */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/[0.05]">
                    {budgetHealth.goals.map((goal) => (
                      <div
                        key={goal.category}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-600 dark:text-zinc-300 truncate font-medium">
                          {goal.category}
                        </span>
                        <div className="flex items-center space-x-1.5">
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrency(goal.actualSpent)}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-slate-400">
                            / {formatCurrency(goal.budgetAmount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-6">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500 mx-auto mb-2">
                    <Target className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                    No budget limits configured
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 mb-3 max-w-xs mx-auto">
                    Set monthly category limits to prevent spending leaks.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/budget")}
                    className="min-h-[36px] inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Create Target</span>
                  </button>
                </div>
              )}
            </div>

            <div className="pt-3 mt-4 border-t border-slate-100 dark:border-white/[0.05] flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-zinc-400 text-[11px]">
                Remaining Allowance
              </span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  budgetHealth?.isOverBudget
                    ? "text-rose-500"
                    : "text-emerald-500"
                }`}
              >
                {budgetHealth
                  ? formatCurrency(budgetHealth.remaining)
                  : "Not configured"}
              </span>
            </div>
          </div>
        </div>

        {/* Add/Edit Transaction Modal */}
        <AnimatePresence>
          {showAddForm && (
            <div className="fixed inset-0 z-50 overflow-y-auto">
              {/* Backdrop */}
              <MotionDiv
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="fixed inset-0 bg-black/70"
                onClick={() => {
                  setSubmitError("");
                  setShowAddForm(false);
                  setEditTransaction(null);
                }}
              />
              {/* Centering Wrapper */}
              <div className="min-h-full flex items-center justify-center p-4 sm:p-6 relative pointer-events-none">
                <MotionDiv
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="w-full max-w-lg pointer-events-auto shadow-lg"
                  onClick={(e) => e.stopPropagation()}
                >
                  {submitError && (
                    <div className="mb-3 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}
                  <TransactionForm
                    transaction={editTransaction}
                    onSubmit={handleAddTransaction}
                    onClose={() => {
                      setSubmitError("");
                      setShowAddForm(false);
                      setEditTransaction(null);
                    }}
                  />
                </MotionDiv>
              </div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

// ============================================
// StatsCard Component (Obsidian Fintech)
// ============================================
const StatsCard = ({
  title,
  value,
  icon,
  color = "blue",
  change,
  isDelta = false,
  badgeText,
  isCount = false,
}) => {
  const { currency } = useCurrency();
  const IconComponent = icon;

  const formatValue = (val) => {
    if (isCount) return val.toLocaleString();
    return formatCurrency(val, currency.locale, currency.code);
  };

  return (
    <div className="p-3.5 sm:p-5 bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-150 rounded-2xl flex flex-col justify-between">
      {/* Top: Title on left, Squircle Icon on right */}
      <div className="flex items-center justify-between mb-1.5 sm:mb-2">
        <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
          {title}
        </span>
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200/70 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-300 flex-shrink-0">
          {React.createElement(IconComponent, { className: "w-3.5 h-3.5 sm:w-4 sm:h-4" })}
        </div>
      </div>

      {/* Middle: Prominent Tabular Numeral */}
      <div className="my-1">
        <div className="text-base sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white font-mono tracking-tight tabular-nums truncate">
          {formatValue(value)}
        </div>
      </div>

      {/* Bottom: Trend / Period context on left, Micro badge on right */}
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.04] text-xs">
        <div className="flex items-center space-x-1 truncate mr-2">
          {change && (
            <span
              className={`font-semibold flex items-center gap-0.5 text-[10px] sm:text-[11px] tabular-nums ${
                color === "green"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : color === "red"
                  ? "text-rose-600 dark:text-rose-400"
                  : color === "blue"
                  ? "text-blue-600 dark:text-cyan-400"
                  : "text-slate-500 dark:text-zinc-400"
              }`}
            >
              {isDelta && change.includes("+") && (
                <ArrowUpRight className="w-3 h-3 shrink-0" />
              )}
              {isDelta && change.includes("-") && (
                <ArrowDownRight className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">{change}</span>
            </span>
          )}
        </div>

        {badgeText && (
          <span className="px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-medium bg-slate-100 dark:bg-[#161c2b] text-slate-600 dark:text-zinc-300 border border-slate-200/60 dark:border-white/5 flex-shrink-0 tabular-nums">
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
};

export default HomePage;
