"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { StatusPill } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApiError, apiFetch } from "@/lib/client-api";
import type { SuperAdminInfo } from "@/components/SuperAdminShell";

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const meQuery = useQuery<{ admin: SuperAdminInfo }, ApiError>({
    queryKey: ["admin", "me"],
    queryFn: () => apiFetch<{ admin: SuperAdminInfo }>("/api/admin/auth/me"),
    retry: false,
  });

  useEffect(() => {
    if (meQuery.data?.admin) {
      router.replace("/admin/dashboard");
    }
  }, [meQuery.data, router]);

  const loginMutation = useMutation({
    meta: {
      pendingTitle: "Signing In...",
      pendingMessage: "Authenticating Super Admin console.",
    },
    mutationFn: (payload: { username: string; password: string }) =>
      apiFetch<{ admin: SuperAdminInfo }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(["admin", "me"], res);
      router.replace("/admin/dashboard");
    },
  });

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!username.trim()) errs.username = "Username is required.";
    if (!password) errs.password = "Password is required.";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    loginMutation.mutate({ username: username.trim(), password });
  }

  const serverError =
    loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.error
        ? "Unable to sign in."
        : null;

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-9 bg-background text-on-background">
      {/* Left Brand Panel */}
      <section
        aria-label="Super admin overview"
        className="lg:col-span-4 bg-sidebar text-on-sidebar border-b lg:border-b-0 lg:border-r border-outline-variant p-6 lg:p-8 flex flex-col justify-between gap-8"
      >
        <header className="flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="8" height="8" rx="2" fill="#FFFFFF" />
                <rect x="13" y="3" width="8" height="8" rx="2" fill="#E8EEFC" />
                <rect x="3" y="13" width="8" height="8" rx="2" fill="#E8EEFC" />
                <path
                  d="M13 17H21M17 13V21"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="text-[16px] font-semibold tracking-tight text-on-sidebar">
              FitOps Admin
            </span>
          </Link>
          <ThemeToggle compact />
        </header>

        <div className="flex flex-col gap-6 max-w-md">
          <StatusPill variant="primary" className="self-start">
            Super Admin Console
          </StatusPill>
          <h1 className="text-display-md text-on-sidebar">
            Platform Governance &amp; Multi-Gym Operations
          </h1>

          <ul className="flex flex-col gap-3.5">
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="building" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Monitor Registered Gyms &amp; Onboarding Status
              </span>
            </li>
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="shield" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Activate or Suspend Tenant Workspaces Instantly
              </span>
            </li>
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="settings" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Configure Global Signup &amp; Platform Defaults
              </span>
            </li>
          </ul>
        </div>

        <footer className="pt-4 border-t border-outline-variant flex items-center justify-between gap-2">
          <p className="text-[12px] text-sidebar-muted">
            Restricted platform administrator access
          </p>
          <Link href="/" className="text-[12px] font-semibold text-primary hover:underline shrink-0">
            Platform Home
          </Link>
        </footer>
      </section>

      {/* Right Login Card */}
      <section
        aria-label="Super admin sign in"
        className="lg:col-span-5 bg-background p-6 lg:p-8 flex items-center justify-center"
      >
        <Card padding="md" className="w-full max-w-md flex flex-col gap-5">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[20px] font-semibold text-on-surface">
              Super Admin Sign In
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Enter your administrator username and password to manage all gyms.
            </p>
          </div>

          <FormErrorBanner message={serverError} />

          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <FormField
              label="Username"
              htmlFor="admin-username"
              error={fieldErrors.username}
            >
              <Input
                id="admin-username"
                type="text"
                autoComplete="username"
                invalid={Boolean(fieldErrors.username)}
                value={username}
                onChange={(e) => {
                  clearFieldError("username");
                  setUsername(e.target.value);
                }}
                placeholder="admin"
              />
            </FormField>

            <FormField
              label="Password"
              htmlFor="admin-password"
              error={fieldErrors.password}
            >
              <Input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                invalid={Boolean(fieldErrors.password)}
                value={password}
                onChange={(e) => {
                  clearFieldError("password");
                  setPassword(e.target.value);
                }}
                placeholder="Enter administrator password"
                rightAction={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="text-on-surface-variant hover:text-on-surface p-1 rounded"
                  >
                    <Icon name={showPassword ? "eyeOff" : "eye"} className="h-4 w-4" />
                  </button>
                }
              />
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loginMutation.isPending}
              className="w-full"
            >
              {loginMutation.isPending ? "Signing In..." : "Sign In to Admin Console"}
            </Button>
          </form>

          <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-[13px]">
            <span className="text-on-surface-variant">Gym staff or member?</span>
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Standard Login
            </Link>
          </div>
        </Card>
      </section>
    </main>
  );
}
