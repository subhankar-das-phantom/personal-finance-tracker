import React, { useState, useMemo } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { TrendingUp, PieChart as PieIcon } from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';

const Chart = ({ data = [], trendData = [], title = 'Income & Expense Breakdown' }) => {
  const { currency } = useCurrency();
  const [viewMode, setViewMode] = useState('categories'); // 'categories' | 'trend'

  const currencySymbol = useMemo(() => {
    if (currency?.symbol) return currency.symbol;
    try {
      const part = new Intl.NumberFormat(currency?.locale || 'en-IN', {
        style: 'currency',
        currency: currency?.code || 'INR',
      })
        .formatToParts(0)
        .find((p) => p.type === 'currency');
      return part?.value || '₹';
    } catch {
      return '₹';
    }
  }, [currency]);

  // Curated modern fintech palette (electric blue, emerald, amber, rose, violet, cyan)
  const COLORS = [
    '#3b82f6', // Electric Blue
    '#10b981', // Emerald
    '#f59e0b', // Amber
    '#ef4444', // Rose
    '#8b5cf6', // Violet
    '#06b6d4', // Cyan
    '#ec4899', // Pink
    '#14b8a6', // Teal
  ];

  const totalAmount = data.reduce((sum, item) => sum + (parseFloat(item.value) || 0), 0);
  const totalTrendNet = trendData.reduce((sum, item) => sum + (parseFloat(item.net) || 0), 0);

  const formatYAxis = (val) => {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}${currencySymbol}${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${sign}${currencySymbol}${(abs / 1000).toFixed(0)}k`;
    return `${sign}${currencySymbol}${abs}`;
  };

  // Modern Obsidian Tooltip
  const CustomTooltip = ({ active, payload, label, isTrend = false }) => {
    if (!active || !payload || !payload.length) return null;

    if (isTrend) {
      const point = payload[0]?.payload || {};
      return (
        <div className="bg-[#0c101a] px-3.5 py-2.5 rounded-xl border border-white/10 shadow-lg text-xs">
          <p className="font-semibold text-zinc-300 mb-1.5 pb-1 border-b border-white/10">
            {label || point.label}
          </p>
          <div className="space-y-1">
            {payload.map((entry) => (
              <div key={entry.dataKey} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: entry.stroke || entry.color }}
                  />
                  {entry.name}
                </span>
                <span className="font-mono font-bold tabular-nums text-white">
                  {formatCurrency(entry.value, currency.locale, currency.code)}
                </span>
              </div>
            ))}
            {typeof point.net === 'number' && (
              <div className="flex items-center justify-between gap-4 pt-1 mt-1 border-t border-white/10">
                <span className="text-zinc-400">Net</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    point.net >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatCurrency(point.net, currency.locale, currency.code)}
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }

    const item = payload[0];
    return (
      <div className="bg-[#0c101a] px-3.5 py-2.5 rounded-xl border border-white/10 shadow-lg">
        <p className="text-xs font-medium text-zinc-400 mb-0.5">{item.name || item.payload?.name}</p>
        <p className="text-sm font-bold font-mono tabular-nums text-white tracking-tight">
          {formatCurrency(item.value, currency.locale, currency.code)}
        </p>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-5 sm:p-6 transition-colors duration-200">
      {/* Header with Icon, Title, and Segmented Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#161c2b] border border-blue-200/60 dark:border-white/5 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
            {viewMode === 'trend' ? <TrendingUp className="w-4 h-4" /> : <PieIcon className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {viewMode === 'trend' ? 'Inflow & outflow volume over time' : 'Category distribution and volume'}
            </p>
          </div>
        </div>

        {/* Segmented Control */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#0c101a] border border-slate-200/70 dark:border-white/5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('categories')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors duration-150 ${
              viewMode === 'categories'
                ? 'bg-white dark:bg-[#1a2233] text-slate-900 dark:text-white border border-slate-200/60 dark:border-white/10'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => setViewMode('trend')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors duration-150 ${
              viewMode === 'trend'
                ? 'bg-white dark:bg-[#1a2233] text-slate-900 dark:text-white border border-slate-200/60 dark:border-white/10'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            Trend
          </button>
        </div>
      </div>

      {/* Chart Canvas */}
      {viewMode === 'trend' ? (
        trendData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400 dark:text-zinc-500">
            <TrendingUp className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-xs">No chronological trend data available for this range</p>
          </div>
        ) : (
          <div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeTrendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="expenseTrendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" vertical={false} opacity={0.45} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatYAxis}
                  />
                  <Tooltip content={<CustomTooltip isTrend />} />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#incomeTrendGradient)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expenses"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#expenseTrendGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex items-center justify-center gap-4 pt-3 border-t border-slate-100 dark:border-white/[0.05] text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300 font-medium">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Expenses
              </span>
            </div>
          </div>
        )
      ) : data.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center text-slate-400 dark:text-zinc-500">
          <PieIcon className="w-8 h-8 mb-2 opacity-30" />
          <p className="text-xs">No transaction data available for this range</p>
        </div>
      ) : (
        <div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                  animationDuration={450}
                >
                  {data.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={COLORS[index % COLORS.length]}
                      stroke="transparent"
                      className="transition-opacity duration-150 hover:opacity-80"
                    />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Micro Legend & Category Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.05]">
            {data.slice(0, 6).map((item, index) => (
              <div
                key={`cat-${index}`}
                className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#141b29] border border-slate-200/60 dark:border-white/5 text-xs"
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                />
                <span className="text-slate-700 dark:text-zinc-300 font-medium truncate max-w-[90px]">
                  {item.name || item.category}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-zinc-400 font-semibold">
                  {formatCurrency(item.value, currency.locale, currency.code)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Total Metric */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.05] flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
        <span>{viewMode === 'trend' ? 'Period Net' : 'Total Analyzed'}</span>
        <span
          className={`font-mono font-bold tabular-nums text-sm ${
            viewMode === 'trend'
              ? totalTrendNet >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
              : 'text-slate-900 dark:text-white'
          }`}
        >
          {formatCurrency(
            viewMode === 'trend' ? totalTrendNet : totalAmount,
            currency.locale,
            currency.code
          )}
        </span>
      </div>
    </div>
  );
};

export default Chart;