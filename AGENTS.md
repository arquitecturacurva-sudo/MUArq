# AGENTS.md — Curv App Engineering Instructions

## Product context

Curv App is a SaaS / CRM workspace for architecture and construction studios.

It helps studios move from lead to proposal, construction control, progress valuation, change orders, and project closeout without duplicating data across Excel, Word, WhatsApp, PDFs, and disconnected templates.

The app has three operational tracks:

1. Diseño
2. Construcción
3. Seguimiento

Current product direction:

- Sell clarity, speed, and defensible documentation.
- Do not position the product as a generic calculator.
- The core promise is: one project record feeds proposals, budgets, schedules, progress reports, change orders, and delivery documents.

## Current technical reality

Status verified on 15 December 2026 against `master` `10d1672` (PR #47). See `Curv_APP/docs/PROJECT_STATUS.md`
for the dated, evidence-backed version.

Treat this repository as an advanced pre-beta SaaS used daily by Curva Arquitectos, not yet a hardened
production SaaS.

What is already in place:

- All 9 tools are extracted into layers: `src/domain/` (pure), `src/application/` (use cases, ports),
  `src/infrastructure/` (adapters), `src/composition/` (wiring and `toolRegistry.tsx`) and `src/features/<tool>/`
  (views).
- `src/features/runtime/runtime.tsx` is a frozen 112-line compatibility facade that only re-exports. Do not add
  code to it (see `src/features/runtime/AGENTS.md`).
- Full `ProjectSnapshot` sync of tool content to Firestore, with revisions, conflict resolution (local or cloud
  version), retries, writer lease, tombstones and a 30-day purge of deleted projects.
- Tenant provisioning has a single path: the `ensureTenant` callable.
- Checkout requires a Firebase ID token and membership of the requested `clientId`.
- Tests: about 570 Vitest tests, Cloud Functions `node --test`, Firestore/Storage rules and invitation suites on
  the emulators, and a Playwright E2E (login → new project → proposal PDF). All run in CI on every PR.

Known open risks:

- `src/App.tsx` (~2.5k lines) still concentrates auth, tenant resolution, sync, routing and PDF export. It is
  now the main regression hotspot.
- Mercado Pago checkout without `cardTokenId` returns a generic plan link, so payment → studio association is
  not yet proven for the normal flow.
- Tool content still lives primarily in localStorage, with Firestore as the sync layer; there is no field-level
  merge.
- Cloud Functions declare Node 20.

Before major work, read:

- `Curv_APP/docs/PROJECT_STATUS.md`
- `src/App.tsx`
- `src/domain/project/*` and `src/features/runtime/storage/*`
- `src/infrastructure/tenant/*`
- `src/domain/tenant/billing.ts`, `src/lib/billing/*`
- `api/billing/*`
- `functions/src/index.ts`
- `firestore.rules`

## Main engineering goal

Move the app from “commercially convincing demo” toward “reliable SaaS foundation”.

Prioritize:

1. Data integrity
2. Billing security
3. Tenant consistency
4. Tests
5. Reducing `App.tsx` orchestration
6. Then product features

Do not prioritize new UI features before stabilizing persistence, billing, and tests.

Status of the priorities below (December 2026): 1 done, 2 done for authorization but payment → studio
association still open, 3 done (single `ensureTenant` path), 4 done (`printMode` in the Programa
Arquitectónico), 5 still open.

## Non-negotiable priorities

### Priority 1 — Full project snapshot sync

The biggest risk is data loss across devices.

Implement or preserve a typed `ProjectSnapshot` layer that syncs real project content, not only project metadata.

A snapshot should include:

- `projectId`
- `clientId`
- `version`
- `updatedAt`
- `baseMeta`
- `tools`

The snapshot must capture scoped tool data for keys such as:

- `project.*`
- `calc.*`
- `matrix.*`
- `excl.*`
- `cron.*`
- `cot.*`
- `obra.*`
- `brief.*`
- `val.*`
- `oc.*`
- `app.tools.*`

Required helpers:

- `collectProjectSnapshot(projectId)`
- `hydrateProjectSnapshot(projectId, snapshot)`
- `getScopedProjectStorageKeys(projectId)`
- `shouldHydrateRemoteSnapshot(localUpdatedAt, remoteUpdatedAt)`

Rules:

- Keep compatibility with existing localStorage.
- Do not destroy legacy data.
- Do not overwrite newer local data with older remote data.
- Debounce writes to Firestore.
- When a project is deleted, delete or tombstone its remote snapshot as well.

### Priority 2 — Secure Mercado Pago checkout

The checkout endpoint must not accept arbitrary `clientId`.

For `POST /api/billing/create-checkout`:

- Require Firebase ID token.
- Verify token with Firebase Admin.
- Confirm user belongs to the requested `clientId`.
- Reject missing token with 401.
- Reject invalid token with 401.
- Reject valid user but wrong client with 403.
- Do not expose secrets to frontend.
- Keep Mercado Pago integration working.

### Priority 3 — Fix tenant provisioning schema

Make tenant provisioning idempotent and canonical.

Align:

- `functions/src/index.ts`
- `src/lib/tenant/clientService`
- Firestore rules
- frontend expectations

Canonical fields should be consistent.

Avoid mismatches such as:

- `ownerId` vs `ownerUid`
- `userId` vs `uid`
- missing `id`
- missing `plan`
- missing `limits`
- missing `billing`

There should not be two competing tenant creation paths that produce different schemas.

### Priority 4 — Print behavior for Programa Arquitectónico

The Programa Arquitectónico is mainly an internal planning tool.

For client-facing proposal export:

- Do not print the full operational space table.
- Print only a client summary:
  - zone
  - total area
  - percentage
  - key observations if available

For internal print:

- Full detail may remain available.

Use an explicit distinction:

- `printMode: "client"`
- `printMode: "internal"`

Do not delete data. Only change what is exposed in client-facing print/export.

### Priority 5 — Prepare domain models for future Seguimiento tools

Do not build full UI yet for:

- Informe de Avance de Obra
- Acta de Entrega

Only prepare domain types.

Recommended file (follow the current layering, not the old runtime folder):

`src/domain/tracking/tracking.ts`

Include types such as:

- `WorkProgressReport`
- `WorkAreaProgress`
- `ProgressStatus`
- `DeliveryAct`
- `PunchListItem`

Future logic:

- Programa Arquitectónico defines areas.
- Cotización defines items/costs.
- Cronograma defines time.
- Valorización measures progress.
- Informe de Avance communicates status.
- Acta de Entrega closes the project.

## Layering rules (monolith extraction is complete)

The old phased plan for breaking up `runtime.tsx` (facade → storage → domain types → calculations → tools)
is finished. Per-tool records live in `Curv_APP/docs/architecture/phase-*.md`. Keep to these rules:

- `runtime.tsx` stays as a re-exporting facade. Preserve every export, localStorage key, migration,
  `ProjectSnapshot` contract and document export behaviour.
- `src/domain/**` contains pure functions and types only. No React, DOM, localStorage, Firestore or styling.
  `src/domain/project/boundaries.test.ts` checks the boundaries.
- Views depend on application ports; adapters live in `src/infrastructure/`; wiring lives in `src/composition/`.
- The next reduction target is `src/App.tsx`. Extract one concern at a time (for example sync orchestration
  or proposal export) and keep each step compiling and tested.

## Testing requirements

Keep every suite green before merging. From `Curv_APP/`:

```bash
npm test                  # Vitest, src/** and api/**
npm run lint && npm run typecheck
npm --prefix functions test
npm run test:rules        # emulators, needs Java
npm run test:invitations  # emulators, needs Java
npm run test:e2e          # Playwright against the emulators
```

Rules:

- New pure logic gets Vitest tests next to it in `src/domain/**`.
- Changes to `firestore.rules` or `storage.rules` get a case in `tests/firestore-rules/`.
- Emulator and E2E suites must only target the `demo-` project; never real Firebase data or client projects.
- Extend `e2e/` when a change touches login, project creation, sync or export.
