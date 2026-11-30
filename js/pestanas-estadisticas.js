/* Pestañas comunes de Estadísticas (2026-11-30). El menú lateral tiene UNA entrada
 * ("📊 Estadísticas") y las páginas se recorren con esta barra, que cada una monta arriba en
 * `<div id="pestanas-est">`. Cada pestaña sigue siendo su propio archivo HTML.
 *
 * Una pestaña sin permiso o sin módulo no aparece (misma regla que el menú: `window.puedeVer`
 * de js/sidebar.js). Ver restaurante-api/CLAUDE.md §49 y
 * docs/superpowers/specs/2026-11-30-configuracion-y-estadisticas-design.md §5.
 */
(function () {
    const PESTANAS = [
        { href: "analisis-mes.html",          icono: "📊", texto: "Facturación del mes" },
        { href: "historicos.html",            icono: "📈", texto: "Históricos" },
        { href: "ventas-estadisticas.html",   icono: "🛒", texto: "Ventas" },
        { href: "estadisticas-personal.html", icono: "👥", texto: "Personal" },
        { href: "reservas-estadisticas.html", icono: "📅", texto: "Reservas", mod: "reservas" },
    ];

    const _t = (x) => (window._t ? window._t(x) : x);
    const _puede = (p) => (typeof window.puedeVer === "function" ? window.puedeVer(p.perm || null, p.mod || null) : true);

    function _estilos() {
        if (document.getElementById("pestanas-est-css")) return;
        const st = document.createElement("style");
        st.id = "pestanas-est-css";
        st.textContent =
            "#pestanas-est { display:flex; gap:4px; flex-wrap:wrap; margin:0 0 18px;" +
            " border-bottom:1px solid var(--bd-2, #e5e7eb); }" +
            "#pestanas-est a { display:inline-flex; align-items:center; gap:6px; padding:9px 14px;" +
            " font-size:14px; font-weight:600; color:var(--tx-3, #6b7280); text-decoration:none;" +
            " border-bottom:2px solid transparent; margin-bottom:-1px; border-radius:8px 8px 0 0; }" +
            "#pestanas-est a::before { content: attr(data-icono); }" +
            "#pestanas-est a:hover { color:var(--tx, #1a1a2e); background:var(--sup-2, #f9fafb); }" +
            "#pestanas-est a[aria-current='page'] { color:var(--tx-ac, #4f46e5);" +
            " border-bottom-color:var(--tx-ac, #4f46e5); }" +
            "@media (max-width: 600px) { #pestanas-est { flex-wrap:nowrap; overflow-x:auto; }" +
            " #pestanas-est a { white-space:nowrap; padding:8px 10px; } }";
        document.head.appendChild(st);
    }

    function montar(el) {
        if (!el) return;
        _estilos();
        const actual = window.location.pathname.split("/").pop() || "";
        el.setAttribute("role", "navigation");
        el.setAttribute("aria-label", _t("Estadísticas"));
        el.innerHTML = "";
        PESTANAS.filter(_puede).forEach((p) => {
            const a = document.createElement("a");
            a.href = p.href;
            if (p.href === actual) a.setAttribute("aria-current", "page");
            a.dataset.icono = p.icono;           // el ícono va por CSS: no es parte del texto
            a.textContent = _t(p.texto);
            el.appendChild(a);
        });
    }

    window.PestanasEstadisticas = { montar, PESTANAS };

    function _auto() { montar(document.getElementById("pestanas-est")); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", _auto);
    else _auto();
})();
