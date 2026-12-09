import React from "react";

export type CardPadding = "none" | "kpi" | "md";

const PADDING_MAP: Record<CardPadding, string> = {
  none: "p-0",
  kpi: "p-4",
  md: "p-5",
};

export function Card({
  padding = "md",
  className = "",
  children,
}: {
  padding?: CardPadding;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-lg border border-outline-variant bg-surface ${PADDING_MAP[padding]} ${className}`}
    >
      {children}
    </section>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  icon,
  valueClassName = "text-on-surface",
}: {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon?: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <Card padding="kpi" className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
          {label}
        </span>
        {icon && <span className="text-on-surface-variant shrink-0">{icon}</span>}
      </div>
      <span
        className={`text-[24px] leading-[30px] font-semibold tracking-tight tabular-nums ${valueClassName}`}
      >
        {value}
      </span>
      {subtext && (
        <span className="text-[12px] text-on-surface-variant truncate">{subtext}</span>
      )}
    </Card>
  );
}
