import { expect, test } from "@playwright/test";

test("cotización móvil conserva importes y permite deshacer la importación de ejemplo", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tests/quotation/index.html?ocr=joint");
  await page.getByRole("button", { name: "Revisar antes de importar" }).click();
  await page.getByRole("button", { name: "Ver ejemplo de revisión" }).click();
  await page.getByRole("button", { name: /Confirmar e importar/ }).click();
  await expect(page.getByRole("status")).toContainText("3,540.00");
  await expect(page.getByRole("button", { name: /Editar 01.01/ })).toContainText("Mano de obra");
  await page.getByRole("button", { name: "Deshacer importación" }).click();
  await expect(page.getByText("Arrastra tu cotización aquí")).toBeVisible();

  await page.getByRole("button", { name: "Partida", exact: true }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Cantidad").fill("2");
  await editor.getByLabel("Mano de obra").fill("100");
  await editor.getByLabel("Materiales").fill("200");
  await editor.getByLabel("Utilidad").fill("15");
  await editor.getByLabel("Riesgo").fill("10");
  await expect(editor).toContainText("759.00");
  await editor.getByRole("button", { name: "Listo" }).click();
  await expect(page.getByRole("button", { name: /Editar partida/ })).toContainText("759.00");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
