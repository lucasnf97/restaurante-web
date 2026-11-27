// Verificación en dos pasos (hardening caso 7, 2026-11-27) — componente ÚNICO de la web.
// Lo usan configuracion-usuario.html (dueño y gerentes) y restaurantes.html (super-admin, pestaña
// Seguridad). Las reglas viven en la API (restaurante-api/app/segundo_factor.py):
//   - OPCIONAL, sólo para dueño, gerentes y super-admin (a otro rol la API le da 403 → no se muestra).
//   - Activar: contraseña → QR (se dibuja ACÁ, en el navegador: el secreto nunca va a un servicio
//     de QR externo) → un código de la app → 10 códigos de respaldo que se muestran UNA vez.
//   - Desactivar o renovar los códigos: contraseña + un código.
// Requiere api.js. El QR sale de vendor/ (sin CDN, caso 5).
(function () {
    "use strict";
    var QR_SRC = "vendor/qrcodejs-1.0.0/qrcode.min.js";
    function tr(s, v) { return (typeof window._t === "function") ? window._t(s, v) : s; }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function cargarQr() {
        if (window.QRCode) return Promise.resolve();
        return new Promise(function (ok, mal) {
            var s = document.createElement("script");
            s.src = QR_SRC; s.onload = ok; s.onerror = function () { mal(new Error("QR")); };
            document.head.appendChild(s);
        });
    }
    function estilos() {
        if (document.getElementById("sf-estilos")) return;
        var st = document.createElement("style");
        st.id = "sf-estilos";
        st.textContent =
            ".sf-sub{font-size:13px;color:var(--tx-3,#6b7280);margin:-4px 0 12px;line-height:1.5}" +
            ".sf-estado{font-size:14px;margin-bottom:12px}" +
            ".sf-estado b{color:var(--ok-tx,#16a34a)}" +
            ".sf-paso{font-size:13.5px;font-weight:600;margin:12px 0 6px}" +
            ".sf-qr{display:inline-block;padding:10px;background:#fff;border-radius:8px;border:1px solid var(--bd,#e5e7eb)}" +
            ".sf-clave{font-family:Consolas,monospace;font-size:13px;letter-spacing:1px;word-break:break-all;" +
            "background:var(--sup-2,#f8fafc);border:1px solid var(--bd,#e5e7eb);border-radius:6px;padding:6px 8px;margin-top:6px}" +
            ".sf-codigos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 18px;font-family:Consolas,monospace;" +
            "font-size:15px;letter-spacing:1px;background:var(--sup-2,#f8fafc);border:1px solid var(--bd,#e5e7eb);" +
            "border-radius:8px;padding:12px 16px;margin:8px 0;max-width:360px}" +
            ".sf-fila{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}" +
            ".sf-msg{font-size:13px;margin-top:8px;min-height:1em}" +
            ".sf-msg.err{color:var(--pel-tx-2,#dc2626)}.sf-msg.ok{color:var(--ok-tx,#16a34a)}" +
            ".sf-campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;max-width:520px}";
        document.head.appendChild(st);
    }

    function SegundoFactor(cont) { this.cont = cont; }

    SegundoFactor.prototype.msg = function (texto, ok) {
        var m = this.cont.querySelector(".sf-msg");
        if (m) { m.textContent = texto || ""; m.className = "sf-msg " + (ok ? "ok" : "err"); }
    };
    SegundoFactor.prototype.val = function (cls) {
        var el = this.cont.querySelector("." + cls);
        return el ? el.value.trim() : "";
    };
    SegundoFactor.prototype.cabecera = function () {
        return "<h3>🛡️ " + esc(tr("Verificación en dos pasos")) + "</h3>" +
            "<div class=\"sf-sub\">" + esc(tr("Además de la contraseña, al entrar a la web, al Portal o a la consola te pide un código de 6 números de una app del celular (Google Authenticator, Microsoft Authenticator u otra). Es opcional. Los terminales del local no lo piden.")) + "</div>";
    };
    SegundoFactor.prototype.campos = function (conCodigo) {
        return "<div class=\"sf-campos\">" +
            "<div class=\"field\"><label>" + esc(tr("Tu contraseña")) + "</label>" +
            "<input type=\"password\" class=\"sf-pass\" autocomplete=\"current-password\"></div>" +
            (conCodigo ? "<div class=\"field\"><label>" + esc(tr("Código de la app o de respaldo")) + "</label>" +
                "<input type=\"text\" class=\"sf-cod\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"12\"></div>" : "") +
            "</div>";
    };

    SegundoFactor.prototype.cargar = async function () {
        var est;
        try { est = await api.get("/2fa"); }
        catch (e) { this.cont.style.display = "none"; return false; }     // no es para este usuario
        this.cont.style.display = "";
        this.est = est;
        if (est.activo) this.pintarActiva(); else this.pintarInactiva();
        return true;
    };

    SegundoFactor.prototype.pintarInactiva = function () {
        var self = this;
        this.cont.innerHTML = this.cabecera() +
            "<div class=\"sf-estado\">" + esc(tr("No está activa.")) + "</div>" + this.campos(false) +
            "<div class=\"sf-fila\"><button class=\"btn btn-primary sf-activar\">" + esc(tr("Activar")) + "</button></div>" +
            "<div class=\"sf-msg\"></div>";
        this.cont.querySelector(".sf-activar").onclick = function () { self.iniciar(); };
    };

    SegundoFactor.prototype.iniciar = async function () {
        var self = this, pass = this.val("sf-pass");
        if (!pass) { this.msg(tr("Escribí tu contraseña para confirmar que sos vos.")); return; }
        var r;
        try { r = await api.post("/2fa/iniciar", { password: pass }); }
        catch (e) { this.msg(tr("Error: {0}", { 0: e.message })); return; }
        var grupos = r.secreto.replace(/(.{4})/g, "$1 ").trim();
        this.cont.innerHTML = this.cabecera() +
            "<div class=\"sf-paso\">1. " + esc(tr("Escaneá este código con la app del celular")) + "</div>" +
            "<div class=\"sf-qr\"></div>" +
            "<div style=\"font-size:12.5px;color:var(--tx-3,#6b7280);margin-top:8px;\">" + esc(tr("¿No podés escanearlo? Escribí esta clave en la app:")) + "</div>" +
            "<div class=\"sf-clave\">" + esc(grupos) + "</div>" +
            "<div class=\"sf-paso\">2. " + esc(tr("Escribí el código de 6 números que muestra la app")) + "</div>" +
            "<div class=\"sf-campos\"><div class=\"field\"><input type=\"text\" class=\"sf-cod\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"6\" placeholder=\"123456\"></div></div>" +
            "<div class=\"sf-fila\"><button class=\"btn btn-primary sf-confirmar\">" + esc(tr("Confirmar")) + "</button>" +
            "<button class=\"btn btn-secondary sf-cancelar\">" + esc(tr("Cancelar")) + "</button></div>" +
            "<div class=\"sf-msg\"></div>";
        try {
            await cargarQr();
            new QRCode(this.cont.querySelector(".sf-qr"), { text: r.uri, width: 176, height: 176,
                correctLevel: QRCode.CorrectLevel.M });
        } catch (e) { this.cont.querySelector(".sf-qr").textContent = tr("No se pudo dibujar el QR: usá la clave de abajo."); }
        this.cont.querySelector(".sf-confirmar").onclick = function () { self.confirmar(); };
        this.cont.querySelector(".sf-cancelar").onclick = function () { self.cargar(); };
        var c = this.cont.querySelector(".sf-cod");
        c.onkeydown = function (ev) { if (ev.key === "Enter") self.confirmar(); };
        c.focus();
    };

    SegundoFactor.prototype.confirmar = async function () {
        var cod = this.val("sf-cod");
        if (!/^\d{6}$/.test(cod.replace(/\s/g, ""))) { this.msg(tr("El código son 6 números.")); return; }
        var r;
        try { r = await api.post("/2fa/confirmar", { codigo: cod }); }
        catch (e) { this.msg(tr("Error: {0}", { 0: e.message })); return; }
        this.mostrarCodigos(r.codigos_respaldo, tr("La verificación en dos pasos quedó activa."));
    };

    SegundoFactor.prototype.mostrarCodigos = function (codigos, titulo) {
        var self = this;
        this.cont.innerHTML = this.cabecera() +
            "<div class=\"sf-estado\"><b>✓ " + esc(titulo) + "</b></div>" +
            "<div style=\"font-size:13.5px;\">" + esc(tr("Guardá estos códigos de respaldo en un lugar seguro. Cada uno sirve UNA vez para entrar si no tenés el celular. No se van a volver a mostrar.")) + "</div>" +
            "<div class=\"sf-codigos\">" + codigos.map(function (c) { return "<div>" + esc(c) + "</div>"; }).join("") + "</div>" +
            "<div class=\"sf-fila\"><button class=\"btn btn-secondary sf-copiar\">" + esc(tr("Copiar los códigos")) + "</button>" +
            "<button class=\"btn btn-primary sf-listo\">" + esc(tr("Listo, ya los guardé")) + "</button></div>" +
            "<div class=\"sf-msg\"></div>";
        this.cont.querySelector(".sf-copiar").onclick = function () {
            try { navigator.clipboard.writeText(codigos.join("\n")); self.msg(tr("Copiados ✓"), true); }
            catch (e) { self.msg(tr("No se pudo copiar: anotalos a mano.")); }
        };
        this.cont.querySelector(".sf-listo").onclick = function () { self.cargar(); };
    };

    SegundoFactor.prototype.pintarActiva = function () {
        var self = this, n = this.est.codigos_restantes;
        this.cont.innerHTML = this.cabecera() +
            "<div class=\"sf-estado\"><b>✓ " + esc(tr("Activa.")) + "</b> " +
            esc(tr("Te quedan {0} códigos de respaldo.", { 0: n })) + "</div>" +
            this.campos(true) +
            "<div class=\"sf-fila\"><button class=\"btn btn-secondary sf-nuevos\">" + esc(tr("Códigos de respaldo nuevos")) + "</button>" +
            "<button class=\"btn btn-secondary sf-desactivar\">" + esc(tr("Desactivar")) + "</button></div>" +
            "<div class=\"sf-msg\"></div>";
        this.cont.querySelector(".sf-nuevos").onclick = function () { self.accion("/2fa/respaldo"); };
        this.cont.querySelector(".sf-desactivar").onclick = function () { self.accion("/2fa/desactivar"); };
    };

    SegundoFactor.prototype.accion = async function (ruta) {
        var pass = this.val("sf-pass"), cod = this.val("sf-cod");
        if (!pass || !cod) { this.msg(tr("Escribí tu contraseña y un código de la app (o de respaldo).")); return; }
        if (ruta === "/2fa/desactivar" &&
            !confirm(tr("¿Desactivar la verificación en dos pasos? Vas a entrar sólo con la contraseña."))) return;
        var r;
        try { r = await api.post(ruta, { password: pass, codigo: cod }); }
        catch (e) { this.msg(tr("Error: {0}", { 0: e.message })); return; }
        if (r.codigos_respaldo) this.mostrarCodigos(r.codigos_respaldo, tr("Códigos de respaldo nuevos (los anteriores ya no sirven)."));
        else this.cargar();
    };

    // Monta el componente en `cont` (un .card vacío). Devuelve false si no es para este usuario.
    window.SegundoFactor = {
        montar: function (cont) { estilos(); var sf = new SegundoFactor(cont); return sf.cargar(); }
    };
})();
