import React, { useState, useEffect, useContext, useMemo } from 'react';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import {
  ArrowLeft, TrendingUp, TrendingDown, Scale, Calendar, PieChart as PieIcon,
  BarChart3, Activity, ShieldCheck, ShieldAlert, CheckCircle2, AlertTriangle, Gauge, RefreshCw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { AuthContext } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';
import Button from '../components/common/Button';
import WalletSelector from '../components/WalletSelector';
import WalletManagementModal from '../components/WalletManagementModal';
import TransferModal from '../components/TransferModal';
import { useWallet } from '../context/WalletContext';

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#64748b'];

const CustomChartTooltip = ({ active, payload, label, currency }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#0e131f] border border-white/10 rounded-xl p-3 shadow-2xl text-xs text-white backdrop-blur-md">
        <p className="font-semibold text-slate-300 mb-1.5 pb-1 border-b border-white/10">{label}</p>
        {payload.map((entry, index) => (
          <div key={`item-${index}`} className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
              {entry.name}:
            </span>
            <span className="font-mono font-bold text-white">
              {formatCurrency(entry.value, currency.locale, currency.code)}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

const CustomPieTooltip = ({ active, payload, currency }) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="bg-[#0e131f] border border-white/10 rounded-xl p-3 shadow-2xl text-xs text-white backdrop-blur-md">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.payload.fill || data.color }} />
          <span className="font-semibold text-slate-200">{data.name}</span>
        </div>
        <div className="font-mono font-bold text-base text-white">
          {formatCurrency(data.value, currency.locale, currency.code)}
        </div>
      </div>
    );
  }
  return null;
};

// Smart Financial Health & Advisory Engine
const generateAlgorithmicDiagnostics = (analyticsData, summary, currency) => {
  const periods = analyticsData?.periods || {};
  const monthlyTrends = analyticsData?.monthlyTrends || [];
  const topExpenseCategories = analyticsData?.topExpenseCategories || [];
  const totalBalance = Number(summary?.totalBalance || 0);

  const thisMonth = periods.thisMonth || { income: 0, expense: 0, netBalance: 0, count: 0, savingsRate: 0 };
  const lastMonth = periods.lastMonth || { income: 0, expense: 0, netBalance: 0, count: 0, savingsRate: 0 };

  const today = new Date();
  const currentDay = today.getDate() || 1;
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysRemaining = Math.max(daysInMonth - currentDay, 1);

  const models = [];

  // Model 1: Savings & Retained Income
  const hasMonthlyActivity = thisMonth.income > 0 || thisMonth.expense > 0;
  const savingsRate = Number(
    thisMonth.savingsRate !== undefined
      ? thisMonth.savingsRate
      : thisMonth.income > 0
      ? ((thisMonth.income - thisMonth.expense) / thisMonth.income) * 100
      : 0
  );

  let srTone = 'optimal';
  let srMetric = '';
  let srTitle = '';
  let srSummary = '';

  if (!hasMonthlyActivity) {
    srTone = 'optimal';
    srMetric = 'No activity';
    srTitle = 'Clean slate this month';
    srSummary = 'Log income or expenses to start tracking your monthly savings rate.';
  } else if (thisMonth.income > 0 && thisMonth.expense === 0) {
    srTone = 'optimal';
    srMetric = '100%';
    srTitle = 'All income retained';
    srSummary = `${formatCurrency(thisMonth.income, currency?.locale, currency?.code)} earned with ${formatCurrency(0, currency?.locale, currency?.code)} spent; reserve for upcoming bills.`;
  } else if (thisMonth.income === 0 && thisMonth.expense > 0) {
    srTone = 'caution';
    srMetric = formatCurrency(thisMonth.expense, currency?.locale, currency?.code);
    srTitle = 'Expenses without income';
    srSummary = `${formatCurrency(thisMonth.expense, currency?.locale, currency?.code)} spent so far with no income logged this month.`;
  } else if (savingsRate >= 35) {
    srTone = 'optimal';
    srMetric = `+${savingsRate.toFixed(1)}%`;
    srTitle = 'Strong savings rate';
    srSummary = `${formatCurrency(thisMonth.netBalance, currency?.locale, currency?.code)} saved this month; consider investing part of the surplus.`;
  } else if (savingsRate >= 20) {
    srTone = 'optimal';
    srMetric = `+${savingsRate.toFixed(1)}%`;
    srTitle = 'Healthy savings rate';
    srSummary = `Saving ${savingsRate.toFixed(1)}% of income, meeting the 20% target.`;
  } else if (savingsRate > 0) {
    srTone = 'caution';
    srMetric = `+${savingsRate.toFixed(1)}%`;
    srTitle = 'Modest savings margin';
    srSummary = `${formatCurrency(thisMonth.netBalance, currency?.locale, currency?.code)} saved (${savingsRate.toFixed(1)}%); trim flexible spend toward 20%.`;
  } else {
    srTone = 'warning';
    srMetric = `-${Math.abs(savingsRate).toFixed(1)}%`;
    srTitle = 'Spending exceeds income';
    srSummary = `Expenses exceed income by ${formatCurrency(Math.abs(thisMonth.netBalance), currency?.locale, currency?.code)}; pause non-essentials.`;
  }

  models.push({
    id: 'savings',
    badge: 'Savings',
    tone: srTone,
    title: srTitle,
    metric: srMetric,
    summary: srSummary,
    domain: 'growth',
  });

  // Model 2: Daily Spending Pace
  const dailyBurn = (thisMonth.expense || 0) / currentDay;
  const projectedMonthExpense = dailyBurn * daysInMonth;
  const projectedMomDelta = lastMonth.expense > 0 ? ((projectedMonthExpense - lastMonth.expense) / lastMonth.expense) * 100 : 0;

  let brTone = 'optimal';
  let brTitle = '';
  let brMetric = '';
  let brSummary = '';

  if (thisMonth.expense === 0) {
    brTone = 'optimal';
    brMetric = `${formatCurrency(0, currency?.locale, currency?.code)}/day`;
    brTitle = 'No expenses yet';
    brSummary = `No expenses logged through day ${currentDay} of ${daysInMonth}.`;
  } else if (lastMonth.expense > 0 && projectedMomDelta > 20) {
    brTone = 'warning';
    brMetric = `${formatCurrency(dailyBurn, currency?.locale, currency?.code)}/day`;
    brTitle = 'Higher daily spend';
    const targetDaily = Math.max((lastMonth.expense - thisMonth.expense) / daysRemaining, 0);
    brSummary = `Projected +${projectedMomDelta.toFixed(0)}% vs last month; cap at ${formatCurrency(targetDaily, currency?.locale, currency?.code)}/day for ${daysRemaining}d.`;
  } else if (lastMonth.expense > 0 && projectedMomDelta < -10) {
    brTone = 'optimal';
    brMetric = `${formatCurrency(dailyBurn, currency?.locale, currency?.code)}/day`;
    brTitle = 'Lower daily spend';
    brSummary = `Projected ${formatCurrency(projectedMonthExpense, currency?.locale, currency?.code)} (${Math.abs(projectedMomDelta).toFixed(0)}% below last month).`;
  } else {
    brTone = 'optimal';
    brMetric = `${formatCurrency(dailyBurn, currency?.locale, currency?.code)}/day`;
    brTitle = 'Steady spending pace';
    brSummary = `On track for ~${formatCurrency(projectedMonthExpense, currency?.locale, currency?.code)} by month-end (day ${currentDay}/${daysInMonth}).`;
  }

  models.push({
    id: 'spending-pace',
    badge: 'Pace',
    tone: brTone,
    title: brTitle,
    metric: brMetric,
    summary: brSummary,
    domain: 'velocity',
  });

  // Model 3: Top Spending Categories
  if (topExpenseCategories.length > 0 && thisMonth.expense > 0) {
    const top1 = topExpenseCategories[0];
    const top2 = topExpenseCategories[1];
    const top2Sum = (top1?.amount || 0) + (top2?.amount || 0);
    const concentration = (top2Sum / thisMonth.expense) * 100;
    const isConcentrated = concentration >= 50;

    models.push({
      id: 'categories',
      badge: 'Categories',
      tone: concentration > 70 ? 'warning' : isConcentrated ? 'caution' : 'optimal',
      title: isConcentrated ? 'Top-heavy spending' : 'Balanced categories',
      metric: `${concentration.toFixed(0)}% Top ${top2 ? '2' : '1'}`,
      summary: isConcentrated
        ? `${top1.category} (${((top1.amount / thisMonth.expense) * 100).toFixed(0)}%)${top2 ? ` & ${top2.category} (${((top2.amount / thisMonth.expense) * 100).toFixed(0)}%)` : ''} lead spend; review recurring costs.`
        : 'Spending is spread evenly across categories without a single outlier.',
      domain: 'risk',
    });
  }

  // Model 4: Cash Flow Momentum
  if (lastMonth.income > 0 || lastMonth.expense > 0) {
    const incomeGrowth = lastMonth.income > 0 ? ((thisMonth.income - lastMonth.income) / lastMonth.income) * 100 : (thisMonth.income > 0 ? 100 : 0);
    const expenseGrowth = lastMonth.expense > 0 ? ((thisMonth.expense - lastMonth.expense) / lastMonth.expense) * 100 : 0;
    const marginSpread = incomeGrowth - expenseGrowth;
    const isExpanding = marginSpread >= 0;

    models.push({
      id: 'cash-flow',
      badge: 'Cash Flow',
      tone: isExpanding ? 'optimal' : 'caution',
      title: isExpanding ? 'Improving cash flow' : 'Tightening cash flow',
      metric: `${isExpanding ? '+' : ''}${marginSpread.toFixed(1)}%`,
      summary: isExpanding
        ? `Income ${incomeGrowth >= 0 ? '+' : ''}${incomeGrowth.toFixed(0)}% vs spend ${expenseGrowth >= 0 ? '+' : ''}${expenseGrowth.toFixed(0)}% vs last month; save the spread.`
        : `Income ${incomeGrowth >= 0 ? '+' : ''}${incomeGrowth.toFixed(0)}% vs spend ${expenseGrowth >= 0 ? '+' : ''}${expenseGrowth.toFixed(0)}% vs last month; trim discretionary spend.`,
      domain: 'dynamics',
    });
  }

  // Model 5: Emergency Fund & Cushion (Realistic baseline burn)
  const activeExpenseMonths = monthlyTrends.filter((m) => Number(m.expense || 0) > 0);
  let baselineMonthlyBurn = 0;

  if (thisMonth.expense > 0 && currentDay >= 10) {
    baselineMonthlyBurn = (thisMonth.expense / currentDay) * 30;
  } else if (lastMonth.expense > 0) {
    baselineMonthlyBurn = lastMonth.expense;
  } else if (activeExpenseMonths.length > 0) {
    const totalTrendBurn = activeExpenseMonths.reduce((sum, m) => sum + Number(m.expense || 0), 0);
    baselineMonthlyBurn = totalTrendBurn / activeExpenseMonths.length;
  } else if (periods.allTime?.expense > 0) {
    baselineMonthlyBurn = periods.allTime.expense / Math.max(activeExpenseMonths.length || 1, 1);
  } else if (thisMonth.expense > 0) {
    baselineMonthlyBurn = thisMonth.expense;
  }

  let lrTone = 'optimal';
  let lrTitle = '';
  let lrMetric = '';
  let lrSummary = '';
  const runwayMonths = baselineMonthlyBurn > 0 ? totalBalance / baselineMonthlyBurn : 0;

  if (baselineMonthlyBurn <= 0) {
    lrTone = totalBalance > 0 ? 'optimal' : 'caution';
    lrTitle = totalBalance > 0 ? 'Cash reserve ready' : 'No cash reserve';
    lrMetric = formatCurrency(totalBalance, currency?.locale, currency?.code);
    lrSummary = totalBalance > 0
      ? 'Balance ready; log regular expenses to estimate months of runway.'
      : 'Wallet balance is zero; aim to build a 3-month emergency buffer.';
  } else if (runwayMonths >= 24) {
    lrTone = 'optimal';
    lrTitle = 'Strong cash runway';
    lrMetric = '24+ mo';
    lrSummary = `Covers 2+ years at ${formatCurrency(baselineMonthlyBurn, currency?.locale, currency?.code)}/mo; direct excess to goals.`;
  } else if (runwayMonths >= 6) {
    lrTone = 'optimal';
    lrTitle = 'Solid safety net';
    lrMetric = `${runwayMonths.toFixed(1)} mo`;
    lrSummary = `Covers ${runwayMonths.toFixed(1)} months at ${formatCurrency(baselineMonthlyBurn, currency?.locale, currency?.code)}/mo; exceeds 6-mo target.`;
  } else if (runwayMonths >= 3) {
    lrTone = 'positive';
    lrTitle = 'Adequate cash buffer';
    lrMetric = `${runwayMonths.toFixed(1)} mo`;
    lrSummary = `Covers ${runwayMonths.toFixed(1)} months at ${formatCurrency(baselineMonthlyBurn, currency?.locale, currency?.code)}/mo; build toward 6 mo.`;
  } else if (runwayMonths >= 1) {
    lrTone = 'caution';
    lrTitle = 'Thin cash buffer';
    lrMetric = `${runwayMonths.toFixed(1)} mo`;
    lrSummary = `Covers ${runwayMonths.toFixed(1)} months (${formatCurrency(baselineMonthlyBurn, currency?.locale, currency?.code)}/mo); add weekly toward 3 mo.`;
  } else {
    lrTone = 'warning';
    lrTitle = 'Low cash buffer';
    lrMetric = `${runwayMonths.toFixed(1)} mo`;
    lrSummary = `Under 1 month of expenses (${formatCurrency(baselineMonthlyBurn, currency?.locale, currency?.code)}/mo); prioritize a 1-mo reserve.`;
  }

  models.push({
    id: 'emergency-fund',
    badge: 'Buffer',
    tone: lrTone,
    title: lrTitle,
    metric: lrMetric,
    summary: lrSummary,
    domain: 'runway',
  });

  // Model 6: Monthly Savings Habit
  const last3Trends = monthlyTrends.slice(-3);
  const positiveMonths = last3Trends.filter((m) => m.netBalance >= 0).length;
  const consistencyScore = last3Trends.length > 0 ? (positiveMonths / last3Trends.length) * 100 : 100;

  models.push({
    id: 'savings-habit',
    badge: 'Habit',
    tone: consistencyScore === 100 ? 'optimal' : consistencyScore >= 66 ? 'positive' : 'caution',
    title: consistencyScore === 100 ? 'Consistent surplus streak' : `${positiveMonths} of ${Math.max(last3Trends.length, 1)} positive months`,
    metric: `${positiveMonths}/${Math.max(last3Trends.length, 1)} green`,
    summary: consistencyScore === 100
      ? `Earned more than spent in all ${Math.max(last3Trends.length, 1)} recent months.`
      : `Net-positive in ${positiveMonths} of ${Math.max(last3Trends.length, 1)} months; aim for a 3-month streak.`,
    domain: 'trajectory',
  });

  // Composite Health Score calculation (0 - 100)
  let healthScore = 70;
  if (hasMonthlyActivity) {
    if (savingsRate >= 35) healthScore += 18;
    else if (savingsRate >= 20) healthScore += 12;
    else if (savingsRate >= 10) healthScore += 6;
    else if (savingsRate > 0) healthScore += 2;
    else healthScore -= 12;
  }

  if (baselineMonthlyBurn > 0) {
    if (runwayMonths >= 6) healthScore += 12;
    else if (runwayMonths >= 3) healthScore += 8;
    else if (runwayMonths >= 1) healthScore += 4;
    else healthScore -= 8;
  } else if (totalBalance > 5000) {
    healthScore += 6;
  }

  if (last3Trends.length > 0) {
    if (consistencyScore === 100) healthScore += 10;
    else if (consistencyScore >= 66) healthScore += 5;
    else healthScore -= 5;
  }

  healthScore = Math.max(10, Math.min(98, healthScore));

  const runwayText = baselineMonthlyBurn > 0
    ? (runwayMonths >= 24 ? '24+ mo' : `${runwayMonths.toFixed(1)} mo`)
    : formatCurrency(totalBalance, currency?.locale, currency?.code);
  const streakText = `${positiveMonths}/${Math.max(last3Trends.length, 1)} green`;

  return {
    models,
    healthScore,
    totalEvaluated: models.length,
    runwayText,
    streakText,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
};

const AnalyticsPage = () => {
  const { token } = useContext(AuthContext);
  const { currency } = useCurrency();
  const {
    activeWalletId,
    summary,
    isManageWalletsOpen,
    setIsManageWalletsOpen,
    isTransferModalOpen,
    setIsTransferModalOpen,
    refreshAllFinancialData,
  } = useWallet();

  const analyticsEndpoint = token
    ? activeWalletId && activeWalletId !== 'all'
      ? `transactions/analytics?walletId=${activeWalletId}`
      : 'transactions/analytics'
    : null;

  const { data: analyticsDataRaw, error: analyticsError, isLoading: isAnalyticsLoading } = useApi(analyticsEndpoint);
  const analyticsData = analyticsDataRaw || null;
  const isLoading = isAnalyticsLoading;
  const error = analyticsError ? 'Failed to load analytics. Please try again.' : '';

  const [timeframe, setTimeframe] = useState('6m');
  const [chartType, setChartType] = useState('bar');
  const [selectedDomain, setSelectedDomain] = useState('all');
  const [isRerunningTelemetry, setIsRerunningTelemetry] = useState(false);
  const [telemetryTimestamp, setTelemetryTimestamp] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const handleRerunTelemetry = () => {
    setIsRerunningTelemetry(true);
    setTimeout(() => {
      setIsRerunningTelemetry(false);
      setTelemetryTimestamp(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, 650);
  };

  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      navigate('/login');
    }
  }, [token, navigate]);

  const periods = analyticsData?.periods;

  const monthlyTrends = useMemo(() => {
    const raw = analyticsData?.monthlyTrends || [];
    if (!raw.length) return [];
    const count = timeframe === '3m' ? 3 : timeframe === '12m' ? 12 : 6;
    const data = raw.slice(-count);
    return data.map((d) => ({
      ...d,
      income: Number(d.income || 0),
      expense: Number(d.expense || 0),
      netBalance: Number(d.netBalance || 0),
    }));
  }, [analyticsData?.monthlyTrends, timeframe]);

  const topExpenseCategories = useMemo(() => {
    return (analyticsData?.topExpenseCategories || []).map((c) => ({
      category: c.category,
      amount: Number(c.amount || 0),
      count: c.count || 0,
    }));
  }, [analyticsData]);

  const diagnosticReport = useMemo(() => {
    return generateAlgorithmicDiagnostics(analyticsData, summary, currency);
  }, [analyticsData, summary, currency]);

  const filteredModels = useMemo(() => {
    if (selectedDomain === 'all') return diagnosticReport.models;
    return diagnosticReport.models.filter((m) => m.domain === selectedDomain);
  }, [diagnosticReport.models, selectedDomain]);

  // Dynamic date and fiscal quarter calculation for hero card
  const today = new Date();
  const formattedDate = today.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
  const currentMonthIdx = today.getMonth();
  const currentYear = today.getFullYear();
  const fiscalQuarter = currentMonthIdx >= 3 && currentMonthIdx <= 5 ? 'Q1' :
                        currentMonthIdx >= 6 && currentMonthIdx <= 8 ? 'Q2' :
                        currentMonthIdx >= 9 && currentMonthIdx <= 11 ? 'Q3' : 'Q4';
  const fyYear = currentMonthIdx >= 3 ? `${currentYear}-${(currentYear + 1).toString().slice(-2)}` : `${currentYear - 1}-${currentYear.toString().slice(-2)}`;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-20 px-4 sm:px-6 lg:px-8 pb-16">
        <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
          <div className="h-44 bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200 dark:border-white/[0.07]" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200 dark:border-white/[0.07]" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="h-96 lg:col-span-3 bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200 dark:border-white/[0.07]" />
            <div className="h-96 lg:col-span-2 bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200 dark:border-white/[0.07]" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-24 px-6 flex items-center justify-center">
        <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200 dark:border-white/[0.07] p-8 text-center max-w-md shadow-2xl">
          <p className="text-base font-semibold text-slate-900 dark:text-white mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center px-4 py-2 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-500 transition-colors shadow-lg shadow-blue-600/20"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!analyticsData) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-24 px-6 flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-white dark:bg-[#10141e] border border-slate-200 dark:border-white/[0.07] flex items-center justify-center mb-4">
          <BarChart3 className="h-8 w-8 text-blue-500" />
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">No analytics yet</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">Record some transactions to see visual analytics and financial health reports.</p>
        <button
          onClick={() => navigate('/')}
          className="mt-6 inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-500 transition-colors shadow-lg shadow-blue-600/20 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-16 md:pt-6 px-4 sm:px-6 lg:px-8 pb-16 font-sans antialiased text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto">
        <div className="space-y-6 sm:space-y-8">
          
          {/* Top Hero Card */}
          <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-6 shadow-xs relative z-20">
            {/* Title, Date/Quarter, Wallet Selector & Desktop Dashboard Link */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3.5 mb-4 relative z-30">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Analytics & Trends
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-slate-600 dark:text-zinc-300">
                    <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span>{formattedDate} • {fiscalQuarter} FY{fyYear}</span>
                  </span>
                  <span className="text-slate-300 dark:text-zinc-700 hidden sm:inline">•</span>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                    Cash flow trends, top categories, and health metrics
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <WalletSelector align="right" className="hidden md:block" />

                <div className="hidden sm:block">
                  <Button
                    variant="outline"
                    onClick={() => navigate('/')}
                    icon={ArrowLeft}
                    className="h-9 text-xs py-1.5 px-3 border-slate-200 dark:border-white/10 dark:hover:bg-white/5"
                  >
                    Dashboard
                  </Button>
                </div>
              </div>
            </div>

            {/* Bottom row: Timeframe and Chart toggles */}
            <div className="pt-3.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="w-full sm:w-auto flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b0e17] border border-slate-200 dark:border-white/[0.06] text-xs">
                <span className="hidden sm:inline px-2 text-slate-400 font-medium text-[11px] shrink-0">Range:</span>
                {[
                  { key: '3m', label: 'Last 3M' },
                  { key: '6m', label: 'Last 6M' },
                  { key: '12m', label: '1 Year' },
                ].map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    onClick={() => setTimeframe(item.key)}
                    className={`flex-1 sm:flex-initial min-h-[34px] h-8 sm:h-9 px-2.5 text-xs rounded-lg font-medium transition-all duration-150 whitespace-nowrap cursor-pointer flex items-center justify-center ${
                      timeframe === item.key
                        ? 'bg-blue-600 text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="w-full sm:w-auto flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b0e17] border border-slate-200 dark:border-white/[0.06] text-xs">
                <button
                  type="button"
                  onClick={() => setChartType('bar')}
                  className={`flex-1 sm:flex-initial min-h-[34px] h-8 sm:h-9 px-2.5 text-xs rounded-lg font-medium transition-all duration-150 whitespace-nowrap cursor-pointer flex items-center justify-center ${
                    chartType === 'bar'
                      ? 'bg-white dark:bg-[#161c2b] text-slate-900 dark:text-white font-semibold shadow-xs border border-slate-200 dark:border-white/10'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">Bars</span>
                  <span className="hidden sm:inline">Bars Comparison</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('area')}
                  className={`flex-1 sm:flex-initial min-h-[34px] h-8 sm:h-9 px-2.5 text-xs rounded-lg font-medium transition-all duration-150 whitespace-nowrap cursor-pointer flex items-center justify-center ${
                    chartType === 'area'
                      ? 'bg-white dark:bg-[#161c2b] text-slate-900 dark:text-white font-semibold shadow-xs border border-slate-200 dark:border-white/10'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">Net Balance</span>
                  <span className="hidden sm:inline">Net Balance Area</span>
                </button>
              </div>
            </div>
          </div>

          {/* 4-Card Metric Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 relative z-10">
            <ObsidianStatCard
              label="This Month Income"
              value={periods.thisMonth.income}
              currency={currency}
              icon={TrendingUp}
              trendLabel="Current cycle inflow"
              badgeText="Revenue"
              badgeTone="emerald"
            />
            <ObsidianStatCard
              label="This Month Expenses"
              value={periods.thisMonth.expense}
              currency={currency}
              icon={TrendingDown}
              trendLabel="Current cycle outflow"
              badgeText="Outflow"
              badgeTone="rose"
            />
            <ObsidianStatCard
              label="This Month Net"
              value={periods.thisMonth.netBalance}
              currency={currency}
              icon={Scale}
              trendLabel={periods.thisMonth.netBalance >= 0 ? "Surplus savings" : "Deficit this month"}
              badgeText={periods.thisMonth.netBalance >= 0 ? "+ Positive" : "- Deficit"}
              badgeTone={periods.thisMonth.netBalance >= 0 ? "emerald" : "rose"}
            />
            <ObsidianStatCard
              label="This Year Net"
              value={periods.thisYear.netBalance}
              currency={currency}
              icon={Calendar}
              trendLabel="Cumulative YTD net"
              badgeText="YTD Total"
              badgeTone="blue"
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            
            {/* Monthly Trend Area / Bar Chart */}
            <div className="lg:col-span-3">
              <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-5 sm:p-6 shadow-xs">
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center text-blue-500">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">Monthly Cashflow Trend</h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">Income vs Expenses over the selected period</p>
                    </div>
                  </div>
                  <div className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-100 dark:bg-[#161c2b] text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-white/5">
                    {timeframe.toUpperCase()} View
                  </div>
                </div>

                <div className="h-[310px] w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === 'bar' ? (
                      <BarChart data={monthlyTrends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="analyticsIncomeBar" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                            <stop offset="100%" stopColor="#059669" stopOpacity={0.7} />
                          </linearGradient>
                          <linearGradient id="analyticsExpenseBar" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.9} />
                            <stop offset="100%" stopColor="#e11d48" stopOpacity={0.7} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" vertical={false} />
                        <XAxis
                          dataKey="month"
                          stroke="#64748b"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          tickLine={false}
                          axisLine={{ stroke: '#1f293d' }}
                        />
                        <YAxis
                          stroke="#64748b"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => {
                            if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
                            if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(0)}k`;
                            return val;
                          }}
                        />
                        <Tooltip content={<CustomChartTooltip currency={currency} />} />
                        <Legend
                          verticalAlign="top"
                          align="right"
                          iconType="circle"
                          wrapperStyle={{ paddingBottom: '12px', fontSize: '12px' }}
                        />
                        <Bar dataKey="income" name="Income" fill="url(#analyticsIncomeBar)" radius={[5, 5, 0, 0]} barSize={18} />
                        <Bar dataKey="expense" name="Expenses" fill="url(#analyticsExpenseBar)" radius={[5, 5, 0, 0]} barSize={18} />
                      </BarChart>
                    ) : (
                      <AreaChart data={monthlyTrends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="analyticsNetArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" vertical={false} />
                        <XAxis
                          dataKey="month"
                          stroke="#64748b"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          tickLine={false}
                          axisLine={{ stroke: '#1f293d' }}
                        />
                        <YAxis
                          stroke="#64748b"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => {
                            if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
                            if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(0)}k`;
                            return val;
                          }}
                        />
                        <Tooltip content={<CustomChartTooltip currency={currency} />} />
                        <Area
                          type="monotone"
                          dataKey="netBalance"
                          name="Net Balance"
                          stroke="#3b82f6"
                          strokeWidth={2.5}
                          fill="url(#analyticsNetArea)"
                          dot={{ r: 4, fill: '#3b82f6', stroke: '#080b11', strokeWidth: 2 }}
                          activeDot={{ r: 6, fill: '#60a5fa', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Category Distribution Pie / Donut */}
            <div className="lg:col-span-2">
              <div className="h-full bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center text-purple-500">
                        <PieIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">Top 5 Expenses</h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">Largest cost centers</p>
                      </div>
                    </div>
                  </div>

                  <div className="h-[210px] w-full relative flex items-center justify-center">
                    {topExpenseCategories.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={topExpenseCategories}
                            dataKey="amount"
                            nameKey="category"
                            cx="50%"
                            cy="50%"
                            innerRadius={50}
                            outerRadius={80}
                            paddingAngle={3}
                            stroke="none"
                          >
                            {topExpenseCategories.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip content={<CustomPieTooltip currency={currency} />} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="text-center text-xs text-slate-400">No category expense records available</div>
                    )}
                  </div>
                </div>

                {/* Categorical List */}
                <div className="space-y-2 mt-3 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                  {topExpenseCategories.slice(0, 4).map((item, idx) => (
                    <div key={item.category} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 truncate">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                        <span className="text-slate-600 dark:text-zinc-300 truncate font-medium">{item.category}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-900 dark:text-white ml-2 flex-shrink-0">
                        {formatCurrency(item.amount, currency.locale, currency.code)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Automated Intelligence & Quantitative Diagnostics Engine */}
          <div>
            <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-6 shadow-xs">
              
              {/* Header: Title + Telemetry Status + Re-run Diagnostic Button */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-white/[0.06]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500 flex-shrink-0 mt-0.5">
                    <Gauge className="w-4.5 h-4.5 text-blue-500" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        Financial Health & Smart Insights
                      </h3>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {diagnosticReport.models.length} Insights
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Savings, spending pace, cash buffer, and habits at a glance.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-zinc-500 px-2.5 h-8 sm:h-9 inline-flex items-center rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5">
                    Updated {telemetryTimestamp}
                  </div>

                  <button
                    type="button"
                    onClick={handleRerunTelemetry}
                    disabled={isRerunningTelemetry}
                    className="min-h-[34px] h-8 sm:h-9 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-70 text-white font-semibold text-xs transition-colors shadow-xs active:scale-[0.98] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRerunningTelemetry ? 'animate-spin' : ''}`} />
                    <span>{isRerunningTelemetry ? 'Analyzing...' : 'Refresh Insights'}</span>
                  </button>
                </div>
              </div>

              {/* Composite Financial Health Meter Banner */}
              <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-50 via-slate-50 to-blue-50/30 dark:from-[#0b0e17] dark:via-[#0e1322] dark:to-[#0c192c] border border-slate-200/80 dark:border-white/[0.07]">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-white dark:bg-[#161c2b] border border-slate-200 dark:border-white/10 flex items-center justify-center flex-shrink-0 shadow-sm">
                      <Gauge className="w-5 h-5 text-blue-500" />
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-white">
                          {diagnosticReport.healthScore}
                        </span>
                        <span className="text-xs font-mono text-slate-400">/ 100</span>
                        <span className="ml-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 uppercase tracking-wider">
                          {diagnosticReport.healthScore >= 80 ? 'Great Shape' : diagnosticReport.healthScore >= 65 ? 'Steady' : 'Needs Attention'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        Composite score across savings, pace, buffer, and consistency.
                      </p>
                    </div>
                  </div>

                  {/* 4 Mini Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-200/60 dark:border-white/[0.06]">
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#161c2b]/80 border border-slate-200/60 dark:border-white/5">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">Savings Rate</span>
                      <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {periods?.thisMonth?.income > 0 ? `${((periods.thisMonth.income - periods.thisMonth.expense) / periods.thisMonth.income * 100).toFixed(1)}%` : '0.0%'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#161c2b]/80 border border-slate-200/60 dark:border-white/5">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">Daily Spending</span>
                      <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                        {formatCurrency((periods?.thisMonth?.expense || 0) / (new Date().getDate() || 1), currency?.locale, currency?.code)}/d
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#161c2b]/80 border border-slate-200/60 dark:border-white/5">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">Buffer</span>
                      <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400 truncate block">
                        {diagnosticReport.runwayText || '0 mo'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#161c2b]/80 border border-slate-200/60 dark:border-white/5">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">Habit</span>
                      <span className="text-xs font-mono font-bold text-cyan-600 dark:text-cyan-400 truncate block">
                        {diagnosticReport.streakText || 'Consistent'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-200/70 dark:bg-white/10 rounded-full h-2 mt-3.5 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 via-emerald-500 to-cyan-400 rounded-full transition-all duration-700 shadow-sm"
                    style={{ width: `${diagnosticReport.healthScore}%` }}
                  />
                </div>
              </div>

              {/* Domain Filter Ribbon */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2.5 mt-3.5 border-b border-slate-100 dark:border-white/[0.06] text-xs">
                {[
                  { id: 'all', label: `All (${diagnosticReport.models.length})` },
                  { id: 'growth', label: 'Savings' },
                  { id: 'velocity', label: 'Pace' },
                  { id: 'risk', label: 'Categories' },
                  { id: 'dynamics', label: 'Cash Flow' },
                  { id: 'runway', label: 'Buffer' },
                  { id: 'trajectory', label: 'Habit' },
                ].map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setSelectedDomain(tab.id)}
                    className={`min-h-[34px] h-8 sm:h-9 px-2.5 text-xs rounded-lg font-medium whitespace-nowrap transition-all duration-150 cursor-pointer shrink-0 flex items-center justify-center ${
                      selectedDomain === tab.id
                        ? 'bg-blue-600 text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Financial Health Insights Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-4">
                {filteredModels.map((item) => {
                  const isOptimal = item.tone === 'optimal';
                  const isPositive = item.tone === 'positive';
                  const isCaution = item.tone === 'caution';

                  const borderClass = isOptimal
                    ? 'border-emerald-500/25 dark:border-emerald-500/20 hover:border-emerald-500/40'
                    : isPositive
                    ? 'border-blue-500/25 dark:border-blue-500/20 hover:border-blue-500/40'
                    : isCaution
                    ? 'border-amber-500/25 dark:border-amber-500/20 hover:border-amber-500/40'
                    : 'border-rose-500/25 dark:border-rose-500/20 hover:border-rose-500/40';

                  const badgeClass = isOptimal
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : isPositive
                    ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                    : isCaution
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';

                  const metricTextClass = isOptimal
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isPositive
                    ? 'text-blue-600 dark:text-blue-400'
                    : isCaution
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400';

                  const IconComp = isOptimal
                    ? CheckCircle2
                    : isPositive
                    ? ShieldCheck
                    : isCaution
                    ? AlertTriangle
                    : ShieldAlert;

                  const statusLabel = isOptimal ? 'Healthy' : isPositive ? 'Good' : isCaution ? 'Notice' : 'Attention';

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-2xl bg-slate-50/70 dark:bg-[#0c101a] border ${borderClass} transition-colors duration-150 flex flex-col justify-between gap-2.5`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                          {item.badge}
                        </span>

                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 uppercase tracking-wider ${badgeClass}`}>
                          <IconComp className="w-2.5 h-2.5" />
                          {statusLabel}
                        </span>
                      </div>

                      <div>
                        <div className={`text-lg sm:text-xl font-extrabold font-mono tracking-tight tabular-nums ${metricTextClass}`}>
                          {item.metric}
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {item.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed mt-1.5">
                          {item.summary}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Period Performance Breakdown (Executive 4-Period Grid) */}
          <div>
            <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                    <Scale className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Period Performance Breakdown</h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">Direct period-over-period cashflow reconciliation</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <ObsidianPeriodStat title="All Time Cumulative" period={periods.allTime} currency={currency} />
                <ObsidianPeriodStat title="This Year YTD" period={periods.thisYear} currency={currency} />
                <ObsidianPeriodStat title="This Month" period={periods.thisMonth} currency={currency} />
                <ObsidianPeriodStat title="Last Month" period={periods.lastMonth} currency={currency} />
              </div>
            </div>
          </div>
        </div>

        {/* Wallet Management Modal */}
        <WalletManagementModal
          isOpen={isManageWalletsOpen}
          onClose={() => setIsManageWalletsOpen(false)}
        />

        {/* Transfer Modal */}
        <TransferModal
          isOpen={isTransferModalOpen}
          onClose={() => setIsTransferModalOpen(false)}
          onSuccess={() => {
            refreshAllFinancialData();
          }}
        />
      </div>
    </div>
  );
};

// Subcomponent: Obsidian Stat Card
const ObsidianStatCard = ({ label, value, currency, icon, trendLabel, badgeText, badgeTone = 'blue' }) => {
  const IconComponent = icon;
  const badgeStyles = {
    emerald: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    rose: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
    blue: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  }[badgeTone] || 'bg-slate-500/10 text-slate-400 border-slate-500/20';

  return (
    <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-200 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between shadow-xs">
      <div>
        <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
          <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
            {label}
          </span>
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-200 flex-shrink-0">
            <IconComponent className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        </div>

        <div className="font-mono font-bold tabular-nums text-base sm:text-xl lg:text-2xl tracking-tight text-slate-900 dark:text-white truncate">
          {formatCurrency(value, currency.locale, currency.code)}
        </div>
      </div>

      <div className="flex items-center justify-between gap-1.5 mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-slate-100 dark:border-white/[0.04]">
        <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 truncate">
          {trendLabel}
        </span>
        {badgeText && (
          <span className={`text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md border font-mono flex-shrink-0 ${badgeStyles}`}>
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
};

// Subcomponent: Obsidian Period Stat
const ObsidianPeriodStat = ({ title, period, currency }) => {
  const { income = 0, expense = 0, netBalance = 0 } = period || {};
  return (
    <div className="rounded-xl border border-slate-100 dark:border-white/[0.06] p-3.5 bg-slate-50/70 dark:bg-[#0b0e17]">
      <p className="text-xs font-bold text-slate-800 dark:text-zinc-200 mb-2">{title}</p>
      <div className="space-y-1.5 text-xs font-mono">
        <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400">
          <span>Inflow:</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(income, currency.locale, currency.code)}
          </span>
        </div>
        <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400">
          <span>Outflow:</span>
          <span className="font-bold text-rose-600 dark:text-rose-400">
            {formatCurrency(expense, currency.locale, currency.code)}
          </span>
        </div>
        <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-white/[0.06]">
          <span className="text-slate-700 dark:text-zinc-300 font-semibold">Net:</span>
          <span className={`font-extrabold ${netBalance >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {formatCurrency(netBalance, currency.locale, currency.code)}
          </span>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsPage;