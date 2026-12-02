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

// ── Tarea 3: un dato, un campo ───────────────────────────────────────────────────
test.describe("Configuración: un dato, un campo", () => {
  test("guardar la empresa completa el ticket (CVR y dirección)", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: DK, hash: "#skat" });
    await page.fill("#l-cuit", "12345678");
    await page.fill("#l-calle", "Vesterbrogade");
    await page.fill("#l-numero", "12");
    await page.fill("#l-piso", "");
    await page.fill("#l-cp", "1620");
    await page.fill("#l-ciudad", "København V");
    await page.selectOption("#l-pais", "DK");
    await expect(page.locator("#l-local-igual")).toBeChecked();
    await page.locator("#sec-empresa .btn-save").first().click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/config/negocio").length).toBeGreaterThan(0);
    const put = pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/config/negocio").pop();
    expect(put.cuerpo.legal_cuit).toBe("12345678");
    expect(put.cuerpo.neg_cuit).toBe("12345678");
    expect(put.cuerpo.neg_direccion).toBe("Vesterbrogade 12, 1620 København V");
  });

  test("el nombre y el logo están una sola vez", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: DK });
    await expect(page.locator("#neg-nombre")).toHaveCount(0);
    await expect(page.locator("#sec-negocio")).toHaveCount(0);
    await expect(page.locator("#r-nombre")).toHaveCount(1);
  });

  test("el teléfono del local se guarda con el restaurante", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: DK });
    await page.fill("#r-telefono", "+45 12 34 56 78");
    await page.locator("#sec-restaurante .btn-save").first().click();
    await expect.poll(() => pedidos.some((p) => p.ruta === "/config/negocio" && p.cuerpo
      && p.cuerpo.neg_telefono === "+45 12 34 56 78")).toBe(true);
  });
});

// ── Tarea 4: guía de Skat y moms/moneda para Dinamarca ───────────────────────────
const PROVEEDORES = [
  { key: "manual", nombre: "Sin integrar", integrado: false, campos: [] },
  { key: "simulado", nombre: "Datáfono de prueba", integrado: true, campos: [] },
  { key: "rest_generico", nombre: "Genérico REST", integrado: true, campos: [] },
];
const DIARIO_OK = { identidad_completa: true, activo: false, habilitado: true, clave_maestra: true,
                    certificado: { vencido: false, cvr: "12345678", vence: "2027-12-31", dias: 390 } };
const SKAT_OK = { ...DK, "/fiscal/diario": DIARIO_OK, "/datafono/proveedores": PROVEEDORES,
                  "/datafono/config": { proveedor: "rest_generico", config: {} },
                  "/puestos": [{ id: 1, register_id: "9999A-01-ABC", nombre: "Caja", baja_en: null }] };

test.describe("Configuración: Ventas y Skat", () => {
  test("Dinamarca con todo bien: moms fijo y guía en verde", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: SKAT_OK, hash: "#skat" });
    const pasos = page.locator("#skat-guia [data-paso]");
    await expect(pasos).toHaveCount(5);
    await expect.poll(() => pasos.evaluateAll((els) => els.map((e) => e.dataset.estado)))
      .toEqual(["ok", "ok", "ok", "ok", "ok"]);
    await expect(page.locator("#moms-dk")).toContainText("25");
    await expect(page.locator("#moms-dk")).toContainText("DKK");
    await expect(page.locator("#imp-pct")).toBeHidden();
    await expect(page.locator("#btn-moms-dk")).toBeHidden();
  });

  test("Dinamarca con 21 % y euros: botón para corregir", async ({ page }) => {
    const sis = { ...CONFIG_DK.sistema, impuesto_pct: 21, moneda_codigo: "EUR", moneda_simbolo: "€" };
    const { pedidos } = await abrir(page, "configuracion.html", {
      respuestas: { ...SKAT_OK, "/config/sistema": sis }, hash: "#skat" });
    await expect(page.locator('#skat-guia [data-paso="moms"]')).toHaveAttribute("data-estado", "falta");
    await page.locator("#btn-moms-dk").click();
    await expect.poll(() => pedidos.some((p) => p.metodo === "PUT" && p.ruta === "/config/sistema"
      && p.cuerpo.impuesto_pct === 25 && p.cuerpo.impuesto_nombre === "Moms"
      && p.cuerpo.moneda_codigo === "DKK")).toBe(true);
  });

  test("sin datáfono integrado el paso de pagos falta", async ({ page }) => {
    await abrir(page, "configuracion.html", {
      respuestas: { ...SKAT_OK, "/datafono/config": { proveedor: "simulado", config: {} } }, hash: "#skat" });
    await expect(page.locator('#skat-guia [data-paso="pagos"]')).toHaveAttribute("data-estado", "falta");
  });

  test("otro país: sin guía y con los impuestos editables", async ({ page }) => {
    const sis = { ...CONFIG_DK.sistema, legal_pais: "AR", impuesto_pct: 21, moneda_codigo: "ARS" };
    const fiscal = { ...CONFIG_DK.fiscal, pais: "AR", aplica_dk: false, completa: false };
    await abrir(page, "configuracion.html", {
      respuestas: { ...SKAT_OK, "/config/sistema": sis, "/config/fiscal": fiscal }, hash: "#skat" });
    await expect(page.locator("#sec-guia")).toBeHidden();
    await expect(page.locator('#cfg-indice [data-grupo="skat"]')).toContainText("Ventas e impuestos");
    await expect(page.locator("#moms-dk")).toBeHidden();
    await page.locator("#modo-config").check();
    await expect(page.locator("#imp-efectivo")).toBeEditable();
  });
});

// ── Tarea 5: buscador de ajustes ─────────────────────────────────────────────────
test.describe("Configuración: buscador", () => {
  test("buscar certificado lleva a Ventas y Skat", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: SKAT_OK });
    await page.fill("#cfg-buscar", "certificado");
    const primero = page.locator("#cfg-resultados [data-tarjeta]").first();
    await expect(primero).toBeVisible();
    await primero.click();
    await expect(page.locator("#grupo-skat")).toBeVisible();
    await expect(page.locator("#sec-skat")).toBeInViewport();
  });

  test("buscar zona encuentra la zona horaria (sin tildes ni mayúsculas)", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: SKAT_OK });
    await page.fill("#cfg-buscar", "ZONA");
    await expect(page.locator("#cfg-resultados")).toContainText("Zona horaria y cierre del día");
    await page.fill("#cfg-buscar", "nomina");
    await expect(page.locator("#cfg-resultados")).toContainText("Período de nómina");
  });

  test("buscar sin resultados lo dice", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: SKAT_OK });
    await page.fill("#cfg-buscar", "xyzzy");
    await expect(page.locator("#cfg-resultados")).toContainText("Sin resultados");
  });
});

// ── Tarea 6: los avisos nombran el camino nuevo ──────────────────────────────────
const fs = require("fs");
const path = require("path");
const GRUPOS = ["El restaurante", "Ventas y Skat", "Personal", "Accesos", "Pantallas", "Datos"];

test.describe("Configuración: los avisos llevan al lugar", () => {
  test("los avisos de la caja llevan a Ventas y Skat", async ({ page }) => {
    await abrir(page, "caja.html");
    const textos = await page.evaluate(() => [
      // @ts-ignore — función global de caja.html
      textoAvisoFiscal({ vencido: true }),
      // @ts-ignore
      textoAvisoFiscal({ dias: 10, vence: "2026-12-10T00:00:00Z" }),
    ]);
    for (const t of textos) expect(t).toContain("Configuración → Ventas y Skat → Registro de ventas (Skat)");
  });

  test("ningún texto de la web nombra un camino viejo de Configuración", () => {
    const raiz = path.join(__dirname, "..");
    const malos = [];
    const revisar = (f) => {
      const s = fs.readFileSync(f, "utf8");
      for (const m of s.matchAll(/Configuración →(.{0,40})/g)) {
        const resto = m[1].trim();
        if (!GRUPOS.some((g) => resto.startsWith(g))) malos.push(`${path.relative(raiz, f)}: ${m[0]}`);
      }
      for (const m of s.matchAll(/Configuración (legal|de negocio|del negocio)[^.\n]{0,30}/g)) {
        malos.push(`${path.relative(raiz, f)}: ${m[0]}`);                 // nombres viejos de tarjetas
      }
      if (/configuracion\.html#(dashboard|roles|corte|legal|impuestos|facturacion)\b/.test(s)) {
        malos.push(`${path.relative(raiz, f)}: ancla vieja`);
      }
    };
    const recorrer = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (["node_modules", "e2e", "docs", "vendor", ".git", ".superpowers", "tools"].includes(e.name)) continue;
        const p = path.join(d, e.name);
        if (e.isDirectory()) recorrer(p);
        else if (/\.(html|js)$/.test(e.name)) revisar(p);
      }
    };
    recorrer(raiz);
    expect(malos).toEqual([]);
  });
});

// ── Cambios sin guardar (pedido del dueño, 2026-11-30) ──────────────────────────────
// Si hay un cambio sin guardar y la persona toca otra tarjeta, cambia de grupo o se va de la
// página: «Tenés cambios sin guardar. ¿Deseás aplicar los cambios?» → Ok / No / Volver.
const CON_TEL = { ...DK, "/config/sistema": { ...CONFIG_DK.sistema, neg_telefono: "+45 11 22 33 44" } };
const cartel = (page) => page.locator("#csg-fondo");
const putsNegocio = (pedidos) => pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/config/negocio");

test.describe("Configuración: cambios sin guardar", () => {
  test("tocar otra tarjeta pregunta; Volver te deja donde estabas", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.click("#corte-hora");
    await expect(cartel(page)).toBeVisible();
    await expect(cartel(page)).toContainText("Tenés cambios sin guardar");
    await expect(cartel(page).locator("button")).toHaveText(["Ok", "No", "Volver"]);
    await cartel(page).getByRole("button", { name: "Volver" }).click();
    await expect(cartel(page)).toBeHidden();
    await expect(page.locator("#corte-hora")).not.toBeFocused();
    await expect(page.locator("#r-telefono")).toHaveValue("+45 99 99 99 99");
    expect(putsNegocio(pedidos)).toEqual([]);
  });

  test("Ok guarda y sigue al otro grupo", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await cartel(page).getByRole("button", { name: "Ok" }).click();
    await expect(page.locator("#grupo-personal")).toBeVisible();
    await expect.poll(() => putsNegocio(pedidos).map((p) => p.cuerpo.neg_telefono)).toEqual(["+45 99 99 99 99"]);
    await page.locator('#cfg-indice [data-grupo="restaurante"]').click();      // ya guardado: no pregunta
    await expect(cartel(page)).toBeHidden();
    await expect(page.locator("#grupo-restaurante")).toBeVisible();
  });

  test("No descarta, sigue y deja lo guardado", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await cartel(page).getByRole("button", { name: "No" }).click();
    await expect(page.locator("#grupo-personal")).toBeVisible();
    await page.locator('#cfg-indice [data-grupo="restaurante"]').click();
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    expect(putsNegocio(pedidos)).toEqual([]);
  });

  test("irse a otra página pregunta; Volver se queda", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.click("#sidebar-home");
    await expect(cartel(page)).toBeVisible();
    await cartel(page).getByRole("button", { name: "Volver" }).click();
    await expect(page).toHaveURL(/configuracion\.html/);
  });

  test("sin cambios no pregunta (también si se vuelve al valor de antes)", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.click("#r-telefono");
    await page.click("#corte-hora");
    await page.fill("#r-telefono", "+45 99");
    await page.fill("#r-telefono", "+45 11 22 33 44");
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await expect(page.locator("#grupo-personal")).toBeVisible();
    await expect(cartel(page)).toBeHidden();
  });

  test("con Tab o un desplegable de otra tarjeta también pregunta", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.focus("#corte-hora");                        // como llegar con Tab
    await expect(cartel(page)).toBeVisible();
    await page.keyboard.press("Escape");                     // Esc = Volver
    await expect(cartel(page)).toBeHidden();
    await expect(page.locator("#r-telefono")).toBeFocused();
    await page.locator("#cfg-zona").click();                 // un desplegable de otra tarjeta
    await expect(cartel(page)).toBeVisible();
    await cartel(page).getByRole("button", { name: "No" }).click();
    await expect(page.locator("#cfg-zona")).toBeFocused();   // sigue a donde iba
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
  });

  test("un interruptor también es un cambio; hacer clic en un campo no", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.click("#r-nombre");                           // sólo entrar al campo
    await page.click("#corte-hora");
    await expect(cartel(page)).toBeHidden();
    await page.locator("label.toggle-row", { hasText: "Cerrar fichajes activos" }).click();
    await page.click("#r-telefono");
    await expect(cartel(page)).toBeVisible();
  });

  test("roles: cambiar de rol con cambios usa el mismo cartel", async ({ page }) => {
    const ROLES = [
      { id: 1, nombre: "Mozo", descripcion: "", permisos: {}, es_sistema: false, pantalla_default: "dashboard" },
      { id: 2, nombre: "Cocina", descripcion: "", permisos: {}, es_sistema: false, pantalla_default: "dashboard" },
    ];
    await abrir(page, "configuracion.html", { respuestas: { ...CON_TEL, "/roles": ROLES }, hash: "#accesos" });
    await page.locator(".role-item", { hasText: "Mozo" }).click();
    await page.fill("#re-nombre", "Mozo de salón");
    await page.locator(".role-item", { hasText: "Cocina" }).click();
    await expect(cartel(page)).toBeVisible();
    await cartel(page).getByRole("button", { name: "Volver" }).click();
    await expect(page.locator("#re-nombre")).toHaveValue("Mozo de salón");
  });

  test("roles: Ok guarda el rol y pasa al que tocaste", async ({ page }) => {
    const ROLES = [
      { id: 1, nombre: "Mozo", descripcion: "", permisos: {}, es_sistema: false, pantalla_default: "dashboard" },
      { id: 2, nombre: "Cocina", descripcion: "", permisos: {}, es_sistema: false, pantalla_default: "dashboard" },
    ];
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: { ...CON_TEL, "/roles": ROLES }, hash: "#accesos" });
    await page.locator(".role-item", { hasText: "Mozo" }).click();
    await page.fill("#re-nombre", "Mozo de salón");
    await page.locator(".role-item", { hasText: "Cocina" }).click();
    await cartel(page).getByRole("button", { name: "Ok" }).click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "PATCH" && p.ruta === "/roles/1")
      .map((p) => p.cuerpo.nombre)).toEqual(["Mozo de salón"]);
    await expect(page.locator("#re-nombre")).toHaveValue("Cocina");
    await expect(cartel(page)).toBeHidden();
  });
});

// ── Hallazgos de la revisión independiente (2026-11-30) ─────────────────────────────
test.describe("Configuración: cartel de cambios sin guardar (casos de la revisión)", () => {
  const PLAT = { ...CON_TEL, "/plataformas": [], "/plataformas/conexiones": [] };

  test("Cancelar una plataforma nueva no deja cambios pendientes", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: PLAT, hash: "#skat" });
    await page.click("#pl-agregar");
    await page.fill("#pl-nombre", "Wolt");
    await page.locator("#pl-form button", { hasText: "Cancelar" }).click();
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await expect(page.locator("#grupo-personal")).toBeVisible();
    await expect(cartel(page)).toBeHidden();
    expect(pedidos.filter((p) => p.metodo === "POST" && p.ruta === "/plataformas")).toEqual([]);
  });

  test("cerrar «+ Agregar tasa» sin agregar no deja cambios pendientes", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL, hash: "#skat" });
    await page.locator("#moneda-block button", { hasText: "+ Agregar tasa" }).click();
    await page.fill("#ta-tasa", "0.13");
    await page.locator("#tasa-add-row .btn-tasa-cancel").click();
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await expect(page.locator("#grupo-personal")).toBeVisible();
    await expect(cartel(page)).toBeHidden();
  });

  test("lo que tocaste en otra tarjeta al aparecer el cartel queda vigilado", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.locator("label.toggle-row", { hasText: "Cerrar fichajes activos" }).click();
    await cartel(page).getByRole("button", { name: "Ok" }).click();
    await expect(page.locator("#corte-cierra-fichajes")).toBeChecked();
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await expect(cartel(page)).toBeVisible();                     // pregunta por el interruptor
    await expect(cartel(page)).toContainText("Zona horaria y cierre del día");
  });

  test("cerrar sesión con cambios: un solo cartel, y No sale sin otra pregunta", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.click("#sidebar-toggle");                          // el botón vive en el menú
    await page.locator("#sidebar-panel .btn-logout").click();
    await expect(cartel(page)).toBeVisible();
    await cartel(page).getByRole("button", { name: "No" }).click();
    await expect(page).toHaveURL(/index\.html/);
  });

  test("guardado lento: el cartel espera «Guardando…» y no guarda dos veces", async ({ page }) => {
    let n = 0;
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await page.route(/\/config\/negocio$/, async (r) => {
      n++; await new Promise((res) => setTimeout(res, 1500));
      return r.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.locator('#cfg-indice [data-grupo="personal"]').click();
    await cartel(page).getByRole("button", { name: "Ok" }).click();
    await expect(cartel(page)).toContainText("Guardando");
    await page.mouse.click(5, 5);                                 // impaciente: otro clic
    await expect(page.locator("#grupo-personal")).toBeVisible({ timeout: 6000 });
    await expect(cartel(page)).toBeHidden();
    expect(n).toBe(1);
  });

  test("Enter en el buscador también pregunta, y el cartel dice qué parte", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: CON_TEL });
    await expect(page.locator("#r-telefono")).toHaveValue("+45 11 22 33 44");
    await page.fill("#r-telefono", "+45 99 99 99 99");
    await page.fill("#cfg-buscar", "nomina");
    await page.press("#cfg-buscar", "Enter");
    await expect(cartel(page)).toBeVisible();
    await expect(cartel(page)).toContainText("Datos del Restaurante");
    await page.waitForTimeout(300);                                // el mismo Enter no elige nada
    await expect(cartel(page)).toBeVisible();
    await expect(page.locator("#r-telefono")).toHaveValue("+45 99 99 99 99");
  });
});

test.describe("Configuración: otros hallazgos de la revisión", () => {
  test("guía: un local oficial sin iniciar el registro tiene el último paso en falta", async ({ page }) => {
    const diario = { identidad_completa: true, activo: false, es_demo: false, habilitado: true, clave_maestra: true,
                     puede_iniciar: true, certificado: { vencido: false, cvr: "12345678", vence: "2027-12-31", dias: 390 } };
    await abrir(page, "configuracion.html", { hash: "#skat", respuestas: { ...DK, "/fiscal/diario": diario,
      "/datafono/config": { proveedor: "flatpay" }, "/puestos": [{ id: 1, baja_en: null }] } });
    const paso = page.locator('#skat-guia [data-paso="certificado"]');
    await expect(paso).toHaveAttribute("data-estado", "falta");
    await expect(paso).toContainText("Falta iniciar el registro de ventas");
  });

  test("otro país: el nombre del impuesto se carga y se guarda (y la hora de corte 0 se respeta)", async ({ page }) => {
    const sis = { ...CONFIG_DK.sistema, legal_pais: "ES", impuesto_nombre: "IVA", impuesto_pct: 21,
                  moneda_codigo: "EUR", hora_corte_turno: 0 };
    const fiscal = { ...CONFIG_DK.fiscal, pais: "ES", aplica_dk: false };
    const { pedidos } = await abrir(page, "configuracion.html",
      { respuestas: { ...DK, "/config/sistema": sis, "/config/fiscal": fiscal }, hash: "#skat" });
    await expect(page.locator("#imp-nombre")).toHaveValue("IVA");
    await page.fill("#imp-nombre", "VAT");
    await page.locator("#impuestos-block .btn-save").click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/config/sistema")
      .map((p) => [p.cuerpo.impuesto_nombre, p.cuerpo.hora_corte_turno])).toEqual([["VAT", 0]]);
  });

  test("guardar el período de nómina no pasa la hora de corte de 0 a 6", async ({ page }) => {
    const sis = { ...CONFIG_DK.sistema, hora_corte_turno: 0 };
    const { pedidos } = await abrir(page, "configuracion.html",
      { respuestas: { ...DK, "/config/sistema": sis }, hash: "#personal" });
    await page.fill("#fact-dia", "5");
    await page.locator("#sec-periodo .btn-save").click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/config/sistema")
      .map((p) => p.cuerpo.hora_corte_turno)).toEqual([0]);
  });

  test("celular: Ventas y Skat sin desborde horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await abrir(page, "configuracion.html", { respuestas: SKAT_OK, hash: "#skat" });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(m.sw).toBeLessThanOrEqual(m.iw);
  });
});

// ── Flatpay (2026-12-02): código, terminales con nombre y «Probar conexión» ────────────────
const FLATPAY = {
  key: "flatpay", nombre: "Flatpay (terminal de tarjeta)", integrado: true, elige_dispositivo: true,
  devoluciones: true, verificable: true,
  campos: [
    { key: "guid", label: "Código de Flatpay (GUID)", tipo: "password", requerido: true },
    { key: "idioma", label: "Idioma de la terminal", tipo: "select", default: "da_DK",
      opciones: [{ v: "da_DK", l: "Danés" }, { v: "en_GB", l: "Inglés" }] },
    { key: "terminales", label: "Terminales", tipo: "terminales", default: [] },
  ],
};
const PROBAR_OK = {
  ok: true, api: true, mensaje: "Conexión correcta: 2 terminal(es), 1 conectada(s).",
  terminales: [{ id: "111", nombre: "Terminal 111", conectado: true },
               { id: "222", nombre: "Terminal 222", conectado: false }],
};
const fp = (config = {}, probar = PROBAR_OK) => ({
  ...SKAT_OK, "/datafono/proveedores": [...PROVEEDORES, FLATPAY], "/datafono/probar": probar,
  "/datafono/config": { proveedor: "flatpay", compartido: false,
                        config: { guid: "__GUARDADO__", idioma: "da_DK", terminales: [], ...config } },
});

test.describe("Configuración: Flatpay", () => {
  test("código enmascarado, sin cobro de prueba y con «Probar conexión»", async ({ page }) => {
    await abrir(page, "configuracion.html", { respuestas: fp(), hash: "#skat" });
    await expect(page.locator("#df-c-guid")).toHaveAttribute("type", "password");
    await expect(page.locator("#df-c-guid")).toHaveValue("__GUARDADO__");
    await expect(page.locator("#df-probar-conexion")).toBeVisible();
    await expect(page.locator("#df-probar")).toBeHidden();
    await expect(page.locator("#df-compartido-wrap")).toBeHidden();
  });

  test("«Probar conexión» lista las terminales; se nombran y se guardan", async ({ page }) => {
    const { pedidos } = await abrir(page, "configuracion.html", { respuestas: fp(), hash: "#skat" });
    await page.locator("#df-probar-conexion").click();
    const filas = page.locator("#df-terminales [data-terminal]");
    await expect(filas).toHaveCount(2);
    await expect(filas.nth(0)).toContainText("111");
    await expect(filas.nth(0)).toContainText("Conectada");
    await expect(filas.nth(1)).toContainText("Desconectada");
    await expect(page.locator("#df-estado")).toContainText("Conexión correcta");
    const probar = pedidos.find((p) => p.ruta === "/datafono/probar");
    expect(probar.cuerpo.proveedor).toBe("flatpay");
    expect(probar.cuerpo.config.guid).toBe("__GUARDADO__");
    await filas.nth(0).locator("input").fill("Barra");
    await filas.nth(1).locator("input").fill("Terraza");
    await page.locator("#pd-tarjeta .btn-primary").click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/datafono/config").length)
      .toBe(1);
    const put = pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/datafono/config").pop();
    expect(put.cuerpo.proveedor).toBe("flatpay");
    expect(put.cuerpo.config.guid).toBe("__GUARDADO__");
    expect(put.cuerpo.config.idioma).toBe("da_DK");
    expect(put.cuerpo.config.terminales).toEqual([{ id: "111", nombre: "Barra" }, { id: "222", nombre: "Terraza" }]);
  });

  test("las terminales ya nombradas se ven al abrir", async ({ page }) => {
    await abrir(page, "configuracion.html",
      { respuestas: fp({ terminales: [{ id: "111", nombre: "Barra" }] }), hash: "#skat" });
    const filas = page.locator("#df-terminales [data-terminal]");
    await expect(filas).toHaveCount(1);
    await expect(filas.nth(0).locator("input")).toHaveValue("Barra");
  });

  test("si Flatpay no devuelve terminales reconocibles: muestra la forma y se carga una a mano", async ({ page }) => {
    // Revisión I1: la forma de /socket/terminals no está documentada; sin esto no había cómo cobrar.
    const { pedidos } = await abrir(page, "configuracion.html", { hash: "#skat", respuestas: fp({}, {
      ok: false, api: true, terminales: [],
      forma: { guid: "texto", lista: ["lista de 1", { codigo: "texto" }] },
      mensaje: "El código funciona, pero Flatpay no devolvió ninguna terminal." }) });
    await page.locator("#df-probar-conexion").click();
    await expect(page.locator("#df-forma")).toContainText("lista");
    await page.fill("#df-term-nueva", "1850767075");
    await page.locator("#df-term-agregar").click();
    await expect(page.locator('#df-terminales [data-terminal="1850767075"]')).toHaveCount(1);
    await page.locator('#df-terminales [data-terminal="1850767075"] input').fill("Barra");
    await page.locator("#pd-tarjeta .btn-primary").click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/datafono/config").length)
      .toBe(1);
    const put = pedidos.filter((p) => p.metodo === "PUT" && p.ruta === "/datafono/config").pop();
    expect(put.cuerpo.config.terminales).toEqual([{ id: "1850767075", nombre: "Barra" }]);
  });

  test("sin conexión con Flatpay muestra el mensaje", async ({ page }) => {
    await abrir(page, "configuracion.html", { hash: "#skat", respuestas: fp({}, {
      ok: false, api: false, terminales: [],
      mensaje: "Flatpay no responde. Revisá la conexión a internet y probá de nuevo en un rato." }) });
    await page.locator("#df-probar-conexion").click();
    await expect(page.locator("#df-estado")).toContainText("Flatpay no responde");
    await expect(page.locator("#df-terminales [data-terminal]")).toHaveCount(0);
  });
});
