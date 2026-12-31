import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, AlertCircle, Inbox, X } from 'lucide-react';
import { statusLabel, statusVariant } from '../../lib/format';

// ---------------------------------------------------------------------------
// BUTTON
// ---------------------------------------------------------------------------
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-[#144535] text-white hover:bg-[#0F3528] border border-transparent',
    secondary: 'bg-[#1D2B3A] text-white hover:bg-[#15202C] border border-transparent',
    accent: 'bg-[#B4690E] text-white hover:bg-[#925409] border border-transparent',
    outline: 'bg-white text-[#1B2420] border border-[#E2DDD3] hover:bg-[#F7F5F0]',
    danger: 'bg-[#991B1B] text-white hover:bg-[#7F1D1D] border border-transparent',
    ghost: 'bg-transparent text-[#1B2420] hover:bg-[#ECE8DF] border border-transparent',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-sm min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[42px]',
    lg: 'px-6 py-2.5 text-base min-h-[48px]',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// INPUT & PASSWORD INPUT (Mandatory accessible eye toggle)
// ---------------------------------------------------------------------------
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, id, className = '', ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#1B2420]">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`w-full rounded-md border bg-white px-3 py-2 text-sm text-[#1B2420] placeholder:text-[#78857E] transition-colors min-h-[42px] focus:border-[#144535] focus:outline-none ${
            error ? 'border-[#991B1B]' : 'border-[#E2DDD3]'
          } ${className}`}
          {...props}
        />
        {hint && !error && <p className="text-xs text-[#525F59]">{hint}</p>}
        {error && <p className="text-xs font-medium text-[#991B1B]">{error}</p>}
      </div>
    );
  }
);
Input.displayName = 'Input';

export const PasswordInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, id, className = '', ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const inputId = id || props.name;
    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#1B2420]">
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={visible ? 'text' : 'password'}
            className={`w-full rounded-md border bg-white px-3 py-2 pr-11 text-sm text-[#1B2420] placeholder:text-[#78857E] transition-colors min-h-[42px] focus:border-[#144535] focus:outline-none ${
              error ? 'border-[#991B1B]' : 'border-[#E2DDD3]'
            } ${className}`}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
            title={visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded text-[#525F59] hover:bg-[#F7F5F0] hover:text-[#1B2420] cursor-pointer"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {hint && !error && <p className="text-xs text-[#525F59]">{hint}</p>}
        {error && <p className="text-xs font-medium text-[#991B1B]">{error}</p>}
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

// ---------------------------------------------------------------------------
// SELECT & TEXTAREA
// ---------------------------------------------------------------------------
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, id, className = '', children, ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#1B2420]">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={inputId}
          className={`w-full rounded-md border bg-white px-3 py-2 text-sm text-[#1B2420] min-h-[42px] focus:border-[#144535] focus:outline-none ${
            error ? 'border-[#991B1B]' : 'border-[#E2DDD3]'
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs font-medium text-[#991B1B]">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, id, className = '', ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#1B2420]">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          className={`w-full rounded-md border bg-white px-3 py-2 text-sm text-[#1B2420] focus:border-[#144535] focus:outline-none ${
            error ? 'border-[#991B1B]' : 'border-[#E2DDD3]'
          } ${className}`}
          {...props}
        />
        {error && <p className="text-xs font-medium text-[#991B1B]">{error}</p>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';

// ---------------------------------------------------------------------------
// BADGE, CARD, PAGE HEADER
// ---------------------------------------------------------------------------
export function Badge({
  children,
  variant = 'neutral',
}: {
  children: React.ReactNode;
  variant?: 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const styles = {
    success: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]',
    warning: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
    danger: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
    neutral: 'bg-[#F0EDE6] text-[#45504B] border-[#E2DDD3]',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${styles[variant]}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant={statusVariant(status)}>{statusLabel(status)}</Badge>;
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-[#E2DDD3] bg-white ${className}`}>{children}</div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[#E2DDD3] pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#B4690E]">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl font-bold text-[#1B2420] sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-[#525F59]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SKELETON, EMPTY STATE, ERROR STATE
// ---------------------------------------------------------------------------
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-[#E9E4DA] ${className}`} />;
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D6D0C4] bg-[#FAF9F6] px-6 py-12 text-center">
      <Inbox className="mb-3 h-8 w-8 text-[#78857E]" strokeWidth={1.5} />
      <h3 className="text-base font-semibold text-[#1B2420]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-[#525F59]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-6 py-10 text-center">
      <AlertCircle className="mb-2 h-7 w-7 text-[#991B1B]" strokeWidth={1.75} />
      <p className="text-sm font-medium text-[#991B1B]">
        {message || 'তথ্য লোড করতে সমস্যা হয়েছে।'}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-3">
          আবার চেষ্টা করুন
        </Button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// MODAL & CONFIRM DIALOG
// ---------------------------------------------------------------------------
export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B2420]/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-modal-in w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-lg border border-[#E2DDD3] bg-white shadow-xl`}
      >
        <div className="flex items-center justify-between border-b border-[#E2DDD3] px-5 py-3.5">
          <h2 className="font-display text-lg font-bold text-[#1B2420]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="rounded p-1 text-[#525F59] hover:bg-[#F7F5F0] hover:text-[#1B2420] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'নিশ্চিত করুন',
  loading = false,
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-[#525F59]">{description}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={loading}>
          বাতিল
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
