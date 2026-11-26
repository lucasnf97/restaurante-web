// Regla de la contraseña nueva y del PIN de acceso rápido (hardening caso 4, 2026-11-26,
// decisión del dueño). Es la MISMA que valida la API (restaurante-api/app/claves.py): si cambia
// allá, cambiar acá. Esto sólo avisa antes de mandar; quien decide es el servidor.
//   - Contraseña: 8 caracteres o más, una mayúscula, una minúscula y un número o un símbolo.
//     Sólo al crearla o cambiarla: las que ya existen siguen entrando.
//   - PIN: 4 números, sin repetidos (1111) ni seguidos (1234, 4321). Abre sólo el programa de
//     salón y la comandera, nunca la web ni el Portal.
(function () {
    var REGLA = "La contraseña tiene que tener al menos 8 caracteres, con una mayúscula, " +
                "una minúscula y un número o un símbolo.";
    var REGLA_PIN = "El PIN son 4 números.";
    var PIN_TRIVIAL = "Ese PIN es muy fácil de adivinar (números repetidos o seguidos). Elegí otro.";
    function tr(s) { return (window.I18N && I18N.t) ? I18N.t(s) : s; }

    window.REGLA_CLAVE = REGLA;
    // null si cumple; si no, el texto de la regla (traducido).
    window.problemaClave = function (pw) {
        pw = pw || "";
        var ok = pw.length >= 8 && /\p{Lu}/u.test(pw) && /\p{Ll}/u.test(pw) &&
                 /[\p{Nd}]|[^\p{L}\p{N}]/u.test(pw);
        return ok ? null : tr(REGLA);
    };
    window.problemaPin = function (pin) {
        pin = pin || "";
        if (!/^[0-9]{4}$/.test(pin)) return tr(REGLA_PIN);
        var d = "0123456789";
        if (/^(\d)\1{3}$/.test(pin) || d.indexOf(pin) >= 0 || d.split("").reverse().join("").indexOf(pin) >= 0)
            return tr(PIN_TRIVIAL);
        return null;
    };
})();
