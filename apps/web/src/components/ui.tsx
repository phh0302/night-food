import type { ButtonHTMLAttributes, InputHTMLAttributes } from 'react';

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
