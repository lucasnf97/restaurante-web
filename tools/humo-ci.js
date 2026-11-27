#!/usr/bin/env node
// Humo del control de cambios (hardening caso 10, 2026-11-27). Corre en el deploy de Pages ANTES
// de publicar (.github/workflows/deploy-pages.yml) y frena la publicación si alguna página:
//   · tiene un error de JavaScript al cargar: SyntaxError (por ejemplo un `const` repetido entre
//     api.js y el script de la página, que la deja en blanco) o ReferenceError (una función que
//     no existe);
//   · pide un archivo PROPIO que no existe (un .js/.css/imagen renombrado o borrado);
//   · choca con su protección (un bloqueo de la CSP, caso 6).
// No necesita la API ni la base: todo pedido a la API se contesta con una lista vacía, así que
// los errores que sólo aparecen con datos (TypeError) no cuentan. Lo que depende de datos reales
// lo cubre e2e/ (humo.spec.js) contra la API local.
//
// Toma TODAS las páginas (*.html de la raíz y del Portal): una página nueva entra sola.
// Uso: node tools/humo-ci.js        (usa Google Chrome; en GitHub ya viene instalado)
"use strict";
const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("@playwright/test");

const RAIZ = path.resolve(__dirname, "..");
const PUBLICAS = new Set(["index.html", "terminos.html", "privacidad.html", "restablecer.html",
                          "reserva.html", "takeaway.html", "portal/index.html"]);
const ROL = { "restaurantes.html": "superadmin", "cadena.html": "gerente_cadena",
              "cadena-personal.html": "gerente_cadena" };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
                ".json": "application/json", ".webmanifest": "application/manifest+json",
                ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
                ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff",
                ".map": "application/json", ".txt": "text/plain; charset=utf-8" };
// Errores que rompen la página por sí mismos, con o sin datos.
const GRAVE = /SyntaxError|ReferenceError|has already been declared|is not defined/;

function paginas() {
    const raiz = fs.readdirSync(RAIZ).filter((f) => f.endsWith(".html"));
    const portal = fs.existsSync(path.join(RAIZ, "portal"))
        ? fs.readdirSync(path.join(RAIZ, "portal")).filter((f) => f.endsWith(".html")).map((f) => "portal/" + f)
        : [];
    return raiz.concat(portal).sort();
}

function servir() {
    const srv = http.createServer((req, res) => {
        let rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
        if (!rel || rel.endsWith("/")) rel += "index.html";
        const f = path.resolve(RAIZ, rel);
        if (!f.startsWith(RAIZ) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
            res.writeHead(404); res.end(); return;
        }
        res.writeHead(200, { "Content-Type": TIPOS[path.extname(f).toLowerCase()] || "application/octet-stream" });
        fs.createReadStream(f).pipe(res);
    });
    return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
}

function tokenFalso(rol) {
    const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    return b({ alg: "HS256", typ: "JWT" }) + "." +
           b({ sub: "humo", rol, schema: "r_humo", exp: Math.floor(Date.now() / 1000) + 3600 }) + ".firma-falsa";
}

(async () => {
    const srv = await servir();
    const origen = `http://127.0.0.1:${srv.address().port}`;
    const nav = await chromium.launch({ channel: "chrome" });
    const problemas = [];
    for (const pag of paginas()) {
        const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
        if (!PUBLICAS.has(pag)) {
            const rol = ROL[pag] || "admin";
            await ctx.addInitScript(({ t, rol }) => {
                if (window.top !== window) return;
                localStorage.setItem("token", t);
                localStorage.setItem("user", JSON.stringify({ id: 1, username: "humo", rol, nombre_display: "humo" }));
            }, { t: tokenFalso(rol), rol });
        }
        // Todo lo que no es del sitio: la API se contesta vacía; lo demás (fuentes…) se corta.
        await ctx.route((url) => !url.href.startsWith(origen), (r) => {
            const u = r.request().url();
            if (/^https?:\/\/(127\.0\.0\.1:8000|[^/]*railway\.app)\//.test(u)) {
                return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
            }
            return r.abort();
        });
        const p = await ctx.newPage();
        const de = [];
        p.on("pageerror", (e) => { const m = String(e && e.message || e); if (GRAVE.test(m)) de.push("JS: " + m.slice(0, 200)); });
        p.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) de.push("CSP: " + m.text().slice(0, 200)); });
        p.on("response", (r) => {
            if (r.url().startsWith(origen) && r.status() === 404 && !/favicon\.ico$/.test(r.url())) {
                de.push("Falta el archivo: " + r.url().slice(origen.length));
            }
        });
        try {
            await p.goto(`${origen}/${pag}`, { waitUntil: "load", timeout: 30000 });
            await p.waitForTimeout(700);
        } catch (e) {
            de.push("No cargó: " + String(e.message || e).split("\n")[0]);
        }
        await ctx.close();
        console.log((de.length ? "FALLA " : "ok    ") + pag);
        for (const d of [...new Set(de)]) { console.log("       " + d); problemas.push(pag + ": " + d); }
    }
    await nav.close();
    srv.close();
    if (problemas.length) {
        console.error(`\n${problemas.length} problema(s): la web NO se publica hasta arreglarlos.`);
        process.exit(1);
    }
    console.log("\nHumo: todas las páginas cargan sin errores.");
})().catch((e) => { console.error(e); process.exit(2); });
