/* Bloque de seguridad de cada página (hardening caso 6, 2026-11-27) — ÚNICA FUENTE.
 *
 *   node tools/seguridad.js              (reporte, no escribe)
 *   node tools/seguridad.js --escribir   (inserta / actualiza el bloque en todas las páginas)
 *   node tools/seguridad.js --verificar  (sale 1 si algo no cumple; lo corre el deploy de Pages)
 *
 * GitHub Pages no deja mandar encabezados, así que la protección va DENTRO de cada página, al
 * principio del <head> (antes de cualquier script o estilo, o no los cubre):
 *
 *   A. Content-Security-Policy: código sólo de este sitio (sin eval), datos sólo a nuestra API y
 *      Cloudinary, imágenes nuestras / de Cloudinary, fuentes de Google, formularios sólo acá,
 *      sin plugins. Un código metido en una página no puede traer código de afuera ni mandar la
 *      sesión a otro servidor por fetch / imagen / formulario.
 *   B. Anti-recuadro (sólo páginas del PANEL): si otro sitio muestra la página dentro de un
 *      iframe, se esconde e intenta salir. Las PUBLICAS (reserva, takeaway, términos,
 *      privacidad) quedan sin esto: el restaurante las mete en su propia web.
 *   C. Aviso de bloqueos: lo que la regla frena se reporta a POST /seguridad/csp (una vez por
 *      recurso y página, sin el query string). Se ve en la consola del super-admin → Seguridad.
 *
 * ⚠ PÁGINA NUEVA: correr `node tools/seguridad.js --escribir` (por defecto es del PANEL). Si no,
 *   el deploy de Pages FALLA: `--verificar` corre antes de publicar. Ver CLAUDE.md §36.
 * ⚠ Al cambiar de dominio o de API: actualizar API y DOMINIOS acá, `--escribir`, y ALLOWED_ORIGINS.
 * ⚠ Mensajes y código sin dependencias: corre con el node del runner de GitHub.
 */
const fs = require("fs");
const path = require("path");

const RAIZ = path.resolve(__dirname, "..");
const API = "https://restaurante-backend-production-459b.up.railway.app";
const NUBE_ARCHIVOS = "https://res.cloudinary.com";
// Desarrollo: la web servida en localhost habla con la API local (ver API_URL en js/api.js).
// Es la máquina del propio usuario: no sirve para sacar datos afuera.
const LOCAL = "http://127.0.0.1:8000 http://localhost:8000";

// Las que el restaurante puede insertar en su propia web (iframe): sin anti-recuadro.
const PUBLICAS = new Set(["reserva.html", "takeaway.html", "terminos.html", "privacidad.html"]);
// Páginas fuera de la raíz que también se publican.
const EXTRA = ["portal/index.html"];

const CSP = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",                      // sin 'unsafe-eval' a propósito
    // Sin Google Fonts (hardening caso 13): las fuentes van en vendor/fuentes-*. Cargarlas de
    // Google mandaba la IP de cada visitante; una página que lo vuelva a hacer queda bloqueada
    // y el humo del deploy (tools/humo-ci.js) frena la publicación.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' data: blob: ${API} ${NUBE_ARCHIVOS} ${LOCAL}`,
    `media-src 'self' blob: ${API} ${NUBE_ARCHIVOS} ${LOCAL}`,
    `connect-src 'self' ${API} ${NUBE_ARCHIVOS} ${LOCAL}`,
    `frame-src 'self' blob: data: ${API} ${NUBE_ARCHIVOS} ${LOCAL}`,
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'",
].join("; ");

// C + B en un solo script, sin dependencias (corre antes que api.js).
function script(conRecuadro) {
    const reporte =
        "var h=location.hostname,api=(h==='localhost'||h==='127.0.0.1')?'http://127.0.0.1:8000':'" + API + "',v={};" +
        "document.addEventListener('securitypolicyviolation',function(e){" +
        "var b=String(e.blockedURI||'').split('?')[0].slice(0,300),k=e.effectiveDirective+'|'+b;if(v[k])return;v[k]=1;" +
        "try{navigator.sendBeacon(api+'/seguridad/csp',JSON.stringify({pagina:location.pathname,directiva:e.effectiveDirective," +
        "bloqueado:b,fuente:String(e.sourceFile||'').split('?')[0].slice(0,300),linea:e.lineNumber||0}));}catch(_){}});";
    const recuadro =
        "if(window.top!==window.self){var m=false;try{m=window.top.location.origin===location.origin;}catch(_){}" +
        "if(!m){document.documentElement.style.display='none';try{window.top.location=location.href;}catch(_){}}}";
    return `<script id="seguridad-boot">(function(){${reporte}${conRecuadro ? recuadro : ""}})();</script>`;
}

const INICIO = "<!-- seguridad:inicio (hardening caso 6: lo escribe tools/seguridad.js, NO editar a mano) -->";
const FIN = "<!-- seguridad:fin -->";

function bloque(rel) {
    const conRecuadro = !PUBLICAS.has(path.basename(rel));
    return `${INICIO}\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n${script(conRecuadro)}\n${FIN}`;
}

function paginas() {
    const raiz = fs.readdirSync(RAIZ).filter((f) => f.endsWith(".html"));
    return raiz.concat(EXTRA.filter((f) => fs.existsSync(path.join(RAIZ, f))));
}

function aplicar(texto, rel) {
    const b = bloque(rel);
    const re = new RegExp(INICIO.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\\s\\S]*?" + FIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (re.test(texto)) return texto.replace(re, b);
    // Justo después del <meta charset>: tiene que ir ANTES de cualquier script o estilo.
    const m = texto.match(/<meta\s+charset=["']?[^"'>]+["']?\s*\/?>/i);
    if (!m) throw new Error(`${rel}: no tiene <meta charset> (el bloque va justo después)`);
    const i = m.index + m[0].length;
    return texto.slice(0, i) + "\n" + b + texto.slice(i);
}

// ── Reglas que tiene que cumplir CUALQUIER página (también las nuevas) ──
function problemas(texto, rel) {
    const p = [];
    if (!texto.includes(bloque(rel))) p.push("le falta el bloque de seguridad (o está viejo): correr `node tools/seguridad.js --escribir`");
    const iBloque = texto.indexOf(INICIO);
    const iPrimerRecurso = texto.search(/<script(?![^>]*id="seguridad-boot")|<link\s|<style/i);
    if (iBloque >= 0 && iPrimerRecurso >= 0 && iPrimerRecurso < iBloque)
        p.push("hay un script/estilo ANTES del bloque de seguridad (no queda cubierto)");
    // Caso 5: nada de código de terceros.
    const ext = texto.match(/<script[^>]+src=["']https?:\/\/[^"']+/gi) || [];
    ext.forEach((s) => p.push("carga código de afuera (" + s.replace(/.*src=["']/i, "") + "): copiarlo a vendor/"));
    const dyn = texto.match(/\.src\s*=\s*['"`]https?:\/\/[^'"`]+\.m?js/gi) || [];
    dyn.forEach((s) => p.push("carga código de afuera desde JS (" + s + "): copiarlo a vendor/"));
    // Caso 4: un campo de contraseña NUEVA tiene que avisar la regla (js/claves.js).
    if (/autocomplete=["']new-password["']/i.test(texto) && !/src=["']js\/claves\.js["']/.test(texto))
        p.push("pide una contraseña nueva sin js/claves.js (regla del caso 4)");
    return p;
}

const modo = process.argv.includes("--escribir") ? "escribir" : process.argv.includes("--verificar") ? "verificar" : "reporte";
let fallas = 0, cambios = 0;
for (const rel of paginas()) {
    const f = path.join(RAIZ, rel);
    let t = fs.readFileSync(f, "utf8");
    if (modo === "escribir") {
        const n = aplicar(t, rel);
        if (n !== t) { fs.writeFileSync(f, n, "utf8"); cambios++; t = n; }
    }
    const p = problemas(t, rel);
    if (p.length) {
        fallas++;
        console.log(`✗ ${rel}${PUBLICAS.has(path.basename(rel)) ? " (pública)" : ""}`);
        p.forEach((x) => console.log("    - " + x));
    } else if (modo !== "verificar") {
        console.log(`✓ ${rel}${PUBLICAS.has(path.basename(rel)) ? " (pública: sin anti-recuadro)" : ""}`);
    }
}
// Código de afuera también en los .js propios.
for (const js of fs.readdirSync(path.join(RAIZ, "js")).filter((f) => f.endsWith(".js"))) {
    const t = fs.readFileSync(path.join(RAIZ, "js", js), "utf8");
    const dyn = t.match(/\.src\s*=\s*['"`]https?:\/\/[^'"`]+\.m?js/gi) || [];
    if (dyn.length) { fallas++; console.log(`✗ js/${js}: carga código de afuera: ${dyn.join(", ")}`); }
}
if (modo === "escribir") console.log(`\n${cambios} páginas actualizadas.`);
if (fallas) {
    console.log(`\n${fallas} con problemas. Ver tools/seguridad.js y CLAUDE.md §36 (restaurante-api).`);
    process.exit(1);
}
console.log(modo === "verificar" ? "Seguridad de las páginas: OK" : "\nTodo en regla.");
