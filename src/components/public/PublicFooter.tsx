import React from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export function PublicFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-outline-variant bg-gradient-to-br from-[#F3F6FA] via-[#F7F9FC] to-[#E6EEF8] dark:from-[#07080B] dark:via-[#0B1220] dark:to-[#0F172A] pt-14 pb-24 sm:pb-10 transition-colors">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-36 -top-24 h-[460px] w-[460px] rounded-full border-[56px] border-primary/[0.045]"
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4 flex flex-col justify-between">
            <div>
              <Link href="/" className="inline-flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary shadow-sm shadow-primary/25">
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" />
                    <rect
                      x="13"
                      y="3"
                      width="8"
                      height="8"
                      rx="2"
                      fill="currentColor"
                      fillOpacity="0.45"
                    />
                    <rect
                      x="3"
                      y="13"
                      width="8"
                      height="8"
                      rx="2"
                      fill="currentColor"
                      fillOpacity="0.45"
                    />
                    <path
                      d="M13 17H21M17 13V21"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div className="flex flex-col leading-none">
                  <span className="text-base font-bold tracking-tight text-primary">
                    FIT<span className="text-on-surface">OPS</span>
                  </span>
                  <span className="text-[9px] font-bold tracking-[0.18em] uppercase text-on-surface-variant">
                    PAKISTAN
                  </span>
                </div>
              </Link>
              <p className="mt-6 max-w-xs text-2xl sm:text-[26px] font-bold tracking-[-0.025em] leading-[1.2] text-on-surface">
                We build software that keeps fitness clubs profitable.
              </p>
            </div>

            <div className="mt-8 flex items-center gap-2.5">
              <Link
                href="/register"
                aria-label="Register Gym"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-primary hover:bg-primary hover:text-on-primary transition-colors"
              >
                <Icon name="building" className="h-4 w-4" />
              </Link>
              <Link
                href="/attendance"
                aria-label="Attendance Desk"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-primary hover:bg-primary hover:text-on-primary transition-colors"
              >
                <Icon name="qr" className="h-4 w-4" />
              </Link>
              <Link
                href="/portal"
                aria-label="Member Portal"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-primary hover:bg-primary hover:text-on-primary transition-colors"
              >
                <Icon name="person" className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                aria-label="Staff Login"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-primary hover:bg-primary hover:text-on-primary transition-colors"
              >
                <Icon name="lock" className="h-4 w-4" />
              </Link>
              <a
                href="#faq"
                aria-label="Frequently Asked Questions"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-primary hover:bg-primary hover:text-on-primary transition-colors"
              >
                <Icon name="chat" className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-9">
            <div>
              <div className="border-b border-outline-variant pb-2.5 text-xs font-bold uppercase tracking-wider text-on-surface">
                Platform Modules
              </div>
              <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 text-sm text-on-surface-variant">
                <li>
                  <a href="#features" className="hover:text-primary transition-colors">
                    Fee &amp; Dues Ledger
                  </a>
                </li>
                <li>
                  <Link href="/attendance" className="hover:text-primary transition-colors">
                    Gender-Shift Check-Ins
                  </Link>
                </li>
                <li>
                  <a href="#features" className="hover:text-primary transition-colors">
                    Daily Walk-In Passes
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-primary transition-colors">
                    Expenses &amp; Petty Cash
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-primary transition-colors">
                    Monthly Closing P&amp;L
                  </a>
                </li>
                <li>
                  <Link href="/portal" className="hover:text-primary transition-colors">
                    Member Self-Service Portal
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="border-b border-outline-variant pb-2.5 text-xs font-bold uppercase tracking-wider text-on-surface">
                Workspace Access
              </div>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-on-surface-variant">
                <Link href="/register" className="hover:text-primary transition-colors">
                  Register Free Gym Account
                </Link>
                <Link href="/login" className="hover:text-primary transition-colors">
                  Staff &amp; Member Login
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3">
            <div className="border-b border-outline-variant pb-2.5 text-xs font-bold uppercase tracking-wider text-on-surface">
              Navigation
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
              <li>
                <Link href="/" className="hover:text-primary transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <a href="#features" className="hover:text-primary transition-colors">
                  Floor Modules
                </a>
              </li>
              <li>
                <a href="#workflow" className="hover:text-primary transition-colors">
                  5-Minute Setup
                </a>
              </li>
              <li>
                <a href="#free" className="hover:text-primary transition-colors">
                  Free Forever Plan
                </a>
              </li>
              <li>
                <Link href="/forgot-password" className="hover:text-primary transition-colors">
                  Reset Password
                </Link>
              </li>
              <li>
                <Link href="/attendance" className="hover:text-primary transition-colors">
                  Attendance Terminal
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-outline-variant flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-on-surface-variant">
          <p>© 2026 FitOps Pakistan. Multi-Tenant Gym Operations Platform.</p>
          <div className="flex items-center gap-6">
            <span>Rs. 0 Forever</span>
            <span>Multi-Branch Ready</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
