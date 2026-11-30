// @ts-check
// Traducciones sin uso (2026-11-30): una clave que ninguna pantalla muestra es ruido que despista
// al traducir. La busca tools/i18n-sin-uso.js (conservador; lo que se arma por partes va en
// su lista ARMADAS). Si esta prueba falla: `node tools/i18n-sin-uso.js` dice cuáles son.
const { test, expect } = require("@playwright/test");
const { buscar } = require("../tools/i18n-sin-uso");

test("no hay traducciones sin uso", () => {
  const r = buscar();
  expect(r.diccionarios, "diccionarios que ninguna página carga").toEqual([]);
  expect(r.claves.map((x) => `${x.archivo}:${x.linea} ${x.clave}`)).toEqual([]);
});
