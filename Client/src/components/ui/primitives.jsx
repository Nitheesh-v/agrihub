import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Small, composable UI primitives.
 *
 * These replace the 100–300 line CSS template literals that were copy-pasted
 * into every page (`<style>{styles}</style>`), plus the hand-written
 * `onFocus`/`onBlur` handlers that mutated DOM styles imperatively.
 */

export function Card({ className, children, ...props }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-stone-200 bg-white shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-stone-100 px-5 py-4", className)}>
      <div>
        {title && <h3 className="text-sm font-semibold text-stone-900">{title}</h3>}
        {subtitle && <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }) {
  return <div className={cn("px-5 py-4", className)}>{children}</div>;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading = false,
  disabled,
  children,
  ...props
}) {
  const variants = {
    primary: "bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:ring-emerald-500",
    secondary: "bg-white text-stone-700 border border-stone-300 hover:bg-stone-50 focus-visible:ring-stone-400",
    ghost: "bg-transparent text-stone-600 hover:bg-stone-100 focus-visible:ring-stone-300",
    danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500",
    accent: "bg-amber-500 text-amber-950 hover:bg-amber-400 focus-visible:ring-amber-400",
  };

  const sizes = {
    sm: "h-8 px-3 text-xs",
    md: "h-10 px-4 text-sm",
    lg: "h-11 px-5 text-sm",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
        "disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

export function Input({ label, error, hint, className, id, ...props }) {
  const generatedId = useId();
  const inputId = id || props.name || generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium uppercase tracking-wide text-stone-500">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          "h-10 w-full rounded-lg border bg-white px-3 text-sm text-stone-900",
          "placeholder:text-stone-400 transition-colors",
          "focus:outline-none focus:ring-2 focus:ring-emerald-100",
          error ? "border-red-300 focus:border-red-500" : "border-stone-200 focus:border-emerald-600",
          className
        )}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      {hint && !error && <p className="text-xs text-stone-400">{hint}</p>}
    </div>
  );
}

export function Select({ label, error, className, id, children, ...props }) {
  const generatedId = useId();
  const selectId = id || props.name || generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-xs font-medium uppercase tracking-wide text-stone-500">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          "h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900",
          "focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100",
          error && "border-red-300",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

const BADGE_TONES = {
  neutral: "bg-stone-100 text-stone-700 border-stone-200",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  red: "bg-red-50 text-red-700 border-red-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
};

export function Badge({ tone = "neutral", className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium capitalize",
        BADGE_TONES[tone] || BADGE_TONES.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}

export function Stat({ label, value, hint, tone = "neutral", icon }) {
  const tones = {
    neutral: "text-stone-900",
    green: "text-emerald-700",
    amber: "text-amber-600",
    red: "text-red-600",
    blue: "text-blue-700",
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</p>
        {icon && <span className="text-lg">{icon}</span>}
      </div>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums", tones[tone])}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-stone-400">{hint}</p>}
    </Card>
  );
}

export function EmptyState({ icon = "📭", title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-stone-50/50 px-6 py-14 text-center">
      <div className="mb-3 text-3xl">{icon}</div>
      <p className="text-sm font-semibold text-stone-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-stone-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "info", children, className }) {
  const tones = {
    info: "bg-blue-50 text-blue-800 border-blue-200",
    success: "bg-emerald-50 text-emerald-800 border-emerald-200",
    warning: "bg-amber-50 text-amber-900 border-amber-200",
    error: "bg-red-50 text-red-800 border-red-200",
  };

  return (
    <div className={cn("rounded-lg border px-4 py-3 text-sm", tones[tone], className)} role="alert">
      {children}
    </div>
  );
}

export function Spinner({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-stone-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-emerald-600" />
      {label}
    </div>
  );
}

