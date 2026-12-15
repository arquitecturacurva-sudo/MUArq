/**
 * End-to-end billing circuit: checkout → Mercado Pago → signed webhook →
 * clients/{clientId}.billing → workspace access.
 *
 * Runs the real handlers, provider and repository against an in-memory
 * Firestore and a fake Mercado Pago API. Only the network and the Firebase
 * Admin SDK are replaced.
 */
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveClientAccess } from "../../src/domain/tenant/billing";

const store = vi.hoisted(() => ({ docs: new Map() }));

vi.mock("../_lib/firebase-admin.js", () => {
  const clone = (value) =>
    value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const isPlainObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const deepMerge = (base, patch) => {
    const out = { ...(base || {}) };
    for (const [key, value] of Object.entries(patch)) {
      out[key] =
        isPlainObject(value) && isPlainObject(out[key])
          ? deepMerge(out[key], value)
          : value;
    }
    return out;
  };
  const snapshotOf = (path) => {
    const value = store.docs.get(path);
    return { exists: value !== undefined, data: () => clone(value) };
  };
  const writeDoc = (path, data, options) => {
    const next = clone(data);
    store.docs.set(
      path,
      options?.merge ? deepMerge(store.docs.get(path), next) : next
    );
  };
  const makeRef = (path) => ({
    path,
    get: async () => snapshotOf(path),
    set: async (data, options) => writeDoc(path, data, options),
    collection: (name) => ({ doc: (id) => makeRef(`${path}/${name}/${id}`) }),
  });

  return {
    adminAuth: {
      verifyIdToken: async (token) => {
        if (token === "token-owner-a") return { uid: "uid-owner-a" };
        if (token === "token-owner-b") return { uid: "uid-owner-b" };
        throw new Error("invalid token");
      },
    },
    adminDb: {
      collection: (name) => ({ doc: (id) => makeRef(`${name}/${id}`) }),
      runTransaction: async (fn) => {
        const writes = [];
        const result = await fn({
          get: async (ref) => snapshotOf(ref.path),
          set: (ref, data, options) => writes.push([ref.path, data, options]),
        });
        writes.forEach(([path, data, options]) => writeDoc(path, data, options));
        return result;
      },
    },
  };
});

const { default: createCheckoutHandler } = await import("./create-checkout.js");
const { default: webhookHandler } = await import("./webhook.js");

const WEBHOOK_SECRET = "e2e-webhook-secret";
const T0 = 1_800_000_000;

/** Minimal fake of the Mercado Pago REST API used by the provider. */
const createFakeMercadoPago = () => {
  const preapprovals = new Map();
  const authorizedPayments = new Map();
  let sequence = 0;

  const json = (status, payload) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  });

  const fetch = vi.fn(async (url, options = {}) => {
    const { pathname } = new URL(String(url));
    const method = options.method || "GET";

    if (method === "GET" && pathname === "/preapproval_plan/plan-base") {
      return json(200, {
        id: "plan-base",
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          transaction_amount: 499,
          currency_id: "PEN",
        },
      });
    }

    if (method === "POST" && pathname === "/preapproval") {
      const body = JSON.parse(options.body);
      if (body.status === "pending" && (body.card_token_id || body.payment_method_id)) {
        return json(400, { message: "pending preapproval cannot carry a payment method" });
      }
      if (!body.back_url || !body.auto_recurring) {
        return json(400, { message: "missing back_url or auto_recurring" });
      }
      sequence += 1;
      const id = `mp-sub-${sequence}`;
      const preapproval = {
        id,
        status: "pending",
        external_reference: body.external_reference,
        payer_email: body.payer_email,
        auto_recurring: body.auto_recurring,
        init_point: `https://www.mercadopago.com.pe/subscriptions/checkout?preapproval_id=${id}`,
      };
      preapprovals.set(id, preapproval);
      return json(201, preapproval);
    }

    const preapprovalMatch = pathname.match(/^\/preapproval\/(.+)$/);
    if (method === "GET" && preapprovalMatch) {
      const found = preapprovals.get(preapprovalMatch[1]);
      return found ? json(200, found) : json(404, { message: "not found" });
    }

    const authorizedMatch = pathname.match(/^\/authorized_payments\/(.+)$/);
    if (method === "GET" && authorizedMatch) {
      const found = authorizedPayments.get(authorizedMatch[1]);
      return found ? json(200, found) : json(404, { message: "not found" });
    }

    return json(404, { message: `unexpected ${method} ${pathname}` });
  });

  return {
    fetch,
    /** What happens when the payer completes the init_point checkout. */
    payerAuthorizes(id, payerEmail) {
      const found = preapprovals.get(id);
      found.status = "authorized";
      found.payer_email = payerEmail;
    },
    chargeRecurring(id, preapprovalId, paymentStatus) {
      authorizedPayments.set(id, {
        id,
        preapproval_id: preapprovalId,
        status: "processed",
        payment: { id: `${id}-payment`, status: paymentStatus },
      });
    },
  };
};

const makeRes = () => ({
  statusCode: 200,
  headers: {},
  payload: undefined,
  setHeader(key, value) {
    this.headers[key] = value;
    return this;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.payload = payload;
    return this;
  },
});

const startCheckout = async ({ token, clientId, plan, email }) => {
  const res = makeRes();
  await createCheckoutHandler(
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        host: "mu-arq.test",
        "x-forwarded-proto": "https",
      },
      body: { clientId, plan, email },
    },
    res
  );
  return res;
};

let requestCounter = 0;
const deliverWebhook = async ({ type, resourceId, timestamp }) => {
  requestCounter += 1;
  const requestId = `req-${requestCounter}`;
  const manifest = `id:${resourceId};request-id:${requestId};ts:${timestamp};`;
  const v1 = createHmac("sha256", WEBHOOK_SECRET).update(manifest).digest("hex");
  const body = { type, action: `${type}.updated`, data: { id: resourceId } };
  const res = makeRes();
  await webhookHandler(
    {
      method: "POST",
      headers: {
        "x-signature": `ts=${timestamp},v1=${v1}`,
        "x-request-id": requestId,
      },
      query: { "data.id": resourceId, type },
      url: `/api/billing/webhook?data.id=${resourceId}&type=${type}`,
      body: Buffer.from(JSON.stringify(body)),
    },
    res
  );
  return res;
};

const seedStudio = (clientId, ownerUid, billing) => {
  store.docs.set(`clients/${clientId}`, {
    id: clientId,
    ownerUid,
    plan: "BASE",
    status: "active",
    billing,
  });
  store.docs.set(`clients/${clientId}/members/${ownerUid}`, {
    uid: ownerUid,
    role: "owner",
  });
};

const studioBilling = (clientId) => store.docs.get(`clients/${clientId}`)?.billing;

describe("Mercado Pago billing circuit (end to end)", () => {
  let mp;
  let now;

  beforeEach(() => {
    store.docs.clear();
    mp = createFakeMercadoPago();
    vi.stubGlobal("fetch", mp.fetch);
    now = T0;
    vi.spyOn(Date, "now").mockImplementation(() => now * 1000);
    process.env.MP_ACCESS_TOKEN = "TEST-access-token";
    process.env.MP_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.MP_PREAPPROVAL_PLAN_BASE = "plan-base";

    seedStudio("studio-a", "uid-owner-a", {
      plan: "BASE",
      status: "trialing",
      trialEndsAt: "2020-01-01T00:00:00.000Z",
      updatedAt: "2020-01-01T00:00:00.000Z",
      updatedBy: "system",
    });
    seedStudio("studio-b", "uid-owner-b", {
      plan: "BASE",
      status: "trialing",
      trialEndsAt: "2020-01-01T00:00:00.000Z",
      updatedAt: "2020-01-01T00:00:00.000Z",
      updatedBy: "system",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.MP_ACCESS_TOKEN;
    delete process.env.MP_WEBHOOK_SECRET;
    delete process.env.MP_PREAPPROVAL_PLAN_BASE;
  });

  it("activates exactly the studio that paid and grants it workspace access", async () => {
    expect(resolveClientAccess(studioBilling("studio-a")).reason).toBe("trial_expired");

    // 1. The owner of studio A starts checkout from Home.
    const checkout = await startCheckout({
      token: "token-owner-a",
      clientId: "studio-a",
      plan: "BASE",
      email: "owner-a@example.com",
    });
    expect(checkout.statusCode).toBe(200);
    const subscriptionId = checkout.payload.sessionId;
    expect(checkout.payload.url).toContain(`preapproval_id=${subscriptionId}`);
    expect(checkout.payload.url).not.toContain("preapproval_plan_id");

    // The binding is recorded server-side before the payer leaves the app.
    expect(store.docs.get(`billingCheckouts/${subscriptionId}`)).toMatchObject({
      clientId: "studio-a",
      plan: "BASE",
      uid: "uid-owner-a",
    });

    // 2. Mercado Pago notifies "created" while still pending: access unchanged.
    const pending = await deliverWebhook({
      type: "subscription_preapproval",
      resourceId: subscriptionId,
      timestamp: now,
    });
    expect(pending.statusCode).toBe(200);
    expect(pending.payload.handled).toBe(false);
    expect(studioBilling("studio-a").status).toBe("trialing");

    // 3. The payer completes checkout on init_point; Mercado Pago notifies.
    mp.payerAuthorizes(subscriptionId, "payer@example.com");
    now += 5;
    const authorized = await deliverWebhook({
      type: "subscription_preapproval",
      resourceId: subscriptionId,
      timestamp: now,
    });
    expect(authorized.statusCode).toBe(200);
    expect(authorized.payload.handled).toBe(true);

    const billing = studioBilling("studio-a");
    expect(billing).toMatchObject({
      plan: "BASE",
      status: "active",
      updatedBy: "mercadopago_webhook",
    });
    expect(store.docs.get("clients/studio-a").billingProvider).toMatchObject({
      name: "mercadopago",
      subscriptionId,
      payerEmail: "payer@example.com",
    });

    // 4. The app reads billing and opens the workspace.
    expect(resolveClientAccess(billing)).toEqual({
      canUseWorkspace: true,
      reason: "active",
    });

    // Studio B was never touched.
    expect(studioBilling("studio-b").status).toBe("trialing");
    expect(resolveClientAccess(studioBilling("studio-b")).canUseWorkspace).toBe(false);

    // 5. A later failed recurring charge closes access again.
    mp.chargeRecurring("auth-1", subscriptionId, "rejected");
    now += 60;
    const rejected = await deliverWebhook({
      type: "subscription_authorized_payment",
      resourceId: "auth-1",
      timestamp: now,
    });
    expect(rejected.payload.handled).toBe(true);
    expect(studioBilling("studio-a").status).toBe("inactive");
    expect(resolveClientAccess(studioBilling("studio-a")).canUseWorkspace).toBe(false);

    // 6. The retried charge succeeds and access returns.
    mp.chargeRecurring("auth-2", subscriptionId, "approved");
    now += 60;
    await deliverWebhook({
      type: "subscription_authorized_payment",
      resourceId: "auth-2",
      timestamp: now,
    });
    expect(resolveClientAccess(studioBilling("studio-a")).canUseWorkspace).toBe(true);
  });

  it("refuses checkout for a studio the user does not belong to", async () => {
    const res = await startCheckout({
      token: "token-owner-b",
      clientId: "studio-a",
      plan: "BASE",
    });

    expect(res.statusCode).toBe(403);
    expect(mp.fetch).not.toHaveBeenCalled();
    expect([...store.docs.keys()].some((key) => key.startsWith("billingCheckouts/"))).toBe(false);
  });

  it("ignores an authorized subscription that was not created by this app", async () => {
    // e.g. someone paying through the generic plan link with a forged reference
    const foreign = await mp.fetch("https://api.mercadopago.com/preapproval", {
      method: "POST",
      body: JSON.stringify({
        external_reference: "studio-b",
        back_url: "https://elsewhere.test",
        auto_recurring: { frequency: 1 },
        status: "pending",
      }),
    });
    const { id } = await foreign.json();
    mp.payerAuthorizes(id, "stranger@example.com");

    const res = await deliverWebhook({
      type: "subscription_preapproval",
      resourceId: id,
      timestamp: now,
    });

    expect(res.statusCode).toBe(200);
    expect(res.payload).toMatchObject({
      handled: false,
      message: "Ignored preapproval without a checkout binding.",
    });
    expect(studioBilling("studio-b").status).toBe("trialing");
  });

  it("rejects a webhook with a forged signature before touching any studio", async () => {
    const checkout = await startCheckout({
      token: "token-owner-a",
      clientId: "studio-a",
      plan: "BASE",
    });
    mp.payerAuthorizes(checkout.payload.sessionId, "payer@example.com");
    process.env.MP_WEBHOOK_SECRET = "attacker-guess";
    const res = await deliverWebhook({
      type: "subscription_preapproval",
      resourceId: checkout.payload.sessionId,
      timestamp: now,
    });
    process.env.MP_WEBHOOK_SECRET = WEBHOOK_SECRET;
    // deliverWebhook signs with the real secret; the server now expects another.
    expect(res.statusCode).toBe(400);
    expect(studioBilling("studio-a").status).toBe("trialing");
  });
});
