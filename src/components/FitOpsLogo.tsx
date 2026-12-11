import React from "react";
import Image from "next/image";

export function FitOpsLogo({
  size = "md",
  rounded = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  rounded?: "md" | "full";
  className?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "w-7 h-7 p-1"
      : size === "lg"
        ? "w-9 h-9 p-1"
        : "w-8 h-8 p-1";

  const px = size === "sm" ? 20 : size === "lg" ? 26 : 24;

  return (
    <div
      className={`${sizeClass} ${
        rounded === "full" ? "rounded-full" : "rounded-md"
      } bg-white border border-outline-variant flex items-center justify-center shrink-0 overflow-hidden ${className}`}
    >
      <Image
        src="/fitops-logo.png"
        alt="FitOps logo"
        width={px}
        height={px}
        className="w-full h-full object-contain"
        priority
      />
    </div>
  );
}
