'use client';

import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export function Field({
  label,
  error,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-300">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`bg-night-800 focus:ring-lantern-400 rounded-xl border px-4 py-3 text-base text-slate-100 outline-none placeholder:text-slate-500 focus:ring-2 ${
          error ? 'border-rose-500' : 'border-white/10'
        }`}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}

export function Button({
  loading,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      disabled={loading || props.disabled}
      className={`bg-lantern-500 hover:bg-lantern-400 text-night-950 rounded-xl px-4 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {loading ? 'Đang xử lý…' : children}
    </button>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
      {message}
    </p>
  );
}

export function Spinner({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center text-slate-400" role="status">
      <span className="border-lantern-400 mr-3 h-5 w-5 animate-spin rounded-full border-2 border-t-transparent" />
      {label}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
        checked ? 'bg-emerald-500' : 'bg-slate-600'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <section className={`bg-night-900 rounded-2xl p-5 ${className}`}>{children}</section>;
}

export function GhostButton({
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 transition hover:border-white/30 disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Nút xoá 2 bước: bấm lần đầu hiện "Chắc chắn?", bấm lần nữa mới xoá. */
export function ConfirmDeleteButton({
  onConfirm,
  label = 'Xoá',
  confirmLabel = 'Chắc chắn xoá?',
}: {
  onConfirm: () => void | Promise<void>;
  label?: string;
  confirmLabel?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      onClick={() => (armed ? void onConfirm() : setArmed(true))}
      className={`rounded-xl px-3 py-2 text-sm transition ${
        armed ? 'bg-rose-600 text-white' : 'text-rose-400 hover:bg-rose-500/10'
      }`}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

export function Select({
  label,
  id,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-300">
        {label}
      </label>
      <select
        id={id}
        className="bg-night-800 focus:ring-lantern-400 rounded-xl border border-white/10 px-4 py-3 text-base text-slate-100 outline-none focus:ring-2"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export function TextArea({
  label,
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-300">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        className="bg-night-800 focus:ring-lantern-400 rounded-xl border border-white/10 px-4 py-3 text-base text-slate-100 outline-none placeholder:text-slate-500 focus:ring-2"
        {...props}
      />
    </div>
  );
}
