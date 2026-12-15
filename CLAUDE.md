# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository shape

The repo root holds only `AGENTS.md`, this file, `.github/workflows/`, and the actual application in `Curv_APP/`.
**All npm commands must be run from `Curv_APP/`** (every CI workflow uses `working-directory: Curv_APP`).

`AGENTS.md` at the root is the standing engineering brief: product context, ordered stabilization priorities
(data integrity → billing security → tenant consistency → tests → App.tsx reduction → features), and the
layering rules that replaced the old `runtime.tsx` monolith. Read it before any non-trivial change; the rules
below assume it. `Curv_APP/docs/PROJECT_STATUS.md` is the dated, verified snapshot of what is actually done.

## Commands (from `Curv_APP/`)

```bash
npm install
npm run dev                  # Vite dev server (web)
npm run build                # tsc -b && vite build
npm run typecheck            # tsc -b only
npm run lint                 # eslint .
npm test                     # vitest run (unit + integration, ~570 tests)
npm run test:watch
npm run test:rules           # Firestore/Storage rules against the emulators (needs Java)
npm run test:invitations     # invitation callables against auth/firestore/storage/functions emulators
npm run test:e2e             # Playwright: login → new project → proposal PDF, against the emulators

npx vitest run src/features/runtime/projectSnapshot.test.ts   # single file
npx vitest run -t "hydrates"                                  # single test by name

npm run desktop:dev          # Vite on 127.0.0.1:4173 + Electron
npm run desktop:dist         # signed Windows NSIS + portable → release/
npm run build:standalone     # build + inline everything into standalone.html

npm --prefix functions run build    # tsc for Cloud Functions
npm --prefix functions test         # build + node --test on *.node-test.js

firebase deploy --only firestore:rules      # rules changes take effect only after this
firebase deploy --only firestore:indexes
firebase deploy --only functions
```

Test layering matters:

- Vitest owns `src/**` and `api/**` (`*.test.ts` / `*.test.tsx` / `*.test.js`). Most tests sit next to the
  pure code in `src/domain/**`; `src/domain/project/boundaries.test.ts` enforces the layer boundaries.
- `vite.config.js` excludes `functions/**`, which uses Node's built-in test runner on compiled output
  (`*.node-test.ts`). A new Cloud Functions test must be named `*.node-test.ts` **and** added to the
  `functions` `test` script — it is not auto-discovered.
- `tests/firestore-rules/` and `tests/invitations/` are `node --test` suites that only run inside
  `firebase emulators:exec` with the isolated `demo-curv-team-access` project (`firebase.rules-test.json`).
- `e2e/` is Playwright (`playwright.config.ts`), also excluded from Vitest. `npm run test:e2e` starts the
  auth/firestore/functions emulators, serves Vite with `VITE_USE_FIREBASE_EMULATORS=true` on port 4180 and
  drives Chromium. Locally run `npx playwright install chromium` once. Never point it at a real project.
- CI (`team-access.yml`, every PR to `master`) runs all of the above plus lint, typecheck and build.

## Architecture

Three client surfaces ship from one React 19 + Vite 8 SPA: web (Vercel, `https://mu-arq.vercel.app/`),
Electron desktop (Windows), and a single-file offline `standalone.html`. `vite.config.js` sets `base: "./"`
so builds work over `file://` and inside Electron — do not change it to an absolute base.

There is no application server. Backend is Firebase (Auth + Firestore + Storage + Cloud Functions) plus
Vercel serverless routes under `api/` for Mercado Pago billing.

### Layers

| Path | Role |
|---|---|
| `src/App.tsx` (~2.5k lines) | Root orchestrator: auth, tenant resolution, project CRUD, cloud hydration/sync, PDF export, route switching. The largest remaining hotspot |
| `src/domain/<tool>/`, `src/domain/project/`, `src/domain/tenant/` | Pure types, constants and calculations (no React, DOM, localStorage or Firestore) |
| `src/application/<tool>/` | Use cases and ports (contracts) for each tool and for projects/tenants |
| `src/infrastructure/<tool>/`, `…/project/`, `…/tenant/`, `…/firebase/` | Adapters: browser storage, Firestore, callables |
| `src/composition/` | Wires views to ports/adapters (`FeesTool.tsx`, …); `toolRegistry.tsx` lists the 9 tools |
| `src/features/<tool>/` | Tool views (fees, matrix, exclusions, stage-schedule, quotation, construction-schedule, architectural-program, valuation, change-order) |
| `src/features/runtime/runtime.tsx` (112 lines) | **Frozen compatibility facade** that only re-exports moved code. See `src/features/runtime/AGENTS.md` |
| `src/features/runtime/storage/` | Sync machinery (`projectSyncState`, `projectSyncLease`, `projectSyncRetry`, `usePersistentState`); `projectSnapshot.ts` is a re-export of `domain/project/snapshot` |
| `src/features/layout/` | Landing / Auth / Home / Workspace shell / onboarding tour |
| `src/features/tools/` | One-line shims kept for old imports, e.g. `ToolCalc.tsx` re-exports from `composition/FeesTool` |
| `src/features/ui/` | Kit barrel, `tokens.ts` (legacy `UI` tokens, `si`, `lb`), `form-primitives.tsx` (`Btn`, `Fld`, `Inp`, `Sel`) |
| `src/features/branding/`, `demos/`, `team-access/`, `invitations/`, `admin/`, `printing/`, `help/` | Separate features (studio identity, demo projects, team & access, super-admin support access, print, tool guides) |
| `src/lib/` | Services: `firebase.ts`, `auth/`, `tenant/clientService` (re-exports `infrastructure/tenant`), `billing/`, `persistence/clientProjects`, `branding/`, `storage/`, `desktop.ts` |
| `api/billing/*`, `api/quotation/parse.js` + `api/_lib/*` | Vercel handlers (plain `.js`, ESM): checkout/webhook/cancel, optional NVIDIA OCR comparison, Firebase Admin |
| `functions/src/` | `ensureTenant` provisioning callable, brand-logo callables, team invitations/session, super-admin support access, `purgeDeletedProjectsDaily` |
| `electron/` | Main process, preload, local static server that makes Google OAuth work |

### Routing

No React Router. The route is a string in localStorage under `app.route`: `landing | auth | home | workspace`.
Every cold boot is forced to `landing` once (`forceLandingOnBootRef` in `App.tsx`) even when authenticated.

### Persistence model — the thing to understand first

localStorage is still the primary datastore for tool content; Firestore is a sync layer on top.

- Every key is scoped: `curva.project.v1.p.<projectId>.<key>`, except keys in `GLOBAL_STORAGE_KEYS`, which
  are stored as `curva.project.v1.<key>`. `setActiveStorageProjectId()` sets the implicit scope, so
  `readStorage`/`writeStorage`/`usePersistentState` calls inside tools take no project id.
- `usePersistentState(key, initial, validator?)` is the state primitive across all tools. Writes dispatch
  `PROJECT_STORAGE_EVENT` so other mounted tools sharing a key (client, project name, location, code) stay
  in sync without a reload.
- `ProjectSnapshot` (`src/domain/project/snapshot.ts`) is the cloud unit: `{projectId, clientId, version,
  revision?, updatedAt, baseMeta, tools}`. `collectProjectSnapshot` scans only the active project's scoped
  prefix and only keys matching `PROJECT_SNAPSHOT_TOOL_PREFIXES` (`project.`, `calc.`, `matrix.`, `excl.`,
  `cron.`, `cronobra.`, `cot.`, `obra.`, `brief.`, `val.`, `oc.`, `app.tools.`). **A new tool storage key
  outside those prefixes will never reach the cloud** — add the prefix deliberately.
- `shouldHydrateRemoteSnapshot(local, remote)` guards hydration; older remote data must never overwrite
  newer local data. There is no field-level merge, only timestamp/revision comparison.
- Legacy unscoped keys (`calc.cl`, `matrix.ub`, `brief.cod`, …) are still readable via
  `migrateLegacyStorageToProject`. Never delete legacy data.
- Deletion writes a Firestore **tombstone** (`deletedAt`, `deletedByUid`, `updatedAt`); list and hydration
  paths filter tombstoned payloads. Deleting locally without tombstoning makes projects resurrect.
  Tombstoned projects are hidden and purged after 30 days by the `purgeDeletedProjectsDaily` function.

`ProjectBaseMetadata` (`project.*` keys) is the canonical source for client, project name, location, code,
and currency. Tools should read it rather than re-deriving from their own legacy fields.

### Multi-tenancy

Firestore layout: `users/{uid}` (with `activeClientId`, `clientIds`), `clients/{clientId}`,
`clients/{clientId}/members/{uid}` (`role: owner|admin|editor|viewer`), `clients/{clientId}/projects/{id}`,
`clients/{clientId}/settings/{id}`.

There is now **one** provisioning path: the `ensureTenant` callable (`functions/src/tenant/ensureTenant.ts`,
logic in `tenantProvisioning.ts`). `ensureUserHasClient` in `src/infrastructure/tenant/firebaseClientRepository.ts`
only calls it (one retry on cold start). The old `onUserCreate` trigger was removed on purpose: it could not
repair existing users and could mint a second tenant on retry. The canonical schema is `id`, `ownerUid`,
`plan`, `limits`, `status`, `billing`; historical bugs came from drift (`ownerId` vs `ownerUid`, `userId` vs
`uid`). Any schema change must be checked against `firestore.rules` and frontend expectations.

`firestore.rules` treats both `admin` and `owner` as admin. Rule edits are inert until deployed.

### Billing

Provider-agnostic `BillingProvider` interface (`api/_lib/billing/provider.js`) with a Mercado Pago
implementation. `POST /api/billing/create-checkout` requires `Authorization: Bearer <Firebase ID token>`,
verifies it with Firebase Admin, and confirms `clients/{clientId}/members/{uid}` exists — 401 missing/invalid
token, 403 valid user wrong client. Never relax this to trust a client-supplied `clientId`. Mercado Pago and
service-account secrets are server-side only (`MP_*`, `FIREBASE_SERVICE_ACCOUNT_JSON|_B64`); `VITE_*` vars
are public by definition.

Access gating is computed client-side by `resolveClientAccess(billing)` in `src/domain/tenant/billing.ts`
(re-exported by `src/lib/billing.ts`) (trial /
active / expired), which decides whether `workspace` is reachable.

### Branding

Brand logos are never written directly from the client: Storage rules deny all writes under
`clients/{clientId}/branding/logo/**`, and mutations go through the callable functions
`upsertBrandLogo` / `getBrandLogo` / `deleteBrandLogo` in `functions/src/branding/logoHandlers.ts`.

## Working in this codebase

- `runtime.tsx` is a frozen facade (relaxed ESLint rules still scoped to it in `eslint.config.js`). Do not
  add code to it; keep its exports so old imports never break. New code goes into the layers above, and
  domain modules must stay pure — no React, DOM, localStorage, or Firestore.
- Adding a tool means `src/domain/<tool>/` + `src/application/<tool>/` + `src/infrastructure/<tool>/`, a view
  in `src/features/<tool>/`, wiring in `src/composition/` and `toolRegistry.tsx`, and the snapshot prefix list
  if it introduces a new storage namespace.
- Legacy UI is still inline-styled off the `UI` token object in `src/features/ui/tokens.ts`, which maps to the same
  `--ui-*` custom properties as the kit. When touching an old surface, migrate it to the kit rather than
  extending the inline-style pattern; do not introduce a third styling system.
- Client-facing print/export must not leak internal detail. The Programa Arquitectónico has a
  `printMode: "client" | "internal"` split (`ArchitecturalProgramView.tsx`, default `client`): client export
  shows only zone / total area / percentage / key observations, internal keeps the full table. Changing what is
  exposed is fine; deleting data is not.
- Local product analytics go through `trackLocalProductEvent` into `app.localEvents.v1` (250-event cap),
  surfaced in a sidebar diagnostic panel. No external analytics service.
- Docs worth reading before large changes: `docs/PROJECT_STATUS.md` (audit + honest readiness table),
  `docs/STABILIZATION_NOTES.md` (what the snapshot/tombstone/checkout work does and does not cover),
  `docs/firebase-multitenant.md`, `docs/billing.md`.

## In-app UI kit (shadcn)

Components are **installed with the CLI**, not hand-written: `npx shadcn@latest add <component>` writes
into `src/components/ui/` (config in `components.json`, alias `@/*` → `src/*`). Check `npx shadcn@latest
info` and prefer an existing component over custom UI. `src/features/ui/kit/index.ts` is a barrel that
re-exports them plus the two things shadcn has no equivalent for: `Pill`/`StatusDot` (Badge + semantic
tone) and `StepNav`.

- **Two button roles.** `default` (solid) and `outline` (secondary). `ghost` is for icon-only and toolbar
  affordances. `brand` is the studio gold and is limited to one CTA per surface; `destructive` is for
  destructive actions only.
- **`accent` is not the brand colour.** In shadcn, `accent` is the subtle hover surface. The gold lives
  under `brand` / `--color-brand`, so hover states don't turn gold.
- **One pill.** `Pill` covers every status/metadata chip via a `tone`
  (`neutral | brand | success | warning | danger | info`) plus optional `dot`. Colour first, text second.
- **Exactly two font sizes.** Enforced in the token layer rather than by review: `--text-xs`/`--text-sm`
  both resolve to 0.875rem and `--text-base`/`--text-lg`/`--text-xl` to 1.125rem, so stock shadcn
  components obey the rule unedited. Hierarchy comes from weight and colour.
- **No breadcrumbs.** Wizard steps use `StepNav`, which is navigation, not a trail.
- Prefer a lucide icon over a repeated text label (demo cards use `MapPin`/`Ruler`/`Coins` instead of
  UBICACIÓN/ÁREA/MONEDA headings, with `sr-only` text kept for screen readers).
- Forms use `Field` + `FieldGroup` + `Input`/`Select`, never raw divs (see `NewProjectDialog`).

Tailwind v4 is wired through `@tailwindcss/vite`, but **full preflight is deliberately not imported**
(`src/styles/kit.css`) because the reset would restyle the inline-styled legacy tool views. The one
piece that *is* reproduced is the border reset (`border-width: 0; border-style: solid`) — without it
Tailwind's `border` utility sets width only, leaving every shadcn border invisible.

Tokens are mapped with `@theme inline`, so `bg-card` compiles to `background-color: var(--ui-card)` rather
than a literal. The palette therefore lives in `src/features/ui/theme.ts` and light/dark keeps working
through the existing `--ui-*` variables. A subtree can opt into a different theme than the shell by
applying the vars itself — `WorkspaceSidebar` spreads `DARK_THEME_VARS` to stay a dark island in light mode.

`react-refresh/only-export-components` is disabled for `src/components/ui/**` in `eslint.config.js`:
shadcn ships component + variants in one file, and editing that would fight `shadcn diff`.

The legacy `Btn` (`src/features/ui/form-primitives.tsx`), `si` and `lb` (`src/features/ui/tokens.ts`) are facades over the kit — `Btn` renders the shadcn
`Button`, and `si`/`lb` match the `Input` metrics. That standardises the nine tools without touching their
call sites, so **do not restore bespoke inline button/input styling there**.

## Release

Pushing a `v*` tag runs `.github/workflows/release-desktop.yml`: `npm ci` → `npm run desktop:dist` with
`REQUIRE_SIGNING=true` and `--config.win.signAndEditExecutable=true` → uploads `release/*.exe` to the GitHub
Release. Signing requires the `CSC_LINK` / `CSC_KEY_PASSWORD` secrets; locally signing is off by default.
