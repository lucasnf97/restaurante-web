// @ts-check
// ESTADÍSTICAS con la API SIMULADA (2026-11-30): una sola entrada en el menú y pestañas comunes
// arriba de cada página. No necesita la API ni la base (ver e2e/maqueta.js).
const { test, expect } = require("@playwright/test");
const { abrir } = require("./maqueta");

const PAGINAS = [
  ["analisis-mes.html", "Facturación del mes"],
  ["historicos.html", "Históricos"],
  ["ventas-estadisticas.html", "Ventas"],
  ["estadisticas-personal.html", "Personal"],
  ["reservas-estadisticas.html", "Reservas"],
];
const TEXTOS = PAGINAS.map(([, t]) => t);
const TODOS_LOS_MODULOS = ["estadisticas", "reservas", "personal", "caja", "stock", "facturas"];

test.describe("Estadísticas: pestañas y menú", () => {
  test("las cinco páginas muestran las mismas pestañas", async ({ page }) => {
    for (const [archivo, actual] of PAGINAS) {
      await abrir(page, archivo, { usuario: { modulos: TODOS_LOS_MODULOS } });
      const pestanas = page.locator("#pestanas-est a");
      await expect(pestanas, archivo).toHaveText(TEXTOS);
      const marcada = page.locator('#pestanas-est a[aria-current="page"]');
      await expect(marcada, archivo).toHaveCount(1);
      await expect(marcada, archivo).toHaveText(actual);
      await expect(marcada, archivo).toHaveAttribute("href", archivo);
    }
  });

  test("sin el módulo de reservas no hay pestaña Reservas", async ({ page }) => {
    await abrir(page, "analisis-mes.html", { usuario: { modulos: ["estadisticas", "personal"] } });
    await expect(page.locator("#pestanas-est a")).toHaveText(TEXTOS.slice(0, 4));
  });

  test("el menú tiene una sola entrada de estadísticas", async ({ page }) => {
    await abrir(page, "historicos.html", { usuario: { modulos: TODOS_LOS_MODULOS } });
    const entrada = page.locator('#sidebar-panel a[href="analisis-mes.html"]');
    await expect(entrada).toHaveCount(1);
    await expect(entrada).toHaveText(/Estadísticas/);
    await expect(entrada).toHaveClass(/active/);           // activa también en Históricos
    for (const [archivo] of PAGINAS.slice(1)) {
      await expect(page.locator(`#sidebar-panel a[href="${archivo}"]`)).toHaveCount(0);
    }
    await expect(page.locator('#sidebar-panel a[href="estadisticas.html"]')).toHaveCount(0);
  });
});
