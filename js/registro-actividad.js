// Registro de actividad (hardening caso 8, 2026-11-27) — componente ÚNICO de la web.
// Lo usan configuracion.html (el local: sólo dueño y gerentes, GET /auditoria) y restaurantes.html
// (la consola del super-admin: todo, GET /superadmin/auditoria, con filtro por restaurante).
// El registro lo escribe la API (restaurante-api/app/auditoria.py) y no se puede editar ni borrar:
// acá sólo se lee. Las etiquetas ("Alta de usuario"…) vienen armadas de la API (una sola fuente).
(function () {
    "use strict";
    function tr(s, v) { return (typeof window._t === "function") ? window._t(s, v) : s; }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function fecha(ts) { try { return new Date(ts).toLocaleString(); } catch (e) { return ts || ""; } }
    function detalle(d) {
        if (!d) return "";
        return Object.keys(d).map(function (k) {
            var v = d[k];
            if (v && typeof v === "object") v = Array.isArray(v) ? v.join(", ") : JSON.stringify(v);
            return esc(k) + ": " + esc(v);
        }).join(" · ");
    }
    function estilos() {
        if (document.getElementById("ra-estilos")) return;
        var st = document.createElement("style");
        st.id = "ra-estilos";
        st.textContent =
            ".ra-filtros{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:12px 0}" +
            ".ra-filtros label{display:flex;flex-direction:column;font-size:11.5px;color:var(--tx-3,#6b7280);gap:3px}" +
            ".ra-filtros input,.ra-filtros select{padding:6px 8px;border:1px solid var(--bd,#e5e7eb);border-radius:6px;" +
            "font-size:13px}" +   // colores: los del tema (color-scheme), así se oscurecen en modo oscuro
            ".ra-tabla-wrap{overflow-x:auto}" +
            ".ra-tabla{width:100%;border-collapse:collapse;font-size:12.5px}" +
            ".ra-tabla th{text-align:left;font-size:11px;text-transform:uppercase;color:var(--tx-4,#9ca3af);" +
            "padding:7px 8px;border-bottom:1px solid var(--bd,#e5e7eb)}" +
            ".ra-tabla td{padding:7px 8px;border-bottom:1px solid var(--bd-4,#f0f0f0);vertical-align:top}" +
            ".ra-det{color:var(--tx-3,#6b7280);word-break:break-word;max-width:340px}" +
            ".ra-fallo{color:var(--pel-tx-2,#dc2626);font-weight:600}.ra-ok{color:var(--ok-tx,#16a34a)}" +
            ".ra-sa{font-weight:600;color:var(--aviso-tx,#b45309)}" +
            ".ra-vacio{padding:14px;color:var(--tx-4,#9ca3af);font-size:13px}" +
            // Botones propios: el componente se monta en páginas con clases de botón distintas.
            "button.ra-boton{background:var(--ac,#4f46e5);color:var(--tx-inv,#fff);border:none;border-radius:6px;" +
            "padding:7px 16px;font-size:13px;font-weight:700;cursor:pointer;line-height:1.3}" +
            "button.ra-boton:hover{background:var(--ac-h,#4338ca)}";
        document.head.appendChild(st);
    }

    function Registro(cont, op) { this.cont = cont; this.op = op || {}; this.filas = []; }

    Registro.prototype.pintar = function () {
        var self = this, op = this.op;
        this.cont.innerHTML =
            "<div class=\"ra-filtros\">" +
            "<label>" + esc(tr("Desde")) + "<input type=\"date\" class=\"ra-desde\"></label>" +
            "<label>" + esc(tr("Hasta")) + "<input type=\"date\" class=\"ra-hasta\"></label>" +
            (op.conRestaurante ? "<label>" + esc(tr("Restaurante (código)")) + "<input type=\"text\" class=\"ra-rest\" size=\"8\"></label>" : "") +
            "<label>" + esc(tr("Buscar (persona, acción…)")) + "<input type=\"text\" class=\"ra-q\"></label>" +
            "<label>" + esc(tr("Resultado")) + "<select class=\"ra-res\"><option value=\"\">" + esc(tr("Todos")) +
            "</option><option value=\"ok\">" + esc(tr("Correctos")) + "</option><option value=\"fallo\">" + esc(tr("Fallidos")) + "</option></select></label>" +
            "<button type=\"button\" class=\"ra-boton ra-buscar\">" + esc(tr("Buscar")) + "</button>" +
            "</div>" +
            "<div class=\"ra-tabla-wrap\"><table class=\"ra-tabla\"><thead><tr>" +
            "<th>" + esc(tr("Cuándo")) + "</th>" + (op.conRestaurante ? "<th>" + esc(tr("Restaurante")) + "</th>" : "") +
            "<th>" + esc(tr("Quién")) + "</th><th>" + esc(tr("Qué")) + "</th><th>" + esc(tr("Resultado")) + "</th>" +
            "<th>" + esc(tr("Detalle")) + "</th><th>" + esc(tr("Desde dónde")) + "</th></tr></thead>" +
            "<tbody class=\"ra-cuerpo\"></tbody></table></div>" +
            "<div class=\"ra-pie\" style=\"margin-top:10px;\"></div>";
        this.cont.querySelector(".ra-buscar").onclick = function () { self.cargar(false); };
        this.cont.querySelector(".ra-q").onkeydown = function (e) { if (e.key === "Enter") self.cargar(false); };
    };

    Registro.prototype.params = function (antes) {
        var c = this.cont, p = new URLSearchParams();
        var v = function (s) { var el = c.querySelector(s); return el ? el.value.trim() : ""; };
        if (v(".ra-desde")) p.set("desde", v(".ra-desde"));
        if (v(".ra-hasta")) p.set("hasta", v(".ra-hasta"));
        if (v(".ra-q")) p.set("q", v(".ra-q"));
        if (v(".ra-res")) p.set("resultado", v(".ra-res"));
        if (v(".ra-rest")) p.set("restaurante", v(".ra-rest"));
        if (antes) p.set("antes_de", antes);
        p.set("limite", "100");
        return p.toString();
    };

    Registro.prototype.cargar = async function (mas) {
        var self = this, cuerpo = this.cont.querySelector(".ra-cuerpo"), pie = this.cont.querySelector(".ra-pie");
        var antes = mas && this.filas.length ? this.filas[this.filas.length - 1].id : null;
        if (!mas) { this.filas = []; cuerpo.innerHTML = "<tr><td colspan=\"7\" class=\"ra-vacio\">" + esc(tr("Cargando…")) + "</td></tr>"; }
        var r;
        try { r = await api.get(this.op.ruta + "?" + this.params(antes)); }
        catch (e) { cuerpo.innerHTML = "<tr><td colspan=\"7\" class=\"ra-vacio\">" + esc(tr("Error: {0}", { 0: e.message })) + "</td></tr>"; return; }
        this.filas = this.filas.concat(r.filas || []);
        if (!this.filas.length) {
            cuerpo.innerHTML = "<tr><td colspan=\"7\" class=\"ra-vacio\">" + esc(tr("No hay actividad con esos filtros.")) + "</td></tr>";
        } else {
            cuerpo.innerHTML = this.filas.map(function (f) {
                var sa = f.quien_tipo === "superadmin_en_local" || f.quien_tipo === "superadmin";
                var quien = (f.quien_etiqueta ? tr(f.quien_etiqueta) + (f.quien_nombre && !sa ? ": " : "") : "") +
                            (f.quien_nombre && f.quien_tipo !== "superadmin_en_local" ? f.quien_nombre : "");
                return "<tr><td>" + esc(fecha(f.cuando)) + "</td>" +
                    (self.op.conRestaurante ? "<td>" + esc(f.restaurante || (f.esquema ? f.esquema : "—")) + "</td>" : "") +
                    "<td" + (sa ? " class=\"ra-sa\"" : "") + ">" + esc(quien || "—") + "</td>" +
                    "<td>" + esc(tr(f.etiqueta)) + "</td>" +
                    "<td class=\"" + (f.resultado === "fallo" ? "ra-fallo" : "ra-ok") + "\">" +
                    esc(f.resultado === "fallo" ? tr("Fallido") : tr("Correcto")) + "</td>" +
                    "<td class=\"ra-det\">" + detalle(f.detalle) + "</td>" +
                    "<td>" + esc(tr(f.origen === "terminal" ? "Terminal" : "Web")) + (f.ip ? " · " + esc(f.ip) : "") + "</td></tr>";
            }).join("");
        }
        pie.innerHTML = r.mas ? "<button type=\"button\" class=\"ra-boton ra-mas\">" + esc(tr("Cargar más")) + "</button>" : "";
        var b = pie.querySelector(".ra-mas");
        if (b) b.onclick = function () { self.cargar(true); };
    };

    // Monta el registro en `cont`. op = {ruta: "/auditoria" | "/superadmin/auditoria", conRestaurante}.
    window.RegistroActividad = {
        montar: function (cont, op) { estilos(); var r = new Registro(cont, op); r.pintar(); return r.cargar(false); }
    };
})();
