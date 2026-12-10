"use client";

import React from "react";
import Link from "next/link";
import { PublicFaq } from "@/components/public/PublicFaq";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useAuthSession } from "@/lib/useAuthSession";

const FEATURES: Array<{
  title: string;
  description: string;
  badge: string;
  icon: IconName;
}> = [
  {
    title: "Automated Fee & Dues Ledger",
    description:
      "Handle one-time admission fees, partial installments, promised due dates, and 1-click WhatsApp reminders without spreadsheet leaks.",
    badge: "Zero Cash Leaks",
    icon: "payments",
  },
  {
    title: "Gender-Shift Attendance Control",
    description:
      "Enforce Ladies-Only and Gents-Only branch hours at check-in with instant Allowed, Dues Warning, and Blocked Shift alerts.",
    badge: "Shift Enforcement",
    icon: "qr",
  },
  {
    title: "Daily Walk-In Day Passes",
    description:
      "Log unregistered visitors in seconds across Cash, Raast, or EasyPaisa and convert repeat walk-ins into full members in one click.",
    badge: "Fast Desk",
    icon: "walk",
  },
  {
    title: "Petty-Cash & Bill Tracking",
    description:
      "Track generator diesel, electricity bills, equipment spares, water, and trainer payouts from cash drawer or bank transfers.",
    badge: "Expense Audit",
    icon: "receipt",
  },
  {
    title: "Monthly Closing P&L Reports",
    description:
      "Reconcile gross collections, expenses, net margin, and Cash vs. Raast vs. EasyPaisa splits in a single append-only ledger.",
    badge: "Owner Reports",
    icon: "chart",
  },
  {
    title: "Staff RBAC & Member Portal",
    description:
      "Assign 1-click presets for Managers, Receptionists, and Trainers while giving members self check-in and digital fee receipts.",
    badge: "Multi-Tenant",
    icon: "badge",
  },
];

const FREE_PLAN_HIGHLIGHTS = [
  "Unlimited branches & multi-tenant data isolation",
  "Unlimited members, subscriptions & partial dues tracking",
  "Reception Attendance terminal with Ladies/Gents shift rules",
  "Cash, Raast & EasyPaisa ledger with append-only audit trail",
  "Member Self-Service Portal & automated credential emails",
  "Granular Staff RBAC, Walk-Ins, Expenses & Monthly Closing P&L",
];

export default function PublicHomePage() {
  const { data: session, loading: sessionLoading } = useAuthSession({
    redirectOnUnauth: false,
  });

  const dashboardHref =
    session?.user.role === "MEMBER" ? "/portal" : "/dashboard";
  const primaryHref = !sessionLoading && session ? dashboardHref : "/register";

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <PublicHeader
        dashboardHref={session ? dashboardHref : null}
        sessionRole={session?.user.role ?? null}
        sessionLoading={sessionLoading}
      />

      <main className="flex-1">
        {/* Hero Section (extends beneath sticky pill header) */}
        <section className="relative overflow-hidden -mt-20 pt-36 pb-20 sm:-mt-24 sm:pt-48 sm:pb-28 bg-gradient-to-br from-[#F2F5FA] via-[#FFFFFF] to-[#E6EDF7] dark:from-[#07080B] dark:via-[#0B1220] dark:to-[#0F172A]">
          <div
            className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[420px] rounded-full bg-primary/10 blur-[120px]"
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
              {/* Left Copy */}
              <div className="lg:col-span-6 text-left">
                <h1 className="text-4xl font-semibold tracking-[-0.03em] text-on-surface sm:text-5xl lg:text-[52px] leading-[1.1]">
                  Gym systems that turn
                  <br />
                  daily desks into{" "}
                  <span className="font-bold text-primary">zero-leak profit</span>.
                </h1>

                <p className="mt-5 max-w-xl text-base sm:text-lg text-on-surface-variant leading-relaxed">
                  FitOps gives fitness clubs a crisp, disciplined operating system:
                  track admission fees, collect partial dues, enforce Ladies and Gents
                  shift hours at reception, and close every month with an exact P&amp;L
                  ledger — completely free.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <Link
                    href={primaryHref}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-primary hover:bg-primary-hover px-6 py-3.5 text-sm font-semibold text-on-primary shadow-lg shadow-primary/25 transition-all"
                  >
                    <span>
                      {!sessionLoading && session
                        ? "Go to Workspace"
                        : "Register Your Gym"}
                    </span>
                    <Icon name="arrowRight" className="h-4 w-4" />
                  </Link>

                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface hover:border-primary/50 px-6 py-3.5 text-sm font-semibold text-on-surface shadow-sm transition-all"
                  >
                    <Icon name="lock" className="h-4 w-4 text-primary" />
                    <span>Staff &amp; Member Login</span>
                  </Link>

                  <a
                    href="#features"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface/80 hover:border-primary/50 px-5 py-3.5 text-sm font-semibold text-on-surface-variant hover:text-on-surface transition-all"
                  >
                    <span>Explore Features</span>
                    <Icon name="arrowRight" className="h-4 w-4" />
                  </a>
                </div>
              </div>

              {/* Right Dark Showcase Card */}
              <div className="lg:col-span-6 relative">
                <div className="relative mx-auto max-w-lg lg:max-w-none">
                  <div
                    className="absolute -bottom-6 left-8 right-8 h-10 rounded-full bg-slate-900/15 dark:bg-black/50 blur-xl"
                    aria-hidden="true"
                  />

                  <div className="relative rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-[#0A192F] p-7 sm:p-9 shadow-[0_24px_60px_-15px_rgba(24,82,155,0.35)] overflow-hidden">
                    <svg
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
                      viewBox="0 0 600 420"
                      fill="none"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id="heroWaveGlow" cx="75%" cy="45%" r="65%">
                          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.65" />
                          <stop offset="50%" stopColor="#18529b" stopOpacity="0.35" />
                          <stop offset="100%" stopColor="#0A192F" stopOpacity="0" />
                        </radialGradient>
                      </defs>
                      <rect width="600" height="420" fill="url(#heroWaveGlow)" />
                      <path
                        d="M-40 310 C 120 220, 260 360, 420 220 C 510 140, 580 150, 640 110"
                        stroke="#60A5FA"
                        strokeOpacity="0.45"
                        strokeWidth="2.5"
                      />
                      <path
                        d="M-20 350 C 140 260, 290 390, 460 250 C 540 185, 600 185, 650 155"
                        stroke="#93C5FD"
                        strokeOpacity="0.25"
                        strokeWidth="1.5"
                      />
                    </svg>

                    {/* Top Window Bar */}
                    <div className="relative z-10 flex items-center justify-between border-b border-white/10 pb-3.5">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                        <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                        <span className="h-2.5 w-2.5 rounded-full bg-blue-400" />
                        <span className="ml-2 text-[11px] font-semibold tracking-wide text-blue-200/80">
                          fitops-control-suite
                        </span>
                      </div>
                      <span className="rounded-full bg-[#2447D6] px-3 py-1 text-[10px] font-bold text-white shadow-sm">
                        Rs. 0 Forever
                      </span>
                    </div>

                    {/* Showcase Content Grid */}
                    <div className="relative z-10 mt-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                      <div className="sm:col-span-7">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-blue-200 border border-white/10">
                          <Icon name="building" className="h-3 w-3" />
                          <span>Iron Pulse Fitness · Islamabad</span>
                        </span>
                        <h2 className="mt-3 text-xl sm:text-2xl font-bold text-white leading-snug">
                          Check-ins, Dues, Expenses &amp; P&amp;L.
                        </h2>
                        <p className="mt-2 text-xs text-blue-100/80 leading-relaxed">
                          Ladies &amp; Gents shift enforcement, split Cash/Raast/EasyPaisa
                          collections, and live monthly margin tracking.
                        </p>
                        <div className="mt-4 flex items-center gap-2">
                          <Link
                            href="/attendance"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#2447D6] hover:bg-[#1D3AB3] px-3.5 py-1.5 text-[11px] font-bold text-white transition-colors"
                          >
                            <span>Open Attendance Desk</span>
                            <Icon name="arrowRight" className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>

                      <div className="sm:col-span-5 space-y-2.5">
                        <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3">
                          <div className="flex items-center justify-between text-[11px] font-bold text-white">
                            <span className="flex items-center gap-1.5">
                              <Icon name="qr" className="h-3.5 w-3.5 text-blue-300" />
                              <span>Shift Check-In</span>
                            </span>
                            <span className="text-[10px] text-emerald-300">Allowed</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                            <div className="h-full w-4/5 rounded-full bg-blue-400" />
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3">
                          <div className="flex items-center justify-between text-[11px] font-bold text-white">
                            <span className="flex items-center gap-1.5">
                              <Icon
                                name="payments"
                                className="h-3.5 w-3.5 text-amber-300"
                              />
                              <span>Pending Dues</span>
                            </span>
                            <span className="text-[10px] text-amber-200 tabular-nums">
                              Rs. 34,000
                            </span>
                          </div>
                          <div className="mt-1 text-[10px] text-blue-100/75">
                            1-click WhatsApp fee reminders
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3">
                          <div className="flex items-center justify-between text-[11px] font-bold text-white">
                            <span className="flex items-center gap-1.5">
                              <Icon name="chart" className="h-3.5 w-3.5 text-blue-300" />
                              <span>Monthly Margin</span>
                            </span>
                            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[9px] text-emerald-200 tabular-nums">
                              70.7%
                            </span>
                          </div>
                          <div className="mt-1 text-[10px] text-blue-100/75">
                            Append-only Cash &amp; Raast ledger
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Built-For Strip */}
        <section className="bg-surface border-y border-outline-variant py-7">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="shrink-0 text-sm font-bold leading-snug text-on-surface">
                Built for
                <br className="hidden md:inline" /> modern clubs
              </div>
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6 items-center flex-1 md:pl-8">
                <div className="flex items-center justify-center gap-1.5 opacity-85 hover:opacity-100 transition-opacity">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/15 text-primary font-bold text-xs">
                    IP
                  </span>
                  <span className="text-sm font-bold tracking-tight text-on-surface">
                    IRON PULSE
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 opacity-85 hover:opacity-100 transition-opacity">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-primary text-primary font-bold text-[10px]">
                    MF
                  </span>
                  <span className="text-sm font-bold tracking-tight text-on-surface">
                    Metro Fitness
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 opacity-85 hover:opacity-100 transition-opacity">
                  <span className="text-sm font-bold tracking-tight text-primary">
                    Apex<span className="text-on-surface">Strength</span>
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 opacity-85 hover:opacity-100 transition-opacity">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                  <span className="text-sm font-semibold tracking-wide text-on-surface-variant">
                    zenithclub
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 opacity-85 hover:opacity-100 transition-opacity">
                  <span className="rounded bg-on-surface px-1.5 py-0.5 text-[10px] font-bold text-surface">
                    K2
                  </span>
                  <span className="text-sm font-bold tracking-tight text-on-surface">
                    K2 Athletic
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 opacity-85 hover:opacity-100 transition-opacity">
                  <span className="text-sm font-bold tracking-widest uppercase text-primary">
                    CORE<span className="font-medium text-on-surface-variant">LAB</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Daily Floor Capabilities Grid */}
        <section
          id="features"
          className="py-16 sm:py-20 bg-background border-b border-outline-variant"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-wider text-primary">
                Built for Daily Floor Operations
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-on-surface">
                Every Desk Module in One Fast Interface
              </h2>
              <p className="mt-2 text-sm sm:text-base text-on-surface-variant">
                Designed around high-volume reception counters—instant keyboard
                lookups, split-payment receipts, and strict multi-tenant branch isolation.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="rounded-2xl border border-outline-variant bg-surface p-6 shadow-sm transition-all hover:border-primary/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon name={f.icon} className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-outline-variant bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                      {f.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-on-surface">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-on-surface-variant leading-relaxed">
                    {f.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3-Step Workflow + Free Access */}
        <section
          id="workflow"
          className="py-16 sm:py-20 bg-surface border-b border-outline-variant"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col gap-14">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-primary">
                Onboard in 5 Minutes
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-on-surface">
                From Paper Registers to Live Branch Ledger
              </h2>

              <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  {
                    step: "STEP 01",
                    title: "Configure Branch & Shifts",
                    body: "Set your Ladies-Only and Gents-Only timings, Sunday off-day policy, and default one-time admission fee.",
                  },
                  {
                    step: "STEP 02",
                    title: "Enroll Members & Walk-Ins",
                    body: "Collect full or partial fees in Cash, Raast, or EasyPaisa and auto-email Member Portal login credentials.",
                  },
                  {
                    step: "STEP 03",
                    title: "Control Check-Ins & Close Month",
                    body: "Run the Attendance check-in screen, log generator fuel and utility bills, and export exact monthly net profit.",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-outline-variant bg-background/60 p-6 shadow-sm"
                  >
                    <span className="inline-flex rounded-full border border-primary/25 bg-primary/10 px-3 py-0.5 text-[11px] font-bold text-primary">
                      {item.step}
                    </span>
                    <h3 className="mt-4 text-base font-bold text-on-surface">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-on-surface-variant leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Free Plan Callout */}
            <div
              id="free"
              className="rounded-3xl border-2 border-primary/40 bg-background/70 p-7 sm:p-10 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-8"
            >
              <div className="flex flex-col gap-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full bg-success-container border border-success/30 px-3 py-1 text-xs font-bold text-on-success-container">
                    100% Free Forever
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Zero Subscriptions · No Per-Member Fees
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
                  All-Access FitOps Platform
                </h2>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-bold text-on-surface tabular-nums">
                    Rs. 0
                  </span>
                  <span className="text-sm text-on-surface-variant">
                    / forever · unlimited members, branches &amp; P&amp;L reports
                  </span>
                </div>
                <ul className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                  {FREE_PLAN_HIGHLIGHTS.map((h) => (
                    <li
                      key={h}
                      className="flex items-center gap-2 text-xs sm:text-sm text-on-surface"
                    >
                      <Icon name="check" className="h-4 w-4 text-success shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-2.5 shrink-0 lg:w-60">
                <Link
                  href={primaryHref}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary hover:bg-primary-hover py-3.5 px-6 text-sm font-bold text-on-primary shadow-md shadow-primary/25 transition-all"
                >
                  <span>
                    {!sessionLoading && session
                      ? "Open Workspace"
                      : "Register Free Account"}
                  </span>
                  <Icon name="arrowRight" className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center rounded-full border border-outline-variant bg-surface-subtle hover:bg-background py-3 px-6 text-sm font-semibold text-on-surface transition-colors"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="py-16 sm:py-24 bg-background border-b border-outline-variant">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <PublicFaq />
          </div>
        </section>

        {/* Quick Access Cards (matching helpexai.com contact section) */}
        <section className="py-16 sm:py-24 bg-surface">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <div className="text-xs font-bold uppercase tracking-wider text-primary">
                Get Started Directly
              </div>
              <h2 className="mt-2 text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-on-surface">
                Launch Your Gym Workspace Today
              </h2>
              <p className="mt-3 text-sm sm:text-base text-on-surface-variant">
                No sales calls or setup fees. Pick the entry point for your club and
                start tracking attendance and dues immediately.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-outline-variant bg-background/60 p-6 text-center shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mx-auto mb-3">
                  <Icon name="building" className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-on-surface">New Gym Setup</h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Create owner account &amp; configure shifts in 5 mins
                </p>
                <Link
                  href="/register"
                  className="mt-3 inline-block font-bold text-xs text-primary hover:underline"
                >
                  Register Gym Free →
                </Link>
              </div>

              <div className="rounded-2xl border border-outline-variant bg-background/60 p-6 text-center shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mx-auto mb-3">
                  <Icon name="qr" className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-on-surface">
                  Reception Check-In Desk
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Numeric ID lookup &amp; shift gate terminal
                </p>
                <Link
                  href="/attendance"
                  className="mt-3 inline-block font-bold text-xs text-primary hover:underline"
                >
                  Open Attendance Terminal →
                </Link>
              </div>

              <div className="rounded-2xl border border-outline-variant bg-background/60 p-6 text-center shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mx-auto mb-3">
                  <Icon name="person" className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-on-surface">
                  Staff &amp; Member Portal
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Manage members, fees, or view digital receipts
                </p>
                <Link
                  href="/login"
                  className="mt-3 inline-block font-bold text-xs text-primary hover:underline"
                >
                  Sign In to Portal →
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />

      {/* Floating Bottom-Right Action Pill (matching helpexai.com) */}
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50">
        <Link
          href={primaryHref}
          aria-label="Register Your Gym Free"
          className="group relative flex items-center gap-2.5 rounded-full bg-primary px-4 py-3 sm:px-5 sm:py-3.5 text-on-primary font-bold shadow-2xl shadow-primary/40 transition-all duration-300 hover:scale-105 hover:bg-primary-hover active:scale-95"
        >
          <span
            aria-hidden="true"
            className="absolute -inset-1 rounded-full bg-primary opacity-30 blur-sm group-hover:opacity-60 animate-ping"
          />
          <div className="relative flex items-center gap-2">
            <Icon name="building" className="h-4 w-4" />
            <span className="text-xs sm:text-sm font-bold tracking-tight">
              {!sessionLoading && session ? "Open Workspace" : "Register Gym Free"}
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}
