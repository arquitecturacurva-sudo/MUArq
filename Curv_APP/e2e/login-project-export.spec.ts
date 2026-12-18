import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// Happy path: sign in with email/password, create a project, export the proposal PDF.
// Requires the Firebase emulators from `npm run test:e2e` (auth 9098, firestore 8085, functions 5005).
const DEMO_PROJECT = "demo-curv-team-access";
const AUTH_EMULATOR = "http://127.0.0.1:9098";
const FIRESTORE_EMULATOR = "http://127.0.0.1:8085";

async function createEmulatorUser(email: string, password: string): Promise<string> {
  const response = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  expect(response.ok, "auth emulator must be running (use npm run test:e2e)").toBe(true);
  const body = (await response.json()) as { localId: string };
  return body.localId;
}

type FirestoreValue = { stringValue?: string };
type ProjectQueryRow = { document?: { fields: Record<string, FirestoreValue> } };

/** Names of the projects owned by `uid`, read with emulator admin rights. */
async function cloudProjectNames(uid: string): Promise<string[]> {
  const response = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${DEMO_PROJECT}/databases/(default)/documents:runQuery`,
    {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: "Bearer owner" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "projects", allDescendants: true }],
          where: {
            fieldFilter: { field: { fieldPath: "ownerUid" }, op: "EQUAL", value: { stringValue: uid } },
          },
        },
      }),
    },
  );
  const rows = (await response.json()) as ProjectQueryRow[];
  return rows.flatMap((row) => (row.document ? [row.document.fields.name?.stringValue ?? ""] : []));
}

test("login, crear proyecto y exportar propuesta en PDF", async ({ page }) => {
  const runId = Date.now().toString(36);
  const email = `e2e-${runId}@example.test`;
  const password = `E2e-${runId}-clave`;
  const projectName = `Casa E2E ${runId}`;
  const uid = await createEmulatorUser(email, password);

  // Export asks to continue when some tools have no generated document yet.
  page.on("dialog", (dialog) => {
    void (dialog.type() === "confirm" ? dialog.accept() : dialog.dismiss());
  });

  await test.step("login", async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Iniciar sesión" }).first().click();
    await expect(page.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
    await page.getByPlaceholder("correo@empresa.com").fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    // Tenant bootstrap (ensureTenant callable) finishes when the dashboard and trial banner render.
    await expect(page.getByText(/Trial activo/)).toBeVisible({ timeout: 45_000 });
  });

  await test.step("crear proyecto", async () => {
    await page.getByRole("button", { name: "Nuevo proyecto" }).first().click();
    await expect(page.getByRole("dialog").getByText("Fases activas")).toBeVisible();
    await page.getByLabel("Nombre del proyecto").fill(projectName);
    await page.getByLabel("Cliente").fill("Cliente E2E");
    await page.getByRole("button", { name: "Crear proyecto" }).click();
    await expect(page.getByRole("button", { name: /Exportar Propuesta/ })).toBeVisible();
    // The project must reach Firestore, not only localStorage.
    await expect.poll(() => cloudProjectNames(uid), { timeout: 30_000 }).toContain(projectName);
  });

  await test.step("exportar propuesta", async () => {
    const downloadPromise = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: /Exportar Propuesta/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`${projectName}.pdf`);
    const pdf = await readFile(await download.path());
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(10_000);
  });
});
