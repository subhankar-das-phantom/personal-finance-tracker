// frontend/src/components/BudgetForm.jsx
import React, { useState, useEffect, useContext } from 'react';
import { X, Target, Coins, Tag, Save, Loader, AlertCircle, ChevronDown } from 'lucide-react';
import api from '../services/api';
import { AuthContext } from '../context/AuthContext';

const DEFAULT_CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Shopping',
  'Entertainment',
  'Bills & Utilities',
  'Healthcare',
  'Education',
  'Travel',
  'Other',
];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const BudgetForm = ({ onClose, onSubmit, goal = null }) => {
  const [formData, setFormData] = useState({
    category: '',
    customCategory: '',
    amount: '',
    month: new Date().getMonth(),
    year: new Date().getFullYear(),
  });
  const [availableCategories, setAvailableCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitted, setIsSubmitted] = useState(false);

  const { token } = useContext(AuthContext);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 3 }, (_, i) => currentYear + i);

  const prevGoalIdRef = React.useRef(goal?._id);

  useEffect(() => {
    if (goal && (!prevGoalIdRef.current || goal._id !== prevGoalIdRef.current)) {
      prevGoalIdRef.current = goal._id;
      setFormData({
        category: goal.category,
        customCategory: '',
        amount: goal.amount.toString(),
        month: goal.month,
        year: goal.year,
      });
    }
  }, [goal]);

  useEffect(() => {
    const fetchCategories = async () => {
      if (!token) return;
      try {
        const response = await api.get('/budget/categories');
        setAvailableCategories(response.data);
      } catch (error) {
        console.error('Error fetching categories:', error);
      }
    };
    fetchCategories();
  }, [token]);

  const validateForm = () => {
    const newErrors = {};
    if (!formData.category.trim()) {
      newErrors.category = 'Category is required';
    }
    if (formData.category === 'Other' && (!formData.customCategory || !formData.customCategory.trim())) {
      newErrors.customCategory = 'Please specify a category';
    }
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      newErrors.amount = 'Monthly Limit must be greater than 0';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitted(true);
    if (!validateForm()) return;

    setIsLoading(true);
    try {
      const budgetData = {
        ...formData,
        category: formData.category === 'Other' ? formData.customCategory.trim() : formData.category,
        amount: parseFloat(formData.amount),
        month: parseInt(formData.month, 10),
        year: parseInt(formData.year, 10),
      };
      await onSubmit(budgetData);
    } catch (error) {
      console.error('Error saving budget:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const extraCategories = availableCategories.filter(
    (cat) => !DEFAULT_CATEGORIES.includes(cat.category)
  );

  return (
    <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden max-w-md w-full font-sans text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="bg-slate-50 dark:bg-[#151c2a] p-5 sm:p-6 border-b border-slate-200 dark:border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 id="budget-modal-title" className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {goal ? 'Edit Budget' : 'Add Budget'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Set a monthly limit for an expense category
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          type="button"
          aria-label="Close modal"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Category Field */}
        <div>
          <label
            htmlFor="budget-category"
            className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
          >
            Category
          </label>
          <div
            className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#151c2a] ${
              errors.category && isSubmitted
                ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
            }`}
          >
            <Tag className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
            <select
              id="budget-category"
              value={formData.category}
              onChange={(e) => handleChange('category', e.target.value)}
              className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 focus:outline-none appearance-none text-slate-900 dark:text-white cursor-pointer"
            >
              <option value="" className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white">
                Select a category
              </option>
              {DEFAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white">
                  {cat}
                </option>
              ))}
              {extraCategories.map((cat) => (
                <option key={cat.category} value={cat.category} className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white">
                  {cat.category}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0 pointer-events-none" />
          </div>
          {errors.category && isSubmitted && (
            <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.category}</span>
            </p>
          )}
        </div>

        {/* Custom Category Field */}
        {formData.category === 'Other' && (
          <div>
            <label
              htmlFor="budget-custom-category"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Custom Category
            </label>
            <div
              className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#151c2a] ${
                errors.customCategory && isSubmitted
                  ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                  : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
              }`}
            >
              <Tag className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
              <input
                id="budget-custom-category"
                type="text"
                value={formData.customCategory}
                onChange={(e) => handleChange('customCategory', e.target.value)}
                placeholder="e.g. Subscriptions"
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 focus:outline-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              />
            </div>
            {errors.customCategory && isSubmitted && (
              <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.customCategory}</span>
              </p>
            )}
          </div>
        )}

        {/* Monthly Limit Field */}
        <div>
          <label
            htmlFor="budget-amount"
            className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
          >
            Monthly Limit
          </label>
          <div
            className={`flex items-center gap-2.5 px-3 rounded-xl border transition-colors duration-150 bg-slate-50 dark:bg-[#151c2a] ${
              errors.amount && isSubmitted
                ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
                : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
            }`}
          >
            <Coins className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
            <input
              id="budget-amount"
              type="number"
              step="0.01"
              min="0"
              value={formData.amount}
              onChange={(e) => handleChange('amount', e.target.value)}
              placeholder="0.00"
              className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm font-mono font-semibold tabular-nums border-0 focus:outline-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500"
            />
          </div>
          {errors.amount && isSubmitted && (
            <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.amount}</span>
            </p>
          )}
        </div>

        {/* Month and Year Selection */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="budget-month"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Month
            </label>
            <div className="flex items-center gap-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#151c2a] focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-colors duration-150">
              <select
                id="budget-month"
                value={formData.month}
                onChange={(e) => handleChange('month', e.target.value)}
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 focus:outline-none appearance-none text-slate-900 dark:text-white cursor-pointer"
              >
                {MONTHS.map((month, index) => (
                  <option key={month} value={index} className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white">
                    {month}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0 pointer-events-none" />
            </div>
          </div>

          <div>
            <label
              htmlFor="budget-year"
              className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
            >
              Year
            </label>
            <div className="flex items-center gap-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#151c2a] focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-colors duration-150">
              <select
                id="budget-year"
                value={formData.year}
                onChange={(e) => handleChange('year', e.target.value)}
                className="flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm font-mono tabular-nums border-0 focus:outline-none appearance-none text-slate-900 dark:text-white cursor-pointer"
              >
                {years.map((year) => (
                  <option key={year} value={year} className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white">
                    {year}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 text-xs sm:text-sm font-semibold hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Budget</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default BudgetForm;
