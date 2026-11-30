# Configuración y Estadísticas: reorganización + términos daneses — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Configuración en una página con índice y 6 grupos, Estadísticas como una entrada con
pestañas (Resumen + Análisis de mes juntos), y términos daneses (CVR, moms, CPR…) en lugar de los
argentinos.

**Architecture:** Todo es front (HTML/JS vanilla, sin build) salvo textos de la API. Configuración
reusa sus funciones de carga y guardado actuales; cambia el contenedor (acordeón → índice +
grupos) y se borran duplicados. Las estadísticas siguen siendo archivos separados con una barra de
pestañas común (`js/pestanas-estadisticas.js`). Las pruebas nuevas simulan la API con
`page.route` (la base de producción no acepta conexiones: las e2e viejas no corren).

**Tech Stack:** HTML/CSS/JS vanilla, Playwright (`@playwright/test`, Chrome instalado), FastAPI
(sólo textos).

**Spec:** `docs/superpowers/specs/2026-11-30-configuracion-y-estadisticas-design.md`

## Global Constraints

- No cambia ningún dato, endpoint, columna ni cálculo (spec §2). Columnas internas
  (`legal_cuit`, `neg_*`, `impuesto_pct`) quedan igual.
- Un dato, un campo (spec §4.4): ningún dato se edita en dos formularios.
- Toda página tocada: `node tools/seguridad.js --escribir` y luego `--verificar` OK; `node
  tools/humo-ci.js` OK antes de cada commit que se sube.
- Sin librerías externas; tokens de `css/tema.css` para colores; móvil con `css/movil.css`.
- Sin `const`/`let` globales que repitan nombres de `api.js` / `sidebar.js`.
- Traducciones: la clave es el texto en castellano (`js/i18n/*.js`). Cambiar un texto = cambiar
  su clave en el diccionario, con inglés y danés.
- Términos (spec §6.2): CUIT → **CVR** (proveedores: "CVR / nº de moms"); IVA → **Moms**; Razón
  social → **Nombre de la empresa (como figura en el CVR)**; DNI → **CPR-nummer**; Cargas
  sociales → **Costos del empleador**; Planilla → **Hoja de cálculo**; "Beneficiario del IVA
  reducido del Take Away" no se muestra con país DK. "Insumos" NO cambia.
- Danés para DK: moms 25 %, moneda DKK, zona `Europe/Copenhagen`.
- Commits al final de cada tarea, mensaje en castellano + `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Push a `master` al cerrar cada tanda (vía libre del dueño; Pages publica tras seguridad + humo).

## Review Focus

1. Un usuario sin permiso de configuración avanzada (no admin/gerente) abre Configuración: ve sólo
   los grupos con tarjetas que hoy ya veía; nunca un grupo vacío. → Task 2.
2. Un enlace viejo `configuracion.html#dashboard` (lo usa el editor de dashboards para volver)
   sigue abriendo Pantallas. → Task 2.
3. Restaurante con país fiscal ≠ DK (o vacío): las tasas por método/tipo y el beneficiario del
   take away siguen editables, y la guía de 5 pasos no aparece. → Task 4.
4. Guardar "Datos de la empresa" con "igual a la dirección legal" tildado: la dirección del ticket
   (`neg_direccion`) se arma desde la legal, no queda vacía. → Task 3.
5. Un marcador viejo a `estadisticas.html` lleva a Facturación del mes. → Task 8.

---

## Tanda 1 — Configuración

### Task 1: Pruebas con la API simulada

**Files:**
- Create: `e2e/maqueta.js`
- Create: `e2e/configuracion-maqueta.spec.js`

**Interfaces:**
- Produces: `abrir(page, archivo, { respuestas = {}, rol = "admin", hash = "" }) -> Promise<{ pedidos: Array<{metodo, ruta, cuerpo}> }>`
  — pone un token falso en `localStorage` (mismo formato que `tokenFalso` de `tools/humo-ci.js`,
  con `rol` y `schema: "r_maqueta"`), contesta todo pedido a la API (`127.0.0.1:8000` o
  `*.railway.app`) con `respuestas[ruta sin query]` (objeto o función `(req) => body`) y si no
  hay, `[]` para GET y `{}` para el resto; registra cada pedido (método, ruta, cuerpo JSON) en
  `pedidos`; falla la prueba ante un `pageerror`; navega a `/${archivo}${hash}`.
- Produces: `CONFIG_DK` — fixture de `/config/sistema` + `/config/fiscal` con país DK, CVR
  `12345678`, moms 25, DKK, `zona_horaria: "Europe/Copenhagen"`.

- [ ] **Step 1:** Escribir `configuracion-maqueta.spec.js` con una prueba
  `"Configuración carga con la API simulada"`: `abrir(page, "configuracion.html")` y
  `expect(page.locator("h2")).toContainText("Configuración")`.
- [ ] **Step 2:** `npx playwright test configuracion-maqueta` → FAIL (falta `maqueta.js`).
- [ ] **Step 3:** Escribir `e2e/maqueta.js`.
- [ ] **Step 4:** Correr → PASS.
- [ ] **Step 5:** Commit `Pruebas de la web con la API simulada (maqueta.js)`.

### Task 2: Índice lateral, 6 grupos, sin duplicados, zona horaria visible

**Files:**
- Modify: `configuracion.html` (estructura y JS de navegación; las secciones `sec-*` pasan a
  tarjetas dentro de grupos)
- Modify: `js/i18n/configuracion.js`
- Test: `e2e/configuracion-maqueta.spec.js`

**Interfaces:**
- Produces: `mostrarGrupo(id: "restaurante"|"skat"|"personal"|"accesos"|"pantallas"|"datos")` —
  muestra ese grupo, oculta los demás, marca el ítem del índice, escribe `location.hash`, y llama
  a `_cargarSeccionLazy` para cada tarjeta del grupo que la necesite (las mismas claves de hoy:
  roles, dashboard, descpersonal, cargassoc, datafono, puestos, plataformas, skat, actividad).
- Produces: `GRUPOS = { restaurante: [...ids de tarjeta], skat: [...], personal: [...], accesos: [...], pantallas: [...], datos: [...] }`
  y `HASH_VIEJO = { dashboard: "pantallas", skat: "skat", roles: "accesos", corte: "restaurante" }`.
- Reparto de tarjetas (spec §4.2): restaurante = Datos del restaurante, Contacto, Zona horaria y
  cierre del día; skat = guía (Task 4), Datos de la empresa, Moms y moneda, Puestos, Medios de
  pago (datáfono + salas + plataformas), Registro de ventas; personal = Fichaje, Período de nómina,
  Costos del empleador, Descuento personal; accesos = Roles, Modo edición, Registro de actividad;
  pantallas = Dashboard; datos = Base de datos.
- `toggleSection` deja de existir (se reemplaza por `mostrarGrupo`); cualquier `onclick` que la
  llame se borra.

- [ ] **Step 1: Pruebas que fallan** en `configuracion-maqueta.spec.js`:
  - `"el índice muestra los 6 grupos y uno por vez"`: hay 6 ítems en `#cfg-indice`; al tocar
    "Personal" se ve `#grupo-personal` y no `#grupo-restaurante`; `location.hash === "#personal"`.
  - `"cada grupo abre por su dirección"`: `abrir(..., { hash: "#skat" })` → `#grupo-skat` visible;
    `{ hash: "#dashboard" }` → `#grupo-pantallas` visible.
  - `"no hay ids repetidos"`: `page.evaluate` cuenta los `[id]` y ninguno aparece dos veces.
  - `"la zona horaria se puede cambiar"`: con `CONFIG_DK`, `#cfg-zona` es visible en el grupo
    restaurante y su valor es `Europe/Copenhagen`.
  - `"un empleado sin permisos no ve grupos vacíos"`: `rol: "empleado"` → ningún ítem del índice
    lleva a un grupo sin tarjetas visibles.
- [ ] **Step 2:** Correr → FAIL (no existe `#cfg-indice`).
- [ ] **Step 3: Implementar.** Índice `<nav id="cfg-indice">` a la izquierda (≥ 900 px) y
  `<select id="cfg-indice-movil">` arriba (< 900 px); contenedores `<section id="grupo-<id>">`
  con las tarjetas (el cuerpo de cada `sec-*` actual, sin su cabecera de acordeón; título de la
  tarjeta = el de hoy). Borrar `sec-impuestos`, `sec-facturacion` y `sec-corte` duplicados; la
  tarjeta "Zona horaria y cierre del día" queda con `#cfg-zona`, `#corte-hora` y las dos casillas
  (un solo juego de ids). El período de nómina sale de "Configuración legal e impositiva" a
  Personal. Arranque: `HASH_VIEJO[hash] || hash || "restaurante"`; si el grupo no tiene tarjetas
  visibles para el usuario, el primero que tenga.
- [ ] **Step 4:** Correr → PASS. `node tools/seguridad.js --escribir && node tools/humo-ci.js` → OK.
- [ ] **Step 5:** Commit `Configuración: índice con 6 grupos, sin secciones duplicadas, zona horaria visible`.

### Task 3: Un dato, un campo (El restaurante + Datos de la empresa)

**Files:**
- Modify: `configuracion.html` (`guardarRestaurante`, `guardarLegal`, `guardarNegocio`, `cargarDatos`, `cargarFiscal`)
- Modify: `js/i18n/configuracion.js`
- Test: `e2e/configuracion-maqueta.spec.js`

**Interfaces:**
- Produces: tarjeta **Contacto del local** con `#r-telefono` → `neg_telefono` (guarda con
  `guardarRestaurante`, que ya escribe `neg_nombre` y logo por `PUT /config/negocio`).
- Produces: `guardarLegal()` manda además `neg_cuit = legal_cuit` y
  `neg_direccion = direccionTexto(local o legal)` donde `direccionTexto({calle, numero, piso, cp, ciudad}) -> string`
  = `"<calle> <numero>[, <piso>], <cp> <ciudad>"` sin partes vacías; si `legal_pais === "DK"`,
  también `impuesto_nombre: "Moms"`.
- Se borra la tarjeta "Datos del negocio (ticket de pago)" y `guardarNegocio`/`subirLogoNegocio`
  (el logo se sube desde El restaurante, como hoy).
- Etiquetas: "Razón social" → "Nombre de la empresa (como figura en el CVR)"; "CUIT / CIF / NIF"
  → "CVR"; ayuda "8 dígitos". "Dirección de facturación", "Número de contacto" y "Correo
  electrónico" de la empresa quedan en Datos de la empresa con el subtítulo "Contacto de la
  empresa (para Skat y el contador)".

- [ ] **Step 1: Pruebas que fallan:**
  - `"guardar la empresa completa el ticket"`: completar CVR `12345678`, dirección legal
    (`Vesterbrogade`, `12`, `1620`, `København V`), dejar "igual a la legal" tildado, Guardar →
    el último `PUT /config/negocio` trae `legal_cuit: "12345678"`, `neg_cuit: "12345678"`,
    `neg_direccion: "Vesterbrogade 12, 1620 København V"`, y con país DK `impuesto_nombre: "Moms"`.
  - `"el nombre y el logo están una sola vez"`: hay exactamente un input de nombre comercial
    visible en toda la página y no existe `#neg-nombre`.
- [ ] **Step 2:** Correr → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Correr → PASS; seguridad + humo OK.
- [ ] **Step 5:** Commit `Configuración: un dato en un solo campo (nombre, logo, CVR y dirección del ticket)`.

### Task 4: Ventas y Skat — guía de 5 pasos, moms y moneda para Dinamarca

**Files:**
- Modify: `configuracion.html` (grupo skat, `cargarSeccionImpuestos`, `guardarImpuesto`, `cargarSeccionMoneda`, `cargarSkat`)
- Modify: `js/i18n/configuracion.js`
- Test: `e2e/configuracion-maqueta.spec.js`

**Interfaces:**
- Consumes: respuestas que la página ya pide: `/config/sistema` (moneda_codigo, impuesto_pct,
  modo_impositivo, pago_tarjeta_proveedor vía `/datafono/config`), `/config/fiscal`
  (`completa`, `faltan`, `pais`), `/fiscal/diario` (certificado, activo), `/puestos`.
- Produces: `pintarGuiaSkat(estado: {empresa: bool, moms: bool, puestos: bool, pagos: bool, certificado: bool}, faltan: {…: string})`
  en `#skat-guia`: 5 pasos con ✓/✗, el texto de lo que falta y un enlace a su tarjeta
  (`#tarjeta-<x>`). Reglas: empresa = `/config/fiscal.completa`; moms = país DK ? (moms 25 y DKK)
  : true; puestos = al menos un puesto activo; pagos = proveedor ≠ `manual` y no de prueba
  (`/datafono/proveedores` → `es_prueba`); certificado = certificado vigente.
- Produces: `ponerMomsDanes()` — `PUT /config/sistema` con `impuesto_pct: 25`, `impuesto_nombre: "Moms"`, `modo_impositivo: "predeterminado"`
  y la moneda DKK por el mismo camino que `guardarMoneda` (código `DKK`, símbolo `kr.`, nombre
  `Dansk krone`).
- Con país DK: tarjeta "Moms y moneda" muestra "Moms 25 % · DKK" sin inputs cuando está así; si no,
  ✗ + botón "Poner 25 % y DKK" (`ponerMomsDanes`). Se ocultan modo configurable, tasas por
  método/tipo y beneficiario del take away. Sin DK: todo como hoy; la guía no aparece y el grupo
  se titula "Ventas e impuestos" (índice y título).

- [ ] **Step 1: Pruebas que fallan:**
  - `"Dinamarca con todo bien: moms fijo y guía en verde"`: `CONFIG_DK`, certificado vigente,
    un puesto, proveedor `rest_generico` → 5 ✓; no hay `#imp-pct` visible.
  - `"Dinamarca con 21 % y euros: botón para corregir"`: `impuesto_pct: 21`, `moneda_codigo: "EUR"`
    → paso 2 ✗; tocar "Poner 25 % y DKK" manda `PUT /config/sistema` con `impuesto_pct: 25` e
    `impuesto_nombre: "Moms"` y el pedido de moneda con `DKK`.
  - `"otro país: sin guía y tasas editables"`: `legal_pais: "AR"` → no existe `#skat-guia`
    visible, el índice dice "Ventas e impuestos", `#imp-efectivo` editable con modo configurable.
- [ ] **Step 2:** Correr → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Correr → PASS; seguridad + humo OK.
- [ ] **Step 5:** Commit `Configuración: guía de Skat en 5 pasos y moms/DKK fijos para Dinamarca`.

### Task 5: Buscador de ajustes

**Files:**
- Modify: `configuracion.html`, `js/i18n/configuracion.js`
- Test: `e2e/configuracion-maqueta.spec.js`

**Interfaces:**
- Produces: `#cfg-buscar` (input arriba del índice) y `buscarAjuste(texto) -> Array<{grupo, tarjeta, titulo}>`:
  busca sin acentos ni mayúsculas en el título de cada tarjeta visible y en su atributo
  `data-claves` (palabras en es/en/da separadas por espacio; p. ej. Registro de ventas:
  `"skat saft certificado oces firma registro informe z x"`). Muestra los resultados debajo; al
  elegir uno: `mostrarGrupo(grupo)` + `scrollIntoView` de la tarjeta.

- [ ] **Step 1: Pruebas que fallan:** `"buscar certificado lleva a Ventas y Skat"` (escribir
  "certificado", elegir el primer resultado → `#grupo-skat` visible y `#tarjeta-registro` en
  pantalla); `"buscar zona encuentra la zona horaria"`; `"buscar sin resultados lo dice"`
  ("xyzzy" → texto "Sin resultados").
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS; seguridad + humo OK.
- [ ] **Step 5:** Commit `Configuración: buscador de ajustes`.

### Task 6: Avisos que llevan al lugar + términos de la tanda + cierre de la Tanda 1

**Files:**
- Modify: textos con "Configuración →" en la web (`grep -rn "Configuración →\|Configuración ->"` sin `node_modules`, `e2e`, `docs`) y en la API (`restaurante-api/app/**/*.py`, sólo mensajes que ve la persona): `oficial.py`, `identidad.py`, `certificados.py`, `preparacion_oficial.py`, routers fiscales.
- Modify: `restaurante-api/app/preparacion_oficial.py` — "IVA (moms) del 25 %" → "Moms del 25 % en todas las ventas".
- Modify: `restaurante-api/CLAUDE.md` §49 (nuevo; la documentación de la web vive ahí): estructura de Configuración, `GRUPOS`, anclas, regla "un dato, un campo".
- Test: `e2e/configuracion-maqueta.spec.js` + `restaurante-api` pruebas rápidas.

**Interfaces:**
- Los textos dicen el camino nuevo: "Configuración → Ventas y Skat → …". Donde la web arma un
  enlace (p. ej. el aviso fiscal de `caja.html`), el `href` es `configuracion.html#skat`.

- [ ] **Step 1:** Prueba `"los avisos de la caja llevan a Ventas y Skat"`: en `caja.html` con
  `/caja/apertura` devolviendo `aviso_fiscal`, el enlace del aviso tiene `href` que termina en
  `configuracion.html#skat`. (Si `caja.html` no enlaza hoy, la prueba sólo verifica el texto.)
- [ ] **Step 2:** FAIL. **Step 3:** Cambiar textos y enlaces (web + API). **Step 4:** PASS;
  `PYTHONUTF8=1 venv/Scripts/python.exe -m unittest discover -s tests -t .` OK en la API;
  `tests_db.test_preparacion_oficial` OK.
- [ ] **Step 5:** Commits en los dos repos; push de los dos (cierre de Tanda 1).

## Tanda 2 — Estadísticas

### Task 7: Barra de pestañas y una sola entrada en el menú

**Files:**
- Create: `js/pestanas-estadisticas.js`
- Modify: `js/sidebar.js` (grupo estadísticas → una entrada; exponer `window.puedeVer(perm, mod) -> bool` con la lógica de `_canSee` + `_canModulo`)
- Modify: `analisis-mes.html`, `historicos.html`, `ventas-estadisticas.html`, `estadisticas-personal.html`, `reservas-estadisticas.html` (incluir el script y un `<div id="pestanas-est">` arriba)
- Create: `e2e/estadisticas-maqueta.spec.js`

**Interfaces:**
- Produces: `PestanasEstadisticas.montar(el: HTMLElement)` — pinta, en este orden, Facturación del
  mes (`analisis-mes.html`), Históricos (`historicos.html`), Ventas (`ventas-estadisticas.html`),
  Personal (`estadisticas-personal.html`), Reservas (`reservas-estadisticas.html`, sólo con
  `puedeVer(null, "reservas")`); marca la del archivo actual.
- Sidebar: `{ href: "analisis-mes.html", icon: "📊", label: "Estadísticas", mod: "estadisticas", perm: "acceso_estadisticas" }`
  queda activo en las cinco páginas (mismo criterio de "actual" que hoy usa el grupo). El menú de
  cadena (línea ~487) apunta a `analisis-mes.html`.

- [ ] **Step 1: Pruebas que fallan:** `"las cinco páginas muestran las mismas pestañas"` (en cada
  archivo, 5 pestañas con esos textos y la actual marcada); `"sin el módulo de reservas no hay
  pestaña Reservas"` (respuesta de módulos sin `reservas` → 4 pestañas); `"el menú tiene una sola
  entrada de estadísticas"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS; seguridad + humo OK.
- [ ] **Step 5:** Commit `Estadísticas: una entrada en el menú y pestañas comunes`.

### Task 8: Facturación del mes (Resumen + Análisis de mes)

**Files:**
- Modify: `analisis-mes.html` (título "📊 Facturación del mes"; agregar sólo lo del Resumen que no
  tenga: comparar tarjeta por tarjeta y anotar en el commit qué se agregó, o "nada")
- Modify: `estadisticas.html` → página mínima que redirige a `analisis-mes.html` conservando
  `location.search` (con su bloque de seguridad)
- Modify: `dashboard.html`, `js/metricas.js`, `estadisticas-personal.html`, `historicos.html`,
  `ventas-estadisticas.html` (enlaces a `estadisticas.html` → `analisis-mes.html`)
- Modify: `e2e/humo.spec.js`, `e2e/facturacion.spec.js`, `e2e/informes.spec.js`,
  `e2e/metricas.spec.js`, `e2e/ventas.spec.js` (las que abren `estadisticas.html`: pasar a
  `analisis-mes.html`; las aserciones sobre tarjetas siguen iguales)
- Test: `e2e/estadisticas-maqueta.spec.js`

- [ ] **Step 1: Pruebas que fallan:** `"estadisticas.html lleva a Facturación del mes"` (abrir
  `estadisticas.html?x=1` → URL final `analisis-mes.html?x=1`); `"Facturación del mes no repite
  tarjetas"` (cada título de tarjeta aparece una sola vez); `"Gastos vs Ventas sólo en Históricos"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS; seguridad + humo OK.
- [ ] **Step 5:** Commit `Estadísticas: Resumen y Análisis de mes juntos en Facturación del mes`;
  push (cierre de Tanda 2).

## Tanda 3 — Términos daneses en el resto

### Task 9: Términos en la web

**Files:**
- Modify: `facturas.html` (CUIT → "CVR / nº de moms" en proveedores; textos de coincidencia por CVR), `importar-ventas.html` (DNI → CPR-nummer; planilla → hoja de cálculo), `usuarios.html`, `cadena-personal.html` (DNI → CPR-nummer), `salarios.html` (cargas sociales → costos del empleador; "liquidación" queda), `stock.html` (planilla), `analisis-mes.html` y demás estadísticas (IVA → moms), `js/moneda.js`, `terminos.html` (castellano: IVA → moms), y sus `js/i18n/*.js`.
- Test: `e2e/terminos-maqueta.spec.js` (nuevo)

**Interfaces:**
- Antes de cambiar la etiqueta del DNI: verificar con `grep` quién ve el campo (`usuarios.html`,
  `cadena-personal.html`, `importar-ventas.html`) y si sale en algún listado o exportación. Si
  sale en un listado visible a roles sin `acceso_usuarios`, **parar y avisar al dueño** (no
  cambiar permisos sin su OK).

- [ ] **Step 1: Prueba que falla** `"no quedan términos argentinos a la vista"`: abrir con la API
  simulada `configuracion.html`, `facturas.html`, `usuarios.html`, `salarios.html`,
  `importar-ventas.html`, `analisis-mes.html` y verificar que `document.body.innerText` no
  contiene `CUIT`, `IVA`, `DNI`, `Cargas sociales`, `Razón social`, `Planilla` (palabras
  enteras), en castellano.
- [ ] **Step 2:** FAIL. **Step 3:** Cambiar textos + claves de los diccionarios (con `node
  tools/extraer-i18n.js` para ver claves huérfanas). **Step 4:** PASS; seguridad + humo OK.
- [ ] **Step 5:** Commit `Términos daneses en la web (CVR, moms, CPR, costos del empleador)`.

### Task 10: Términos en los textos de la API que ve la gente

**Files:**
- Modify: mensajes de `restaurante-api/app/**/*.py` con "IVA" o "CUIT" que salen en respuestas
  (`HTTPException(detail=…)`, textos de tickets en castellano, `preparacion_oficial.py`); NO
  comentarios, NO nombres de variables/columnas, NO lo firmado ni el SAF-T.
- Test: `restaurante-api/tests/test_reglas_para_lo_nuevo.py` — nueva
  `test_sin_terminos_argentinos_en_mensajes`: recorre los `.py` de `app/` con `ast`, junta los
  strings que son argumento de `HTTPException(detail=…)` y falla si contienen `CUIT` o `IVA`
  como palabra.

- [ ] **Step 1:** Escribir la prueba. **Step 2:** FAIL (lista los mensajes). **Step 3:**
  Cambiar los mensajes. **Step 4:** PASS + pruebas rápidas OK.
- [ ] **Step 5:** Commit; push de los dos repos.

### Task 11: Cierre

- [ ] `node tools/humo-ci.js` OK; `npx playwright test configuracion-maqueta estadisticas-maqueta terminos-maqueta` OK.
- [ ] `restaurante-api/CLAUDE.md` §49 completo (Configuración, Estadísticas, términos) y memoria
  del proyecto actualizada.
- [ ] Mensaje al dueño con **la tabla final de términos cambiados** (archivo y texto), lo que se
  quitó, y lo que quedó para otra tanda (exe/apps, "insumos").
