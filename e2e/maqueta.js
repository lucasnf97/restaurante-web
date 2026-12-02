// @ts-check
// PÁGINAS CON LA API SIMULADA (2026-11-30). Desde el hardening caso 3 la base de producción no
// acepta conexiones desde afuera, así que las pruebas que necesitan la API local (e2e/sesion.js)
// no corren en la PC. Éstas sí: cada pedido a la API se contesta acá, sin red ni base.
//
//   const { abrir, CONFIG_DK } = require("./maqueta");
//   const { pedidos } = await abrir(page, "configuracion.html", {
//     respuestas: { "/config/sistema": CONFIG_DK.sistema }, rol: "admin", hash: "#skat" });
//
// - `respuestas`: ruta SIN query → objeto, o función (pedido) => objeto. Lo que no esté: [] a los
//   GET y {} al resto (como el humo de Pages, tools/humo-ci.js). Un error se contesta con
//   `{ __estado: 409, cuerpo: { detail: ... } }`.
// - `pedidos`: cada pedido que hizo la página ({ metodo, ruta, cuerpo }), para comprobar lo que
//   manda al guardar.
// - Un error de JavaScript en la página hace fallar la prueba (si no, un script roto se ve como
//   "no encontré el botón").
const { expect } = require("@playwright/test");

const API = /^https?:\/\/(127\.0\.0\.1:8000|localhost:8000|[^/]*railway\.app)\//;

function tokenFalso(rol) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return b({ alg: "HS256", typ: "JWT" }) + "." +
    b({ sub: "maqueta", rol, schema: "r_maqueta", exp: Math.floor(Date.now() / 1000) + 3600 }) +
    ".firma-falsa";
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {string} archivo
 * @param {{respuestas?: Record<string, any>, rol?: string, hash?: string, usuario?: Record<string, any>}} [op]
 */
async function abrir(page, archivo, { respuestas = {}, rol = "admin", hash = "", usuario = {} } = {}) {
  const pedidos = [];
  const errores = [];
  page.on("pageerror", (e) => errores.push(String(e && e.message || e)));
  await page.addInitScript(({ t, u }) => {
    if (window.top !== window) return;
    localStorage.setItem("token", t);
    localStorage.setItem("user", JSON.stringify(u));
  }, { t: tokenFalso(rol), u: { id: 1, username: "maqueta", rol, nombre_display: "Maqueta", ...usuario } });
  await page.route((url) => API.test(url.href), async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const ruta = url.pathname.replace(/\/+$/, "") || "/";
    let cuerpo = null;
    try { cuerpo = req.postDataJSON(); } catch (e) { cuerpo = req.postData(); }
    pedidos.push({ metodo: req.method(), ruta, query: url.search, cuerpo });
    let r0 = respuestas[ruta] ?? respuestas[ruta + "/"];
    if (typeof r0 === "function") r0 = r0({ metodo: req.method(), ruta, query: url.search, cuerpo });
    const body = r0 !== undefined ? r0 : (req.method() === "GET" ? [] : {});
    // Una respuesta de error: { __estado: 409, cuerpo: { detail: ... } }.
    if (body && typeof body === "object" && body.__estado) {
      return r.fulfill({ status: body.__estado, contentType: "application/json",
                         body: JSON.stringify(body.cuerpo || {}) });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  // Lo que no es la API ni el sitio (fuentes, CDN): se corta.
  await page.route((url) => !API.test(url.href) && !url.href.startsWith("http://127.0.0.1:5500"),
    (r) => r.abort());
  await page.goto(`/${archivo}${hash}`);
  await page.waitForLoadState("load");
  page.once("close", () => {});
  // Que la prueba falle si la página tiró un error de JavaScript al cargar.
  await expect.poll(() => errores, { timeout: 1500 }).toEqual([]);
  return { pedidos, errores };
}

// Un restaurante danés con todo cargado: moms 25 %, coronas, zona de Copenhague, CVR.
const CONFIG_DK = {
  sistema: {
    moneda_codigo: "DKK", moneda_simbolo: "kr.", moneda_nombre: "Dansk krone", tasas_cambio: {},
    impuesto_pct: 25, impuesto_nombre: "Moms", modo_impositivo: "predeterminado",
    zona_horaria: "Europe/Copenhagen", hora_corte_turno: 6,
    corte_cierra_fichajes: false, corte_cierra_caja: false, dia_inicio_periodo: 1,
    neg_nombre: "Breto", legal_razon: "Breto ApS", legal_cuit: "12345678", legal_pais: "DK",
  },
  fiscal: {
    pais: "DK", aplica_dk: true, completa: true, faltan: [], cvr: "12345678", razon: "Breto ApS",
    direccion_legal: { calle: "Vesterbrogade", numero: "12", piso: "", cp: "1620", ciudad: "København V", pais: "DK" },
    local_igual_legal: true,
  },
};

module.exports = { abrir, tokenFalso, CONFIG_DK };
