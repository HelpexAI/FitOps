import React from "react";
import { AlertCircle } from "lucide-react";

export type InputSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 text-[13px]",
  md: "h-9 text-[13px]",
  lg: "h-10 text-[14px]",
};

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  inputSize?: InputSize;
  invalid?: boolean;
  prefixSlot?: React.ReactNode;
  suffixSlot?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightAction?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    inputSize = "md",
    invalid = false,
    prefixSlot,
    suffixSlot,
    leftIcon,
    rightAction,
    containerClassName = "",
    className = "",
    disabled,
    ...props
  },
  ref
) {
  return (
    <div
      className={`flex items-center overflow-hidden rounded-md border bg-surface text-on-surface transition-all duration-150 ${
        invalid
          ? "border-error focus-within:border-error focus-within:ring-2 focus-within:ring-error/20"
          : "border-outline-variant focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20"
      } ${disabled ? "opacity-60 cursor-not-allowed" : ""} ${SIZE_CLASSES[inputSize]} ${containerClassName}`}
    >
      {prefixSlot && (
        <span className="h-full shrink-0 border-r border-outline-variant bg-surface-subtle/70 px-2.5 flex items-center text-[12px] font-semibold text-on-surface-variant tabular-nums select-none">
          {prefixSlot}
        </span>
      )}
      {leftIcon && (
        <span className="pl-3 text-on-surface-variant flex items-center shrink-0 pointer-events-none">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={`w-full h-full bg-transparent ${
          leftIcon ? "pl-2" : "pl-3"
        } ${rightAction || suffixSlot ? "pr-2" : "pr-3"} text-inherit placeholder:text-outline focus:outline-none disabled:cursor-not-allowed ${className}`}
        {...props}
      />
      {rightAction && (
        <span className="pr-2 flex items-center shrink-0">{rightAction}</span>
      )}
      {suffixSlot && (
        <span className="h-full shrink-0 border-l border-outline-variant bg-surface-subtle/70 px-2.5 flex items-center text-[12px] font-medium text-on-surface-variant select-none">
          {suffixSlot}
        </span>
      )}
    </div>
  );
});

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ invalid = false, className = "", ...props }, ref) {
    return (
      <textarea
        ref={ref}
        aria-invalid={invalid || undefined}
        className={`w-full rounded-md border bg-surface px-3 py-2 text-[13px] text-on-surface placeholder:text-outline transition-all duration-150 focus:outline-none focus:ring-2 ${
          invalid
            ? "border-error focus:border-error focus:ring-error/20"
            : "border-outline-variant focus:border-primary focus:ring-primary/20"
        } ${className}`}
        {...props}
      />
    );
  }
);

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="text-[12px] font-semibold text-on-surface"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p
          role="alert"
          className="text-[11px] font-medium text-on-error-container flex items-center gap-1"
        >
          <AlertCircle strokeWidth={1.75} className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : (
        hint && <span className="text-[11px] text-on-surface-variant">{hint}</span>
      )}
    </div>
  );
}

export function FormErrorBanner({
  message,
}: {
  message?: string | null;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-md border border-error/40 bg-error-container px-3 py-2 text-[12px] font-medium text-on-error-container flex items-start gap-2"
    >
      <AlertCircle strokeWidth={1.75} className="h-4 w-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}
