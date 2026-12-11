"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { FitOpsLogo } from "@/components/FitOpsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApiError, apiFetch } from "@/lib/client-api";
import type { UserRole, WorkspaceMembershipItem } from "@/lib/useAuthSession";

interface LoginResponse {
  token: string;
  mustChangePassword: boolean;
  requiresWorkspaceSelect?: boolean;
  availableWorkspaces?: WorkspaceMembershipItem[];
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    tenant?: {
      onboardingCompleted?: boolean;
    };
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const forceParam = searchParams.get("forcePasswordChange") === "1";

  const [portalType, setPortalType] = useState<"staff" | "member">("staff");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [passwordChangeStep, setPasswordChangeStep] = useState(false);
  const [currentPasswordForChange, setCurrentPasswordForChange] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);
  const [pendingOnboardingCompleted, setPendingOnboardingCompleted] = useState<
    boolean | undefined
  >(undefined);

  const [verifyEmailMode, setVerifyEmailMode] = useState<string | null>(null);
  const [workspaceChoices, setWorkspaceChoices] = useState<
    WorkspaceMembershipItem[]
  >([]);
  const [otpCode, setOtpCode] = useState("");
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const forceMeQuery = useQuery({
    queryKey: ["auth", "me", "force-check"],
    queryFn: () =>
      apiFetch<{
        user: { role: UserRole; mustChangePassword: boolean };
        tenant?: { onboardingCompleted?: boolean } | null;
      }>("/api/auth/me"),
    enabled: forceParam,
    retry: false,
  });

  const mustChangeMode =
    passwordChangeStep ||
    Boolean(forceParam && forceMeQuery.data?.user.mustChangePassword);
  const effectivePendingRole = pendingRole ?? forceMeQuery.data?.user.role ?? null;
  const effectiveOnboardingDone =
    pendingOnboardingCompleted ??
    forceMeQuery.data?.tenant?.onboardingCompleted ??
    true;

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function resolveDestination(role: UserRole | null, onboardingDone?: boolean) {
    if (role === "MEMBER") return "/portal";
    if (onboardingDone === false) return "/onboarding";
    return "/dashboard";
  }

  const loginMutation = useMutation({
    meta: {
      pendingTitle: "Signing In...",
      pendingMessage: "Verifying your credentials and loading workspace.",
    },
    mutationFn: (payload: {
      email: string;
      password: string;
      portalType: "staff" | "member";
    }) =>
      apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.clear();
      const choices = res.availableWorkspaces ?? [];
      if (res.mustChangePassword) {
        setPendingRole(res.user.role);
        setPendingOnboardingCompleted(res.user.tenant?.onboardingCompleted);
        setWorkspaceChoices(choices);
        setCurrentPasswordForChange(password);
        setPasswordChangeStep(true);
        return;
      }
      if (res.requiresWorkspaceSelect && choices.length > 1) {
        setWorkspaceChoices(choices);
        return;
      }
      router.replace(
        resolveDestination(res.user.role, res.user.tenant?.onboardingCompleted)
      );
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setVerifyEmailMode(email.trim().toLowerCase());
      }
    },
  });

  const changePasswordMutation = useMutation({
    meta: {
      pendingTitle: "Updating Password...",
      pendingMessage: "Activating your account with your new password.",
    },
    mutationFn: (payload: { currentPassword?: string; newPassword: string }) =>
      apiFetch<{ success: boolean; user: { role: UserRole } }>(
        "/api/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (res) => {
      const targetRole = res.user?.role ?? effectivePendingRole;
      queryClient.clear();
      if (workspaceChoices.length > 1) {
        setPasswordChangeStep(false);
        return;
      }
      router.replace(resolveDestination(targetRole, effectiveOnboardingDone));
    },
  });

  const selectWorkspaceMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiFetch<{ redirectTo: string }>("/api/auth/switch-workspace", {
        method: "POST",
        body: JSON.stringify({ membershipId }),
      }),
    onSuccess: (res) => {
      queryClient.clear();
      router.replace(res.redirectTo);
    },
  });

  const verifyOtpMutation = useMutation({
    meta: {
      pendingTitle: "Verifying Email...",
      pendingMessage: "Confirming verification code and signing you in.",
    },
    mutationFn: (payload: { email: string; otp: string }) =>
      apiFetch<{ verified: boolean; redirectTo: string }>("/api/auth/verify-email", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.clear();
      router.replace(res.redirectTo || "/onboarding");
    },
  });

  const resendOtpMutation = useMutation({
    mutationFn: (targetEmail: string) =>
      apiFetch<{ message: string }>("/api/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail, purpose: "REGISTER_VERIFY" }),
      }),
    onSuccess: (res) => {
      setInfoNotice(res.message);
    },
  });

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setInfoNotice(null);
    const errors: Record<string, string> = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) {
      errors.password = "Password is required.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    loginMutation.mutate({ email: trimmedEmail, password, portalType });
  }

  function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!currentPasswordForChange) {
      errors.currentPw = "Temporary password is required.";
    }
    if (newPassword.length < 8) {
      errors.newPw = "New password must be at least 8 characters long.";
    }
    if (!confirmPassword) {
      errors.confirmPw = "Please confirm your new password.";
    } else if (newPassword !== confirmPassword) {
      errors.confirmPw = "New passwords do not match.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    changePasswordMutation.mutate({
      currentPassword: currentPasswordForChange || undefined,
      newPassword,
    });
  }

  function handleVerifyEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyEmailMode) return;
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setFieldErrors({ otp: "Enter the 6-digit verification code." });
      return;
    }
    setFieldErrors({});
    verifyOtpMutation.mutate({ email: verifyEmailMode, otp: otpCode.trim() });
  }

  const serverError =
    (loginMutation.error instanceof ApiError &&
    loginMutation.error.code !== "EMAIL_NOT_VERIFIED"
      ? loginMutation.error.message
      : loginMutation.error &&
          !(
            loginMutation.error instanceof ApiError &&
            loginMutation.error.code === "EMAIL_NOT_VERIFIED"
          )
        ? "Unable to sign in. Please try again."
        : changePasswordMutation.error instanceof ApiError
          ? changePasswordMutation.error.message
          : changePasswordMutation.error
            ? "Unable to update password. Please try again."
            : verifyOtpMutation.error instanceof ApiError
              ? verifyOtpMutation.error.message
              : selectWorkspaceMutation.error instanceof ApiError
                ? selectWorkspaceMutation.error.message
                : null);

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-9 bg-background text-on-background">
      {/* Left Brand Panel */}
      <section
        aria-label="FitOps platform overview"
        className="lg:col-span-4 bg-sidebar text-on-sidebar border-b lg:border-b-0 lg:border-r border-outline-variant p-6 lg:p-8 flex flex-col justify-between gap-8"
      >
        <header className="flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <FitOpsLogo size="md" rounded="md" />
            <span className="text-[16px] font-semibold tracking-tight text-on-sidebar">
              FitOps
            </span>
          </Link>
          <ThemeToggle compact />
        </header>

        <div className="flex flex-col gap-6 max-w-md">
          <h1 className="text-display-md text-on-sidebar">
            Run Your Gym Without Cash Leaks or Chaos
          </h1>

          <ul className="flex flex-col gap-3.5">
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="payments" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Automated Fee &amp; Dues Tracking
              </span>
            </li>
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="schedule" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Gender-Shift Attendance Control
              </span>
            </li>
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="person" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Member Self-Service Portal
              </span>
            </li>
          </ul>
        </div>

        <footer className="pt-4 border-t border-outline-variant flex items-center justify-between gap-2">
          <p className="text-[12px] text-sidebar-muted">
            Built for high-volume fitness clubs · Cash, Raast &amp; EasyPaisa ready
          </p>
          <Link href="/" className="text-[12px] font-semibold text-primary hover:underline shrink-0">
            Platform Home
          </Link>
        </footer>
      </section>

      {/* Right Login Card */}
      <section
        aria-label="Sign in form"
        className="lg:col-span-5 bg-background p-6 lg:p-8 flex items-center justify-center"
      >
        <Card padding="md" className="w-full max-w-md flex flex-col gap-5">
          {forceParam && forceMeQuery.isLoading ? (
            <div className="flex flex-col gap-4">
              <SkeletonBlock className="h-6 w-48" />
              <SkeletonBlock className="h-9 w-full" />
              <SkeletonBlock className="h-9 w-full" />
              <SkeletonBlock className="h-10 w-full" />
            </div>
          ) : verifyEmailMode ? (
            <>
              <div className="flex flex-col gap-1">
                <StatusPill variant="warning" symbol="▲" className="self-start">
                  Email Verification Required
                </StatusPill>
                <h2 className="text-[20px] font-semibold text-on-surface mt-1">
                  Verify Your Email
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  Enter the 6-digit verification code for{" "}
                  <strong className="text-on-surface">{verifyEmailMode}</strong>.
                </p>
              </div>

              <FormErrorBanner message={serverError} />
              {infoNotice && (
                <div className="rounded-md border border-success/40 bg-success-container px-3 py-2 text-[12px] text-on-success-container">
                  {infoNotice}
                </div>
              )}

              <form noValidate onSubmit={handleVerifyEmail} className="flex flex-col gap-3.5">
                <FormField
                  label="6-Digit Verification Code"
                  htmlFor="login-otp"
                  error={fieldErrors.otp}
                >
                  <Input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    invalid={Boolean(fieldErrors.otp)}
                    value={otpCode}
                    onChange={(e) => {
                      clearFieldError("otp");
                      setOtpCode(e.target.value.replace(/\D/g, ""));
                    }}
                    placeholder="123456"
                    className="tabular-nums tracking-widest"
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={verifyOtpMutation.isPending}
                  className="w-full"
                >
                  {verifyOtpMutation.isPending ? "Verifying..." : "Verify & Sign In"}
                </Button>
              </form>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-[12px]">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFieldErrors({});
                    setVerifyEmailMode(null);
                  }}
                >
                  Back to Login
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={resendOtpMutation.isPending}
                  onClick={() => resendOtpMutation.mutate(verifyEmailMode)}
                >
                  Resend Code
                </Button>
              </div>
            </>
          ) : workspaceChoices.length > 1 ? (
            <>
              <div className="flex flex-col gap-1">
                <StatusPill variant="primary" className="self-start">
                  Multiple Gyms Linked
                </StatusPill>
                <h2 className="text-[20px] font-semibold text-on-surface mt-1">
                  Select Gym to Open
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  Your account is linked to multiple gyms. Choose which one to enter now—you
                  can switch anytime inside the app.
                </p>
              </div>

              <FormErrorBanner message={serverError} />

              <div className="flex flex-col gap-2.5">
                {workspaceChoices.map((w) => (
                  <button
                    key={w.membershipId}
                    type="button"
                    disabled={selectWorkspaceMutation.isPending}
                    onClick={() => selectWorkspaceMutation.mutate(w.membershipId)}
                    className="w-full text-left rounded-lg border border-outline-variant bg-surface hover:border-primary hover:bg-primary-container/30 p-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-on-surface truncate">
                        {w.tenantName}
                      </p>
                      <p className="text-[12px] text-on-surface-variant truncate">
                        {w.branchName ?? "Main Branch"}
                        {w.memberCode ? ` · #${w.memberCode}` : ""}
                      </p>
                    </div>
                    <StatusPill variant={w.role === "MEMBER" ? "primary" : "success"}>
                      {w.role === "MEMBER"
                        ? "Member"
                        : w.employeeType ?? w.role}
                    </StatusPill>
                  </button>
                ))}
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setWorkspaceChoices([])}
              >
                Use a different account
              </Button>
            </>
          ) : mustChangeMode ? (
            <>
              <div className="flex flex-col gap-1">
                <StatusPill variant="warning" symbol="▲" className="self-start">
                  First-Time Password Activation
                </StatusPill>
                <h2 className="text-[20px] font-semibold text-on-surface mt-1">
                  Set Your New Password
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  You signed in with a temporary password. Choose a personal password to activate your account.
                </p>
              </div>

              <FormErrorBanner message={serverError} />

              <form noValidate onSubmit={handlePasswordChange} className="flex flex-col gap-3.5">
                {!currentPasswordForChange && (
                  <FormField
                    label="Temporary Password"
                    htmlFor="current-pw"
                    error={fieldErrors.currentPw}
                  >
                    <Input
                      id="current-pw"
                      type="password"
                      invalid={Boolean(fieldErrors.currentPw)}
                      value={currentPasswordForChange}
                      onChange={(e) => {
                        clearFieldError("currentPw");
                        setCurrentPasswordForChange(e.target.value);
                      }}
                      placeholder="Enter emailed temporary password"
                    />
                  </FormField>
                )}

                <FormField
                  label="New Password (min 8 chars)"
                  htmlFor="new-pw"
                  error={fieldErrors.newPw}
                >
                  <Input
                    id="new-pw"
                    type="password"
                    invalid={Boolean(fieldErrors.newPw)}
                    value={newPassword}
                    onChange={(e) => {
                      clearFieldError("newPw");
                      setNewPassword(e.target.value);
                    }}
                    placeholder="Create a strong password"
                  />
                </FormField>

                <FormField
                  label="Confirm New Password"
                  htmlFor="confirm-pw"
                  error={fieldErrors.confirmPw}
                >
                  <Input
                    id="confirm-pw"
                    type="password"
                    invalid={Boolean(fieldErrors.confirmPw)}
                    value={confirmPassword}
                    onChange={(e) => {
                      clearFieldError("confirmPw");
                      setConfirmPassword(e.target.value);
                    }}
                    placeholder="Re-enter new password"
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={changePasswordMutation.isPending}
                  className="w-full"
                >
                  {changePasswordMutation.isPending
                    ? "Updating Password..."
                    : "Activate Account & Continue"}
                </Button>
              </form>
            </>
          ) : (
            <>
              {/* Staff vs Member Toggle Pill */}
              <div
                role="tablist"
                aria-label="Account type"
                className="bg-surface-subtle p-1 rounded-md grid grid-cols-2 gap-1 border border-outline-variant"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={portalType === "staff"}
                  onClick={() => setPortalType("staff")}
                  className={`h-8 px-3 rounded text-[12px] font-medium transition-colors duration-150 ${
                    portalType === "staff"
                      ? "bg-surface text-on-surface border border-outline-variant font-semibold"
                      : "text-on-surface-variant hover:text-on-surface border border-transparent"
                  }`}
                >
                  Gym
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={portalType === "member"}
                  onClick={() => setPortalType("member")}
                  className={`h-8 px-3 rounded text-[12px] font-medium transition-colors duration-150 ${
                    portalType === "member"
                      ? "bg-surface text-on-surface border border-outline-variant font-semibold"
                      : "text-on-surface-variant hover:text-on-surface border border-transparent"
                  }`}
                >
                  Member
                </button>
              </div>

              <div className="flex flex-col gap-0.5">
                <h2 className="text-[20px] font-semibold text-on-surface">
                  Welcome back
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  {portalType === "staff"
                    ? "Sign in to manage front-desk check-ins, shifts, and fee collection."
                    : "Sign in to view your membership status, attendance, and fee receipts."}
                </p>
              </div>

              <FormErrorBanner message={serverError} />

              <form noValidate onSubmit={handleLogin} className="flex flex-col gap-3.5">
                <FormField
                  label="Email Address"
                  htmlFor="email-input"
                  error={fieldErrors.email}
                >
                  <Input
                    id="email-input"
                    type="email"
                    autoComplete="email"
                    invalid={Boolean(fieldErrors.email)}
                    value={email}
                    onChange={(e) => {
                      clearFieldError("email");
                      setEmail(e.target.value);
                    }}
                    placeholder="you@yourgym.pk"
                  />
                </FormField>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="password-input"
                      className="text-[12px] font-semibold text-on-surface"
                    >
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-[12px] font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <Input
                    id="password-input"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    invalid={Boolean(fieldErrors.password)}
                    value={password}
                    onChange={(e) => {
                      clearFieldError("password");
                      setPassword(e.target.value);
                    }}
                    placeholder="Enter your password"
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
                  {fieldErrors.password && (
                    <p
                      role="alert"
                      className="text-[11px] font-medium text-on-error-container flex items-center gap-1"
                    >
                      <Icon name="warning" className="h-3.5 w-3.5 shrink-0" />
                      <span>{fieldErrors.password}</span>
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={loginMutation.isPending}
                  className="w-full"
                >
                  {loginMutation.isPending ? "Signing In..." : "Sign In"}
                </Button>
              </form>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-[13px]">
                <span className="text-on-surface-variant">New fitness club?</span>
                <Link
                  href="/register"
                  className="font-semibold text-primary hover:underline"
                >
                  Register Your Gym
                </Link>
              </div>
            </>
          )}
        </Card>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-background p-6">
          <Card padding="md" className="w-full max-w-md flex flex-col gap-4">
            <SkeletonBlock className="h-8 w-40" />
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-10 w-full" />
          </Card>
        </main>
      }
    >
      <LoginScreen />
    </Suspense>
  );
}
