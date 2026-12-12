import React from "react";
import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "accent";
type ButtonSize = "sm" | "md" | "lg";

interface ModernButtonProps
  extends Omit<React.ComponentProps<"button">, "className"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
  ariaLabel?: string;
  fullWidth?: boolean;
  className?: string;
}

const variants: Record<ButtonVariant, string> = {
  primary: cn(
    "bg-[var(--c97-ink)] hover:bg-[color-mix(in_srgb,var(--c97-ink)_88%,var(--c97-surface))]",
    "text-[var(--c97-surface)]"
  ),
  secondary: cn(
    "bg-[var(--c97-panel)] hover:bg-[color-mix(in_srgb,var(--c97-panel)_85%,var(--c97-ink))]",
    "text-[var(--c97-ink)]",
    "border border-[var(--c97-rule)]"
  ),
  outline: cn(
    "border border-[var(--c97-rule)]",
    "text-[var(--c97-ink)]",
    "hover:bg-[var(--c97-panel)]",
    "hover:border-[var(--c97-ink-2)]"
  ),
  ghost: cn(
    "text-[var(--c97-ink-2)]",
    "hover:text-[var(--c97-ink)]",
    "hover:bg-[var(--c97-panel)]"
  ),
  accent: cn(
    "bg-[var(--c97-accent)] hover:bg-[color-mix(in_srgb,var(--c97-accent)_88%,var(--c97-ink))]",
    "text-[var(--c97-surface)]"
  ),
};

// Spacing on the --c97-sp ladder. The min-height sets each size's height, and
// the block padding only has to stay under it. Small keeps its 16px sides,
// two of step 1 below 1024px and step 2 from there, each within 3px of 16.
const sizes: Record<ButtonSize, string> = {
  sm: "px-[calc(2*var(--c97-sp-1))] lg:px-[var(--c97-sp-2)] py-[var(--c97-sp-1)] text-sm min-h-[44px] gap-[var(--c97-sp-0)]",
  md: "px-[var(--c97-sp-3)] py-[var(--c97-sp-1)] text-base min-h-[48px] gap-[var(--c97-sp-1)]",
  lg: "px-[var(--c97-sp-3)] py-[var(--c97-sp-1)] text-lg min-h-[54px] gap-[var(--c97-sp-1)]",
};

export function ModernButton({
  variant = "primary",
  size = "md",
  children,
  className,
  ariaLabel,
  fullWidth = false,
  disabled = false,
  ...props
}: ModernButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-semibold",
        "transition-[background-color,border-color,color,transform] duration-200",
        "disabled:opacity-40 disabled:cursor-not-allowed",
        !disabled && "active:scale-[0.98]",
        fullWidth && "w-full",
        sizes[size],
        variants[variant],
        className
      )}
      aria-label={ariaLabel}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
