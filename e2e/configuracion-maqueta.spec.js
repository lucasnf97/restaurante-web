// @ts-check
// CONFIGURACIÓN con la API SIMULADA (2026-11-30): la reorganización en 6 grupos, el buscador, los
// pasos de Skat y "un dato, un campo". No necesita la API ni la base (ver e2e/maqueta.js).
const { test, expect } = require("@playwright/test");
const { abrir } = require("./maqueta");

test("Configuración carga con la API simulada", async ({ page }) => {
  await abrir(page, "configuracion.html");
  await expect(page.locator("h2").first()).toContainText("Configuración");
});
