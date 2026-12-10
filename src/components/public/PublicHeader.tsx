"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Icon } from "@/components/ui/Icon";

interface PublicHeaderProps {
  dashboardHref?: string | null;
  sessionRole?: string | null;
  sessionLoading?: boolean;
}

export function PublicHeader({
  dashboardHref,
  sessionRole,
  sessionLoading = false,
}: PublicHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full px-4 pt-3 sm:px-6 sm:pt-4 lg:px-8 pointer-events-none">
      <div className="pointer-events-auto mx-auto flex max-w-6xl items-center justify-between rounded-full border border-outline-variant bg-surface/95 px-4 py-2 sm:px-6 sm:py-2.5 shadow-[0_8px_30px_rgb(15,23,42,0.06)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.4)] backdrop-blur-xl transition-all">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary shadow-sm shadow-primary/30 transition-transform group-hover:scale-105">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
            <span className="text-base font-bold tracking-tight text-primary sm:text-lg">
              FIT<span className="text-on-surface">OPS</span>
            </span>
            <span className="text-[9px] font-bold tracking-[0.18em] uppercase text-on-surface-variant">
              PAKISTAN
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Public navigation" className="hidden items-center gap-7 md:flex">
          <Link
            href="/"
            className="text-sm font-semibold text-primary transition-colors"
          >
            Home
          </Link>
          <a
            href="#features"
            className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
          >
            Features
          </a>
          <a
            href="#workflow"
            className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
          >
            Workflow
          </a>
          <a
            href="#free"
            className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
          >
            Free Access
          </a>
          <a
            href="#faq"
            className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
          >
            FAQ
          </a>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <ThemeToggle compact pill />

          {!sessionLoading && dashboardHref ? (
            <Link
              href={dashboardHref}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 rounded-full bg-primary hover:bg-primary-hover px-5 py-2.5 text-xs sm:text-sm font-semibold text-on-primary shadow-sm shadow-primary/25 transition-all"
            >
              <span>
                {sessionRole === "MEMBER" ? "Open Portal" : "Open Dashboard"}
              </span>
              <Icon name="arrowRight" className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline-flex items-center justify-center rounded-full border border-outline-variant bg-surface hover:bg-surface-subtle px-4 py-2 text-xs sm:text-sm font-semibold text-on-surface transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex items-center justify-center rounded-full bg-primary hover:bg-primary-hover px-5 py-2.5 text-xs sm:text-sm font-semibold text-on-primary shadow-sm shadow-primary/25 transition-all"
              >
                Register Gym
              </Link>
            </>
          )}

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-outline-variant bg-surface-subtle text-on-surface hover:text-primary md:hidden transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="pointer-events-auto mx-auto mt-2 max-w-6xl rounded-2xl border border-outline-variant bg-surface p-4 shadow-[0_18px_45px_rgb(15,23,42,0.12)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.55)] md:hidden">
          <div className="flex flex-col gap-1">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-2.5 py-2 text-sm font-semibold text-primary hover:bg-surface-subtle"
            >
              Home
            </Link>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-2.5 py-2 text-sm font-medium text-on-surface hover:bg-surface-subtle"
            >
              Features
            </a>
            <a
              href="#workflow"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-2.5 py-2 text-sm font-medium text-on-surface hover:bg-surface-subtle"
            >
              Workflow
            </a>
            <a
              href="#free"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-2.5 py-2 text-sm font-medium text-on-surface hover:bg-surface-subtle"
            >
              Free Access
            </a>
            <a
              href="#faq"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-2.5 py-2 text-sm font-medium text-on-surface hover:bg-surface-subtle"
            >
              FAQ
            </a>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-outline-variant pt-3">
              {!sessionLoading && dashboardHref ? (
                <Link
                  href={dashboardHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="col-span-2 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary"
                >
                  <span>
                    {sessionRole === "MEMBER" ? "Open Portal" : "Open Dashboard"}
                  </span>
                  <Icon name="arrowRight" className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center rounded-full border border-outline-variant bg-surface-subtle px-4 py-2.5 text-sm font-semibold text-on-surface"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary"
                  >
                    Register Gym
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
