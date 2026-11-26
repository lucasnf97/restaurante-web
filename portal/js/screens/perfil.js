// ── PERFIL — cuenta del empleado ──────────────────────────────
import * as config from "../core/config.js";
import { apiCuenta, esc, displayName, esGerente } from "../core/api.js";
import { getRestaurantes, logout } from "../core/sesion.js";
import { fileAB64 } from "../core/adjuntos.js";
import * as drawer from "../drawer.js";

export async function mount(el) {
    const u = config.getUser();
    const ger = esGerente();
    const _ini = x => (displayName(x) || "?").trim().split(/\s+/).map(s => s[0] || "").slice(0, 2).join("").toUpperCase() || "?";
    const _pfSetAvatar = url => {
        const av = document.getElementById("pf-avatar");
        const q = document.getElementById("pf-foto-quitar");
        if (!av) return;
        if (url) { av.style.backgroundImage = `url('${url}')`; av.textContent = ""; if (q) q.style.display = ""; }
        else { av.style.backgroundImage = ""; av.textContent = _ini(u); if (q) q.style.display = "none"; }
    };
    el.innerHTML = `
    <div class="pantalla">
        ${drawer.headerConMenu("Mi perfil")}
        <div class="pantalla-body">
            <div class="card res-card" style="display:flex;align-items:center;gap:14px;">
                <div id="pf-avatar" style="width:60px;height:60px;border-radius:50%;background:#e0e7ff;color:#4f46e5;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;overflow:hidden;flex-shrink:0;background-size:cover;background-position:center;">${esc(_ini(u))}</div>
                <div class="crece">
                    <div class="perfil-nombre">${esc(displayName(u))}</div>
                    <div class="muted" id="pf-email-actual">${ger ? "Gerente" : ""}</div>
                    ${ger ? "" : `
                    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;">
                        <button id="pf-foto-cam-btn" type="button" style="background:none;border:none;color:#4f46e5;font-weight:700;font-size:13px;padding:4px 0;cursor:pointer;">📷 Tomar foto</button>
                        <button id="pf-foto-gal-btn" type="button" style="background:none;border:none;color:#4f46e5;font-weight:700;font-size:13px;padding:4px 0;cursor:pointer;">🖼️ Galería</button>
                        <button id="pf-foto-quitar" type="button" style="background:none;border:none;color:#9ca3af;font-weight:600;font-size:13px;padding:4px 0;cursor:pointer;display:none;">Quitar</button>
                    </div>
                    <input type="file" id="pf-foto-cam" accept="image/*" capture="user" style="display:none;">
                    <input type="file" id="pf-foto-gal" accept="image/*" style="display:none;">`}
                </div>
            </div>
            <div class="card res-card">
                <div class="res-card-titulo">🏠 Mis locales</div>
                <div id="pf-locales" class="muted">Cargando…</div>
            </div>
            ${ger ? `<div class="card res-card"><div class="muted" style="font-size:13px;">Tu email y contraseña de gerente se administran desde el panel web.</div></div>` : `
            <div class="card res-card">
                <div class="res-card-titulo">✉️ Cambiar email</div>
                <label class="campo">Email nuevo</label>
                <input id="pf-email" type="email" inputmode="email" autocapitalize="none">
                <button class="btn-secundario" id="pf-email-btn" style="margin-top:10px;width:100%;">Guardar email</button>
                <div class="perfil-msg" id="pf-email-msg"></div>
            </div>
            <div class="card res-card">
                <div class="res-card-titulo">🔒 Contraseña</div>
                <div class="muted" style="font-size:13.5px;line-height:1.45;">Por seguridad, la contraseña se cambia por correo: te mandamos un enlace a tu email y desde ahí definís la nueva.</div>
                <button class="btn-secundario" id="pf-pass-btn" style="margin-top:10px;width:100%;">📧 Enviarme el correo de cambio</button>
                <div class="perfil-msg" id="pf-pass-msg"></div>
            </div>`}
            <div class="card res-card">
                <div class="res-card-titulo">🔢 PIN de acceso rápido</div>
                <div class="muted" style="font-size:13.5px;line-height:1.45;">4 números para entrar al programa de salón y a la comandera sin escribir tu contraseña. Sirve sólo en los terminales del local: no abre esta app ni la web.</div>
                <div class="muted" id="pf-pin-estado" style="font-size:13px;margin-top:8px;"></div>
                <label class="campo">Tu contraseña</label>
                <input id="pf-pin-pass" type="password" autocomplete="current-password" autocapitalize="none">
                <label class="campo">PIN nuevo</label>
                <input id="pf-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off">
                <label class="campo">Repetir PIN</label>
                <input id="pf-pin-rep" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off">
                <div class="muted" style="font-size:12.5px;margin-top:6px;">Nada de números repetidos ni seguidos (1111, 1234). No lo compartas: lo que se haga con tu PIN queda a tu nombre.</div>
                <button class="btn-secundario" id="pf-pin-btn" style="margin-top:10px;width:100%;">Guardar PIN</button>
                <button id="pf-pin-quitar" type="button" style="display:none;margin-top:8px;width:100%;background:none;border:none;color:#9ca3af;font-weight:600;font-size:13px;padding:6px 0;cursor:pointer;">Quitar PIN</button>
                <div class="perfil-msg" id="pf-pin-msg"></div>
            </div>
            <button class="btn-peligro" id="pf-salir" style="width:100%;">Cerrar sesión</button>
            <div class="muted centrado" style="margin-top:14px;font-size:12px;">Portal del Empleado v1.0</div>
        </div>
    </div>`;

    // Datos de la cuenta (email editable + foto: solo empleados)
    if (!ger) apiCuenta.getSilent("/empleado/perfil").then(p => {
        const e1 = document.getElementById("pf-email-actual");
        const e2 = document.getElementById("pf-email");
        if (e1 && p) e1.textContent = p.email || "";
        if (e2 && p) e2.value = p.email || "";
        if (p) _pfSetAvatar(p.foto_url);
    }).catch(() => {});

    // Foto de perfil — multipart por el webview con token de cuenta.
    // "Tomar foto" = input con capture=user (abre la cámara al instante);
    // "Galería" = input común (elegir una imagen existente).
    const camBtn = el.querySelector("#pf-foto-cam-btn");
    const galBtn = el.querySelector("#pf-foto-gal-btn");
    const camInput = el.querySelector("#pf-foto-cam");
    const galInput = el.querySelector("#pf-foto-gal");
    const fotoQuitar = el.querySelector("#pf-foto-quitar");
    const _subirFoto = async (input) => {
        const f = input.files[0];
        if (!f) return;
        try {
            // JSON + base64 por el transporte NATIVO (multipart del webview falla en iOS).
            const r = await apiCuenta.post("/empleado/perfil/foto-json", await fileAB64(f));
            _pfSetAvatar(r && r.foto_url);
            UI.toast("Foto actualizada", "success");
        } catch (e) { UI.toast(e.message || "No se pudo subir la foto", "error"); }
        input.value = "";
    };
    if (camBtn && camInput) { camBtn.addEventListener("click", () => camInput.click()); camInput.addEventListener("change", () => _subirFoto(camInput)); }
    if (galBtn && galInput) { galBtn.addEventListener("click", () => galInput.click()); galInput.addEventListener("change", () => _subirFoto(galInput)); }
    if (fotoQuitar) fotoQuitar.addEventListener("click", async () => {
        try { await apiCuenta.del("/empleado/perfil/foto"); _pfSetAvatar(null); UI.toast("Foto quitada", "success"); }
        catch (e) { UI.toast(e.message || "No se pudo quitar", "error"); }
    });

    getRestaurantes().then(ls => {
        const cont = document.getElementById("pf-locales");
        if (!cont) return;
        cont.innerHTML = ls.length ? ls.map(r =>
            `<div class="pf-local"><b>${esc(r.restaurante || r.codigo)}</b><span class="muted"> · ${esc(r.rol || "")} · ${esc(r.codigo || "")}</span></div>`).join("")
            : "Sin locales asignados.";
        cont.classList.remove("muted");
    }).catch(() => {});

    const emailBtn = el.querySelector("#pf-email-btn");
    if (emailBtn) emailBtn.addEventListener("click", async () => {
        const msg = document.getElementById("pf-email-msg");
        try {
            const email = document.getElementById("pf-email").value.trim();
            if (!email) return;
            const r = await apiCuenta.patch("/empleado/perfil", { email });
            // Email con confirmación (2026-11-25): el nuevo espera hasta abrir el enlace del correo;
            // mientras tanto se sigue entrando con el anterior (`r.email` = el que vale hoy).
            if (r && r.pendiente) {
                msg.className = "perfil-msg ok";
                msg.textContent = "Te mandamos un correo para confirmar el nuevo email; hasta entonces seguís entrando con el anterior.";
            } else {
                msg.className = "perfil-msg ok"; msg.textContent = "Email actualizado.";
            }
            document.getElementById("pf-email-actual").textContent = (r && r.email) || email;
            document.getElementById("pf-email").value = (r && r.email) || email;
        } catch (e) { msg.className = "perfil-msg err"; msg.textContent = e.message; }
    });

    // Cambio de contraseña SOLO por correo (decisión del dueño): dispara el mismo
    // flujo de restablecimiento que "¿Olvidaste tu contraseña?" del login.
    const passBtn = el.querySelector("#pf-pass-btn");
    if (passBtn) passBtn.addEventListener("click", async () => {
        const msg = document.getElementById("pf-pass-msg");
        const email = (document.getElementById("pf-email-actual").textContent || "").trim();
        if (!email.includes("@")) {
            msg.className = "perfil-msg err"; msg.textContent = "No encontramos el email de tu cuenta."; return;
        }
        passBtn.disabled = true;
        try {
            await apiCuenta.post("/auth/reset/solicitar", { email });
            msg.className = "perfil-msg ok";
            msg.textContent = "Listo: te enviamos el correo (revisá también el spam). El enlace vence en 1 hora.";
        } catch (e) { msg.className = "perfil-msg err"; msg.textContent = e.message; }
        passBtn.disabled = false;
    });

    // ── PIN de acceso rápido (hardening caso 4, 2026-11-26). Lo valida la API
    // (restaurante-api/app/claves.py); esto sólo avisa antes de mandar. ──
    const _pinProblema = pin => {
        if (!/^[0-9]{4}$/.test(pin)) return "El PIN son 4 números.";
        const d = "0123456789";
        if (new Set(pin).size === 1 || d.includes(pin) || [...d].reverse().join("").includes(pin))
            return "Ese PIN es muy fácil de adivinar (números repetidos o seguidos). Elegí otro.";
        return null;
    };
    const _pintarPin = tiene => {
        const est = document.getElementById("pf-pin-estado");
        const q = document.getElementById("pf-pin-quitar");
        const b = document.getElementById("pf-pin-btn");
        if (est) est.textContent = tiene ? "Ya tenés un PIN. Podés cambiarlo o quitarlo." : "Todavía no tenés un PIN.";
        if (q) q.style.display = tiene ? "" : "none";
        if (b) b.textContent = tiene ? "Cambiar PIN" : "Guardar PIN";
    };
    apiCuenta.getSilent("/empleado/pin").then(r => _pintarPin(!!(r && r.tiene_pin))).catch(() => {});
    const pinBtn = el.querySelector("#pf-pin-btn");
    if (pinBtn) pinBtn.addEventListener("click", async () => {
        const msg = document.getElementById("pf-pin-msg");
        const pass = document.getElementById("pf-pin-pass").value;
        const pin = document.getElementById("pf-pin").value.trim();
        const rep = document.getElementById("pf-pin-rep").value.trim();
        const mal = t => { msg.className = "perfil-msg err"; msg.textContent = t; };
        if (!pass) return mal("Escribí tu contraseña para confirmar que sos vos.");
        const p = _pinProblema(pin);
        if (p) return mal(p);
        if (pin !== rep) return mal("Los dos PIN no coinciden.");
        pinBtn.disabled = true;
        try {
            await apiCuenta.post("/empleado/pin", { password_actual: pass, pin });
            ["pf-pin-pass", "pf-pin", "pf-pin-rep"].forEach(id => { document.getElementById(id).value = ""; });
            _pintarPin(true);
            msg.className = "perfil-msg ok"; msg.textContent = "PIN guardado.";
        } catch (e) { mal(e.message); }
        pinBtn.disabled = false;
    });
    const pinQuitar = el.querySelector("#pf-pin-quitar");
    if (pinQuitar) pinQuitar.addEventListener("click", async () => {
        const msg = document.getElementById("pf-pin-msg");
        if (!confirm("¿Quitar tu PIN? Vas a entrar a los terminales con tu contraseña.")) return;
        try {
            await apiCuenta.del("/empleado/pin");
            _pintarPin(false);
            msg.className = "perfil-msg ok"; msg.textContent = "PIN quitado.";
        } catch (e) { msg.className = "perfil-msg err"; msg.textContent = e.message; }
    });

    el.querySelector("#pf-salir").addEventListener("click", async () => {
        const sse = await import("../core/sse.js");
        sse.cerrar();
        await logout();
        drawer.setSesion(false);
        window._ir("login");
    });
}

export function unmount() {}
