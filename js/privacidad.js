// Datos personales (RGPD): exportar y anonimizar — hardening caso 11 (2026-11-27). Componente
// ÚNICO: lo usan clientes.html (ficha del cliente) y usuarios.html (ficha del usuario).
// La API (restaurante-api/app/routers/privacidad.py) decide qué se borra; acá sólo se pide la
// contraseña (y el código si hay dos pasos), se confirma y se descarga el archivo.
// Sólo el dueño y los gerentes lo ven. Al exempleado se lo anonimiza sólo dado de baja.
(function () {
    "use strict";
    function tr(s, v) { return (typeof window._t === "function") ? window._t(s, v) : s; }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

    function estilos() {
        if (document.getElementById("pv-estilos")) return;
        var st = document.createElement("style");
        st.id = "pv-estilos";
        st.textContent =
            ".pv{border:1px solid var(--bd,#e5e7eb);border-radius:10px;padding:12px 14px;margin-top:10px}" +
            ".pv-titulo{font-weight:700;font-size:13.5px;margin-bottom:4px}" +
            ".pv-ayuda{font-size:12px;color:var(--tx-3,#6b7280);line-height:1.5;margin-bottom:8px}" +
            ".pv input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--bd-3,#d1d5db);" +
            "border-radius:8px;font-size:13px;margin-bottom:8px}" +   // colores: los del tema (color-scheme)
            ".pv-botones{display:flex;flex-wrap:wrap;gap:8px}" +
            "button.pv-b{border:none;border-radius:8px;padding:8px 14px;font-size:13px;font-weight:700;cursor:pointer;" +
            "background:var(--ac,#4f46e5);color:var(--tx-inv,#fff)}" +
            "button.pv-b:hover{background:var(--ac-h,#4338ca)}" +
            "button.pv-b.pv-peligro{background:var(--pel,#dc2626)}" +
            "button.pv-b.pv-peligro:hover{background:var(--pel-h,#b91c1c)}" +
            "button.pv-b:disabled{opacity:.5;cursor:default}" +
            ".pv-msg{font-size:12.5px;margin-top:8px;white-space:pre-line}" +
            ".pv-msg.ok{color:var(--ok-tx,#16a34a)}.pv-msg.err{color:var(--pel-tx-2,#dc2626)}";
        document.head.appendChild(st);
    }

    function descargar(datos, nombre) {
        var blob = new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = nombre;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    }

    function montar(cont, op) {
        if (!cont) return;
        var yo = (typeof getUser === "function" && getUser()) || {};
        if (yo.rol !== "admin" && yo.rol !== "gerente") { cont.innerHTML = ""; cont.style.display = "none"; return; }
        cont.style.display = "";
        estilos();
        var esCliente = op.tipo === "cliente";
        var base = "/privacidad/" + (esCliente ? "clientes/" : "usuarios/") + op.id;
        // Al exempleado sólo dado de baja; al dueño y a los gerentes, nunca desde acá.
        var puedeAnonimizar = esCliente || (!op.activo && op.rol !== "admin" && op.rol !== "gerente");
        var ayuda = esCliente
            ? tr("Si la persona pide sus datos o que la borren (reglamento europeo de datos personales). Al anonimizarla se borran su nombre, teléfono, correo, notas y alérgenos en todo el sistema; sus ventas quedan como de un cliente anónimo.")
            : (puedeAnonimizar
                ? tr("Si la persona pide sus datos o que la borren. Se borran su correo, teléfono, documento y foto, y su cuenta queda cerrada. Su nombre, horas y sueldos se conservan 5 años por ley.")
                : tr("Se pueden exportar sus datos. Para borrarlos, primero tiene que estar dado de baja (sólo se anonimiza a un exempleado)."));
        cont.innerHTML =
            "<div class=\"pv\">" +
            "<div class=\"pv-titulo\">🔒 " + esc(tr("Datos personales")) + "</div>" +
            "<div class=\"pv-ayuda\">" + esc(ayuda) + "</div>" +
            "<input type=\"password\" class=\"pv-pass\" autocomplete=\"current-password\" placeholder=\"" + esc(tr("Tu contraseña")) + "\">" +
            "<input type=\"text\" class=\"pv-2fa\" inputmode=\"numeric\" autocomplete=\"one-time-code\" style=\"display:none\" placeholder=\"" +
            esc(tr("Código de verificación (app del celular)")) + "\">" +
            "<div class=\"pv-botones\">" +
            "<button type=\"button\" class=\"pv-b pv-exportar\">⬇️ " + esc(tr("Exportar sus datos")) + "</button>" +
            (puedeAnonimizar ? "<button type=\"button\" class=\"pv-b pv-peligro pv-anonimizar\">🗑 " +
                esc(esCliente ? tr("Anonimizar") : tr("Borrar sus datos de contacto")) + "</button>" : "") +
            "</div><div class=\"pv-msg\"></div></div>";

        var pass = cont.querySelector(".pv-pass"), cod = cont.querySelector(".pv-2fa"), msg = cont.querySelector(".pv-msg");
        function aviso(t, ok) { msg.className = "pv-msg " + (ok ? "ok" : "err"); msg.textContent = t; }
        try { api.get("/2fa").then(function (e) { if (e && e.activo) cod.style.display = ""; }).catch(function () {}); } catch (e) {}

        async function pedir(ruta) {
            if (!pass.value) { aviso(tr("Escribí tu contraseña."), false); pass.focus(); return null; }
            var botones = cont.querySelectorAll("button");
            botones.forEach(function (b) { b.disabled = true; });
            try {
                var r = await api.post(base + ruta, { password: pass.value, codigo_2fa: cod.value.trim() || null });
                pass.value = ""; cod.value = "";
                return r;
            } catch (err) {
                if (typeof FALTA_2FA !== "undefined" && err.message === FALTA_2FA) {
                    cod.style.display = ""; cod.focus();
                    aviso(tr("Escribí el código de verificación de la app."), false);
                } else {
                    aviso(tr("Error: {0}", { 0: err.message }), false);
                }
                return null;
            } finally {
                botones.forEach(function (b) { b.disabled = false; });
            }
        }

        cont.querySelector(".pv-exportar").onclick = async function () {
            var d = await pedir("/exportar");
            if (!d) return;
            descargar(d, "datos-" + (esCliente ? "cliente" : "empleado") + "-" + op.id + "-" +
                         new Date().toISOString().slice(0, 10) + ".json");
            aviso(tr("Archivo descargado. Entregáselo a la persona por un medio seguro."), true);
        };
        var bA = cont.querySelector(".pv-anonimizar");
        if (bA) bA.onclick = async function () {
            var quien = op.nombre || ("#" + op.id);
            var texto = esCliente
                ? tr("Se borran PARA SIEMPRE el nombre, teléfono, correo, notas y alérgenos de {0} en todo el sistema. Sus ventas quedan como de un cliente anónimo. No se puede deshacer. ¿Seguir?", { 0: quien })
                : tr("Se borran PARA SIEMPRE el correo, teléfono, documento y foto de {0}, y su cuenta queda cerrada. Su nombre, horas y sueldos se conservan 5 años por ley. No se puede deshacer. ¿Seguir?", { 0: quien });
            if (!pass.value) { aviso(tr("Escribí tu contraseña."), false); pass.focus(); return; }
            if (!confirm(texto)) return;
            var r = await pedir("/anonimizar");
            if (!r) return;
            var t = r.mensaje || tr("Listo.");
            if (r.documentos_personales && r.documentos_personales.length) {
                t += "\n" + tr("Tiene documentos personales: {0}. Revisalos en Documentos y borrá los que no haga falta conservar.",
                               { 0: r.documentos_personales.join(", ") });
            }
            aviso(t, true);
            if (bA) bA.disabled = true;
            if (typeof op.alAnonimizar === "function") op.alAnonimizar(r, t);
        };
    }

    window.Privacidad = { montar: montar };
})();
