// @ts-check
// HISTÓRICOS con la API SIMULADA (2026-11-30): el mapa de calor de mesas se filtra celda por
// celda y, además, por fila (una hora en todos los días) o por columna (todas las horas de un
// día) tocando su cabecera. No necesita la API ni la base (ver e2e/maqueta.js).
const { test, expect } = require("@playwright/test");
const { abrir } = require("./maqueta");

const celda = (dia, hora, total) => ({ dia, hora, total, ticket_prom: 100, facturado: total * 100,
  dur_prom: 60, n_dur: total, espera_prom: 10, espera_max: 20, n_esp: total });
const CALOR = [celda(0, 13, 5), celda(1, 13, 3), celda(0, 14, 2), celda(2, 20, 4)];
const R = { "/ventas/calor-mesas": CALOR };
// Cada celda con datos aparece en los 3 mapas (cierres, tiempo, espera).
const elegidas = (page) => page.locator("#hm-body .hm-cell.hm-sel");
const mapa1 = (page) => page.locator("#hm-body .hm-mapa").first();

test.describe("Históricos: mapa de calor de mesas", () => {
  test("una celda sola sigue andando", async ({ page }) => {
    await abrir(page, "historicos.html", { respuestas: R });
    await mapa1(page).locator('.hm-cell[data-cel="0-13"]').click();
    await expect(elegidas(page)).toHaveCount(3);
    await expect(page.locator("#hm-panel")).toContainText("Limpiar (1)");
  });

  test("tocar una hora elige esa fila en todos los días; otra vez la suelta", async ({ page }) => {
    await abrir(page, "historicos.html", { respuestas: R });
    const fila = mapa1(page).locator('[data-hm-hora="13"]');
    await fila.click();
    await expect(page.locator("#hm-panel")).toContainText("Limpiar (2)");      // lunes y martes 13 h
    await expect(elegidas(page)).toHaveCount(6);
    await expect(mapa1(page).locator('.hm-cell[data-cel="0-14"]')).not.toHaveClass(/hm-sel/);
    await fila.click();
    await expect(elegidas(page)).toHaveCount(0);
  });

  test("tocar un día elige toda la columna y se suma a lo elegido", async ({ page }) => {
    await abrir(page, "historicos.html", { respuestas: R });
    await mapa1(page).locator('.hm-cell[data-cel="2-20"]').click();
    await mapa1(page).locator('[data-hm-dia="0"]').click();                   // lunes: 13 h y 14 h
    await expect(page.locator("#hm-panel")).toContainText("Limpiar (3)");
    await expect(mapa1(page).locator('[data-hm-dia="0"]')).toHaveClass(/hm-cab-sel/);
  });

  test("con el teclado también (Enter sobre la cabecera)", async ({ page }) => {
    await abrir(page, "historicos.html", { respuestas: R });
    await mapa1(page).locator('[data-hm-hora="13"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#hm-panel")).toContainText("Limpiar (2)");
  });
});
