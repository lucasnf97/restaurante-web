// @ts-check
// CAJA con la API SIMULADA (Flatpay, 2026-12-02): la lista de «cobros con tarjeta sin resolver»
// y el cierre de caja con control (409 COBROS_TARJETA_SIN_RESOLVER). Sin API ni base: nada de
// esto toca una caja de verdad (ver e2e/maqueta.js).
const { test, expect } = require("@playwright/test");
const { abrir } = require("./maqueta");

const SIN_RESOLVER = [
  { id: 7, tipo: "venta", estado: "aprobado", monto: 125.5, propina: 15, pedido_id: 42, dispositivo: "111",
    creado_en: "2026-12-02T19:00:00+00:00", detalle: "Visa 0043", marca: "Visa", pan: "************0043",
    motivo: "sin_pago" },
  { id: 8, tipo: "devolucion", estado: "aprobado", monto: 60, propina: 0, pedido_id: null, dispositivo: "222",
    creado_en: "2026-12-02T19:05:00+00:00", detalle: null, marca: "Mastercard", pan: "************1234",
    motivo: "sin_registrar" },
  { id: 9, tipo: "venta", estado: "pendiente", monto: 30, propina: 0, pedido_id: 43, dispositivo: "111",
    creado_en: "2026-12-02T19:10:00+00:00", detalle: null, marca: null, pan: null, motivo: "pendiente" },
];
const ABIERTA = {
  "/caja/estado": { abierta: true, abierta_por: "dueno", ts_apertura: "2026-12-02T10:00:00+00:00" },
  "/caja/arqueo": { efectivo_esperado: 100, saldo_objetivo: 100, retiro_sugerido: 0 },
  "/caja/resumen/hoy": { pedidos_cobrados: 0, total_hoy: 0 },
};
const CERRADA_OK = { mensaje: "Caja cerrada", cierre_id: 5, total: 0, informes_z: [],
                     arqueo: { retirado_cierre: 0, efectivo_contado: 100, diferencia: 0 } };

/** Contesta los diálogos en orden: un texto para un prompt, `false` para cancelar, `undefined`
 *  para aceptar tal cual. Devuelve los mensajes que se vieron. */
function dialogos(page, respuestas) {
  const vistos = [];
  page.on("dialog", async (d) => {
    vistos.push(d.message());
    const r = respuestas.shift();
    if (r === false) await d.dismiss();
    else if (d.type() === "prompt") await d.accept(r === undefined ? d.defaultValue() : r);
    else await d.accept();
  });
  return vistos;
}

test.describe("Caja: cobros con tarjeta sin resolver", () => {
  test("sin nada pendiente la tarjeta no se ve", async ({ page }) => {
    await abrir(page, "caja.html", { respuestas: { ...ABIERTA, "/datafono/sin-resolver": [] } });
    await expect(page.locator("#estado-pill")).toContainText("ABIERTA");
    await expect(page.locator("#df-sin-resolver")).toBeHidden();
  });

  test("la lista se ve con sus acciones", async ({ page }) => {
    await abrir(page, "caja.html", { respuestas: { ...ABIERTA, "/datafono/sin-resolver": SIN_RESOLVER } });
    const filas = page.locator("#df-sin-resolver [data-op]");
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(0)).toContainText("125");
    await expect(filas.nth(0)).toContainText("0043");
    await expect(filas.nth(0).getByRole("button", { name: /Revisado/ })).toBeVisible();
    await expect(filas.nth(1).getByRole("button", { name: /Registrar/ })).toBeVisible();
    // Una devolución real se registra, no se «da por revisada» (revisión M4).
    await expect(filas.nth(1).getByRole("button", { name: /Revisado/ })).toHaveCount(0);
    await expect(filas.nth(2).getByRole("button", { name: /Revisado|Registrar|perdida/ })).toHaveCount(0);
  });

  test("una pendiente vieja se puede dar por perdida con un motivo", async ({ page }) => {
    // Revisión I2: una pendiente que Flatpay nunca resuelve trababa la terminal y el cierre.
    const vieja = { ...SIN_RESOLVER[2], id: 10, minutos: 15 };
    const { pedidos } = await abrir(page, "caja.html", { respuestas: {
      ...ABIERTA, "/datafono/sin-resolver": [SIN_RESOLVER[2], vieja],
      "/datafono/operaciones/10/dar-por-perdida": { mensaje: "Dada por perdida" } } });
    await expect(page.locator('#df-sin-resolver [data-op="9"]').getByRole("button", { name: /perdida/ }))
      .toHaveCount(0);
    dialogos(page, ["La terminal se apagó a mitad del cobro", undefined]);
    await page.locator('#df-sin-resolver [data-op="10"]').getByRole("button", { name: /perdida/ }).click();
    await expect.poll(() => pedidos.filter((p) => p.ruta === "/datafono/operaciones/10/dar-por-perdida")
      .map((p) => p.cuerpo.motivo)).toEqual(["La terminal se apagó a mitad del cobro"]);
  });

  test("«Registrar» registra la devolución con un toque", async ({ page }) => {
    const { pedidos } = await abrir(page, "caja.html", { respuestas: {
      ...ABIERTA, "/datafono/sin-resolver": SIN_RESOLVER,
      "/datafono/operaciones/8/registrar-devolucion": { refund_id: 3, numero_txt: "R-0003", total: 60 } } });
    const vistos = dialogos(page, [undefined]);
    await page.locator('#df-sin-resolver [data-op="8"]').getByRole("button", { name: /Registrar/ }).click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "POST"
      && p.ruta === "/datafono/operaciones/8/registrar-devolucion").length).toBe(1);
    await expect.poll(() => vistos.join(" ")).toContain("R-0003");
  });

  test("«Revisado» exige el motivo", async ({ page }) => {
    const { pedidos } = await abrir(page, "caja.html", { respuestas: {
      ...ABIERTA, "/datafono/sin-resolver": SIN_RESOLVER, "/datafono/operaciones/7/revisado": { mensaje: "ok" } } });
    const vistos = dialogos(page, ["ok", undefined, "Se cobró en efectivo y se devolvió"]);
    const boton = page.locator('#df-sin-resolver [data-op="7"]').getByRole("button", { name: /Revisado/ });
    await boton.click();
    await expect.poll(() => vistos.join(" ")).toContain("5 letras");
    await boton.click();
    await expect.poll(() => pedidos.filter((p) => p.ruta === "/datafono/operaciones/7/revisado")
      .map((p) => p.cuerpo.motivo)).toEqual(["Se cobró en efectivo y se devolvió"]);
  });
});

const conControl = (extra = {}) => ({
  ...ABIERTA, "/datafono/sin-resolver": SIN_RESOLVER, ...extra,
  "/caja/cerrar": (req) => (req.cuerpo && req.cuerpo.forzar_motivo) ? CERRADA_OK : {
    __estado: 409, cuerpo: { detail: {
      codigo: "COBROS_TARJETA_SIN_RESOLVER", operaciones: SIN_RESOLVER,
      mensaje: "Hay cobros con tarjeta sin resolver. Resolvelos antes de cerrar la caja." } } },
});

test.describe("Caja: cierre con cobros con tarjeta sin resolver", () => {
  test("el gerente ve la lista y cierra igual con el motivo", async ({ page }) => {
    const { pedidos } = await abrir(page, "caja.html", { respuestas: conControl() });
    // retiro (tal cual) → quedó esa cantidad → motivo para cerrar igual → caja cerrada
    const vistos = dialogos(page, [undefined, undefined, "Lo reviso mañana con Flatpay", undefined]);
    await expect(page.locator("#btn-cerrar")).toBeEnabled();
    await page.locator("#btn-cerrar").click();
    await expect.poll(() => pedidos.filter((p) => p.ruta === "/caja/cerrar").length).toBe(2);
    const cierres = pedidos.filter((p) => p.ruta === "/caja/cerrar");
    expect(cierres[0].cuerpo.forzar_motivo).toBeUndefined();
    expect(cierres[1].cuerpo.forzar_motivo).toBe("Lo reviso mañana con Flatpay");
    expect(cierres[1].cuerpo.efectivo_contado).toBe(cierres[0].cuerpo.efectivo_contado);
    const aviso = vistos.find((m) => m.includes("sin resolver")) || "";
    expect(aviso).toContain("125");
    await expect.poll(() => vistos.join(" ")).toContain("Caja cerrada");
  });

  test("quien no es gerente no puede cerrar igual", async ({ page }) => {
    const { pedidos } = await abrir(page, "caja.html", { respuestas: conControl(), rol: "empleado",
                                                         usuario: { gestion_caja: true } });
    const vistos = dialogos(page, [undefined, undefined, undefined]);
    await page.locator("#btn-cerrar").click();
    await expect.poll(() => vistos.join(" ")).toContain("gerente");
    await page.waitForTimeout(300);
    expect(pedidos.filter((p) => p.ruta === "/caja/cerrar").length).toBe(1);
  });
});
