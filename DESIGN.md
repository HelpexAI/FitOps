---
name: "FitOps Pakistan"
description: "Cobalt & Sun (Light) and Midnight Ink (Dark) B2B SaaS design system for FitOps gym management in Pakistan."
source: "Stitch Project: Gym Saas (projects/8581611199501550467) / FitOps Pakistan — Design System"
---

## Overview

FitOps Pakistan is a crisp, flat-surface B2B gym management SaaS built with **Cobalt & Sun (Light Mode)** and **Midnight Ink (Dark Mode)**.

- **Strictly Flat Surfaces:** Every container relies on thin `1px` solid borders (`--outline-variant`) rather than elevation.
- **Zero Visual Noise:** Zero drop shadows, zero gradients, zero glow, zero glassmorphism, and zero emojis anywhere in the UI.
- **90% Neutral Discipline:** Neutrals carry 90% of every screen. Color is reserved strictly for primary actions and semantic states (`▲`, `▼`, `•`).

---

## Color Tokens

### Light Mode — Cobalt & Sun (`:root` / `.light`)

Pairs a `#ECEFF5` cool slate canvas with `#FFFFFF` card surfaces, a `#FFFFFF` `220px` sidebar with a `1px solid #D9DFEB` right border, `#0F1B33` primary text, `#55627D` muted text, and `#2447D6` cobalt primary actions.

```yaml
light:
  primary: "#2447D6"
  on-primary: "#FFFFFF"
  primary-hover: "#1D3AB3"
  primary-container: "#E8EEFC"
  on-primary-container: "#0F1B33"

  background: "#ECEFF5"
  on-background: "#0F1B33"
  surface: "#FFFFFF"
  on-surface: "#0F1B33"
  surface-subtle: "#F4F6FA"
  on-surface-variant: "#55627D"
  outline: "#55627D"
  outline-variant: "#D9DFEB"

  sidebar: "#FFFFFF"
  on-sidebar: "#0F1B33"
  sidebar-muted: "#55627D"
  sidebar-surface: "#ECEFF5"

  success: "#1C7C5A"
  on-success: "#FFFFFF"
  success-container: "#ECF7F3"
  on-success-container: "#1C7C5A"

  warning: "#E9B90F"
  on-warning: "#0F1B33"
  warning-container: "#FDF8E6"
  on-warning-container: "#856805"

  error: "#C23B22"
  on-error: "#FFFFFF"
  error-container: "#FCECE9"
  on-error-container: "#C23B22"
```

### Dark Mode — Midnight Ink (`.dark`)

Pairs `#0C0F14` canvas, `#151A22` card surfaces, `#10141B` `220px` sidebar (`1px solid #262E3A` border), `#E7ECF3` primary text, `#98A3B3` muted text, `#4FD1C5` accent (`#0C0F14` text on accent), and `#F2A65A` warning/negative highlights.

```yaml
dark:
  primary: "#4FD1C5"
  on-primary: "#0C0F14"
  primary-hover: "#38B2AC"
  primary-container: "#162A2C"
  on-primary-container: "#E7ECF3"

  background: "#0C0F14"
  on-background: "#E7ECF3"
  surface: "#151A22"
  on-surface: "#E7ECF3"
  surface-subtle: "#1B212B"
  on-surface-variant: "#98A3B3"
  outline: "#98A3B3"
  outline-variant: "#262E3A"

  sidebar: "#10141B"
  on-sidebar: "#E7ECF3"
  sidebar-muted: "#98A3B3"
  sidebar-surface: "#1A2029"

  success: "#34D399"
  on-success: "#0C0F14"
  success-container: "#112922"
  on-success-container: "#6EE7B7"

  warning: "#F2A65A"
  on-warning: "#0C0F14"
  warning-container: "#2B2014"
  on-warning-container: "#F2A65A"

  error: "#F2A65A"
  on-error: "#0C0F14"
  error-container: "#2D1816"
  on-error-container: "#F58A75"
```

---

## Typography

**Manrope** (weights `400`, `500`, `600`) is used exclusively across all headings, KPI metrics, UI controls, tables, and tabular numbers (`font-variant-numeric: tabular-nums`).

- **Page titles (`headline-lg`):** `34px`, weight `600`, line-height `42px`, letter-spacing `-0.01em`
- **KPI numbers (`display-md`):** `30px` (`28px` mobile), weight `600`, line-height `36px` (`34px` mobile), letter-spacing `-0.01em`, `tabular-nums`
- **Card headings (`headline-md`):** `18px`, weight `600`, line-height `26px`, letter-spacing `0px`
- **Row / subheadings (`title-sm`):** `15px`, weight `600`, line-height `22px`
- **Body / table / button (`body-md`, `label-lg`):** `14px` (`400` body, `600` labels/buttons), line-height `20px`
- **Secondary body (`body-sm`):** `13px`, weight `400`, line-height `18px`
- **Status pills & table headers (`label-md`, `label-sm`):** `12px`, weight `600`, line-height `16px`
- **IDs & timestamps (`mono-sm`):** `12px`, weight `500`, line-height `16px`, `Manrope` with `tabular-nums`

---

## Flat Card & Elevation Rules

- **Cards & Containers:** `background: var(--surface)`, `border: 1px solid var(--outline-variant)`, `border-radius: 12px` (`md`), `padding: 20px` (`card-padding`).
- **Strictly Forbidden:** `box-shadow`, CSS `linear-gradient` / `radial-gradient`, `backdrop-filter: blur()`, glowing borders, or 3D bevels.
- **Interactive Cards / Rows:** Hover shifts border color (`hover:border-primary`) or background (`hover:bg-background`) smoothly in `120ms ease-out`.
- **Status Pills:** `border-radius: 9999px` (`full`) with `1px` colored border or subtle semantic container fill (`bg-success-container`, `bg-warning-container`, `bg-error-container`) and directional/state prefix (`▲`, `▼`, `•`).

---

## Layout & Spacing Rules

- **Desktop Sidebar:** Fixed `220px` width (`w-[220px]`), `28px` top padding (`pt-7`), `20px` horizontal padding (`px-5`), and `1px solid var(--outline-variant)` right border.
- **Navigation Items:** `10px 12px` padding (`px-3 py-2.5`), `8px` border radius (`rounded`). Active item uses solid `primary` fill with `on-primary` text; inactive items sit at `78%` opacity (`opacity-[0.78] hover:opacity-100 hover:bg-sidebar-surface`).
- **Main Workspace Canvas:** `28px` top/bottom padding (`py-7`), `32px` side padding (`px-8`), `20px` vertical section gaps (`gap-gutter-lg`), `16px` grid gaps (`gap-gutter-md`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 20px
  gutter-xl: 28px
  card-padding: 20px
  page-margin: 28px

rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px

motion:
  state-change: "120ms ease-out"
  surface-enter: "200ms cubic-bezier(0.2, 0, 0, 1)"
```

---

## Voice, Locale & Formatting

- **Tone:** Direct, operational, and calm. Zero emojis anywhere.
- **Status Indicators:** Pair positive/negative status pills with prefixes (`▲`, `▼`, `•`).
- **Currency:** Pakistani Rupees formatted as `Rs. 5,000` (right-aligned in tables with `tabular-nums`).
- **Phone Format:** Pakistani mobile format (`0300-1234567`).
