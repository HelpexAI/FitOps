"use client";

import React from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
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
      "Enforce Ladies-Only and Gents-Only branch hours at check-in with instant Green Allowed, Amber Dues Warning, and Red Blocked alerts.",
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
      "Track generator diesel, IESCO electricity bills, equipment spares, water, and trainer payouts from cash drawer or bank transfers.",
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

const ROLES = [
  {
    role: "Gym Owners",
    summary: "Full multi-branch visibility and bottom-line profit control.",
    points: [
      "Monthly Closing P&L across subscriptions, admission fees, walk-ins, and bills",
      "Append-only financial audit trail preventing silent deletions or edits",
      "Granular per-staff RBAC toggles and branch shift policies",
    ],
    icon: "chart" as IconName,
  },
  {
    role: "Branch Managers",
    summary: "Keep daily operations on schedule without fee leakage.",
    points: [
      "Live dues follow-up queue with 1-click WhatsApp fee reminders",
      "Manager override controls for exceptional shift check-ins",
      "Trainer assignments, pinned branch notices, and member directory filters",
    ],
    icon: "shield" as IconName,
  },
  {
    role: "Front-Desk Reception",
    summary: "Fast check-ins, walk-in passes, and split-fee collection.",
    points: [
      "Numeric member ID lookup on the Attendance screen in under two seconds",
      "Instant Green Allowed, Amber Dues Warning, and Red Blocked Shift alerts",
      "One-tap Collect Fee modal right inside the Members directory",
    ],
    icon: "qr" as IconName,
  },
  {
    role: "Gym Members",
    summary: "Self-service transparency from any smartphone browser.",
    points: [
      "Live membership expiry countdown and pending balance visibility",
      "Self-check-in validated against active package and branch shift hours",
      "Digital payment receipts and pinned gym announcements",
    ],
    icon: "person" as IconName,
  },
];

const FAQS = [
  {
    q: "How does FitOps handle partial fee payments and dues?",
    a: "During signup or monthly renewal, reception can collect any amount today (splitting Cash, Raast, or EasyPaisa) and set a promised due date. Remaining balances highlight in red across the directory, dashboard, and attendance screen until settled.",
  },
  {
    q: "Can we enforce separate Ladies and Gents gym hours?",
    a: "Yes. Configure Morning, Evening, and Sunday slots in Branch Settings. Whenever gender-shift enforcement is active, check-ins outside a member's shift are automatically flagged as Blocked Shift unless overridden by an Owner or Manager.",
  },
  {
    q: "Are financial records protected against front-desk tampering?",
    a: "Every fee collection, registration fee, walk-in pass, and branch expense writes an immutable row to the Transaction ledger. Non-owners cannot delete historical entries or access owner P&L reports.",
  },
  {
    q: "Is FitOps really free for our fitness club?",
    a: "Yes. Every branch receives unlimited members, staff accounts, attendance check-ins, member portals, and monthly P&L exports at Rs. 0 with no per-member charges.",
  },
];

export default function PublicHomePage() {
  const { data: session, loading: sessionLoading } = useAuthSession({
    redirectOnUnauth: false,
  });

  const dashboardHref =
    session?.user.role === "MEMBER" ? "/portal" : "/dashboard";

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Public Top Navigation */}
      <header className="sticky top-0 z-30 h-14 bg-surface border-b border-outline-variant">
        <div className="max-w-6xl h-full mx-auto px-5 lg:px-8 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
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

          <nav
            aria-label="Public navigation"
            className="hidden md:flex items-center gap-6 text-[13px] font-medium text-on-surface-variant"
          >
            <a href="#features" className="hover:text-on-surface transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-on-surface transition-colors">
              Workflow
            </a>
            <a href="#free" className="hover:text-on-surface transition-colors">
              Free Access
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {!sessionLoading && session ? (
              <Link
                href={dashboardHref}
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                <span>
                  {session.user.role === "MEMBER"
                    ? "Open Portal"
                    : "Open Dashboard"}
                </span>
                <Icon name="arrowRight" className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className={buttonVariants({ variant: "secondary", size: "md" })}
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  Register Gym
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl w-full mx-auto px-5 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 flex flex-col gap-5">
          <h1 className="text-[36px] leading-[44px] sm:text-[42px] sm:leading-[50px] font-semibold tracking-[-0.02em] text-on-surface">
            Run Your Gym Without Cash Leaks, Register Chaos, or Shift Mix-Ups
          </h1>

          <p className="text-[15px] text-on-surface-variant max-w-xl leading-6">
            FitOps gives Pakistani fitness clubs a crisp, disciplined operating
            system: track one-time admission fees, collect partial dues, enforce
            Ladies and Gents shift hours at the attendance desk, and close every
            month with an exact net profit ledger.
          </p>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-1">
            <Link
              href={session ? dashboardHref : "/register"}
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <span>{session ? "Go to Workspace" : "Register Your Gym"}</span>
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className={buttonVariants({ variant: "secondary", size: "lg" })}
            >
              <Icon name="lock" className="h-4 w-4 text-primary" />
              <span>Staff &amp; Member Login</span>
            </Link>
            <Link
              href="/attendance"
              className={buttonVariants({ variant: "secondary", size: "lg" })}
            >
              <Icon name="qr" className="h-4 w-4 text-primary" />
              <span>Attendance Desk</span>
            </Link>
          </div>
        </div>

        {/* Hero Operational Snapshot Card */}
        <Card padding="md" className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant block">
                LIVE CONTROL SURFACE
              </span>
              <h2 className="text-[16px] font-semibold text-on-surface">
                Iron Pulse Fitness · Islamabad
              </h2>
            </div>
            <StatusPill variant="success">Gents Shift</StatusPill>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-background border border-outline-variant rounded-md p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant block">
                Monthly Margin
              </span>
              <span className="text-[18px] font-semibold text-on-surface tabular-nums">
                ▲ 70.7%
              </span>
            </div>
            <div className="bg-warning-container border border-warning/40 rounded-md p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-warning-container block">
                Pending Dues
              </span>
              <span className="text-[18px] font-semibold text-on-warning-container tabular-nums">
                Rs. 34,000
              </span>
            </div>
          </div>

          <div className="bg-background border border-outline-variant rounded-md p-3 flex flex-col gap-2.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-on-surface">
                Check-In Gate Rules
              </span>
              <StatusPill variant="success">Allowed</StatusPill>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">
                Partial Balance Alert
              </span>
              <StatusPill variant="warning">Dues Reminder</StatusPill>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">
                Wrong Gender Shift
              </span>
              <StatusPill variant="error">Blocked Shift</StatusPill>
            </div>
          </div>
        </Card>
      </section>

      {/* Features Grid */}
      <section
        id="features"
        className="max-w-6xl w-full mx-auto px-5 lg:px-8 py-10 border-t border-outline-variant flex flex-col gap-5"
      >
        <div className="flex flex-col gap-1 max-w-2xl">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            BUILT FOR DAILY FLOOR OPERATIONS
          </span>
          <h2 className="text-[24px] leading-8 font-semibold text-on-surface">
            Every Desk Workflow in One Flat, Fast Interface
          </h2>
          <p className="text-[14px] text-on-surface-variant">
            Designed around high-volume reception counters—zero clutter, instant
            keyboard lookups, and strict multi-tenant branch isolation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => (
            <Card key={f.title} padding="md" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="w-8 h-8 rounded-md bg-primary-container text-primary flex items-center justify-center">
                  <Icon name={f.icon} className="h-4 w-4" />
                </div>
                <Tag>{f.badge}</Tag>
              </div>
              <h3 className="text-[15px] font-semibold text-on-surface">{f.title}</h3>
              <p className="text-[13px] text-on-surface-variant leading-5">
                {f.description}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section
        id="workflow"
        className="max-w-6xl w-full mx-auto px-5 lg:px-8 py-10 border-t border-outline-variant flex flex-col gap-5"
      >
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            ONBOARD IN 5 MINUTES
          </span>
          <h2 className="text-[24px] leading-8 font-semibold text-on-surface">
            From Paper Registers to Live Branch Ledger
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: "01",
              title: "Configure Branch & Shifts",
              body: "Set your Ladies-Only and Gents-Only timings, Sunday off-day policy, and default one-time admission fee.",
            },
            {
              step: "02",
              title: "Enroll Members & Walk-Ins",
              body: "Collect full or partial fees in Cash, Raast, or EasyPaisa and auto-email Member Portal login credentials.",
            },
            {
              step: "03",
              title: "Control Check-Ins & Close Month",
              body: "Run the Attendance check-in screen, log generator fuel and utility bills, and export exact monthly net profit.",
            },
          ].map((item) => (
            <Card key={item.step} padding="md" className="flex flex-col gap-2">
              <Tag className="self-start text-primary border-primary/25 bg-primary-container">
                STEP {item.step}
              </Tag>
              <h3 className="text-[15px] font-semibold text-on-surface">
                {item.title}
              </h3>
              <p className="text-[13px] text-on-surface-variant leading-5">
                {item.body}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Role-Based Workspaces */}
      <section className="max-w-6xl w-full mx-auto px-5 lg:px-8 py-10 border-t border-outline-variant flex flex-col gap-5">
        <div className="flex flex-col gap-1 max-w-2xl">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            DESIGNED FOR EVERY ROLE
          </span>
          <h2 className="text-[24px] leading-8 font-semibold text-on-surface">
            Purpose-Built Screens for Owners, Staff &amp; Members
          </h2>
          <p className="text-[14px] text-on-surface-variant">
            Keep reception focused on fast floor execution while owners retain
            complete audit control over branch cashflow and P&amp;L.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ROLES.map((item) => (
            <Card key={item.role} padding="md" className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <Icon name={item.icon} className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-on-surface">
                    {item.role}
                  </h3>
                  <p className="text-[12px] text-on-surface-variant">
                    {item.summary}
                  </p>
                </div>
              </div>
              <ul className="pt-2 border-t border-outline-variant flex flex-col gap-1.5">
                {item.points.map((pt) => (
                  <li
                    key={pt}
                    className="flex items-start gap-2 text-[13px] text-on-surface"
                  >
                    <Icon
                      name="check"
                      className="h-4 w-4 text-success shrink-0 mt-0.5"
                    />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>

      {/* Free SaaS Access */}
      <section
        id="free"
        className="max-w-6xl w-full mx-auto px-5 lg:px-8 py-10 border-t border-outline-variant flex flex-col gap-5"
      >
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            NO SUBSCRIPTIONS · ZERO FEES
          </span>
          <h2 className="text-[24px] leading-8 font-semibold text-on-surface">
            Completely Free for Every Gym &amp; Fitness Club
          </h2>
        </div>

        <Card padding="md" className="border-primary flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col gap-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[18px] font-semibold text-on-surface">
                All-Access FitOps Platform
              </h3>
              <StatusPill variant="success">100% Free Forever</StatusPill>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[32px] leading-10 font-semibold text-on-surface tabular-nums">
                Rs. 0
              </span>
              <span className="text-[13px] text-on-surface-variant">
                / forever · no per-member limits or hidden charges
              </span>
            </div>
            <ul className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              {FREE_PLAN_HIGHLIGHTS.map((h) => (
                <li
                  key={h}
                  className="flex items-center gap-2 text-[13px] text-on-surface"
                >
                  <Icon name="check" className="h-4 w-4 text-success shrink-0" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2 shrink-0 lg:w-56">
            <Link
              href={session ? dashboardHref : "/register"}
              className={buttonVariants({
                variant: "primary",
                size: "lg",
                className: "w-full",
              })}
            >
              {session ? "Open Workspace" : "Register Free Account"}
            </Link>
            <Link
              href="/login"
              className={buttonVariants({
                variant: "secondary",
                size: "md",
                className: "w-full",
              })}
            >
              Sign In
            </Link>
          </div>
        </Card>
      </section>

      {/* Frequently Asked Questions */}
      <section className="max-w-6xl w-full mx-auto px-5 lg:px-8 py-10 border-t border-outline-variant flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            PLATFORM OVERVIEW
          </span>
          <h2 className="text-[24px] leading-8 font-semibold text-on-surface">
            Common Questions From Gym Owners
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FAQS.map((item) => (
            <Card key={item.q} padding="md" className="flex flex-col gap-2">
              <h3 className="text-[14px] font-semibold text-on-surface">
                {item.q}
              </h3>
              <p className="text-[13px] text-on-surface-variant leading-5">
                {item.a}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-surface border-t border-outline-variant">
        <div className="max-w-6xl mx-auto px-5 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-[13px] text-on-surface-variant">
          <span>FitOps Pakistan · Multi-Tenant Gym Operations Platform</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/register" className="hover:text-on-surface">
              Register Gym
            </Link>
            <Link href="/login" className="hover:text-on-surface">
              Sign In
            </Link>
            <Link href="/forgot-password" className="hover:text-on-surface">
              Reset Password
            </Link>
            <Link href="/portal" className="hover:text-on-surface">
              Member Portal
            </Link>
            <Link href="/attendance" className="hover:text-on-surface">
              Attendance
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
