// @ts-check
// TÉRMINOS DANESES (2026-11-30): el producto se vende en Dinamarca y la web decía CUIT, IVA, DNI,
// "cargas sociales", "razón social" y "planilla" (los del dueño, que es argentino). Ahora dice
// CVR, moms, CPR-nummer, costos del empleador, nombre de la empresa y hoja de cálculo, también en
// castellano. Ver docs/superpowers/specs/2026-11-30-configuracion-y-estadisticas-design.md §6.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { abrir } = require("./maqueta");

// Siglas en mayúsculas (así no se confunden con nombres internos como `iva_pct`); el resto sin
// importar mayúsculas.
const ARGENTINOS = [/\b(CUIT|IVA|DNI)\b/, /cargas sociales|cargas soc\.|(con|sin|\+) cargas\b/i,
                    /raz[oó]n social/i, /\bplanillas?\b/i];
const encontrados = (texto) => ARGENTINOS.flatMap((re) => {
  const m = texto.match(new RegExp(re.source, re.flags + "g"));
  return m || [];
});

// Salarios lee `usuarios` de su resumen (a veces después de la ventana de errores de la maqueta,
// y el error caía en la página siguiente): con la lista vacía por defecto rompía. Forma real.
const RESPUESTAS = { "/salarios/resumen": { usuarios: [] } };
const PAGINAS = ["configuracion.html", "facturas.html", "usuarios.html", "salarios.html",
                 "importar-ventas.html", "analisis-mes.html"];

test.describe("Términos daneses", () => {
  test("no quedan términos argentinos a la vista", async ({ page }) => {
    for (const archivo of PAGINAS) {
      await abrir(page, archivo, { respuestas: RESPUESTAS });
      // Todo el texto de la página (también lo que está en una solapa o un modal cerrado) y los
      // textos de ayuda (placeholder / title); sin el código de los <script>.
      const texto = await page.evaluate(() => {
        const c = /** @type {HTMLElement} */ (document.body.cloneNode(true));
        c.querySelectorAll("script, style, noscript").forEach((n) => n.remove());
        const attrs = [...document.querySelectorAll("[placeholder], [title]")]
          .map((e) => (e.getAttribute("placeholder") || "") + " " + (e.getAttribute("title") || ""));
        return c.textContent + " " + attrs.join(" ");
      });
      expect(encontrados(texto), archivo).toEqual([]);
    }
  });

  test("ningún texto de la web usa términos argentinos", () => {
    // Los textos que arma el JavaScript (avisos, tarjetas que se pintan con datos) no se ven sin
    // datos reales: se revisa el código, salteando comentarios y las palabras clave del buscador
    // de Configuración (`data-claves`, que a propósito encuentran también el término viejo).
    const raiz = path.join(__dirname, "..");
    const malos = [];
    const revisar = (f) => {
      let enCssComentario = false;
      fs.readFileSync(f, "utf8").split(/\r?\n/).forEach((linea, i) => {
        const t = linea.trim();
        if (enCssComentario) { if (t.includes("*/")) enCssComentario = false; return; }
        if (t.startsWith("/*") && !t.includes("*/")) { enCssComentario = true; return; }
        if (/^(\/\/|\*|\/\*|<!--)/.test(t) || t.includes("data-claves=")) return;
        const codigo = t.replace(/\s\/\/\s.*$/, "");      // comentario al final de la línea
        for (const m of encontrados(codigo)) malos.push(`${path.relative(raiz, f)}:${i + 1}: ${m}`);
      });
    };
    const recorrer = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (["node_modules", "e2e", "docs", "vendor", ".git", ".superpowers", "tools", "portal",
             "test-results", "playwright-report"].includes(e.name)) continue;
        const p = path.join(d, e.name);
        if (e.isDirectory()) recorrer(p);
        else if (/\.(html|js)$/.test(e.name)) revisar(p);
      }
    };
    recorrer(raiz);
    expect(malos).toEqual([]);
  });
});
