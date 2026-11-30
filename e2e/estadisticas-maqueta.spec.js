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
// Ventas pinta la rentabilidad apenas carga: con la lista vacía por defecto de la maqueta leería
// `undefined.ingresos_neto` (según cuánto tarde, dentro o fuera de la ventana de errores).
const RESPUESTAS = {
  "/ventas/rentabilidad": { resumen: { ingresos_neto: 0, ingresos_inc: 0, ganancia_bruta: 0, food_cost_pct: null,
                                       unidades: 0, n_con_receta: 0, n_productos: 0 }, productos: [] },
};

test.describe("Estadísticas: pestañas y menú", () => {
  test("las cinco páginas muestran las mismas pestañas", async ({ page }) => {
    for (const [archivo, actual] of PAGINAS) {
      await abrir(page, archivo, { respuestas: RESPUESTAS, usuario: { modulos: TODOS_LOS_MODULOS } });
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

// ── Tarea 8: Facturación del mes = Resumen + Análisis de mes ─────────────────────
test.describe("Estadísticas: Facturación del mes", () => {
  test("estadisticas.html lleva a Facturación del mes", async ({ page }) => {
    await abrir(page, "estadisticas.html?x=1");
    await expect(page).toHaveURL(/\/analisis-mes\.html\?x=1$/);
    await expect(page.locator(".page-header h2")).toHaveText("📊 Facturación del mes");
  });

  test("Facturación del mes no repite tarjetas", async ({ page }) => {
    await abrir(page, "analisis-mes.html");
    const titulos = await page.locator(".section-title:visible, .bill-label:visible").allInnerTexts();
    const vistos = new Set();
    const repetidos = titulos.map((t) => t.trim()).filter((t) => t && (vistos.has(t) || !vistos.add(t)));
    expect(titulos.length).toBeGreaterThan(3);
    expect(repetidos).toEqual([]);
  });

  test("Gastos vs Ventas sólo en Históricos", async ({ page }) => {
    await abrir(page, "analisis-mes.html");
    await expect(page.getByText("Gastos vs Ventas")).toHaveCount(0);
    await abrir(page, "historicos.html");
    await expect(page.getByText("Gastos vs Ventas")).toHaveCount(1);
  });
});

// ── El módulo se llama como la entrada del menú (pedido del dueño, 2026-11-30) ───────
test("la consola del super-admin llama Estadísticas al módulo", async ({ page }) => {
  await abrir(page, "restaurantes.html", { rol: "superadmin" });
  // @ts-ignore — constante de restaurantes.html
  const label = await page.evaluate(() => MODULOS_DEF.find((m) => m.key === "estadisticas").label);
  expect(label).toMatch(/^Estadísticas \(/);
  expect(label).not.toContain("Facturación y");
});
