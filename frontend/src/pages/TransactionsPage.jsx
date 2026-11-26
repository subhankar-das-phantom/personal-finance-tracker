import React, { useState, useEffect, useContext, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { useApi, globalMutate } from "../hooks/useApi";
import { motion, AnimatePresence } from "framer-motion";
import { AuthContext } from "../context/AuthContext";
import TransactionList from "../components/TransactionList";
import useDebounce from "../hooks/useDebounce";
import TransactionForm from "../components/TransactionForm";
import WalletSelector from "../components/WalletSelector";
import transferService from "../services/transferService";
import { useWallet } from "../context/WalletContext";
import {
  Plus,
  Filter,
  Download,
  Search,
  Calendar,
  Clock,
  TrendingUp,
  TrendingDown,
  Wallet,
  RefreshCw,
  BarChart3,
  X,
  FileSpreadsheet,
  FileText,
  File,
  CheckCircle2,
  ArrowLeftRight,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle,
  Trash2,
} from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { useTimeFilter } from "../context/TimeFilterContext";
import { formatCurrency as formatCurrencyUtil } from "../utils/currency";
import Button from "../components/common/Button";
import Card from "../components/common/Card";

const MotionDiv = motion.div;

const STANDARD_EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Transportation",
  "Shopping",
  "Entertainment",
  "Bills & Utilities",
  "Healthcare",
  "Education",
  "Travel",
];

const STANDARD_INCOME_CATEGORIES = [
  "Salary",
  "Freelance",
  "Business",
  "Investments",
  "Rental",
  "Gifts",
  "Bonus",
];

const TransactionsPage = () => {
  const { currency } = useCurrency();
  const navigate = useNavigate();
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [isSavingTransaction, setIsSavingTransaction] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDateRange, setExportDateRange] = useState({
    startDate: "",
    endDate: "",
    preset: "all",
  });
  const [exportFormat, setExportFormat] = useState("excel");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exportStatus, setExportStatus] = useState(null);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [isDeletingId, setIsDeletingId] = useState(null);
  const [pendingDeleteTransferId, setPendingDeleteTransferId] = useState(null);
  const [actionError, setActionError] = useState("");

  // Filter and sort states
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("date");
  const [sortOrder, setSortOrder] = useState("desc");
  const [viewMode, setViewMode] = useState("transactions"); // "transactions" | "transfers"
  const [filters, setFilters] = useState({
    type: "",
    category: "",
    dateFrom: "",
    dateTo: "",
    minAmount: "",
    maxAmount: "",
    walletId: "",
  });
  const [showFilters, setShowFilters] = useState(false);

  const { token } = useContext(AuthContext);
  const { timeFilter, setTimeFilter, getDateRange } = useTimeFilter();
  const {
    activeWallet,
    activeWalletId,
    activeWallets,
    setIsTransferModalOpen,
    refreshAllFinancialData,
  } = useWallet();

  useEffect(() => {
    if (!token) {
      navigate("/login");
    }
  }, [token, navigate]);

  // Transfers query
  const {
    data: transfersData,
    error: transfersError,
    isLoading: isTransfersLoading,
    mutate: mutateTransfers,
  } = useApi(token ? "transfers" : null);
  const transfers = Array.isArray(transfersData?.transfers || transfersData)
    ? transfersData?.transfers || transfersData
    : [];

  // Debounced search term
  const debouncedSearchTerm = useDebounce(searchTerm, 500);

  // Prevent background scroll jitter and handle Escape key when local modals are open
  useEffect(() => {
    if (!showAddForm && !showExportModal) return;

    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (showExportModal && !isExporting) {
        setShowExportModal(false);
      } else if (showAddForm && !isSavingTransaction) {
        setShowAddForm(false);
        setEditingTransaction(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showAddForm, showExportModal, isExporting, isSavingTransaction]);

  // Dynamic categories from backend history
  const { data: categoriesData } = useApi(token ? "transactions/categories" : null);

  // Build query string based on filters
  const buildQueryString = () => {
    const params = new URLSearchParams();

    // Determine effective date range (custom filter inputs take precedence over global preset)
    const { startDate, endDate } = getDateRange();
    const effectiveDateFrom =
      filters.dateFrom || (startDate ? startDate.toISOString().split("T")[0] : "");
    const effectiveDateTo =
      filters.dateTo || (endDate ? endDate.toISOString().split("T")[0] : "");

    if (effectiveDateFrom) params.append("dateFrom", effectiveDateFrom);
    if (effectiveDateTo) params.append("dateTo", effectiveDateTo);

    // Add wallet scoping (global active wallet or filter specific)
    const effectiveWallet = filters.walletId || (activeWalletId !== "all" ? activeWalletId : "");
    if (effectiveWallet && effectiveWallet !== "all") {
      params.append("walletId", effectiveWallet);
    }

    // Add all filter parameters
    if (debouncedSearchTerm) params.append("search", debouncedSearchTerm);
    if (filters.type) params.append("type", filters.type);
    if (filters.category) params.append("category", filters.category);
    if (filters.minAmount) params.append("minAmount", filters.minAmount);
    if (filters.maxAmount) params.append("maxAmount", filters.maxAmount);
    if (sortBy) params.append("sortBy", sortBy);
    if (sortOrder) params.append("sortOrder", sortOrder);

    return params.toString();
  };

  const queryString = buildQueryString();
  const {
    data: rawData,
    error: transactionsError,
    isLoading,
    mutate: mutateTransactions,
    isValidating,
  } = useApi(token ? `transactions?${queryString}` : null);

  const isRefreshing = isValidating;
  const transactions = useMemo(() => {
    const list = rawData?.transactions || rawData;
    return Array.isArray(list) ? list : [];
  }, [rawData]);

  // Compute available categories matching current type filter
  const availableCategories = useMemo(() => {
    let standard = [];
    let custom = [];

    if (filters.type === "expense") {
      standard = STANDARD_EXPENSE_CATEGORIES;
      custom = categoriesData?.customExpense || [];
    } else if (filters.type === "income") {
      standard = STANDARD_INCOME_CATEGORIES;
      custom = categoriesData?.customIncome || [];
    } else {
      standard = Array.from(
        new Set([...STANDARD_EXPENSE_CATEGORIES, ...STANDARD_INCOME_CATEGORIES])
      ).sort();
      custom = Array.from(
        new Set([
          ...(categoriesData?.customExpense || []),
          ...(categoriesData?.customIncome || []),
        ])
      ).sort();
    }

    // Also scan loaded transactions for any category not yet indexed
    const customSet = new Set(custom);
    if (Array.isArray(transactions)) {
      transactions.forEach((t) => {
        if (
          t.category &&
          typeof t.category === "string" &&
          t.category.trim() &&
          t.category !== "Other"
        ) {
          const cat = t.category.trim();
          if (!standard.includes(cat)) {
            customSet.add(cat);
          }
        }
      });
    }

    return {
      standard,
      custom: Array.from(customSet).sort(),
    };
  }, [filters.type, categoriesData, transactions]);

  // Calculate stats from the current dataset
  const income = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const expenses = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const stats = {
    totalIncome: income,
    totalExpenses: expenses,
    netBalance: income - expenses,
    transactionCount: transactions.length,
  };

  const refreshData = async () => {
    refreshAllFinancialData();
    mutateTransfers();
  };

  const handleSubmit = async (transactionData) => {
    setIsSavingTransaction(true);
    try {
      if (editingTransaction) {
        await api.put(
          `transactions/${editingTransaction._id}`,
          transactionData
        );
        setEditingTransaction(null);
      } else {
        await api.post("transactions", transactionData);
      }

      setShowAddForm(false);
      refreshAllFinancialData();
    } finally {
      setIsSavingTransaction(false);
    }
  };

  const handleConfirmDeleteTransfer = async (id) => {
    setActionError("");
    setIsDeletingId(id);
    try {
      await transferService.deleteTransfer(id);
      setPendingDeleteTransferId(null);
      mutateTransfers();
      refreshAllFinancialData();
    } catch (err) {
      setActionError(
        err?.response?.data?.message || err?.message || "Failed to revert transfer. Please try again."
      );
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleDelete = useCallback((id) => {
    setActionError("");
    setPendingDeleteId(id);
  }, []);

  const handleConfirmDeleteTransaction = async () => {
    if (!pendingDeleteId) return;
    setActionError("");
    setIsDeletingId(pendingDeleteId);
    try {
      await api.delete(`transactions/${pendingDeleteId}`);
      setPendingDeleteId(null);
      mutateTransactions();
      globalMutate("transactions/stats");
      globalMutate("transactions/chart-data");
    } catch (error) {
      setActionError(
        error?.response?.data?.message || error?.message || "Failed to delete transaction. Please try again."
      );
    } finally {
      setIsDeletingId(null);
    }
  };

  const pendingDeleteTransaction = useMemo(
    () => transactions.find((t) => t._id === pendingDeleteId) || null,
    [transactions, pendingDeleteId]
  );

  const handleEdit = useCallback((transaction) => {
    setEditingTransaction(transaction);
    setShowAddForm(true);
  }, []);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setSearchTerm("");
    setSortBy("date");
    setSortOrder("desc");
    setFilters({
      type: "",
      category: "",
      dateFrom: "",
      dateTo: "",
      minAmount: "",
      maxAmount: "",
      walletId: "",
    });
  };

  const formatCurrency = (value) => {
    return formatCurrencyUtil(value, currency.locale, currency.code);
  };

  const getPresetDates = (preset) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    switch (preset) {
      case "thisMonth":
        return {
          startDate: new Date(now.getFullYear(), now.getMonth(), 1)
            .toISOString()
            .split("T")[0],
          endDate: today.toISOString().split("T")[0],
        };
      case "lastMonth":
        return {
          startDate: new Date(now.getFullYear(), now.getMonth() - 1, 1)
            .toISOString()
            .split("T")[0],
          endDate: new Date(now.getFullYear(), now.getMonth(), 0)
            .toISOString()
            .split("T")[0],
        };
      case "thisYear":
        return {
          startDate: new Date(now.getFullYear(), 0, 1)
            .toISOString()
            .split("T")[0],
          endDate: today.toISOString().split("T")[0],
        };
      case "last30Days":
        return {
          startDate: new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000)
            .toISOString()
            .split("T")[0],
          endDate: today.toISOString().split("T")[0],
        };
      case "last90Days":
        return {
          startDate: new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000)
            .toISOString()
            .split("T")[0],
          endDate: today.toISOString().split("T")[0],
        };
      default:
        return { startDate: "", endDate: "" };
    }
  };

  const getFilteredTransactionsByDate = () => {
    let transactionsToExport = [...transactions];

    if (exportDateRange.startDate && exportDateRange.endDate) {
      const startDate = new Date(exportDateRange.startDate);
      const endDate = new Date(exportDateRange.endDate);
      endDate.setHours(23, 59, 59, 999);

      transactionsToExport = transactionsToExport.filter((t) => {
        const transactionDate = new Date(t.date);
        return transactionDate >= startDate && transactionDate <= endDate;
      });
    }

    return transactionsToExport;
  };

  const calculateRangeStats = (transactions) => {
    const rangeIncome = transactions
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + parseFloat(t.amount), 0);

    const rangeExpenses = transactions
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + parseFloat(t.amount), 0);

    return {
      totalIncome: rangeIncome,
      totalExpenses: rangeExpenses,
      netBalance: rangeIncome - rangeExpenses,
      transactionCount: transactions.length,
    };
  };

  const exportToExcel = (transactionsToExport, rangeStats, dateRangeStr, XLSX) => {
    const wb = XLSX.utils.book_new();

    // SHEET 1: ALL TRANSACTIONS
    const transactionData = [
      ["TRANSACTION REPORT"],
      [`Period: ${dateRangeStr}`],
      [
        `Generated: ${new Date().toLocaleDateString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}`,
      ],
      [
        `Total Transactions: ${rangeStats.transactionCount} | Income: ${formatCurrency(rangeStats.totalIncome)} | Expenses: ${formatCurrency(rangeStats.totalExpenses)} | Net: ${formatCurrency(rangeStats.netBalance)}`,
      ],
      [],
      ["Date", "Type", "Category", "Wallet", "Description", "Amount", "Running Balance"],
    ];

    let runningBalance = 0;
    const sortedTransactions = [...transactionsToExport].sort(
      (a, b) => new Date(a.date) - new Date(b.date)
    );

    sortedTransactions.forEach((t) => {
      const amount = parseFloat(t.amount);
      if (t.type === "income") {
        runningBalance += amount;
      } else {
        runningBalance -= amount;
      }

      transactionData.push([
        new Date(t.date).toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "2-digit",
        }),
        t.type.toUpperCase(),
        t.category,
        t.wallet?.name || "Primary Wallet",
        t.description || "",
        t.type === "income" ? amount.toFixed(2) : `-${amount.toFixed(2)}`,
        runningBalance.toFixed(2),
      ]);
    });

    transactionData.push(
      [],
      ["TOTALS", "", "", "", "", "", ""],
      ["Total Income", "", "", "", "", rangeStats.totalIncome.toFixed(2), ""],
      ["Total Expenses", "", "", "", "", rangeStats.totalExpenses.toFixed(2), ""],
      ["Net Balance", "", "", "", "", rangeStats.netBalance.toFixed(2), ""]
    );

    const wsTransactions = XLSX.utils.aoa_to_sheet(transactionData);
    wsTransactions["!cols"] = [
      { wch: 15 },
      { wch: 10 },
      { wch: 20 },
      { wch: 20 },
      { wch: 40 },
      { wch: 15 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, wsTransactions, "All Transactions");

    // SHEET 2: INCOME
    const incomeTransactions = transactionsToExport.filter(
      (t) => t.type === "income"
    );
    if (incomeTransactions.length > 0) {
      const incomeData = [
        ["INCOME TRANSACTIONS"],
        [`Period: ${dateRangeStr}`],
        [
          `Total Income: ${formatCurrency(rangeStats.totalIncome)} | Count: ${incomeTransactions.length}`,
        ],
        [],
        ["Date", "Category", "Description", "Amount"],
      ];

      incomeTransactions
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .forEach((t) => {
          incomeData.push([
            new Date(t.date).toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "2-digit",
            }),
            t.category,
            t.description || "",
            parseFloat(t.amount).toFixed(2),
          ]);
        });

      incomeData.push([], ["TOTAL", "", "", rangeStats.totalIncome.toFixed(2)]);

      const wsIncome = XLSX.utils.aoa_to_sheet(incomeData);
      wsIncome["!cols"] = [
        { wch: 15 },
        { wch: 20 },
        { wch: 40 },
        { wch: 15 },
      ];
      XLSX.utils.book_append_sheet(wb, wsIncome, "Income");
    }

    // SHEET 3: EXPENSES
    const expenseTransactions = transactionsToExport.filter(
      (t) => t.type === "expense"
    );
    if (expenseTransactions.length > 0) {
      const expenseData = [
        ["EXPENSE TRANSACTIONS"],
        [`Period: ${dateRangeStr}`],
        [
          `Total Expenses: ${formatCurrency(rangeStats.totalExpenses)} | Count: ${expenseTransactions.length}`,
        ],
        [],
        ["Date", "Category", "Description", "Amount"],
      ];

      expenseTransactions
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .forEach((t) => {
          expenseData.push([
            new Date(t.date).toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "2-digit",
            }),
            t.category,
            t.description || "",
            parseFloat(t.amount).toFixed(2),
          ]);
        });

      expenseData.push(
        [],
        ["TOTAL", "", "", rangeStats.totalExpenses.toFixed(2)]
      );

      const wsExpense = XLSX.utils.aoa_to_sheet(expenseData);
      wsExpense["!cols"] = [
        { wch: 15 },
        { wch: 20 },
        { wch: 40 },
        { wch: 15 },
      ];
      XLSX.utils.book_append_sheet(wb, wsExpense, "Expenses");
    }

    // SHEET 4: CATEGORY BREAKDOWN
    const categoryMap = {};
    transactionsToExport.forEach((t) => {
      if (!categoryMap[t.category]) {
        categoryMap[t.category] = { income: 0, expense: 0, count: 0, net: 0 };
      }
      const amount = parseFloat(t.amount);
      if (t.type === "income") {
        categoryMap[t.category].income += amount;
        categoryMap[t.category].net += amount;
      } else {
        categoryMap[t.category].expense += amount;
        categoryMap[t.category].net -= amount;
      }
      categoryMap[t.category].count += 1;
    });

    const categoryData = [
      ["CATEGORY BREAKDOWN"],
      [`Period: ${dateRangeStr}`],
      [`Total Categories: ${Object.keys(categoryMap).length}`],
      [],
      [
        "Category",
        "Income",
        "Expenses",
        "Net",
        "Transactions",
        "Avg per Transaction",
      ],
    ];

    Object.entries(categoryMap)
      .sort(
        (a, b) =>
          Math.abs(b[1].income + b[1].expense) -
          Math.abs(a[1].income + a[1].expense)
      )
      .forEach(([category, data]) => {
        categoryData.push([
          category,
          data.income.toFixed(2),
          data.expense.toFixed(2),
          data.net.toFixed(2),
          data.count,
          ((data.income + data.expense) / data.count).toFixed(2),
        ]);
      });

    const wsCategory = XLSX.utils.aoa_to_sheet(categoryData);
    wsCategory["!cols"] = [
      { wch: 20 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 12 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsCategory, "By Category");

    let filename = `Transactions_${dateRangeStr.replace(/\s/g, "_")}`;
    if (filters.type) filename += `_${filters.type}`;
    filename += ".xlsx";

    XLSX.writeFile(wb, filename);
    return filename;
  };

  const exportToCSV = (transactionsToExport, dateRangeStr) => {
    const csvContent = [
      ["Date", "Type", "Category", "Wallet", "Description", "Amount"],
      ...transactionsToExport
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .map((t) => [
          new Date(t.date).toLocaleDateString(),
          t.type,
          t.category,
          `"${(t.wallet?.name || "Primary Wallet").replace(/"/g, '""')}"`,
          `"${(t.description || "").replace(/"/g, '""')}"`,
          t.amount,
        ]),
    ]
      .map((row) => row.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    let filename = `Transactions_${dateRangeStr.replace(/\s/g, "_")}.csv`;
    link.download = filename;
    link.click();
    window.URL.revokeObjectURL(url);
    return filename;
  };

  const exportToPDF = async (dateRangeStr) => {
    try {
      const params = new URLSearchParams();
      if (exportDateRange.startDate) params.append('startDate', exportDateRange.startDate);
      if (exportDateRange.endDate) params.append('endDate', exportDateRange.endDate);
      if (filters.type) params.append('type', filters.type);
      if (filters.category) params.append('category', filters.category);

      const response = await api.get(`transactions/report?${params.toString()}`, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      let filename = `Transactions_Report_${dateRangeStr.replace(/\s/g, '_')}.pdf`;
      link.download = filename;
      link.click();
      window.URL.revokeObjectURL(url);
      return filename;
    } catch (error) {
      console.error('Error exporting PDF:', error);
      throw error;
    }
  };

  const handleExport = async () => {
    setExportError("");
    setIsExporting(true);
    try {
      const transactionsToExport = getFilteredTransactionsByDate();

      if (transactionsToExport.length === 0) {
        setExportError("No transactions found in the selected date range.");
        return;
      }

      const rangeStats = calculateRangeStats(transactionsToExport);

      const dateRangeStr =
        exportDateRange.startDate && exportDateRange.endDate
          ? `${new Date(exportDateRange.startDate).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })} to ${new Date(exportDateRange.endDate).toLocaleDateString(
              "en-US",
              { month: "short", day: "numeric", year: "numeric" }
            )}`
          : "All Time";

      let filename;

      switch (exportFormat) {
        case "excel": {
          const XLSX = await import("xlsx");
          filename = exportToExcel(
            transactionsToExport,
            rangeStats,
            dateRangeStr,
            XLSX
          );
          break;
        }
        case "csv":
          filename = exportToCSV(transactionsToExport, dateRangeStr);
          break;
        case "pdf":
          filename = await exportToPDF(dateRangeStr);
          break;
        default:
          throw new Error("Invalid export format");
      }

      setShowExportModal(false);
      setExportStatus({
        count: rangeStats.transactionCount,
        period: dateRangeStr,
        format: exportFormat.toUpperCase(),
        filename,
      });
    } catch (error) {
      console.error("Error exporting data:", error);
      setExportError(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to export data. Please try again."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportClick = () => {
    setExportError("");
    setShowExportModal(true);
  };

  const currentDateFormatted = useMemo(() => {
    return new Date().toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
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

  const activeFilterCount = useMemo(
    () =>
      [
        filters.type,
        filters.category,
        filters.dateFrom,
        filters.dateTo,
        filters.minAmount,
        filters.maxAmount,
        filters.walletId,
      ].filter(Boolean).length,
    [filters]
  );

  if (!token) {
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-16 md:pt-6 px-3.5 sm:px-4 pb-12 transition-colors duration-200">
      <div className="max-w-7xl mx-auto">
        <div className="space-y-4 sm:space-y-6">
          {/* Inline Export Status & Action Error Banners */}
          {exportStatus && (
            <div
              role="status"
              className="bg-white dark:bg-[#10141e] border border-emerald-500/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" aria-hidden="true" />
                <span className="truncate">
                  Exported <strong className="font-mono tabular-nums">{exportStatus.count}</strong>{" "}
                  {exportStatus.count === 1 ? "transaction" : "transactions"} ({exportStatus.format},{" "}
                  {exportStatus.period}) to <span className="font-mono">{exportStatus.filename}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExportStatus(null)}
                aria-label="Dismiss export notification"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError("")}
                aria-label="Dismiss error"
                className="w-7 h-7 rounded-lg text-rose-400 hover:text-rose-600 dark:hover:text-white hover:bg-rose-100 dark:hover:bg-white/[0.06] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Header Card */}
          <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-3.5 sm:p-5 relative z-20">
            {/* Top Row: Title + Concise Subtitle + Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {viewMode === "transactions" ? "Transactions" : "Wallet Transfers"}
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-medium text-slate-500 dark:text-zinc-400">
                    <Calendar className="w-3 h-3 text-blue-500 shrink-0" aria-hidden="true" />
                    <span>
                      {currentDateFormatted} • {fiscalQuarter}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                  {viewMode === "transactions"
                    ? `${activeWallet ? activeWallet.name : "All wallets"} • Search, sort, or export`
                    : "Internal movements between your personal wallets"}
                </p>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Wallet Selector (hidden on < md; MobileTopBar already renders it) */}
                <WalletSelector className="hidden md:block" />

                {/* Refresh Button */}
                <button
                  type="button"
                  onClick={refreshData}
                  disabled={isRefreshing}
                  className="h-9 w-9 min-h-[36px] min-w-[36px] rounded-xl text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-[#151c2a] hover:bg-slate-200 dark:hover:bg-[#1c2538] border border-slate-200/80 dark:border-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                  aria-label="Refresh transactions"
                  title="Refresh data"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {/* Transfer Funds Button */}
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(true)}
                  className="h-9 min-h-[36px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-[#151c2a] text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-[#1c2538] border border-slate-200/80 dark:border-white/5 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                  <span>Transfer</span>
                </button>

                {/* Export Button */}
                <button
                  type="button"
                  onClick={handleExportClick}
                  className="h-9 min-h-[36px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-[#151c2a] text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-[#1c2538] border border-slate-200/80 dark:border-white/5 transition-colors cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                  <span>Export</span>
                </button>

                {/* Add Transaction Button */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingTransaction(null);
                    setShowAddForm(true);
                  }}
                  className="h-9 min-h-[36px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors duration-150 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden whitespace-nowrap">Add</span>
                  <span className="hidden sm:inline whitespace-nowrap">Add Transaction</span>
                </button>
              </div>
            </div>

            {/* View Mode Segmented Switch + Compact Search/Filters & Sort/Period Strip */}
            <div className="flex flex-col gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.05]">
              <div className="flex flex-col md:flex-row md:items-center gap-2">
                {/* View Mode Segmented Switch */}
                <div className="w-full md:w-auto flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#0c101a] border border-slate-200/70 dark:border-white/5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode("transactions")}
                    className={`flex-1 md:flex-initial h-8 min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                      viewMode === "transactions"
                        ? "bg-white dark:bg-[#1a2233] text-slate-900 dark:text-white border border-slate-200/60 dark:border-white/10"
                        : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Transactions ({transactions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("transfers")}
                    className={`flex-1 md:flex-initial h-8 min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                      viewMode === "transfers"
                        ? "bg-white dark:bg-[#1a2233] text-slate-900 dark:text-white border border-slate-200/60 dark:border-white/10"
                        : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Transfers ({transfers.length})
                  </button>
                </div>

                {/* Search + Filters on ONE horizontal row */}
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <div className="flex-1 min-w-0 flex items-center gap-2 px-3 h-9 min-h-[36px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-colors">
                    <Search className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      placeholder="Search descriptions, notes..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      aria-label="Search transactions"
                      className="flex-1 min-w-0 w-full bg-transparent py-1.5 border-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 text-xs sm:text-sm focus:outline-none appearance-none"
                    />
                  </div>

                  {/* Filter Drawer Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowFilters((prev) => !prev)}
                    aria-expanded={showFilters}
                    className={`h-9 min-h-[36px] flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                      showFilters || activeFilterCount > 0
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-cyan-400 border-blue-500/40"
                        : "bg-slate-50 dark:bg-[#0c101a] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/10 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Filters</span>
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-blue-600 text-white leading-none tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Compact 2-col Sort + Period row */}
                <div className="grid grid-cols-2 md:flex md:items-center gap-2 shrink-0">
                  {/* Sort Dropdown */}
                  <select
                    id="sort-select"
                    value={`${sortBy}-${sortOrder}`}
                    onChange={(e) => {
                      const [field, order] = e.target.value.split("-");
                      setSortBy(field);
                      setSortOrder(order);
                    }}
                    aria-label="Sort transactions"
                    className="w-full md:w-[140px] h-9 min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="date-desc">Date (Newest)</option>
                    <option value="date-asc">Date (Oldest)</option>
                    <option value="amount-desc">Amount (High-Low)</option>
                    <option value="amount-asc">Amount (Low-High)</option>
                    <option value="category-asc">Category (A-Z)</option>
                    <option value="category-desc">Category (Z-A)</option>
                  </select>

                  {/* Time Filter Select */}
                  <select
                    id="time-filter-transactions"
                    value={timeFilter}
                    onChange={(e) => setTimeFilter(e.target.value)}
                    aria-label="Filter transactions by time period"
                    className="w-full md:w-[120px] h-9 min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="today">Today</option>
                    <option value="7D">7 Days</option>
                    <option value="30D">30 Days</option>
                    <option value="thisMonth">This Month</option>
                    <option value="thisYear">This Year</option>
                    <option value="all">All Time</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Advanced Filters (instant toggle, zero height animation reflow) */}
          {showFilters && (
            <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-3.5 sm:p-5">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Advanced Filters
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="min-h-[32px] px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFilters(false)}
                    className="w-8 h-8 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Close filters"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label
                    htmlFor="filter-type"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Transaction Type
                  </label>
                  <select
                    id="filter-type"
                    value={filters.type}
                    onChange={(e) => updateFilter("type", e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  >
                    <option value="">All Types</option>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-category"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="filter-category"
                    value={filters.category}
                    onChange={(e) => updateFilter("category", e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  >
                    <option value="">All Categories</option>
                    <optgroup label="Standard Categories">
                      {availableCategories.standard.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </optgroup>
                    {availableCategories.custom.length > 0 && (
                      <optgroup label="Custom Categories">
                        {availableCategories.custom.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-wallet"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Wallet
                  </label>
                  <select
                    id="filter-wallet"
                    value={filters.walletId}
                    onChange={(e) => updateFilter("walletId", e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  >
                    <option value="">All Wallets</option>
                    {activeWallets.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.name} ({w.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-date-from"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Date From
                  </label>
                  <input
                    id="filter-date-from"
                    type="date"
                    value={filters.dateFrom}
                    onChange={(e) => updateFilter("dateFrom", e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white dark:[color-scheme:dark] cursor-pointer focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-date-to"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Date To
                  </label>
                  <input
                    id="filter-date-to"
                    type="date"
                    value={filters.dateTo}
                    onChange={(e) => updateFilter("dateTo", e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white dark:[color-scheme:dark] cursor-pointer focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-min-amount"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Min Amount
                  </label>
                  <input
                    id="filter-min-amount"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={filters.minAmount}
                    onChange={(e) =>
                      updateFilter("minAmount", e.target.value)
                    }
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white font-mono tabular-nums focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-max-amount"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                  >
                    Max Amount
                  </label>
                  <input
                    id="filter-max-amount"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={filters.maxAmount}
                    onChange={(e) =>
                      updateFilter("maxAmount", e.target.value)
                    }
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0c101a] text-slate-900 dark:text-white font-mono tabular-nums focus:ring-1 focus:ring-blue-500 outline-none text-xs sm:text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Statistics Cards (4-Card Metric Grid) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            <StatsCard
              title="Total Income"
              value={stats.totalIncome}
              icon={TrendingUp}
              color="green"
              change="Total inflow"
              badgeText="In selected range"
              trend="up"
            />
            <StatsCard
              title="Total Expenses"
              value={stats.totalExpenses}
              icon={TrendingDown}
              color="red"
              change="Total outflow"
              badgeText="In selected range"
              trend="down"
            />
            <StatsCard
              title={
                activeWallet
                  ? `${activeWallet.name} Balance`
                  : "Net Balance"
              }
              value={stats.netBalance}
              icon={Wallet}
              color={stats.netBalance >= 0 ? "green" : "red"}
              change="Net flow"
              badgeText={activeWallet ? activeWallet.currency : "Combined"}
              trend={stats.netBalance >= 0 ? "up" : "down"}
            />
            <StatsCard
              title="Transactions"
              value={stats.transactionCount}
              icon={BarChart3}
              color="blue"
              change="In selected range"
              badgeText={activeFilterCount > 0 || debouncedSearchTerm ? "Filtered" : "Ledger"}
              isCount={true}
            />
          </div>

          {/* Non-blocking Inline Delete Confirmation for Transactions */}
          {pendingDeleteTransaction && viewMode === "transactions" && (
            <div
              role="alertdialog"
              aria-labelledby="confirm-delete-tx-title"
              className="bg-white dark:bg-[#10141e] border border-rose-500/35 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <p id="confirm-delete-tx-title" className="text-xs sm:text-sm text-slate-700 dark:text-zinc-200 truncate">
                  Delete transaction{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {pendingDeleteTransaction.description || pendingDeleteTransaction.category}
                  </strong>{" "}
                  (<span className="font-mono tabular-nums">{formatCurrency(pendingDeleteTransaction.amount)}</span>)?
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(null)}
                  disabled={isDeletingId === pendingDeleteTransaction._id}
                  className="h-8 px-3 rounded-lg text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteTransaction}
                  disabled={isDeletingId === pendingDeleteTransaction._id}
                  className="h-8 px-3 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isDeletingId === pendingDeleteTransaction._id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          )}

          {/* Main List Section */}
          <div>
            {viewMode === "transactions" ? (
              transactionsError && !isLoading ? (
                <div
                  role="alert"
                  className="bg-white dark:bg-[#10141e] rounded-2xl border border-rose-500/25 p-8 sm:p-10 text-center"
                >
                  <AlertCircle className="w-9 h-9 text-rose-500 mx-auto mb-2.5" aria-hidden="true" />
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1">
                    Unable to load transactions
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mb-4 max-w-md mx-auto">
                    {transactionsError?.response?.data?.message ||
                      transactionsError?.message ||
                      "A network or server error prevented loading your ledger."}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => mutateTransactions()}
                    icon={RefreshCw}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <TransactionList
                  transactions={transactions}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  isLoading={isLoading}
                />
              )
            ) : (
              <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Wallet Transfers ({transfers.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Internal money movements between your personal wallets
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    onClick={() => setIsTransferModalOpen(true)}
                    icon={ArrowLeftRight}
                    className="text-xs w-full sm:w-auto"
                  >
                    New Transfer
                  </Button>
                </div>

                {transfersError && !isTransfersLoading ? (
                  <div role="alert" className="p-8 sm:p-10 text-center">
                    <AlertCircle className="w-9 h-9 text-rose-500 mx-auto mb-2.5" aria-hidden="true" />
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1">
                      Unable to load transfers
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mb-4">
                      {transfersError?.response?.data?.message ||
                        transfersError?.message ||
                        "Failed to fetch wallet transfers."}
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => mutateTransfers()}
                      icon={RefreshCw}
                    >
                      Retry
                    </Button>
                  </div>
                ) : transfers.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 dark:text-zinc-500">
                    <ArrowLeftRight className="w-10 h-10 mx-auto mb-2.5 opacity-35" aria-hidden="true" />
                    <p className="text-xs sm:text-sm">
                      No transfers recorded yet. Click &ldquo;New Transfer&rdquo; to move funds between wallets.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {transfers.map((t) => (
                      <div
                        key={t._id}
                        className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.025] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                              <span className="truncate">{t.fromWallet?.name || "Source"}</span>
                              <span className="text-slate-400 shrink-0">-&gt;</span>
                              <span className="text-blue-600 dark:text-cyan-400 truncate">
                                {t.toWallet?.name || "Destination"}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2 mt-0.5 truncate">
                              <span className="font-mono tabular-nums">
                                {new Date(t.date).toLocaleDateString()}
                              </span>
                              {t.description && <span className="truncate">• {t.description}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                            {formatCurrency(t.amount)}
                          </span>
                          {pendingDeleteTransferId === t._id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPendingDeleteTransferId(null)}
                                disabled={isDeletingId === t._id}
                                className="h-7 px-2 rounded-md text-[11px] font-semibold text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmDeleteTransfer(t._id)}
                                disabled={isDeletingId === t._id}
                                className="h-7 px-2 rounded-md text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50"
                              >
                                {isDeletingId === t._id ? "..." : "Revert"}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError("");
                                setPendingDeleteTransferId(t._id);
                              }}
                              className="w-8 h-8 min-h-[34px] text-rose-500/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors flex items-center justify-center cursor-pointer"
                              title="Revert transfer"
                              aria-label="Revert or delete transfer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Export Modal (Obsidian Fintech Redesign) */}
        <AnimatePresence>
          {showExportModal && (
            <div className="fixed inset-0 z-50 overflow-y-auto">
              {/* Backdrop */}
              <MotionDiv
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="fixed inset-0 bg-black/70"
                onClick={() => {
                  if (!isExporting) setShowExportModal(false);
                }}
              />
              {/* Centering Wrapper */}
              <div className="min-h-full flex items-center justify-center p-4 sm:p-6 relative pointer-events-none">
                <MotionDiv
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="export-modal-title"
                  initial={{ opacity: 0, scale: 0.97, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: 6 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/10 w-full max-w-2xl pointer-events-auto overflow-hidden max-h-[90vh] flex flex-col"
                >
                  {/* Header */}
                  <div className="bg-slate-50/80 dark:bg-[#161c2b] px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-cyan-400 shrink-0">
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h2
                          id="export-modal-title"
                          className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
                        >
                          Export Transactions
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                          Select a file format and date window
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExportModal(false)}
                      disabled={isExporting}
                      aria-label="Close export modal"
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Body */}
                  <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
                    {exportError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs sm:text-sm flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{exportError}</span>
                      </div>
                    )}

                    {/* Current Scope Summary */}
                    <div className="bg-slate-50 dark:bg-[#0b0e17] rounded-xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-white/[0.07]">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left sm:text-center">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-zinc-400">
                            Records
                          </p>
                          <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                            {transactions.length}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-zinc-400">
                            Income
                          </p>
                          <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {formatCurrency(stats.totalIncome)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-zinc-400">
                            Expenses
                          </p>
                          <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                            {formatCurrency(stats.totalExpenses)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-zinc-400">
                            Net Flow
                          </p>
                          <p
                            className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 ${
                              stats.netBalance >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatCurrency(stats.netBalance)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Export Format Selection */}
                    <div>
                      <span
                        id="export-format-label"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300 mb-2.5"
                      >
                        Export Format
                      </span>
                      <div
                        role="group"
                        aria-labelledby="export-format-label"
                        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                      >
                        {[
                          {
                            value: "excel",
                            label: "Excel (.xlsx)",
                            icon: FileSpreadsheet,
                            desc: "Summary and category sheets",
                          },
                          {
                            value: "pdf",
                            label: "PDF Report",
                            icon: FileText,
                            desc: "Formatted statement layout",
                          },
                          {
                            value: "csv",
                            label: "CSV",
                            icon: File,
                            desc: "Raw tabular ledger data",
                          },
                        ].map((format) => {
                          const isSelected = exportFormat === format.value;
                          const FormatIcon = format.icon;
                          return (
                            <button
                              key={format.value}
                              type="button"
                              onClick={() => setExportFormat(format.value)}
                              className={`relative p-3.5 rounded-xl border text-left transition-colors duration-150 cursor-pointer ${
                                isSelected
                                  ? "border-blue-500/60 bg-blue-500/10 text-slate-900 dark:text-white"
                                  : "border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0b0e17] text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/20"
                              }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <FormatIcon
                                  className={`h-5 w-5 ${
                                    isSelected
                                      ? "text-blue-600 dark:text-cyan-400"
                                      : "text-slate-400 dark:text-zinc-500"
                                  }`}
                                  aria-hidden="true"
                                />
                                {isSelected && (
                                  <CheckCircle2
                                    className="h-4 w-4 text-blue-600 dark:text-cyan-400"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <p className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                                {format.label}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                {format.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Date Range Presets */}
                    <div>
                      <span
                        id="export-preset-label"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300 mb-2.5"
                      >
                        Date Range Preset
                      </span>
                      <div
                        role="group"
                        aria-labelledby="export-preset-label"
                        className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
                      >
                        {[
                          { value: "all", label: "All Time", icon: Calendar },
                          { value: "thisMonth", label: "This Month", icon: Calendar },
                          { value: "lastMonth", label: "Last Month", icon: Calendar },
                          { value: "thisYear", label: "This Year", icon: BarChart3 },
                          { value: "last30Days", label: "Last 30 Days", icon: Clock },
                          { value: "last90Days", label: "Last 90 Days", icon: Clock },
                        ].map((preset) => {
                          const isSelected = exportDateRange.preset === preset.value;
                          const PresetIcon = preset.icon;
                          return (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => {
                                const dates = getPresetDates(preset.value);
                                setExportDateRange({
                                  ...dates,
                                  preset: preset.value,
                                });
                              }}
                              className={`px-3 py-2.5 rounded-xl border text-left flex items-center gap-2 transition-colors duration-150 cursor-pointer ${
                                isSelected
                                  ? "border-blue-500/60 bg-blue-500/10 text-blue-700 dark:text-cyan-300"
                                  : "border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0b0e17] text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/20"
                              }`}
                            >
                              <PresetIcon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected
                                    ? "text-blue-600 dark:text-cyan-400"
                                    : "text-slate-400 dark:text-zinc-500"
                                }`}
                                aria-hidden="true"
                              />
                              <span className="text-xs font-medium truncate">
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Date Range */}
                    <div>
                      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300 mb-2.5">
                        Custom Range
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label
                            htmlFor="export-start-date"
                            className="block text-xs text-slate-600 dark:text-zinc-400 mb-1.5"
                          >
                            Start Date
                          </label>
                          <div className="flex items-center gap-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-colors">
                            <Calendar className="h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
                            <input
                              id="export-start-date"
                              type="date"
                              value={exportDateRange.startDate}
                              onChange={(e) =>
                                setExportDateRange({
                                  startDate: e.target.value,
                                  endDate: exportDateRange.endDate,
                                  preset: "custom",
                                })
                              }
                              className="flex-1 min-w-0 w-full bg-transparent py-2.5 border-0 text-slate-900 dark:text-white dark:[color-scheme:dark] cursor-pointer focus:outline-none appearance-none text-xs sm:text-sm"
                            />
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="export-end-date"
                            className="block text-xs text-slate-600 dark:text-zinc-400 mb-1.5"
                          >
                            End Date
                          </label>
                          <div className="flex items-center gap-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-colors">
                            <Calendar className="h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
                            <input
                              id="export-end-date"
                              type="date"
                              value={exportDateRange.endDate}
                              onChange={(e) =>
                                setExportDateRange({
                                  startDate: exportDateRange.startDate,
                                  endDate: e.target.value,
                                  preset: "custom",
                                })
                              }
                              min={exportDateRange.startDate}
                              className="flex-1 min-w-0 w-full bg-transparent py-2.5 border-0 text-slate-900 dark:text-white dark:[color-scheme:dark] cursor-pointer focus:outline-none appearance-none text-xs sm:text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Selected Range Display */}
                    {exportDateRange.startDate && exportDateRange.endDate && (
                      <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-blue-700 dark:text-cyan-300 text-xs sm:text-sm">
                        <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          Selected period:{" "}
                          <span className="font-mono tabular-nums font-medium">
                            {new Date(exportDateRange.startDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}{" "}
                            –{" "}
                            {new Date(exportDateRange.endDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="bg-slate-50/80 dark:bg-[#161c2b] px-5 py-4 sm:px-6 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-white/[0.06] shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowExportModal(false)}
                      disabled={isExporting}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleExport}
                      isLoading={isExporting}
                      icon={Download}
                    >
                      Export {exportFormat.toUpperCase()}
                    </Button>
                  </div>
                </MotionDiv>
              </div>
            </div>
          )}
        </AnimatePresence>

        {/* Add/Edit Transaction Modal (Stable, Jitter-Free) */}
        <AnimatePresence>
          {showAddForm && (
            <div className="fixed inset-0 z-50 overflow-y-auto">
              {/* Backdrop */}
              <MotionDiv
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="fixed inset-0 bg-black/70"
                onClick={() => {
                  if (!isSavingTransaction) {
                    setShowAddForm(false);
                    setEditingTransaction(null);
                  }
                }}
              />
              {/* Centering Wrapper */}
              <div className="min-h-full flex items-center justify-center p-4 sm:p-6 relative pointer-events-none">
                <MotionDiv
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="tx-modal-title"
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="w-full max-w-lg pointer-events-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <TransactionForm
                    onSubmit={handleSubmit}
                    transaction={editingTransaction}
                    isLoading={isSavingTransaction}
                    onClose={() => {
                      if (!isSavingTransaction) {
                        setShowAddForm(false);
                        setEditingTransaction(null);
                      }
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
// Premium StatsCard Component (Obsidian Fintech)
// ============================================
const StatsCard = ({
  title,
  value,
  icon,
  color = "blue",
  change,
  badgeText,
  trend,
  isCount = false,
}) => {
  const { currency } = useCurrency();
  const IconComponent = icon;

  const formatValue = (val) => {
    if (isCount) return val.toLocaleString();
    return formatCurrencyUtil(val, currency.locale, currency.code);
  };

  return (
    <Card
      whileHover={{ y: -2 }}
      className="p-3.5 sm:p-5 transition-all duration-200 bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl flex flex-col justify-between"
    >
      {/* Top: Title on left, Dark Squircle Icon on right */}
      <div className="flex items-center justify-between mb-1.5 sm:mb-2">
        <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
          {title}
        </span>
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200/70 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-300 flex-shrink-0">
          <IconComponent className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
        </div>
      </div>

      {/* Middle: Prominent Tabular Numeral */}
      <div className="my-1">
        <div className="text-base sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white font-mono tracking-tight tabular-nums truncate">
          {formatValue(value)}
        </div>
      </div>

      {/* Bottom: Descriptor on left, Micro badge on right */}
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.04] text-xs">
        <div className="flex items-center space-x-1 truncate mr-2">
          {change && (
            <span
              className={`font-semibold flex items-center gap-0.5 text-[10px] sm:text-[11px] ${
                color === "green"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : color === "red"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-blue-600 dark:text-cyan-400"
              }`}
            >
              {trend === "up" && (
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              {trend === "down" && (
                <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{change}</span>
            </span>
          )}
        </div>

        {badgeText && (
          <span className="px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-medium bg-slate-100 dark:bg-[#161c2b] text-slate-600 dark:text-zinc-300 border border-slate-200/60 dark:border-white/5 flex-shrink-0">
            {badgeText}
          </span>
        )}
      </div>
    </Card>
  );
};

export default TransactionsPage;
