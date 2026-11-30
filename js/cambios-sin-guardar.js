/* Cambios sin guardar (2026-11-30, pedido del dueño).
 *
 * Si hay un cambio sin guardar y la persona toca OTRO lado (otra tarjeta, otro grupo, un enlace,
 * salir de la página), aparece: «Tenés cambios sin guardar. ¿Deseás aplicar los cambios?»
 *   Ok     → guarda (con el botón Guardar de esa parte) y sigue a donde iba;
 *   No     → descarta (vuelve a lo guardado) y sigue;
 *   Volver → no sigue: te deja donde estabas.
 *
 * La página marca cada parte que se guarda junta:
 *   <div data-guardar="guardarX" data-recargar="cargarX" [data-estado="fnEstado"]>
 *     · data-guardar  → la función del botón Guardar de esa parte;
 *     · data-recargar → la que vuelve a traer lo guardado (para «No»);
 *     · data-estado   → opcional: lo que la parte guarda fuera de los campos (una lista en JS).
 *   y avisa cuando guardó bien con `CambiosSinGuardar.guardado(elemento)` (mostrarOk ya lo hace).
 * Hay cambios si la persona tocó la parte y sus campos ya no son los de antes (si vuelve al valor
 * original, no hay nada que preguntar). Lo que se guarda solo al cambiar no lleva data-guardar.
 *
 * ⚠ Cerrar la pestaña o recargar: el navegador sólo permite su propio aviso (no se puede poner
 *   este cartel); igual avisa.
 */
(function () {
    const _t = (x) => (window._t ? window._t(x) : x);
    const INTERACTIVO = 'a[href], button, input, select, textarea, label, summary, [onclick], [role="button"]';
    let cfg = { unidades: "[data-guardar]", zonas: ".cfg-section", salidas: '[onclick*="logout"], .btn-logout',
                extras: [], alVolver: null };
    const base = new WeakMap();     // parte → foto de sus campos antes de tocarla
    const tocada = new WeakSet();   // la persona cambió algo ahí (no un cargador)
    const ultimo = new WeakMap();   // parte → el último campo que tocó (para «Volver»)
    let abierto = false, paso = false;

    function _campos(u) {
        return [...u.querySelectorAll("input, select, textarea")]
            .filter((el) => el.type !== "file" && !el.closest("[data-sin-cambios]"));
    }
    function foto(u) {
        const v = _campos(u).map((el) => (el.type === "checkbox" || el.type === "radio") ? (el.checked ? "1" : "0") : el.value);
        const fn = u.dataset.estado && window[u.dataset.estado];
        let extra = "";
        try { extra = typeof fn === "function" ? String(fn()) : ""; } catch (e) { /* sin estado */ }
        return JSON.stringify([v, extra]);
    }
    function _unidad(t) { return t && t.closest ? t.closest(cfg.unidades) : null; }
    function _antes(t) {
        const u = _unidad(t);
        if (!u) return;
        if (!base.has(u)) base.set(u, foto(u));
        if (t.matches && t.matches("input, select, textarea")) ultimo.set(u, t);
    }
    function _cambio(e) { if (!e.isTrusted) return; const u = _unidad(e.target); if (u && base.has(u)) tocada.add(u); }
    // Un clic cuenta como cambio sólo en un interruptor o un botón («+ Agregar», un toggle): hacer
    // clic en un campo para escribir no cambia nada (y si la tarjeta todavía estaba cargando, sus
    // datos llegando harían parecer que sí).
    function _clicQueCambia(e) {
        const t = e.target;
        if (!t.closest) return;
        const campo = t.closest("input, select, textarea");
        if (campo ? /^(checkbox|radio)$/.test(campo.type) : t.closest('button, label, [onclick], [role="button"]')) _cambio(e);
    }

    /** La parte con cambios sin guardar, o null. */
    function pendiente() {
        for (const x of cfg.extras) {
            let sucio = false;
            try { sucio = !!x.sucio(); } catch (e) { /* sin datos */ }
            if (sucio) {
                const el = typeof x.el === "function" ? x.el() : x.el;
                return { el, guardar: x.guardar, descartar: x.descartar };
            }
        }
        for (const u of document.querySelectorAll(cfg.unidades)) {
            if (!tocada.has(u) || !base.has(u) || foto(u) === base.get(u)) continue;
            return {
                el: u,
                guardar: async () => {
                    const fn = window[u.dataset.guardar];
                    if (typeof fn === "function") await fn();
                    return !base.has(u);                       // guardado() la limpió: salió bien
                },
                descartar: async (saliendo) => {
                    base.delete(u); tocada.delete(u);
                    const fn = window[u.dataset.recargar];
                    if (!saliendo && typeof fn === "function") await fn();
                },
            };
        }
        return null;
    }

    /** Guardó bien: la parte de `el` queda sin cambios. */
    function guardado(el) {
        const u = _unidad(el);
        if (u) { base.delete(u); tocada.delete(u); }
    }

    function preguntar() {
        return new Promise((resolve) => {
            abierto = true;
            const fondo = document.createElement("div");
            fondo.id = "csg-fondo";
            fondo.setAttribute("role", "dialog");
            fondo.setAttribute("aria-modal", "true");
            fondo.setAttribute("aria-labelledby", "csg-titulo");
            fondo.innerHTML =
                '<div class="csg-caja">' +
                '<div class="csg-titulo" id="csg-titulo"></div>' +
                '<p class="csg-texto"></p>' +
                '<div class="csg-botones">' +
                '<button type="button" class="csg-ok" data-r="ok"></button>' +
                '<button type="button" class="csg-no" data-r="no"></button>' +
                '<button type="button" class="csg-volver" data-r="volver"></button>' +
                "</div>" +
                '<p class="csg-ayuda"></p></div>';
            fondo.querySelector(".csg-titulo").textContent = _t("Tenés cambios sin guardar");
            fondo.querySelector(".csg-texto").textContent = _t("¿Deseás aplicar los cambios?");
            fondo.querySelector(".csg-ok").textContent = _t("Ok");
            fondo.querySelector(".csg-no").textContent = _t("No");
            fondo.querySelector(".csg-volver").textContent = _t("Volver");
            fondo.querySelector(".csg-ayuda").textContent =
                _t("Ok guarda y sigue · No descarta los cambios y sigue · Volver te deja donde estabas");
            const cerrar = (r) => {
                abierto = false;
                document.removeEventListener("keydown", tecla, true);
                fondo.remove();
                resolve(r);
            };
            const tecla = (e) => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar("volver"); }
                if (e.key === "Tab") {                       // el foco queda dentro del cartel
                    const bs = [...fondo.querySelectorAll("button")];
                    const i = bs.indexOf(document.activeElement);
                    e.preventDefault();
                    bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus();
                }
            };
            fondo.addEventListener("click", (e) => {
                const b = e.target.closest("button[data-r]");
                if (b) cerrar(b.dataset.r);
            });
            document.addEventListener("keydown", tecla, true);
            _estilos();
            document.body.appendChild(fondo);
            fondo.querySelector(".csg-ok").focus();
        });
    }

    /** Si hay cambios, pregunta. → true si se puede seguir (guardó o descartó), false si vuelve. */
    async function resolver(op) {
        if (abierto) return false;                              // ya está preguntando
        const p = pendiente();
        if (!p) return true;
        const r = await preguntar();
        if (r === "ok") {
            let ok = false;
            try { ok = await p.guardar(); } catch (e) { ok = false; }
            if (ok) return true;
            _volver(p);                                         // no se pudo guardar: ya avisó
            return false;
        }
        if (r === "no") { await p.descartar(!!(op && op.saliendo)); return true; }
        _volver(p);
        return false;
    }
    function _volver(p) {
        if (cfg.alVolver) { try { cfg.alVolver(p.el); } catch (e) { /* nada */ } }
        if (!p.el) return;
        p.el.scrollIntoView({ block: "nearest" });
        const u = ultimo.get(p.el);
        const c = (u && p.el.contains(u) && u.offsetParent !== null) ? u
            : _campos(p.el).find((x) => x.offsetParent !== null && x.type !== "hidden");
        if (c) c.focus({ preventScroll: true });
    }

    function _otroLado(t, p) {
        if (!t || !t.closest || t.closest("#csg-fondo")) return false;
        if (p.el && p.el.contains(t)) return false;
        const i = t.closest(INTERACTIVO);
        if (!i) return false;
        if (i.closest(cfg.zonas)) return true;                     // otra tarjeta / otra parte
        if (i.closest(cfg.salidas)) return true;                   // cerrar sesión
        if (i.matches("a[href]")) {                                // otra página u otro grupo (#…)
            const h = i.getAttribute("href") || "";
            return h !== "" && h !== "#" && !h.startsWith("javascript");
        }
        return false;
    }
    function _saleDeLaPagina(t) {
        const a = t.closest && t.closest("a[href]");
        if (t.closest && t.closest(cfg.salidas)) return true;
        return !!(a && !(a.getAttribute("href") || "").startsWith("#"));
    }
    // Lo que la persona quiso hacer, después del cartel: escribir → foco; lo demás → el clic.
    function _seguir(t, soloFoco) {
        paso = true;
        try {
            const campo = t.closest("input, select, textarea");
            if (campo && (soloFoco || !/^(checkbox|radio|button|submit|file)$/.test(campo.type))) campo.focus();
            else (t.closest(INTERACTIVO) || t).click();
        } finally { paso = false; }
    }
    async function _interceptar(t, soloFoco) {
        if (await resolver({ saliendo: _saleDeLaPagina(t) })) _seguir(t, soloFoco);
    }

    function iniciar(op) {
        cfg = Object.assign(cfg, op || {});
        document.addEventListener("pointerdown", (e) => _antes(e.target), true);
        document.addEventListener("keydown", (e) => _antes(e.target), true);
        document.addEventListener("focusin", (e) => _antes(e.target), true);
        document.addEventListener("input", _cambio, true);
        document.addEventListener("change", _cambio, true);
        // mousedown: antes de que el campo tome el foco o el desplegable se abra.
        document.addEventListener("mousedown", (e) => {
            if (paso || abierto || e.button !== 0) return;
            const p = pendiente();
            if (p && _otroLado(e.target, p)) {
                e.preventDefault(); e.stopPropagation();
                _interceptar(e.target, false);
            }
        }, true);
        document.addEventListener("click", (e) => {
            if (paso) return;
            if (abierto) {                                         // el clic que abrió el cartel
                if (!e.target.closest || !e.target.closest("#csg-fondo")) { e.preventDefault(); e.stopPropagation(); }
                return;
            }
            const p = pendiente();
            if (p && _otroLado(e.target, p)) {                     // Enter sobre un enlace o botón
                e.preventDefault(); e.stopPropagation();
                _interceptar(e.target, false);
            } else {
                _clicQueCambia(e);                                 // un interruptor o un «+ Agregar»
            }
        }, true);
        document.addEventListener("focusin", (e) => {              // Tab hasta un campo de otro lado
            if (paso || abierto) return;
            const t = e.target;
            if (!t.matches || !t.matches("input, select, textarea")) return;
            const p = pendiente();
            if (p && _otroLado(t, p)) { t.blur(); _interceptar(t, true); }
        }, true);
        window.addEventListener("beforeunload", (e) => {
            if (paso || !pendiente()) return;
            e.preventDefault(); e.returnValue = "";
        });
    }

    function _estilos() {
        if (document.getElementById("csg-css")) return;
        const st = document.createElement("style");
        st.id = "csg-css";
        st.textContent =
            "#csg-fondo { position:fixed; inset:0; z-index:5000; background:rgba(0,0,0,.6);" +
            " display:flex; align-items:center; justify-content:center; padding:16px; }" +
            "#csg-fondo .csg-caja { background:var(--sup, #fff); color:var(--tx, #1a1a2e); border-radius:14px;" +
            " max-width:420px; width:100%; padding:22px 22px 16px; border:1px solid var(--bd-2, #e0e0e0);" +
            " box-shadow:0 20px 60px rgba(0,0,0,.35); }" +
            "#csg-fondo .csg-titulo { font-size:17px; font-weight:800; margin-bottom:6px; }" +
            "#csg-fondo .csg-texto { font-size:14px; color:var(--tx-3, #6b7280); margin-bottom:18px; }" +
            "#csg-fondo .csg-botones { display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; }" +
            "#csg-fondo button { min-width:84px; padding:9px 16px; border-radius:9px; font-size:14px; font-weight:700;" +
            " cursor:pointer; border:1.5px solid var(--bd-2, #e0e0e0); background:var(--sup, #fff); color:var(--tx, #1a1a2e); }" +
            "#csg-fondo button.csg-ok { background:var(--ac, #4f46e5); border-color:var(--ac, #4f46e5); color:var(--tx-inv, #fff); }" +
            "#csg-fondo button:focus-visible { outline:3px solid var(--ac-bd-2, #c4b5fd); outline-offset:2px; }" +
            "#csg-fondo .csg-ayuda { font-size:11.5px; color:var(--tx-4, #9ca3af); margin-top:12px; text-align:right; }";
        document.head.appendChild(st);
    }

    window.CambiosSinGuardar = { iniciar, pendiente, resolver, guardado, preguntar };
})();
