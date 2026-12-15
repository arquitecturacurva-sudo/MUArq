import type { ClientAccess } from "../billing";

export type CheckoutReturn = "success" | "cancel";

/** How long the app keeps re-reading billing after Mercado Pago redirects back. */
export const CHECKOUT_CONFIRM_INTERVAL_MS = 3000;
export const CHECKOUT_CONFIRM_MAX_ATTEMPTS = 20;

/** Reads `?checkout=success|cancel`, which Mercado Pago's back_url carries. */
export const readCheckoutReturn = (search: string): CheckoutReturn | null => {
  const value = new URLSearchParams(search).get("checkout");
  return value === "success" || value === "cancel" ? value : null;
};

/** Removes the checkout marker so a reload does not restart confirmation. */
export const stripCheckoutReturn = (href: string): string => {
  const url = new URL(href);
  url.searchParams.delete("checkout");
  // Mercado Pago may append its own ids to back_url; they are not needed client-side.
  url.searchParams.delete("preapproval_id");
  return url.toString();
};

/**
 * The webhook may land a few seconds after the redirect, so keep re-reading
 * billing until the studio is active or the attempts run out.
 */
export const shouldKeepConfirmingCheckout = (
  access: ClientAccess,
  attempts: number
): boolean => access.reason !== "active" && attempts < CHECKOUT_CONFIRM_MAX_ATTEMPTS;
