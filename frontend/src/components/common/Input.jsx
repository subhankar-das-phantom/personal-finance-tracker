import { useId } from 'react';
import { AlertCircle } from 'lucide-react';

const Input = ({
  id,
  label,
  type = 'text',
  name,
  value,
  onChange,
  placeholder,
  error,
  helperText,
  icon: Icon,
  rightIcon,
  className = '',
  containerClassName = '',
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || name || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const describedBy = error
    ? errorId
    : helperText
      ? helperId
      : undefined;

  return (
    <div className={`w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5"
        >
          {label}
        </label>
      )}
      <div
        className={`flex items-center gap-2.5 px-3.5 rounded-xl border transition-colors duration-150
          bg-slate-50 dark:bg-[#0b0e17]
          ${error
            ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-1 focus-within:ring-rose-500'
            : 'border-slate-200 dark:border-white/10 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
          }`}
      >
        {Icon && (
          <Icon
            aria-hidden="true"
            className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-500 pointer-events-none"
          />
        )}
        <input
          id={inputId}
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`flex-1 min-w-0 w-full bg-transparent py-2.5 text-sm border-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none appearance-none ${className}`}
          {...props}
        />
        {rightIcon && (
          <div className="shrink-0 flex items-center">
            {rightIcon}
          </div>
        )}
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-rose-600 dark:text-rose-400 text-xs"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p
          id={helperId}
          className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400"
        >
          {helperText}
        </p>
      ) : null}
    </div>
  );
};

export default Input;
