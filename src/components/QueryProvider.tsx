"use client";

import React, { useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useMutationState,
} from "@tanstack/react-query";
import { Spinner } from "@/components/ui/Skeleton";

interface MutationMeta {
  pendingTitle?: string;
  pendingMessage?: string;
  hideBusyModal?: boolean;
}

function ActionProgressModal() {
  const pendingMetas = useMutationState({
    filters: { status: "pending" },
    select: (mutation) =>
      (mutation.options.meta as MutationMeta | undefined) ?? {},
  });

  const visiblePending = pendingMetas.filter((m) => !m.hideBusyModal);
  if (visiblePending.length === 0) return null;

  const activeMeta = visiblePending[visiblePending.length - 1];
  const title = activeMeta?.pendingTitle ?? "Performing Action...";
  const message =
    activeMeta?.pendingMessage ??
    "Please wait while your request is being processed.";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-on-surface/25 backdrop-blur-[1px] px-4"
    >
      <div className="w-full max-w-xs rounded-lg border border-outline-variant bg-surface p-5 flex items-center gap-3.5">
        <div className="h-9 w-9 rounded-md border border-outline-variant bg-primary-container text-primary flex items-center justify-center shrink-0">
          <Spinner className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-on-surface truncate">
            {title}
          </p>
          <p className="text-[12px] text-on-surface-variant leading-snug mt-0.5">
            {message}
          </p>
        </div>
      </div>
    </div>
  );
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 2 * 60 * 1000,
            gcTime: 10 * 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ActionProgressModal />
    </QueryClientProvider>
  );
}
