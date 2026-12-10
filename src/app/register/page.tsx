"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { StatusPill } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApiError, apiFetch } from "@/lib/client-api";

interface RegisterResponse {
  requiresEmailVerification: boolean;
  onboardingCompleted: boolean;
  redirectTo?: string;
  email?: string;
  message?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [ownerName, setOwnerName] = useState("");
  const [gymName, setGymName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [verifyStepEmail, setVerifyStepEmail] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [resendInfo, setResendInfo] = useState<string | null>(null);

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  const registerMutation = useMutation({
    meta: {
      pendingTitle: "Creating Gym Account...",
      pendingMessage: "Setting up your gym workspace.",
    },
    mutationFn: (payload: {
      ownerName: string;
      gymName?: string;
      email: string;
      phone?: string;
      password: string;
    }) =>
      apiFetch<RegisterResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.clear();
      if (res.requiresEmailVerification) {
        setVerifyStepEmail(res.email ?? email.trim().toLowerCase());
        return;
      }
      router.replace(res.redirectTo ?? "/onboarding");
    },
  });

  const verifyOtpMutation = useMutation({
    meta: {
      pendingTitle: "Verifying Code...",
      pendingMessage: "Confirming your email and opening gym setup.",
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

  const resendMutation = useMutation({
    mutationFn: (targetEmail: string) =>
      apiFetch<{ message: string }>("/api/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail, purpose: "REGISTER_VERIFY" }),
      }),
    onSuccess: (res) => {
      setResendInfo(res.message);
    },
  });

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedOwner = ownerName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedOwner) {
      errors.ownerName = "Owner full name is required.";
    } else if (trimmedOwner.length < 2) {
      errors.ownerName = "Enter at least 2 characters.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = "Enter a valid email address.";
    }

    if (!password) {
      errors.password = "Password is required.";
    } else if (password.length < 8) {
      errors.password = "Password must be at least 8 characters long.";
    }

    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    registerMutation.mutate({
      ownerName: trimmedOwner,
      gymName: gymName.trim() || undefined,
      email: trimmedEmail,
      phone: phone.trim() || undefined,
      password,
    });
  }

  function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyStepEmail) return;
    if (!/^\d{6}$/.test(otp.trim())) {
      setFieldErrors({ otp: "Please enter the 6-digit verification code." });
      return;
    }
    setFieldErrors({});
    verifyOtpMutation.mutate({ email: verifyStepEmail, otp: otp.trim() });
  }

  const serverError =
    registerMutation.error instanceof ApiError
      ? registerMutation.error.message
      : registerMutation.error
        ? "Unable to create gym account."
        : verifyOtpMutation.error instanceof ApiError
          ? verifyOtpMutation.error.message
          : verifyOtpMutation.error
            ? "Verification failed. Please check your code."
            : resendMutation.error instanceof ApiError
              ? resendMutation.error.message
              : null;

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-9 bg-background text-on-background">
      {/* Left Brand Panel */}
      <section
        aria-label="FitOps onboarding overview"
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
              FitOps
            </span>
          </Link>
          <ThemeToggle compact />
        </header>

        <div className="flex flex-col gap-6 max-w-md">
          <StatusPill variant="success" className="self-start">
            100% Free Forever
          </StatusPill>
          <h1 className="text-display-md text-on-sidebar">
            Launch Your Gym Operations Workspace in Minutes
          </h1>

          <ul className="flex flex-col gap-3.5">
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="building" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Single-Screen Branch &amp; Shift Setup
              </span>
            </li>
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="payments" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Partial Dues &amp; Append-Only Fee Ledger
              </span>
            </li>
            <li className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-sidebar-surface border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <Icon name="shield" className="h-4 w-4" />
              </div>
              <span className="text-[14px] font-medium text-on-sidebar">
                Isolated Multi-Tenant Security &amp; Staff RBAC
              </span>
            </li>
          </ul>
        </div>

        <footer className="pt-4 border-t border-outline-variant flex items-center justify-between gap-2">
          <p className="text-[12px] text-sidebar-muted">
            No credit card or subscription required
          </p>
          <Link href="/" className="text-[12px] font-semibold text-primary hover:underline shrink-0">
            Platform Home
          </Link>
        </footer>
      </section>

      {/* Right Signup Card */}
      <section
        aria-label="Register gym form"
        className="lg:col-span-5 bg-background p-6 lg:p-8 flex items-center justify-center"
      >
        <Card padding="md" className="w-full max-w-md flex flex-col gap-5">
          {verifyStepEmail ? (
            <>
              <div className="flex flex-col gap-1">
                <StatusPill variant="primary" className="self-start">
                  Step 1 of 2 · Email Verification
                </StatusPill>
                <h2 className="text-[20px] font-semibold text-on-surface mt-1">
                  Verify Your Email Address
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  Enter the 6-digit verification code sent to{" "}
                  <strong className="text-on-surface">{verifyStepEmail}</strong>.
                </p>
              </div>

              <FormErrorBanner message={serverError} />

              {resendInfo && (
                <div className="rounded-md border border-success/40 bg-success-container px-3 py-2 text-[12px] text-on-success-container">
                  {resendInfo}
                </div>
              )}

              <form noValidate onSubmit={handleVerifyOtp} className="flex flex-col gap-3.5">
                <FormField
                  label="6-Digit Verification Code"
                  htmlFor="reg-otp"
                  error={fieldErrors.otp}
                >
                  <Input
                    id="reg-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    invalid={Boolean(fieldErrors.otp)}
                    value={otp}
                    onChange={(e) => {
                      clearFieldError("otp");
                      setOtp(e.target.value.replace(/\D/g, ""));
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
                  {verifyOtpMutation.isPending
                    ? "Verifying..."
                    : "Verify & Continue to Branch Setup"}
                </Button>
              </form>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-[12px]">
                <span className="text-on-surface-variant">Didn&apos;t receive the code?</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={resendMutation.isPending}
                  onClick={() => resendMutation.mutate(verifyStepEmail)}
                >
                  Resend Code
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-0.5">
                <h2 className="text-[20px] font-semibold text-on-surface">
                  Register Your Gym
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  Create your owner account, then complete branch setup to open your dashboard.
                </p>
              </div>

              <FormErrorBanner message={serverError} />

              <form noValidate onSubmit={handleRegister} className="flex flex-col gap-3.5">
                <FormField
                  label="Owner Full Name *"
                  htmlFor="reg-owner"
                  error={fieldErrors.ownerName}
                >
                  <Input
                    id="reg-owner"
                    type="text"
                    invalid={Boolean(fieldErrors.ownerName)}
                    value={ownerName}
                    onChange={(e) => {
                      clearFieldError("ownerName");
                      setOwnerName(e.target.value);
                    }}
                    placeholder="e.g., Muhammad Arslan"
                  />
                </FormField>

                <FormField label="Gym / Club Name" htmlFor="reg-gym">
                  <Input
                    id="reg-gym"
                    type="text"
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    placeholder="e.g., Iron Pulse Fitness"
                  />
                </FormField>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField
                    label="Email Address *"
                    htmlFor="reg-email"
                    error={fieldErrors.email}
                  >
                    <Input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      invalid={Boolean(fieldErrors.email)}
                      value={email}
                      onChange={(e) => {
                        clearFieldError("email");
                        setEmail(e.target.value);
                      }}
                      placeholder="owner@yourgym.pk"
                    />
                  </FormField>

                  <FormField label="Phone Number" htmlFor="reg-phone">
                    <Input
                      id="reg-phone"
                      type="tel"
                      prefixSlot="+92"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="300-1234567"
                      className="tabular-nums"
                    />
                  </FormField>
                </div>

                <FormField
                  label="Password (min 8 chars) *"
                  htmlFor="reg-password"
                  error={fieldErrors.password}
                >
                  <Input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    invalid={Boolean(fieldErrors.password)}
                    value={password}
                    onChange={(e) => {
                      clearFieldError("password");
                      setPassword(e.target.value);
                    }}
                    placeholder="Create a strong password"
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

                <FormField
                  label="Confirm Password *"
                  htmlFor="reg-confirm"
                  error={fieldErrors.confirmPassword}
                >
                  <Input
                    id="reg-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    invalid={Boolean(fieldErrors.confirmPassword)}
                    value={confirmPassword}
                    onChange={(e) => {
                      clearFieldError("confirmPassword");
                      setConfirmPassword(e.target.value);
                    }}
                    placeholder="Re-enter your password"
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={registerMutation.isPending}
                  className="w-full mt-1"
                >
                  {registerMutation.isPending
                    ? "Creating Workspace..."
                    : "Create Gym Account"}
                </Button>
              </form>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-[13px]">
                <span className="text-on-surface-variant">Already have an account?</span>
                <Link
                  href="/login"
                  className="font-semibold text-primary hover:underline"
                >
                  Sign In
                </Link>
              </div>
            </>
          )}
        </Card>
      </section>
    </main>
  );
}
