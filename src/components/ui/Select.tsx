"use client";

import React, { useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Search } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  className?: string;
  align?: "start" | "end";
  ariaLabel?: string;
}

const TRIGGER_SIZE_CLASSES = {
  sm: "h-8 px-2.5 text-[12px]",
  md: "h-9 px-3 text-[13px]",
  lg: "h-10 px-3 text-[14px]",
};

export function Select({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  searchable,
  searchPlaceholder = "Filter options...",
  size = "md",
  disabled = false,
  className = "",
  align = "start",
  ariaLabel,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const enableSearch = searchable ?? options.length >= 6;
  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.hint && opt.hint.toLowerCase().includes(q))
    );
  }, [options, query]);

  return (
    <Popover.Root
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery("");
      }}
    >
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          className={`inline-flex items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface text-on-surface font-medium transition-all duration-150 hover:bg-surface-subtle/60 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none ${TRIGGER_SIZE_CLASSES[size]} ${className}`}
        >
          <span
            className={`truncate ${
              selected ? "text-on-surface" : "text-on-surface-variant"
            }`}
          >
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown
            strokeWidth={1.75}
            className={`h-3.5 w-3.5 shrink-0 text-on-surface-variant transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={4}
          className="z-50 min-w-[var(--radix-popover-trigger-width)] max-w-[320px] rounded-lg border border-outline-variant bg-surface p-1 text-on-surface outline-none"
        >
          {enableSearch && (
            <div className="flex items-center gap-2 border-b border-outline-variant px-2 py-1.5 mb-1">
              <Search
                strokeWidth={1.75}
                className="h-3.5 w-3.5 text-on-surface-variant shrink-0"
              />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-[12px] text-on-surface placeholder:text-outline focus:outline-none"
              />
            </div>
          )}

          <div className="max-h-60 overflow-y-auto flex flex-col gap-0.5">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-[12px] text-on-surface-variant text-center">
                No matches
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-[13px] flex items-center justify-between gap-2 transition-colors duration-100 disabled:opacity-50 ${
                      isSelected
                        ? "bg-primary-container text-primary font-semibold"
                        : "text-on-surface hover:bg-surface-subtle"
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      {opt.label}
                      {opt.hint && (
                        <span className="ml-1.5 text-[11px] font-normal text-on-surface-variant">
                          {opt.hint}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check
                        strokeWidth={2}
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
