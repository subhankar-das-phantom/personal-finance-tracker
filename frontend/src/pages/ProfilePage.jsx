import React, { useState, useContext, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  LogOut,
  Pencil,
  KeyRound,
  AlertCircle,
  ChevronRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useTheme } from '../context/ThemeContext';
import Input from '../components/common/Input';

const CURRENCIES = [
  { code: 'INR', locale: 'en-IN', name: 'Indian Rupee', symbol: '₹' },
  { code: 'USD', locale: 'en-US', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', locale: 'de-DE', name: 'Euro', symbol: '€' },
  { code: 'GBP', locale: 'en-GB', name: 'British Pound', symbol: '£' },
  { code: 'JPY', locale: 'ja-JP', name: 'Japanese Yen', symbol: '¥' },
  { code: 'AUD', locale: 'en-AU', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CAD', locale: 'en-CA', name: 'Canadian Dollar', symbol: 'C$' },
];

const ACCENT_THEMES = [
  { id: 'default', hex: '#2563eb', label: 'Blue' },
  { id: 'pink', hex: '#ec4899', label: 'Pink' },
  { id: 'purple', hex: '#a855f7', label: 'Purple' },
  { id: 'emerald', hex: '#10b981', label: 'Emerald' },
];

const ProfilePage = () => {
  const { user, token, logout, updateProfile, changePassword } = useContext(AuthContext);
  const { currency, updateCurrency } = useCurrency();
  const { theme, updateTheme } = useTheme();
  const navigate = useNavigate();

  const [isUpdating, setIsUpdating] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ username: '', email: '' });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [newPasswordError, setNewPasswordError] = useState('');
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const successTimerRef = useRef(null);

  useEffect(() => {
    if (!token) {
      navigate('/login');
    }
  }, [token, navigate]);

  useEffect(() => {
    if (user && !isEditing) {
      setEditForm({ username: user.username || '', email: user.email || '' });
    }
  }, [user, isEditing]);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  const showSuccess = (msg) => {
    setSuccessMessage(msg);
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(() => setSuccessMessage(''), 3000);
  };

  const handleCurrencyChange = async (newCurrency) => {
    if (newCurrency.code === currency.code) return;
    setIsUpdating(true);
    setError('');
    try {
      await updateCurrency(newCurrency);
      showSuccess(`Currency set to ${newCurrency.code}`);
    } catch (err) {
      console.error('Failed to update currency:', err);
      setError('Failed to update currency');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleColorThemeChange = async (colorId) => {
    if (theme.color === colorId) return;
    setIsUpdating(true);
    setError('');
    try {
      await updateTheme({ color: colorId });
      showSuccess('Accent color updated');
    } catch (err) {
      console.error('Failed to update color theme:', err);
      setError('Failed to update theme');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setIsUpdating(true);
    setError('');

    const res = await updateProfile(editForm);
    if (res.success) {
      showSuccess('Account details updated');
      setIsEditing(false);
    } else {
      setError(res.error || 'Failed to update profile');
    }
    setIsUpdating(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setNewPasswordError('');
    setError('');

    if (passwordForm.newPassword.length < 6) {
      setNewPasswordError('New password must be at least 6 characters');
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    setIsUpdating(true);

    const res = await changePassword({
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword,
    });

    if (res.success) {
      showSuccess('Password updated');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setNewPasswordError('');
      setShowPasswords({ current: false, new: false, confirm: false });
      setShowPasswordSection(false);
    } else {
      setError(res.error || 'Failed to update password');
    }
    setIsUpdating(false);
  };

  const togglePasswordVisibility = (field) => {
    setShowPasswords((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const renderPasswordToggle = (field) => {
    const isVisible = showPasswords[field];
    return (
      <button
        type="button"
        onClick={() => togglePasswordVisibility(field)}
        aria-label={isVisible ? 'Hide password' : 'Show password'}
        className="p-1.5 -mr-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-16 md:pt-6 pb-16 px-4 sm:px-6 lg:px-8 font-sans antialiased text-slate-900 dark:text-slate-100">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Page Header */}
        <header className="pb-4 border-b border-slate-200/80 dark:border-white/[0.07]">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Manage your account, currency format, accent color, and security.
          </p>
        </header>

        {/* Feedback Banners */}
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-medium flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-medium flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Section 1: Account */}
        <section className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-3 md:gap-6 items-start">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Account</h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Your name and sign-in email.
            </p>
          </div>

          <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-5">
            {token && !user ? (
              <div
                className="flex items-center justify-between gap-3 animate-pulse"
                aria-busy="true"
                aria-label="Loading account details"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-white/10 shrink-0" />
                  <div className="space-y-2 min-w-0">
                    <div className="h-4 w-28 rounded-md bg-slate-200 dark:bg-white/10" />
                    <div className="h-3 w-44 rounded-md bg-slate-200/80 dark:bg-white/[0.06]" />
                  </div>
                </div>
                <div className="min-h-[36px] h-9 w-16 rounded-lg bg-slate-200/80 dark:bg-white/[0.06] shrink-0" />
              </div>
            ) : isEditing ? (
              <form onSubmit={handleUpdateProfile} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Username"
                    value={editForm.username}
                    onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                    required
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    required
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setError('');
                    }}
                    className="min-h-[36px] h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdating}
                    className="min-h-[36px] h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isUpdating ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 text-sm font-extrabold uppercase shrink-0">
                    {user?.username?.charAt(0) || 'U'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {user?.username || 'User'}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-zinc-400 truncate">
                      {user?.email || 'No email set'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="min-h-[36px] h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Preferences */}
        <section className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-3 md:gap-6 items-start pt-5 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Preferences</h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Number formatting and interface accent.
            </p>
          </div>

          <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl divide-y divide-slate-100 dark:divide-white/[0.06]">
            {/* Display Currency */}
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    Display Currency
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Used across charts, budgets, and wallet summaries.
                  </p>
                </div>
                <span className="text-[11px] font-mono font-semibold tabular-nums text-slate-600 dark:text-zinc-300 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#161c2b] border border-slate-200/70 dark:border-white/[0.06] shrink-0">
                  {currency.code} ({currency.symbol})
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {CURRENCIES.map((curr) => {
                  const isSelected = currency.code === curr.code;
                  return (
                    <button
                      type="button"
                      key={curr.code}
                      onClick={() => handleCurrencyChange(curr)}
                      disabled={isUpdating}
                      className={`h-10 px-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'border-blue-500 bg-blue-500/10 text-slate-900 dark:text-white'
                          : 'border-slate-200/80 dark:border-white/[0.07] bg-slate-50/70 dark:bg-[#0c101a] hover:border-slate-300 dark:hover:border-white/15 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-xs font-mono font-bold w-6 text-center shrink-0 ${
                            isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {curr.symbol}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">{curr.code}</div>
                          <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate leading-tight">
                            {curr.name}
                          </div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accent Color */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  Accent Color
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Primary tint for active navigation and buttons.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_THEMES.map((t) => {
                  const isActive = theme.color === t.id;
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => handleColorThemeChange(t.id)}
                      disabled={isUpdating}
                      aria-pressed={isActive}
                      className={`min-h-[36px] h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-blue-500 bg-blue-500/10 text-slate-900 dark:text-white font-semibold'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0c101a] text-slate-600 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: t.hex }}
                        aria-hidden="true"
                      />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Security & Session */}
        <section className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-3 md:gap-6 items-start pt-5 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Security</h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Password management and active session.
            </p>
          </div>

          <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl divide-y divide-slate-100 dark:divide-white/[0.06]">
            {/* Password Row */}
            <div className="p-4 sm:p-5">
              {!showPasswordSection ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        Password
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        Update your sign-in password anytime.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPasswordSection(true)}
                    className="min-h-[36px] h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                  >
                    <span>Change</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-3 max-w-md">
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    Change Password
                  </h3>
                  <Input
                    label="Current Password"
                    type={showPasswords.current ? 'text' : 'password'}
                    required
                    value={passwordForm.currentPassword}
                    onChange={(e) =>
                      setPasswordForm({ ...passwordForm, currentPassword: e.target.value })
                    }
                    rightIcon={renderPasswordToggle('current')}
                  />
                  <Input
                    label="New Password"
                    type={showPasswords.new ? 'text' : 'password'}
                    required
                    value={passwordForm.newPassword}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPasswordForm({ ...passwordForm, newPassword: val });
                      if (newPasswordError && val.length >= 6) {
                        setNewPasswordError('');
                      }
                    }}
                    error={newPasswordError}
                    rightIcon={renderPasswordToggle('new')}
                  />
                  <Input
                    label="Confirm New Password"
                    type={showPasswords.confirm ? 'text' : 'password'}
                    required
                    value={passwordForm.confirmPassword}
                    onChange={(e) =>
                      setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })
                    }
                    rightIcon={renderPasswordToggle('confirm')}
                  />
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={isUpdating}
                      className="min-h-[36px] h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isUpdating ? 'Updating...' : 'Update Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasswordSection(false);
                        setPasswordForm({
                          currentPassword: '',
                          newPassword: '',
                          confirmPassword: '',
                        });
                        setNewPasswordError('');
                        setShowPasswords({ current: false, new: false, confirm: false });
                        setError('');
                      }}
                      className="min-h-[36px] h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Sign Out Row */}
            <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  Sign Out
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                  Log out of this browser session.
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="min-h-[36px] h-9 px-3 rounded-lg border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default ProfilePage;
