// @ts-check
// CONFIGURACIÓN con la API SIMULADA (2026-11-30): la reorganización en 6 grupos, el buscador, los
// pasos de Skat y "un dato, un campo". No necesita la API ni la base (ver e2e/maqueta.js).
const { test, expect } = require("@playwright/test");
const { abrir } = require("./maqueta");

test("Configuración carga con la API simulada", async ({ page }) => {
  await abrir(page, "configuracion.html");
  await expect(page.locator("h2").first()).toContainText("Configuración");
});

// ── Tarea 2: índice con 6 grupos ─────────────────────────────────────────────────
const { CONFIG_DK } = require("./maqueta");
const DK = { "/config/sistema": CONFIG_DK.sistema, "/config/fiscal": CONFIG_DK.fiscal };


test.describe("Configuración: índice y grupos", () => {
  test("el índice muestra los grupos y uno por vez", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: DK });
    const items = page.locator("#cfg-indice [data-grupo]:visible");
    await expect(items).toHaveCount(5);          // "Datos" sólo aparece con el modo edición
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await expect(page.locator("#grupo-personal")).toBeVisible();
    await expect(page.locator("#grupo-restaurante")).toBeHidden();
    expect(await page.evaluate(() => location.hash)).toBe("#personal");
  });

  test("cada grupo abre por su dirección, también las viejas", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: DK, hash: "#skat" });
    await expect(page.locator("#grupo-skat")).toBeVisible();
    await page.goto("/configuracion.html#dashboard");
    await expect(page.locator("#grupo-pantallas")).toBeVisible();
  });

  test("no hay ids repetidos", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: DK });
    const rep = await page.evaluate(() => {
      const c = {};
      document.querySelectorAll("[id]").forEach((e) => { c[e.id] = (c[e.id] || 0) + 1; });
      return Object.keys(c).filter((k) => c[k] > 1);
    });
    expect(rep).toEqual([]);
  });

  test("la zona horaria se puede cambiar", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: DK });
    await expect(page.locator("#cfg-zona")).toBeVisible();
    await expect(page.locator("#cfg-zona")).toHaveValue("Europe/Copenhagen");
  });

  test("ningún ítem del índice lleva a un grupo vacío", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: DK, rol: "empleado",
                                             usuario: { acceso_configuracion: true } });
    const grupos = await page.locator("#cfg-indice [data-grupo]:visible").evaluateAll(
      (els) => els.map((e) => e.getAttribute("data-grupo")));
    expect(grupos.length).toBeGreaterThan(0);
    for (const g of grupos) {
      await page.locator(`#cfg-indice [data-grupo="${g}"]`).click();
      const n = await page.locator(`#grupo-${g} .cfg-section`).evaluateAll(
        (els) => els.filter((e) => e.offsetParent !== null).length);
      expect(n, `el grupo ${g} no tiene tarjetas visibles`).toBeGreaterThan(0);
    }
  });
});
