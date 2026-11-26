import React, { memo, useRef, useCallback, useEffect } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Edit3,
  Trash2,
  Calendar,
  Tag,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Loader2,
  Wallet,
} from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { formatCurrency } from "../utils/currency";

// =============================
// TransactionRow Component
// =============================
const TransactionRow = memo(({ transaction, onEdit, onDelete, isLast = false }) => {
  const { currency } = useCurrency();

  if (!transaction) {
    return (
      <div
        className={`px-4 sm:px-5 py-3.5 animate-pulse ${
          isLast ? "" : "border-b border-slate-100 dark:border-white/[0.06]"
        }`}
      >
        <div className="flex items-center gap-3 sm:gap-3.5">
          <div className="w-8 h-8 bg-slate-200 dark:bg-[#161c2b] rounded-lg shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 bg-slate-200 dark:bg-[#161c2b] rounded w-2/3" />
            <div className="h-3 bg-slate-200 dark:bg-[#161c2b] rounded w-1/3" />
          </div>
        </div>
      </div>
    );
  }

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  const isIncome = transaction.type === "income";
  const labelText = transaction.description || transaction.category || "transaction";

  return (
    <div
      className={`group px-4 sm:px-5 py-3 sm:py-3.5 hover:bg-slate-50/80 dark:hover:bg-white/[0.025] transition-colors duration-150 flex items-center justify-between gap-3 w-full ${
        isLast ? "" : "border-b border-slate-100 dark:border-white/[0.06]"
      }`}
    >
      {/* Left: Type Icon + 2-line Details */}
      <div className="flex items-center gap-3 sm:gap-3.5 flex-1 min-w-0">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
            isIncome
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
              : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
          }`}
        >
          {isIncome ? (
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
            {transaction.description || "No description"}
          </h3>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            <span className="inline-flex items-center gap-1 min-w-0">
              <Tag className="h-3 w-3 shrink-0 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
              <span className="truncate max-w-[130px]">{transaction.category}</span>
            </span>
            {transaction.wallet && (
              <span className="inline-flex items-center gap-1 min-w-0">
                <Wallet className="h-3 w-3 shrink-0 text-blue-500 dark:text-cyan-400" aria-hidden="true" />
                <span className="truncate max-w-[130px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#161c2b] border border-slate-200/70 dark:border-white/[0.06] text-slate-600 dark:text-zinc-300 text-[10px] font-medium">
                  {transaction.wallet.name}
                </span>
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-slate-500 dark:text-zinc-400">
              <Calendar className="h-3 w-3 shrink-0 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
              <span>{formatDate(transaction.date)}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Right: Amount in Tabular Mono + Actions */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div
          className={`text-xs sm:text-sm font-mono font-bold tabular-nums whitespace-nowrap text-right ${
            isIncome
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          {isIncome ? "+" : "-"}
          {formatCurrency(transaction.amount, currency.locale, currency.code)}
        </div>

        {/* Action buttons: visible on mobile and keyboard focus, reveal on desktop hover */}
        <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-150">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(transaction);
            }}
            className="w-8 h-8 min-h-[34px] flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer"
            title="Edit transaction"
            aria-label={`Edit ${labelText}`}
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(transaction._id);
            }}
            className="w-8 h-8 min-h-[34px] flex items-center justify-center text-rose-500/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 cursor-pointer"
            title="Delete transaction"
            aria-label={`Delete ${labelText}`}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
});
TransactionRow.displayName = "TransactionRow";

// =============================
// TransactionList Component with TanStack Virtual
// =============================
const TransactionList = ({
  transactions,
  onDelete,
  onEdit,
  isLoading = false,
  hasMore = false,
  onLoadMore,
  showHeader = true,
}) => {
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: hasMore ? transactions.length + 1 : transactions.length,
    getScrollElement: () => parentRef.current,
    estimateSize: useCallback(() => 64, []),
    overscan: 10,
    getItemKey: useCallback(
      (index) => {
        if (index >= transactions.length) return "virtual-loader-row";
        return transactions[index]?._id || `tx-row-${index}`;
      },
      [transactions]
    ),
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  useEffect(() => {
    const [lastItem] = [...virtualItems].reverse();
    if (!lastItem) return;

    if (
      lastItem.index >= transactions.length - 1 &&
      hasMore &&
      !isLoading &&
      onLoadMore
    ) {
      onLoadMore();
    }
  }, [hasMore, isLoading, onLoadMore, transactions.length, virtualItems]);

  if (isLoading && transactions.length === 0) {
    return (
      <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="px-4 sm:px-5 py-3.5 animate-pulse flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 flex-1">
                <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-[#161c2b] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-slate-200 dark:bg-[#161c2b] rounded w-1/3" />
                  <div className="h-3 bg-slate-200 dark:bg-[#161c2b] rounded w-1/4" />
                </div>
              </div>
              <div className="h-4 w-20 bg-slate-200 dark:bg-[#161c2b] rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const listContent = (
    <div>
      {transactions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 px-4 text-slate-400 dark:text-zinc-500">
          <AlertCircle className="h-9 w-9 mb-2.5 opacity-40" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-700 dark:text-zinc-300 mb-1">
            No transactions found
          </p>
          <p className="text-xs text-center text-slate-500 dark:text-zinc-400">
            Try adjusting your filters, time range, or search terms.
          </p>
        </div>
      ) : (
        <div
          ref={parentRef}
          className="max-h-[500px] sm:max-h-[600px] overflow-y-auto overflow-x-hidden custom-scrollbar"
          style={{
            height: rowVirtualizer.getTotalSize()
              ? `${Math.min(rowVirtualizer.getTotalSize(), 600)}px`
              : "auto",
          }}
        >
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {virtualItems.map((virtualRow) => {
              const isLoaderRow = virtualRow.index > transactions.length - 1;
              const transaction = transactions[virtualRow.index];
              const isLast = !hasMore && virtualRow.index === transactions.length - 1;

              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {isLoaderRow ? (
                    <div className="flex items-center justify-center p-3.5 text-xs text-slate-500 dark:text-zinc-400">
                      <Loader2 className="h-4 w-4 animate-spin mr-2 text-blue-500" aria-hidden="true" />
                      <span>Loading more records...</span>
                    </div>
                  ) : (
                    <TransactionRow
                      transaction={transaction}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      isLast={isLast}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  if (!showHeader) {
    return listContent;
  }

  return (
    <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Ledger Activity
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Synchronized records in current view
          </p>
        </div>
        <div className="text-xs font-mono font-semibold tabular-nums px-2.5 py-1 rounded-md bg-slate-100 dark:bg-[#161c2b] text-slate-600 dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.06] shrink-0">
          {transactions.length}
          {hasMore ? "+" : ""} {transactions.length === 1 ? "entry" : "entries"}
        </div>
      </div>

      {/* Virtualized Divided List Section */}
      {listContent}
    </div>
  );
};

export default TransactionList;
