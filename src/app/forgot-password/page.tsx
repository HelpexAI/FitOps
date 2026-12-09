"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { StatusPill } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApiError, apiFetch } from "@/lib/client-api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [requiresOtp, setRequiresOtp] = useState(true);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  const requestMutation = useMutation({
    mutationFn: (targetEmail: string) =>
      apiFetch<{
        requiresOtp: boolean;
        emailSkipped?: boolean;
        message: string;
      }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail }),
      }),
    onSuccess: (res) => {
      setRequiresOtp(res.requiresOtp);
      setInfoMsg(res.message);
      setFieldErrors({});
      setStep("reset");
    },
  });

  const resetMutation = useMutation({
    mutationFn: (payload: { email: string; otp?: string; newPassword: string }) =>
      apiFetch<{ success: boolean; message: string }>("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setInfoMsg(res.message);
      setFieldErrors({});
      setStep("done");
    },
  });

  function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setFieldErrors({ email: "Email address is required." });
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setFieldErrors({ email: "Enter a valid email address." });
      return;
    }
    setFieldErrors({});
    requestMutation.mutate(trimmed);
  }

  function handleReset(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (requiresOtp && !/^\d{6}$/.test(otp.trim())) {
      errors.otp = "Enter the 6-digit verification code sent to your email.";
    }
    if (!newPassword) {
      errors.newPassword = "New password is required.";
    } else if (newPassword.length < 8) {
      errors.newPassword = "New password must be at least 8 characters long.";
    }
    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your new password.";
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    resetMutation.mutate({
      email: email.trim(),
      ...(requiresOtp ? { otp: otp.trim() } : {}),
      newPassword,
    });
  }

  const serverError =
    requestMutation.error instanceof ApiError
      ? requestMutation.error.message
      : requestMutation.error
        ? "Unable to process password reset request."
        : resetMutation.error instanceof ApiError
          ? resetMutation.error.message
          : resetMutation.error
            ? "Unable to reset password."
            : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <header className="h-14 bg-surface border-b border-outline-variant px-5">
        <div className="max-w-5xl h-full mx-auto flex items-center justify-between gap-4">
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
            <span className="text-[16px] font-semibold tracking-tight text-on-surface">
              FitOps
            </span>
          </Link>
          <ThemeToggle compact />
        </div>
      </header>

      <main className="flex-1 p-5 flex items-center justify-center">
        <Card padding="md" className="w-full max-w-md flex flex-col gap-5">
          {step === "request" && (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="text-[20px] font-semibold text-on-surface">
                  Reset Your Password
                </h1>
                <p className="text-[13px] text-on-surface-variant">
                  Enter the email address associated with your FitOps staff or member account.
                </p>
              </div>

              <FormErrorBanner message={serverError} />

              <form noValidate onSubmit={handleRequest} className="flex flex-col gap-3.5">
                <FormField
                  label="Email Address"
                  htmlFor="fp-email"
                  error={fieldErrors.email}
                >
                  <Input
                    id="fp-email"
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

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={requestMutation.isPending}
                  className="w-full"
                >
                  {requestMutation.isPending ? "Checking..." : "Continue"}
                </Button>
              </form>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-[13px]">
                <Link href="/login" className="font-semibold text-primary hover:underline">
                  Back to Sign In
                </Link>
                <Link href="/register" className="text-on-surface-variant hover:text-on-surface">
                  Register Gym
                </Link>
              </div>
            </>
          )}

          {step === "reset" && (
            <>
              <div className="flex flex-col gap-1">
                <StatusPill variant="primary" className="self-start">
                  {requiresOtp ? "Verification Code Sent" : "Direct Reset"}
                </StatusPill>
                <h1 className="text-[20px] font-semibold text-on-surface mt-1">
                  Set New Password
                </h1>
                {infoMsg && (
                  <p className="text-[13px] text-on-surface-variant">{infoMsg}</p>
                )}
              </div>

              <FormErrorBanner message={serverError} />

              <form noValidate onSubmit={handleReset} className="flex flex-col gap-3.5">
                {requiresOtp && (
                  <FormField
                    label="6-Digit Verification Code"
                    htmlFor="fp-otp"
                    error={fieldErrors.otp}
                  >
                    <Input
                      id="fp-otp"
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
                )}

                <FormField
                  label="New Password (min 8 chars)"
                  htmlFor="fp-new"
                  error={fieldErrors.newPassword}
                >
                  <Input
                    id="fp-new"
                    type="password"
                    invalid={Boolean(fieldErrors.newPassword)}
                    value={newPassword}
                    onChange={(e) => {
                      clearFieldError("newPassword");
                      setNewPassword(e.target.value);
                    }}
                    placeholder="Create a strong password"
                  />
                </FormField>

                <FormField
                  label="Confirm New Password"
                  htmlFor="fp-confirm"
                  error={fieldErrors.confirmPassword}
                >
                  <Input
                    id="fp-confirm"
                    type="password"
                    invalid={Boolean(fieldErrors.confirmPassword)}
                    value={confirmPassword}
                    onChange={(e) => {
                      clearFieldError("confirmPassword");
                      setConfirmPassword(e.target.value);
                    }}
                    placeholder="Re-enter new password"
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={resetMutation.isPending}
                  className="w-full"
                >
                  {resetMutation.isPending ? "Updating Password..." : "Reset Password"}
                </Button>
              </form>
            </>
          )}

          {step === "done" && (
            <div className="flex flex-col gap-4">
              <div className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
                <Icon name="check" className="h-5 w-5" />
              </div>
              <div className="flex flex-col gap-1">
                <h1 className="text-[20px] font-semibold text-on-surface">
                  Password Updated
                </h1>
                <p className="text-[13px] text-on-surface-variant">
                  Your password has been updated. You can now sign in with your new credentials.
                </p>
              </div>
              <Link
                href="/login"
                className={buttonVariants({ variant: "primary", size: "lg", className: "w-full" })}
              >
                Sign In to Account
              </Link>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
