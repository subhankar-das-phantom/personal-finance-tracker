import React, { useState, useEffect, useContext, useMemo, useRef } from 'react';
import {
  Coins,
  Calendar,
  Tag,
  FileText,
  TrendingUp,
  TrendingDown,
  Save,
  Plus,
  AlertCircle,
  X,
  Wallet
} from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { useCurrency } from '../context/CurrencyContext';
import { AuthContext } from '../context/AuthContext';
import { useApi, globalMutate } from '../hooks/useApi';
import { formatCurrency } from '../utils/currency';

const STANDARD_CATEGORIES = {
  expense: [
    'Food & Dining', 'Transportation', 'Shopping', 'Entertainment',
    'Bills & Utilities', 'Healthcare', 'Education', 'Travel'
  ],
  income: [
    'Salary', 'Freelance', 'Business', 'Investments',
    'Rental', 'Gifts', 'Bonus'
  ]
};

const TransactionForm = ({ onSubmit, transaction, isLoading = false, onClose }) => {
  const { activeWallets, activeWalletId } = useWallet();
  const { currency } = useCurrency();
  const { token } = useContext(AuthContext);

  const { data: categoriesData, mutate: mutateCategories } = useApi(
    token ? 'transactions/categories' : null
  );

  const [formData, setFormData] = useState(() => {
    if (transaction) {
      const type = transaction.type || 'expense';
      const category = transaction.category ? transaction.category.trim() : '';
      const txWalletId = transaction.wallet?._id || transaction.wallet || '';
      return {
        type,
        category,
        customCategory: '',
        amount: transaction.amount || '',
        date: transaction.date ? transaction.date.substring(0, 10) : new Date().toISOString().split('T')[0],
        description: transaction.description || '',
        walletId: txWalletId || (activeWalletId !== 'all' ? activeWalletId : activeWallets[0]?._id || '')
      };
    }
    return {
      type: 'expense',
      category: '',
      customCategory: '',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      walletId: activeWalletId !== 'all' ? activeWalletId : (activeWallets[0]?._id || '')
    };
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  const customCategories = useMemo(() => {
    const list = formData.type === 'expense'
      ? (categoriesData?.customExpense || [])
      : (categoriesData?.customIncome || []);

    if (transaction?.category) {
      const cat = transaction.category.trim();
      const stdList = STANDARD_CATEGORIES[formData.type] || [];
      if (cat && cat !== 'Other' && !stdList.includes(cat) && !list.includes(cat)) {
        return [...list, cat].sort();
      }
    }
    return list;
  }, [categoriesData, formData.type, transaction]);

  const prevTxIdRef = useRef(transaction?._id);

  // Synchronize only if the selected transaction ID changes
  useEffect(() => {
    if (transaction && transaction._id !== prevTxIdRef.current) {
      prevTxIdRef.current = transaction._id;
      const type = transaction.type || 'expense';
      const category = transaction.category ? transaction.category.trim() : '';
      const stdList = STANDARD_CATEGORIES[type] || [];
      const isKnown = stdList.includes(category) || customCategories.includes(category);
      const txWalletId = transaction.wallet?._id || transaction.wallet || '';

      setFormData({
        type,
        category,
        customCategory: (!isKnown && category !== 'Other') ? category : '',
        amount: transaction.amount || '',
        date: transaction.date ? transaction.date.substring(0, 10) : new Date().toISOString().split('T')[0],
        description: transaction.description || '',
        walletId: txWalletId || (activeWalletId !== 'all' ? activeWalletId : activeWallets[0]?._id || '')
      });
      setErrors({});
      setSubmitError('');
    }
  }, [transaction, customCategories, activeWalletId, activeWallets]);

  // Populate default wallet if activeWallets resolves asynchronously after mount
  useEffect(() => {
    if (!transaction && activeWallets.length > 0) {
      const defaultWalletId =
        activeWalletId !== 'all' && activeWallets.some((w) => w._id === activeWalletId)
          ? activeWalletId
          : activeWallets[0]._id;
      setFormData((prev) => {
        if (prev.walletId) return prev;
        return { ...prev, walletId: defaultWalletId };
      });
    }
  }, [transaction, activeWallets, activeWalletId]);

  const validateForm = () => {
    const newErrors = {};

    if (activeWallets.length > 0 && !formData.walletId) {
      newErrors.walletId = 'Please select a wallet';
    }
    if (!formData.category.trim()) newErrors.category = 'Category is required';
    if (formData.category === 'Other' && (!formData.customCategory || !formData.customCategory.trim())) {
      newErrors.customCategory = 'Please specify a category';
    }
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    if (!formData.date) newErrors.date = 'Date is required';
    if (!formData.description.trim()) newErrors.description = 'Description is required';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
    if (submitError) {
      setSubmitError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitted(true);
    setSubmitError('');

    if (!validateForm()) {
      return;
    }

    try {
      const finalCategory =
        formData.category === 'Other'
          ? (formData.customCategory || '').trim()
          : formData.category.trim();

      await onSubmit({
        ...formData,
        category: finalCategory,
        amount: parseFloat(formData.amount),
        walletId: formData.walletId || activeWallets[0]?._id
      });

      mutateCategories();
      globalMutate('transactions/categories');

      if (!transaction) {
        setFormData({
          type: 'expense',
          category: '',
          customCategory: '',
          amount: '',
          date: new Date().toISOString().split('T')[0],
          description: '',
          walletId: activeWalletId !== 'all' ? activeWalletId : (activeWallets[0]?._id || '')
        });
        setIsSubmitted(false);
      }
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to save transaction. Please try again.';
      setSubmitError(message);
      console.error('Form submission error:', error);
    }
  };

  return (
    <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden w-full font-sans text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="bg-slate-50/80 dark:bg-[#161c2b] px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#0b0e17] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center shrink-0">
            {formData.type === 'expense' ? (
              <TrendingDown className="w-4 h-4 text-rose-500" aria-hidden="true" />
            ) : (
              <TrendingUp className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h2
              id="tx-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
            >
              {transaction ? 'Edit Transaction' : 'New Transaction'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
              Record an inflow or outflow entry in your ledger
            </p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            type="button"
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {submitError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs sm:text-sm flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Transaction Type Segmented Toggle */}
        <div>
          <span
            id="tx-type-label"
            className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
          >
            Transaction Type
          </span>
          <div
            role="group"
            aria-labelledby="tx-type-label"
            className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0b0e17] border border-slate-200/80 dark:border-white/[0.06]"
          >
            <button
              type="button"
              onClick={() => {
                handleChange('type', 'expense');
                handleChange('category', '');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer ${
                formData.type === 'expense'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white border border-transparent'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleChange('type', 'income');
                handleChange('category', '');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer ${
                formData.type === 'income'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white border border-transparent'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Income</span>
            </button>
          </div>
        </div>

        {/* Wallet Selection */}
        {activeWallets.length > 0 && (
          <div>
            <label
              htmlFor="tx-wallet"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Assigned Wallet
            </label>
            <div
              className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#0b0e17] ${
                errors.walletId && isSubmitted
                  ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                  : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
              <select
                id="tx-wallet"
                value={formData.walletId}
                onChange={(e) => handleChange('walletId', e.target.value)}
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 text-slate-900 dark:text-white dark:[color-scheme:dark] focus:outline-none"
              >
                {activeWallets.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.name} ({formatCurrency(w.balance, currency?.locale || 'en-IN', w.currency || 'INR')})
                  </option>
                ))}
              </select>
            </div>
            {errors.walletId && isSubmitted && (
              <p className="mt-1 text-xs text-rose-500 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" /> {errors.walletId}
              </p>
            )}
          </div>
        )}

        {/* Category & Amount Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Category */}
          <div>
            <label
              htmlFor="tx-category"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Category
            </label>
            <div
              className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#0b0e17] ${
                errors.category && isSubmitted
                  ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                  : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
              }`}
            >
              <Tag className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
              <select
                id="tx-category"
                value={formData.category}
                onChange={(e) => {
                  const val = e.target.value;
                  handleChange('category', val);
                  if (val !== 'Other') {
                    handleChange('customCategory', '');
                  }
                }}
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 text-slate-900 dark:text-white dark:[color-scheme:dark] focus:outline-none"
              >
                <option value="">Select category</option>
                <optgroup label="Standard Categories">
                  {STANDARD_CATEGORIES[formData.type].map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </optgroup>
                {customCategories.length > 0 && (
                  <optgroup label="Your Custom Categories">
                    {customCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </optgroup>
                )}
                <option value="Other">+ New Custom Category / Other...</option>
              </select>
            </div>
            {errors.category && isSubmitted && (
              <p className="mt-1 text-xs text-rose-500 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" /> {errors.category}
              </p>
            )}
          </div>

          {/* Amount */}
          <div>
            <label
              htmlFor="tx-amount"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Amount
            </label>
            <div
              className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#0b0e17] ${
                errors.amount && isSubmitted
                  ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                  : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
              }`}
            >
              <Coins className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0"
                value={formData.amount}
                onChange={(e) => handleChange('amount', e.target.value)}
                placeholder="0.00"
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm font-mono tabular-nums border-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none appearance-none"
              />
            </div>
            {errors.amount && isSubmitted && (
              <p className="mt-1 text-xs text-rose-500 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" /> {errors.amount}
              </p>
            )}
          </div>
        </div>

        {/* Custom Category input if 'Other' */}
        {formData.category === 'Other' && (
          <div>
            <label
              htmlFor="tx-custom-category"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Custom Category Name
            </label>
            <div
              className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#0b0e17] ${
                errors.customCategory && isSubmitted
                  ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                  : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
              }`}
            >
              <Tag className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
              <input
                id="tx-custom-category"
                type="text"
                value={formData.customCategory}
                onChange={(e) => handleChange('customCategory', e.target.value)}
                placeholder="Enter custom category"
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none appearance-none"
              />
            </div>
            {errors.customCategory && isSubmitted && (
              <p className="mt-1 text-xs text-rose-500 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" /> {errors.customCategory}
              </p>
            )}
          </div>
        )}

        {/* Date Field */}
        <div>
          <label
            htmlFor="tx-date"
            className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
          >
            Date
          </label>
          <div
            className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#0b0e17] ${
              errors.date && isSubmitted
                ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-400 pointer-events-none" aria-hidden="true" />
            <input
              id="tx-date"
              type="date"
              value={formData.date}
              onChange={(e) => handleChange('date', e.target.value)}
              onClick={(e) => {
                try {
                  e.target.showPicker?.();
                } catch {
                  // Ignore unsupported showPicker environments
                }
              }}
              className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 text-slate-900 dark:text-white dark:[color-scheme:dark] cursor-pointer focus:outline-none appearance-none"
            />
          </div>
          {errors.date && isSubmitted && (
            <p className="mt-1 text-xs text-rose-500 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" /> {errors.date}
            </p>
          )}
        </div>

        {/* Description Field */}
        <div>
          <label
            htmlFor="tx-description"
            className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
          >
            Description
          </label>
          <div
            className={`flex items-start gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#0b0e17] ${
              errors.description && isSubmitted
                ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0 mt-3 text-slate-400 dark:text-zinc-500 pointer-events-none" aria-hidden="true" />
            <textarea
              id="tx-description"
              value={formData.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="e.g. Grocery run at Whole Foods"
              rows="2"
              className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 resize-none focus:outline-none appearance-none"
            />
          </div>
          {errors.description && isSubmitted && (
            <p className="mt-1 text-xs text-rose-500 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" /> {errors.description}
            </p>
          )}
        </div>

        {/* Actions Footer */}
        <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-white/[0.06]">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isLoading}
            className="h-9 px-4 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : transaction ? (
              <Save className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{transaction ? 'Save Changes' : 'Add Transaction'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default TransactionForm;
