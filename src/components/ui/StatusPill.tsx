import React from "react";

export type StatusPillVariant =
  | "success"
  | "warning"
  | "error"
  | "primary"
  | "neutral";

export type StatusSymbol = "▲" | "▼" | "•";

interface StatusPillProps {
  variant?: StatusPillVariant;
  symbol?: StatusSymbol;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<StatusPillVariant, string> = {
  success: "border-success/35 bg-success-container text-on-success-container",
  warning: "border-warning/40 bg-warning-container text-on-warning-container",
  error: "border-error/35 bg-error-container text-on-error-container",
  primary: "border-primary/35 bg-primary-container text-on-primary-container",
  neutral: "border-outline-variant bg-surface-subtle text-on-surface-variant",
};

const DOT_CLASSES: Record<StatusPillVariant, string> = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  primary: "bg-primary",
  neutral: "bg-on-surface-variant",
};

const DEFAULT_SYMBOL: Record<StatusPillVariant, StatusSymbol> = {
  success: "•",
  warning: "▲",
  error: "▼",
  primary: "•",
  neutral: "•",
};

export function StatusPill({
  variant = "neutral",
  symbol,
  children,
  className = "",
}: StatusPillProps) {
  const prefix = symbol ?? DEFAULT_SYMBOL[variant];

  return (
    <span
      role="status"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide tabular-nums ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {prefix === "•" ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_CLASSES[variant]}`}
        />
      ) : (
        <span aria-hidden="true" className="text-[9px] leading-none shrink-0">
          {prefix}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}

export const Badge = StatusPill;

export function Tag({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded border border-outline-variant bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-on-surface-variant tabular-nums ${className}`}
    >
      {children}
    </span>
  );
}

export function Kbd({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <kbd
      className={`inline-flex items-center rounded border border-outline-variant bg-background px-1.5 py-0.5 font-mono text-[10px] font-semibold text-on-surface-variant ${className}`}
    >
      {children}
    </kbd>
  );
}
