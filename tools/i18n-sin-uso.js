/* Traducciones que ningún código usa (2026-11-30).
 *
 *   node tools/i18n-sin-uso.js            → lista las claves sin uso (sale 1 si hay)
 *   node tools/i18n-sin-uso.js --borrar   → las borra de los diccionarios
 *
 * La clave de cada traducción es el texto en castellano (js/i18n.js). Una clave "se usa" si su
 * texto aparece en el código de la web o de la API (de ahí salen los mensajes que la web
 * traduce). Es CONSERVADOR: ante la duda la da por usada (texto muy corto, frase partida con "+",
 * con emoji adelante…). Lo que se arma por partes y no se puede encontrar entero va en ARMADAS.
 * Un diccionario que ninguna página carga se informa entero.
 *
 * ⚠ Antes de borrar a mano, comparar `node tools/extraer-i18n.js <página>` antes y después: si
 *   una clave borrada se usaba, aparece ahí como texto sin traducir.
 */
const fs = require("fs");
const path = require("path");

const WEB = path.resolve(__dirname, "..");
const API = path.resolve(WEB, "..", "restaurante-api", "app");
const SALTAR = new Set(["node_modules", "vendor", "e2e", "docs", "tools", "test-results", "playwright-report",
                        ".git", ".superpowers", "i18n"]);

// Frases que el código arma por partes ('Todos los ' + dia, "Confianza " + nivel + ": {0}."): no
// aparecen enteras en ningún archivo, pero se usan.
const ARMADAS = new Set([
  "Todos los lunes", "Todos los martes", "Todos los miércoles", "Todos los jueves", "Todos los viernes",
  "Todos los sábados", "Todos los domingos",                              // reservas.html (bloqueos)
  "Confianza alta: {0}.", "Confianza media: {0}.", "Confianza baja: {0}.",  // js/metricas.js
  "Resultado (parcial)",                                                   // analisis-mes.html
  "Sin consumos de Take Away.", "Sin consumos en el local.",               // clientes.html
  "Factura actualizada: {0}.", "Registrado: {0}.", "Ya cargada — {0}",      // facturas.html
  "¿Eliminar la factura?",                                                 // facturas.html
]);

function archivos(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SALTAR.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) archivos(p, ext, out);
    else if (ext.test(e.name)) out.push(p);
  }
  return out;
}
const norm = (s) => s
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, "&")
  .replace(/\\(["'`])/g, "$1").replace(/\\n/g, " ").replace(/\s+/g, " ");

/** Líneas del diccionario base de js/i18n.js (`var D = { … };`). */
function rangoBase(lineas) {
  const ini = lineas.findIndex((l) => /^\s*var D = \{/.test(l));
  const fin = lineas.findIndex((l, i) => i > ini && /^\s*\};\s*$/.test(l));
  return [ini, fin];
}

function corpus() {
  // Sin el código de la API al lado, las claves que sólo traducen mensajes de la API parecerían
  // sin uso (y --borrar las borraría): mejor no correr.
  if (!fs.existsSync(API)) throw new Error(`No encuentro la API en ${API}: hace falta para saber qué se usa.`);
  let c = "";
  for (const f of archivos(WEB, /\.(html|js)$/)) {
    let t = fs.readFileSync(f, "utf8");
    if (path.relative(WEB, f).replace(/\\/g, "/") === "js/i18n.js") {
      const ls = t.split(/\r?\n/), [ini, fin] = rangoBase(ls);
      t = ls.slice(0, ini).concat(ls.slice(fin + 1)).join("\n");
    }
    c += "\n" + norm(t);
  }
  for (const f of archivos(API, /\.py$/)) c += "\n" + norm(fs.readFileSync(f, "utf8"));
  return c;
}

function seUsa(k, c) {
  if (ARMADAS.has(k)) return true;
  const frags = k.split(/\{\w+\}/).map((x) => norm(x).trim()).filter(Boolean);
  if (!frags.length) return true;
  const largo = frags.sort((a, b) => b.length - a.length)[0];
  if (largo.replace(/[^A-Za-zÀ-ÿ]/g, "").length < 4) return true;          // muy corto: no se sabe
  if (c.includes(largo)) return true;
  if (largo.length > 24 && (c.includes(largo.slice(0, 20)) || c.includes(largo.slice(-20)))) return true;
  const sin = largo.replace(/^[^A-Za-zÀ-ÿ¿¡0-9"'(]+/, "");                // sin el emoji del principio
  return sin !== largo && sin.length >= 4 && c.includes(sin);
}

/** → { claves: [{archivo, linea, clave}], diccionarios: [archivo] } (lo que no usa nadie). */
function buscar() {
  const c = corpus();
  const paginas = archivos(WEB, /\.html$/).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const dicc = ["js/i18n.js", ...fs.readdirSync(path.join(WEB, "js/i18n")).map((f) => "js/i18n/" + f)];
  const claves = [], diccionarios = [];
  for (const rel of dicc) {
    if (rel !== "js/i18n.js" && !paginas.includes(rel)) { diccionarios.push(rel); continue; }
    const ls = fs.readFileSync(path.join(WEB, rel), "utf8").split(/\r?\n/);
    const [ini, fin] = rel === "js/i18n.js" ? rangoBase(ls) : [0, ls.length];
    for (let i = ini; i < fin; i++) {
      const m = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*\[.*\],?\s*$/.exec(ls[i]);
      if (!m) continue;
      const clave = JSON.parse(m[1]);
      if (!seUsa(clave, c)) claves.push({ archivo: rel, linea: i + 1, clave });
    }
  }
  return { claves, diccionarios };
}

function borrar({ claves, diccionarios }) {
  const porArchivo = {};
  for (const x of claves) (porArchivo[x.archivo] = porArchivo[x.archivo] || new Set()).add(x.linea);
  for (const [rel, lineas] of Object.entries(porArchivo)) {
    const p = path.join(WEB, rel);
    const t = fs.readFileSync(p, "utf8");
    const nl = t.includes("\r\n") ? "\r\n" : "\n";
    fs.writeFileSync(p, t.split(/\r?\n/).filter((_, i) => !lineas.has(i + 1)).join(nl));
  }
  for (const rel of diccionarios) fs.unlinkSync(path.join(WEB, rel));
}

module.exports = { buscar, ARMADAS };

if (require.main === module) {
  const r = buscar();
  for (const x of r.claves) console.log(`${x.archivo}:${x.linea}  ${x.clave.slice(0, 100)}`);
  for (const d of r.diccionarios) console.log(`${d}  (ninguna página lo carga)`);
  if (process.argv.includes("--borrar")) {
    borrar(r);
    console.log(`Borradas: ${r.claves.length} claves y ${r.diccionarios.length} diccionario(s).`);
  } else {
    console.log(r.claves.length || r.diccionarios.length
      ? `${r.claves.length} claves y ${r.diccionarios.length} diccionario(s) sin uso.`
      : "Todas las traducciones se usan.");
    process.exitCode = r.claves.length || r.diccionarios.length ? 1 : 0;
  }
}
