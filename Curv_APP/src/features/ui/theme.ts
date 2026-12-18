import type { CSSProperties } from "react";

/**
 * The `--ui-*` palette. This is the single source of truth for colour in the app:
 * inline styles read it through the `UI` object in tokens.ts, and the shadcn kit
 * maps its tokens onto the same variables in styles/kit.css.
 *
 * The app is light-only. There is no dark theme and no theme switch: a second palette
 * could not be honoured by the ~700 hard-coded inline styles in runtime.tsx without the
 * attribute-substring CSS hacks this replaced, so colour has exactly one definition.
 *
 * Applied once on <html> (see App.tsx) so Radix portals — dialogs, selects, tooltips,
 * which render outside every React wrapper — resolve the same variables.
 */
export const THEME_VARS = {
  "--ui-accent-hover": "#B99450",
  "--ui-accent-text": "#75531A",
  "--ui-accent-focus": "#946B24",
  "--ui-accent-gradient": "linear-gradient(118deg, #E7CA8B, #C7A565)",
  "--ui-btn-dk-hover": "#283743",
  "--ui-success-bg": "#F6F1E6",
  "--ui-warning-bg": "#FAF3E2",
  "--ui-danger-bg": "#F9EEEC",
  "--ui-info-bg": "#EEF3F8",
  "--ui-accent": "#C7A565",
  "--ui-accent-ink": "#111C25",
  "--ui-accent-soft": "#FAEFD5",
  "--ui-text": "#111C25",
  "--ui-text-muted": "#58616D",
  "--ui-text-subtle": "#69727E",
  "--ui-bg": "#F7F7F5",
  "--ui-bg-band": "#EFEFEA",
  "--ui-card": "#FFFFFF",
  "--ui-panel": "#FAFAF8",
  "--ui-border": "#DCDDD9",
  "--ui-border-soft": "#E5E5E0",
  "--ui-dark": "#111C25",
  "--ui-dark-panel": "#1D2B36",
  "--ui-input-bg": "#FFFFFF",
  "--ui-input-text": "#111C25",
  "--ui-btn-dk-bg": "#111C25",
  "--ui-btn-dk-text": "#FAFAF8",
  "--ui-btn-dk-border": "#111C25",
  "--ui-btn-ol-bg": "#FFFFFF",
  "--ui-btn-ol-text": "#111C25",
  "--ui-btn-ol-border": "#DCDDD9",
  "--ui-btn-gd-text": "#111C25",
  "--ui-button-shadow": "0 1px 2px rgba(17,28,37,0.06)",
  "--ui-chip-bg": "#FFFFFF",
  "--ui-chip-border": "#DCDDD9",
  "--ui-chip-text": "#58616D",
  "--ui-metric-bg": "#FFFFFF",
  "--ui-muted-dot": "#9AA3AE",
  "--ui-saved-bg": "#F6F1E6",
  "--ui-saved-border": "#F6F1E6",
  "--ui-saved-dot": "#A97D2C",
  "--ui-saved-text": "#6C501F",
  "--ui-empty-bg": "#FAFAF8",
  "--ui-empty-border": "#E5E5E0",
  "--ui-empty-title": "#111C25",
  "--ui-empty-text": "#58616D",
  "--ui-empty-label": "#78551A",
  "--ui-empty-shadow": "0 1px 2px rgba(17,24,39,0.04)",
  "--ui-success": "#6C501F",
  "--ui-warning": "#78551A",
  "--ui-danger": "#9B4038",
  "--ui-info": "#335D84",
  "--ui-shadow": "0 2px 5px -3px rgba(21,40,47,.10), 0 1px 2px rgba(21,40,47,.025)",
  "--ui-shadow-lift": "0 22px 50px rgba(27,31,36,0.12)",
} as CSSProperties;

// Compatibility for standalone QA fixtures; the application uses THEME_VARS.
export const LIGHT_THEME_VARS = THEME_VARS;

/**
 * The spacing scale every surface measures itself against. Dashboard, demos, workspace
 * and the tool cards all read these so a card is the same card and a page gutter is the
 * same gutter on every screen.
 */
export const SPACE = {
  /** Horizontal page gutter and header inset. */
  gutter: 24,
  /** Padding inside a card or panel. */
  card: 16,
  /** Gap between stacked sections. */
  stack: 16,
} as const;
