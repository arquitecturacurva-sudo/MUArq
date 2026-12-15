import { describe, expect, it } from "vitest";
import {
  CHECKOUT_CONFIRM_MAX_ATTEMPTS,
  readCheckoutReturn,
  shouldKeepConfirmingCheckout,
  stripCheckoutReturn,
} from "./checkoutReturn";

describe("checkout return", () => {
  it("reads only the known checkout markers", () => {
    expect(readCheckoutReturn("?checkout=success")).toBe("success");
    expect(readCheckoutReturn("?checkout=cancel&x=1")).toBe("cancel");
    expect(readCheckoutReturn("?checkout=hack")).toBeNull();
    expect(readCheckoutReturn("")).toBeNull();
  });

  it("strips the checkout marker and provider ids but keeps the rest", () => {
    expect(
      stripCheckoutReturn("https://mu-arq.test/?checkout=success&preapproval_id=abc&keep=1#top")
    ).toBe("https://mu-arq.test/?keep=1#top");
  });

  it("keeps confirming until the studio is active or attempts run out", () => {
    expect(shouldKeepConfirmingCheckout({ canUseWorkspace: false, reason: "trial_expired" }, 0)).toBe(true);
    expect(shouldKeepConfirmingCheckout({ canUseWorkspace: true, reason: "trial_active" }, 3)).toBe(true);
    expect(shouldKeepConfirmingCheckout({ canUseWorkspace: true, reason: "active" }, 1)).toBe(false);
    expect(
      shouldKeepConfirmingCheckout(
        { canUseWorkspace: false, reason: "inactive" },
        CHECKOUT_CONFIRM_MAX_ATTEMPTS
      )
    ).toBe(false);
  });
});
