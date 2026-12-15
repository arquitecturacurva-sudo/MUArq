import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { normalizePlan, getPreapprovalPlanId, resolvePlanByPreapprovalPlanId } from "./plans.js";

const MP_API_BASE = "https://api.mercadopago.com";
const MAX_WEBHOOK_AGE_SECONDS = 300;
const MAX_WEBHOOK_FUTURE_SKEW_SECONDS = 60;

const getAccessToken = () => {
  const token = String(process.env.MP_ACCESS_TOKEN || "").trim();
  if (!token) {
    throw new Error("Missing MP_ACCESS_TOKEN.");
  }
  return token;
};

const getWebhookSecret = () => String(process.env.MP_WEBHOOK_SECRET || "").trim();

/**
 * @param {string} path
 * @param {RequestInit} [options]
 */
const mpRequest = async (path, options = {}) => {
  const response = await fetch(`${MP_API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getAccessToken()}`,
      ...(options.headers || {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (payload && (payload.message || payload.error)) ||
      `Mercado Pago API error (${response.status}).`;
    throw new Error(String(message));
  }
  return payload;
};

/**
 * @param {unknown} status
 * @returns {'trialing' | 'active' | 'inactive'}
 */
const mapPreapprovalStatus = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "authorized") return "active";
  if (normalized === "pending") return "trialing";
  return "inactive";
};

const PAYMENT_ACTIVE_STATUSES = new Set(["approved"]);
const PAYMENT_INACTIVE_STATUSES = new Set([
  "rejected",
  "cancelled",
  "refunded",
  "charged_back",
]);

/**
 * Pending / in-process charges say nothing final about access, so they map to
 * null and leave billing untouched.
 *
 * @param {unknown} status
 * @returns {'active' | 'inactive' | null}
 */
const mapPaymentStatus = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (PAYMENT_ACTIVE_STATUSES.has(normalized)) return "active";
  if (PAYMENT_INACTIVE_STATUSES.has(normalized)) return "inactive";
  return null;
};

/**
 * @param {Record<string, unknown>} payment
 * @returns {string}
 */
const resolvePaymentPreapprovalId = (payment) => {
  const metadata = payment.metadata && typeof payment.metadata === "object"
    ? payment.metadata
    : {};
  const transactionData =
    payment.point_of_interaction?.transaction_data &&
    typeof payment.point_of_interaction.transaction_data === "object"
      ? payment.point_of_interaction.transaction_data
      : {};
  return String(
    payment.preapproval_id ||
      metadata.preapproval_id ||
      transactionData.subscription_id ||
      ""
  ).trim();
};

/**
 * @param {Record<string, unknown>} preapproval
 * @returns {import('./types.js').SubscriptionStatus}
 */
const mapPreapprovalToStatus = (preapproval) => {
  const subscriptionId = String(preapproval.id || "").trim();
  const metadata = preapproval.metadata && typeof preapproval.metadata === "object"
    ? preapproval.metadata
    : {};
  const metadataPlan = metadata.plan;
  const planFromMetadata =
    metadataPlan === "BASE" || metadataPlan === "PRO" ? metadataPlan : null;
  const planFromPlanId = resolvePlanByPreapprovalPlanId(
    String(preapproval.preapproval_plan_id || "").trim()
  );

  return {
    subscriptionId,
    status: mapPreapprovalStatus(preapproval.status),
    plan: planFromMetadata || planFromPlanId,
    clientId: String(preapproval.external_reference || metadata.clientId || "").trim(),
    payerEmail: String(preapproval.payer_email || "").trim() || undefined,
    providerStatus: String(preapproval.status || "").trim() || undefined,
  };
};

/**
 * Reads the recurring terms (amount, frequency, currency) from the BASE / PRO
 * preapproval plan configured in Mercado Pago, so the plan stays the single
 * source of truth for pricing.
 *
 * @param {string} preapprovalPlanId
 */
const readPlanRecurringTerms = async (preapprovalPlanId) => {
  const plan = await mpRequest(`/preapproval_plan/${encodeURIComponent(preapprovalPlanId)}`);
  const recurring = plan.auto_recurring && typeof plan.auto_recurring === "object"
    ? plan.auto_recurring
    : {};
  const frequency = Number(recurring.frequency);
  const frequencyType = String(recurring.frequency_type || "").trim();
  const transactionAmount = Number(recurring.transaction_amount);
  const currencyId = String(recurring.currency_id || "").trim();

  if (
    !Number.isFinite(frequency) ||
    frequency <= 0 ||
    !frequencyType ||
    !Number.isFinite(transactionAmount) ||
    transactionAmount <= 0 ||
    !currencyId
  ) {
    throw new Error(
      `Mercado Pago plan ${preapprovalPlanId} has no usable auto_recurring terms.`
    );
  }

  return {
    frequency,
    frequency_type: frequencyType,
    transaction_amount: transactionAmount,
    currency_id: currencyId,
  };
};

/**
 * Creates a subscription that belongs to one studio. It is created `pending`
 * without a payment method (Mercado Pago rejects pending + card_token_id); the
 * payer picks the method on `init_point`. The studio binding is written
 * server-side before the URL is returned.
 *
 * @param {import('./types.js').CreateSubscriptionInput} input
 */
const createPendingPreapproval = async (input) => {
  const clientId = String(input.clientId || "").trim();
  const uid = String(input.uid || "").trim();
  const plan = normalizePlan(input.plan, "");
  const email = String(input.email || "").trim();
  const successUrl = String(input.successUrl || "").trim();
  const preapprovalPlanId = getPreapprovalPlanId(plan);

  if (!clientId) throw new Error("Missing clientId.");
  if (!uid) throw new Error("Missing uid.");
  if (!plan) throw new Error("Invalid plan.");
  if (!successUrl) throw new Error("Missing successUrl.");
  if (!preapprovalPlanId) {
    throw new Error(`Missing Mercado Pago preapproval plan id for plan ${plan}.`);
  }

  const autoRecurring = await readPlanRecurringTerms(preapprovalPlanId);

  const preapproval = await mpRequest("/preapproval", {
    method: "POST",
    body: JSON.stringify({
      reason: `Curv App ${plan}`,
      external_reference: clientId,
      payer_email: email || undefined,
      auto_recurring: autoRecurring,
      back_url: successUrl,
      status: "pending",
    }),
  });

  const subscriptionId = String(preapproval.id || "").trim();
  const initPoint = String(preapproval.init_point || "").trim();
  if (!subscriptionId) {
    throw new Error("Mercado Pago did not return a subscription id for checkout.");
  }
  if (!initPoint) {
    throw new Error("Mercado Pago did not return an init_point for checkout.");
  }

  const { recordCheckoutBinding } = await import("./repository.js");
  await recordCheckoutBinding({
    subscriptionId,
    clientId,
    plan,
    uid,
    providerName: "mercadopago",
  });

  return {
    subscriptionId,
    url: initPoint,
    status: mapPreapprovalStatus(preapproval.status),
  };
};

/**
 * Resolves the studio a provider subscription belongs to from the server-side
 * checkout binding. When the provider also carries an external_reference it
 * must agree with the binding.
 *
 * @param {string} subscriptionId
 * @param {string} [externalReference]
 */
const resolveBoundClient = async (subscriptionId, externalReference = "") => {
  const { getCheckoutBinding } = await import("./repository.js");
  const binding = await getCheckoutBinding(subscriptionId);
  if (!binding) return null;
  const reference = String(externalReference || "").trim();
  if (reference && reference !== binding.clientId) return null;
  return binding;
};

/**
 * @param {string} signature
 * @param {string} requestId
 * @param {string} resourceId
 */
const verifyWebhookSignature = (signature, requestId, resourceId) => {
  const secret = getWebhookSecret();
  if (!secret || !signature || !requestId || !resourceId) return null;

  const parts = signature.split(",").map((part) => part.trim());
  const timestampText =
    parts.find((part) => part.startsWith("ts="))?.slice(3) || "";
  const receivedHash = parts.find((part) => part.startsWith("v1="))?.slice(3) || "";
  const timestamp = Number(timestampText);
  if (
    !Number.isSafeInteger(timestamp) ||
    timestamp <= 0 ||
    !/^[a-f0-9]{64}$/i.test(receivedHash)
  ) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    timestamp < nowSeconds - MAX_WEBHOOK_AGE_SECONDS ||
    timestamp > nowSeconds + MAX_WEBHOOK_FUTURE_SKEW_SECONDS
  ) {
    return null;
  }

  const manifest = `id:${resourceId};request-id:${requestId};ts:${timestampText};`;
  const generatedHash = createHmac("sha256", secret).update(manifest).digest("hex");

  try {
    const valid = timingSafeEqual(
      Buffer.from(receivedHash, "hex"),
      Buffer.from(generatedHash, "hex")
    );
    return valid ? { timestamp, timestampText } : null;
  } catch {
    return null;
  }
};

const buildWebhookEventId = ({ requestId, resourceId, timestampText }) =>
  createHash("sha256")
    .update(`mercadopago:${requestId}:${resourceId}:${timestampText}`)
    .digest("hex");

/**
 * @param {Record<string, unknown>} notification
 */
const resolveNotificationResourceId = (notification, req) => {
  const queryDataId = String(
    req?.query?.["data.id"] ||
    req?.query?.data_id ||
    req?.query?.id ||
    ""
  ).trim();
  if (queryDataId) return queryDataId;

  try {
    const url = new URL(req?.url || "", "https://curv.local");
    const urlDataId =
      url.searchParams.get("data.id") ||
      url.searchParams.get("data_id") ||
      url.searchParams.get("id") ||
      "";
    if (urlDataId.trim()) return urlDataId.trim();
  } catch {
    // Fall back to the JSON notification body below.
  }

  const data = notification.data && typeof notification.data === "object"
    ? notification.data
    : {};
  return String(data.id || notification.id || "").trim();
};

/**
 * @param {import('./types.js').SubscriptionStatus} status
 */
const applySubscriptionStatus = async (status, event) => {
  if (!status.clientId || !status.subscriptionId) return false;
  const { applyClientBillingWebhookEvent } = await import("./repository.js");
  return applyClientBillingWebhookEvent({
    ...event,
    clientId: status.clientId,
    plan: status.plan || "BASE",
    status: status.status,
    providerName: "mercadopago",
    subscriptionId: status.subscriptionId,
    payerEmail: status.payerEmail || "",
    updatedBy: "mercadopago_webhook",
  });
};

const formatWebhookApplyResult = (result, processedMessage) => {
  if (result.applied) {
    return { handled: true, message: processedMessage };
  }

  const ignoredMessages = {
    duplicate: "Ignored duplicate billing event.",
    stale: "Ignored stale billing event.",
    subscription_mismatch:
      "Ignored billing event for a non-current subscription.",
    client_not_found: "Ignored billing event for an unknown client.",
  };
  return {
    handled: false,
    message: ignoredMessages[result.reason] || "Ignored billing event.",
  };
};

const isMercadoPagoSimulatorPayload = (payload, resourceId) => (
  resourceId === "123456" &&
  String(payload.api_version || "") === "v1" &&
  String(payload.type || payload.topic || "") === "payment" &&
  String(payload.action || "") === "payment.updated"
);

/** @type {import('./types.js').BillingProvider} */
export const mercadoPagoProvider = {
  id: "mercadopago",

  async createCheckout(input) {
    const subscription = await createPendingPreapproval(input);
    return {
      url: subscription.url,
      sessionId: subscription.subscriptionId,
    };
  },

  async createSubscription(input) {
    return createPendingPreapproval(input);
  },

  async cancelSubscription(subscriptionId) {
    const id = String(subscriptionId || "").trim();
    if (!id) throw new Error("Missing subscriptionId.");
    await mpRequest(`/preapproval/${id}`, {
      method: "PUT",
      body: JSON.stringify({ status: "cancelled" }),
    });
  },

  async getStatus(subscriptionId) {
    const id = String(subscriptionId || "").trim();
    if (!id) throw new Error("Missing subscriptionId.");
    const preapproval = await mpRequest(`/preapproval/${id}`);
    return mapPreapprovalToStatus(preapproval);
  },

  async webhook({ req, rawBody, payload }) {
    const signature = String(req.headers["x-signature"] || "");
    const requestId = String(req.headers["x-request-id"] || "");
    const resourceId = resolveNotificationResourceId(payload, req);
    const secret = getWebhookSecret();

    if (!secret) {
      throw new Error("Mercado Pago webhook secret is not configured.");
    }

    const verifiedSignature = verifyWebhookSignature(
      signature,
      requestId,
      resourceId
    );
    if (!verifiedSignature) {
      throw new Error("Invalid or expired Mercado Pago webhook signature.");
    }

    const eventId = buildWebhookEventId({
      requestId,
      resourceId,
      timestampText: verifiedSignature.timestampText,
    });
    const eventTimestamp = verifiedSignature.timestamp;

    if (isMercadoPagoSimulatorPayload(payload, resourceId)) {
      return { handled: false, message: "Accepted Mercado Pago webhook simulator payload." };
    }

    const notificationType = String(payload.type || payload.topic || "").trim();
    const action = String(payload.action || "").trim();

    if (
      notificationType === "subscription_preapproval" ||
      notificationType === "preapproval"
    ) {
      const preapproval = await mpRequest(`/preapproval/${resourceId}`);
      if (String(preapproval.id || "").trim() !== resourceId) {
        throw new Error("Mercado Pago resource did not match the signed webhook.");
      }
      const binding = await resolveBoundClient(
        resourceId,
        String(preapproval.external_reference || "")
      );
      if (!binding) {
        return {
          handled: false,
          message: "Ignored preapproval without a checkout binding.",
        };
      }
      const status = mapPreapprovalToStatus(preapproval);
      if (status.status === "trialing") {
        // Created but not paid yet: never let it touch the studio's access.
        return {
          handled: false,
          message: "Ignored pending preapproval until the payer authorizes it.",
        };
      }
      const result = await applySubscriptionStatus(
        {
          ...status,
          clientId: binding.clientId,
          plan: binding.plan,
        },
        {
          eventId,
          eventTimestamp,
          eventType: "preapproval",
        }
      );
      return formatWebhookApplyResult(
        result,
        `Processed preapproval ${resourceId}`
      );
    }

    if (
      notificationType === "payment" ||
      notificationType === "subscription_authorized_payment"
    ) {
      const isAuthorizedPayment =
        notificationType === "subscription_authorized_payment";
      const resource = isAuthorizedPayment
        ? await mpRequest(`/authorized_payments/${resourceId}`)
        : await mpRequest(`/v1/payments/${resourceId}`);
      if (String(resource.id || "").trim() !== resourceId) {
        throw new Error("Mercado Pago resource did not match the signed webhook.");
      }

      const preapprovalId = isAuthorizedPayment
        ? String(resource.preapproval_id || "").trim()
        : resolvePaymentPreapprovalId(resource);
      if (!preapprovalId) {
        return {
          handled: false,
          message: "Ignored payment without a subscription binding.",
        };
      }

      const binding = await resolveBoundClient(
        preapprovalId,
        isAuthorizedPayment ? "" : String(resource.external_reference || "")
      );
      if (!binding) {
        return {
          handled: false,
          message: "Ignored payment without a checkout binding.",
        };
      }

      const paymentStatus = isAuthorizedPayment
        ? resource.payment?.status || resource.status
        : resource.status;
      const billingStatus = mapPaymentStatus(paymentStatus);
      if (!billingStatus) {
        return {
          handled: false,
          message: `Ignored non-final payment status ${String(paymentStatus || "unknown")}.`,
        };
      }

      const { applyClientBillingWebhookEvent } = await import("./repository.js");
      const result = await applyClientBillingWebhookEvent({
        eventId,
        eventTimestamp,
        eventType: "payment",
        clientId: binding.clientId,
        plan: binding.plan,
        status: billingStatus,
        providerName: "mercadopago",
        subscriptionId: preapprovalId,
        payerEmail: String(resource.payer?.email || "").trim(),
        updatedBy: "mercadopago_webhook",
      });
      return formatWebhookApplyResult(
        result,
        `Processed payment ${resourceId}`
      );
    }

    if (action) {
      return { handled: false, message: `Ignored notification ${notificationType || action}` };
    }

    return { handled: false, message: "Ignored notification." };
  },
};
