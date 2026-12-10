"use client";

import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";

const FAQS = [
  {
    q: "How does FitOps handle partial fee payments and dues?",
    a: "During signup or monthly renewal, reception can collect any amount today (splitting Cash, Raast, or EasyPaisa) and set a promised due date. Remaining balances highlight across the directory, dashboard, and attendance screen until settled.",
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
  {
    q: "How quickly can our gym go live on FitOps?",
    a: "Under five minutes. Register your gym workspace, configure Ladies/Gents shift timings and default registration fees, and immediately enroll members or log daily walk-ins.",
  },
] as const;

export function PublicFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div id="faq" className="w-full">
      <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-on-surface">
        Frequently asked questions
      </h2>
      <div className="mt-8 border-t border-outline-variant">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q} className="border-b border-outline-variant">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 py-5 text-left text-base sm:text-[17px] font-semibold text-on-surface hover:text-primary transition-colors focus:outline-none cursor-pointer"
              >
                <span>{item.q}</span>
                {isOpen ? (
                  <Minus className="h-4 w-4 text-on-surface-variant shrink-0" />
                ) : (
                  <Plus className="h-4 w-4 text-on-surface-variant shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="pb-5 pr-8 text-sm sm:text-[15px] leading-relaxed text-on-surface-variant">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
