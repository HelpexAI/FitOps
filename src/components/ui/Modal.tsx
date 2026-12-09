"use client";

import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

const WIDTH_CLASSES = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-xl",
};

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  maxWidth = "md",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  maxWidth?: "sm" | "md" | "lg";
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-[1px]" />
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] ${WIDTH_CLASSES[maxWidth]} -translate-x-1/2 -translate-y-1/2 rounded-lg border border-outline-variant bg-surface p-5 text-on-surface focus:outline-none max-h-[90vh] overflow-y-auto flex flex-col gap-4`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
            <div className="flex flex-col gap-0.5">
              <Dialog.Title className="text-[16px] leading-6 font-semibold text-on-surface">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="text-[12px] text-on-surface-variant">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close modal"
                className="h-7 w-7 rounded-md border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle inline-flex items-center justify-center transition-colors duration-150 shrink-0"
              >
                <X strokeWidth={1.75} className="h-3.5 w-3.5" />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
