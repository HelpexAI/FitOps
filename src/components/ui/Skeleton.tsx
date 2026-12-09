import React from "react";

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`animate-spin shrink-0 ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.25"
        className="opacity-25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SkeletonBlock({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-surface-subtle border border-outline-variant/60 ${className}`}
    />
  );
}

export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className={`grid grid-cols-1 sm:grid-cols-2 ${
        count === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4"
      } gap-gutter-md`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-surface border border-outline-variant rounded-lg p-4 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-4 w-4 rounded" />
          </div>
          <SkeletonBlock className="h-7 w-32" />
          <SkeletonBlock className="h-3 w-36" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeletonRows({
  columns,
  rows = 6,
}: {
  columns: number;
  rows?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx}>
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={cIdx} className="px-3 py-3.5">
              <SkeletonBlock
                className={`h-4 ${cIdx === 0 ? "w-36" : cIdx === columns - 1 ? "w-20 ml-auto" : "w-24"}`}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function CardListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-surface border border-outline-variant rounded-lg divide-y divide-outline-variant">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="p-gutter-md flex items-center justify-between gap-gutter-sm"
        >
          <div className="flex flex-col gap-2 flex-1">
            <SkeletonBlock className="h-4 w-40" />
            <SkeletonBlock className="h-3.5 w-56" />
          </div>
          <SkeletonBlock className="h-7 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-background">
      <aside className="hidden lg:flex w-[248px] shrink-0 bg-sidebar border-r border-outline-variant p-4 flex-col justify-between gap-5">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="h-8 w-8 rounded-md" />
            <SkeletonBlock className="h-4 w-24" />
          </div>
          <SkeletonBlock className="h-8 w-full rounded-md" />
          <div className="hidden lg:flex flex-col gap-1.5 pt-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonBlock key={i} className="h-8 w-full rounded-md" />
            ))}
          </div>
        </div>
        <SkeletonBlock className="hidden lg:block h-12 w-full rounded-md" />
      </aside>
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="lg:hidden h-14 shrink-0 bg-sidebar border-b border-outline-variant px-4 flex items-center justify-between">
          <SkeletonBlock className="h-6 w-36 bg-sidebar-surface" />
          <SkeletonBlock className="h-8 w-20 bg-sidebar-surface" />
        </div>
        <div className="hidden lg:flex h-14 shrink-0 bg-surface border-b border-outline-variant px-5 items-center justify-between">
          <SkeletonBlock className="h-4 w-56" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-8 w-44 rounded-md" />
            <SkeletonBlock className="h-8 w-20 rounded-md" />
          </div>
        </div>
        <div className="p-5 lg:p-6 flex flex-col gap-5">
          <KpiGridSkeleton count={4} />
          <CardListSkeleton rows={5} />
        </div>
      </div>
    </div>
  );
}
