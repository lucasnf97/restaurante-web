# Configuración y Estadísticas: reorganización + términos daneses — diseño

**Fecha:** 2026-11-30 · **Pedido por:** el dueño · **Repos:** restaurante-web (principal) y
restaurante-api (sólo textos que la web muestra).

## 1. Por qué

La web de gestión creció pantalla por pantalla y hoy cuesta encontrar las cosas:
- **Configuración** es una lista de 17 secciones desplegables, sin orden por tema. Lo de Skat
  está repartido en cinco lugares, hay datos repetidos y secciones viejas escondidas. Una de
  ellas tiene el único selector de **zona horaria**: hoy no se puede cambiar (Breto la necesita
  en Copenhague).
- **Facturación y Estadísticas** son 6 páginas; "Resumen" y "Análisis de mes" muestran casi las
  mismas ~17 tarjetas y "Gastos vs Ventas" está dos veces.
- Los textos usan términos argentinos (CUIT, IVA, DNI, "cargas sociales"…) y el producto se vende
  en Dinamarca.

Nadie usa todavía la web en producción (todos los restaurantes son demos): se puede mover y
juntar sin cuidar costumbres.

**Éxito:** el dueño o gerente de un restaurante danés encuentra cada ajuste en uno o dos clics,
ve qué le falta para cumplir con Skat y lee los términos que usa su contador.

## 2. Qué se hace y qué no

**Sí:**
- Configuración en una página con índice lateral y 6 grupos (sección 4).
- Estadísticas como una sola entrada del menú con pestañas; "Resumen" + "Análisis de mes" se
  funden en "Facturación del mes" (sección 5).
- Términos daneses en lugar de los argentinos, en toda la web y en los textos de la API que la
  web muestra (sección 6).
- Quitar lo repetido y lo escondido sin uso; arreglar la zona horaria.

**No:**
- No cambia ningún dato, regla ni cálculo: mismos endpoints, mismas columnas, mismo dinero.
- No se rediseña el resto de la web (Reservas, Stock, Salarios…) ni el exe, la comandera o el
  Portal (los términos del exe/apps quedan para después; ver 6.3).
- No se agregan funciones nuevas fuera de lo listado (memoria "prioridad: sólo obligaciones").

**Lo que sería un fracaso aunque funcione:** que un ajuste que hoy existe quede inaccesible; que
dos lugares vuelvan a editar el mismo dato; que un aviso del sistema lleve a un lugar que ya no
existe.

## 3. Enfoques considerados

| | Configuración | Estadísticas |
|---|---|---|
| **A (elegido)** | Una página, índice a la izquierda, un grupo visible por vez, dirección propia por grupo (`#skat`) | Una entrada en el menú y pestañas arriba; "Resumen" + "Análisis de mes" en una sola |
| B | Una página por grupo en el menú lateral (suma entradas: lo contrario de lo buscado) | Todo en un único archivo (sin beneficio visible y con riesgo de choques de nombres entre scripts, ya pasó) |
| C | Mantener el acordeón: reordenar y borrar lo repetido (barato, sigue siendo una lista larga) | — |

El dueño eligió **A + A** (2026-11-30).

## 4. Configuración (`configuracion.html`)

### 4.1 Forma
- **Índice a la izquierda** (en el teléfono: un selector arriba) con los 6 grupos; se ve uno por
  vez. Cada grupo tiene su ancla: `configuracion.html#restaurante`, `#skat`, `#personal`,
  `#accesos`, `#pantallas`, `#datos`. Sin ancla abre el primero que el usuario puede ver.
- **Tarjetas** dentro de cada grupo (no desplegables): título, una línea de ayuda, los campos y
  su botón Guardar, como hoy.
- **Buscador** arriba del índice: filtra por texto (títulos, etiquetas y una lista de palabras
  clave por tarjeta, en los tres idiomas) y lleva a la tarjeta.
- Cada tarjeta conserva sus permisos de hoy (lo que hoy ve sólo admin/gerente, sigue igual). Un
  grupo sin tarjetas visibles no aparece en el índice.

### 4.2 Grupos y qué va en cada uno

| Grupo | Tarjetas (de dónde salen hoy) |
|---|---|
| 🏪 **El restaurante** | Nombre comercial y logo (Datos del restaurante + Datos del negocio del ticket, **una sola vez**) · Contacto: teléfono y correo · **Zona horaria** (hoy escondida) y **Cierre del día** (hora de corte + cerrar fichajes / caja a esa hora) |
| 🧾 **Ventas y Skat** | Guía de 5 pasos (4.3) · después: Informes X y Z, Exportar SAF-T, Revisar el registro |
| 👥 **Personal** | Cómo ficha el personal · Período de nómina · Costos del empleador (hoy "Cargas sociales") · Descuento personal |
| 🔐 **Accesos** | Roles y permisos · Modo edición · Registro de actividad |
| 🖥️ **Pantallas** | Paneles de inicio por rol / usuario / plantillas (hoy "Dashboard") |
| 🗄️ **Datos** | Base de datos (exportar / restaurar), como hoy: sólo con modo edición |

### 4.3 Ventas y Skat: los 5 pasos
Arriba del grupo, una fila de pasos con ✓ / ✗ y lo que falta, que lleva a su tarjeta:

1. **Datos de la empresa** — nombre como figura en el CVR, CVR, dirección legal y del local, país
   fiscal. Lo que sale en el recibo se toma de acá (no hay otra tarjeta de "datos del ticket").
2. **Moms y moneda** — con país fiscal **Dinamarca**: si ya está en moms 25 % y DKK, se muestra
   así, sin campos para editar; si no, ✗ con un botón "Poner 25 % y DKK" (guarda con los mismos
   endpoints de hoy). Las tasas por método de pago / tipo de pedido y el "beneficiario del IVA
   reducido del take away" **no aparecen** con DK (no existen en Dinamarca). Con otro país, se
   muestran como hoy. Divisas y tasas de cambio siguen acá.
3. **Puestos de venta** — como hoy.
4. **Medios de pago** — datáfono (Pagos con tarjeta), salas de pago con QR y plataformas de
   reparto. ✗ si la tarjeta está "a mano" o en un proveedor de prueba.
5. **Certificado e inicio del registro** — cargar el certificado, ver su vencimiento e iniciar.

El estado de cada paso sale de lo que la página ya lee (`/config/fiscal`, `/fiscal/…`,
`/config/sistema`); no hace falta un endpoint nuevo. Si país fiscal ≠ DK, la guía no aparece y
el grupo se llama "Ventas e impuestos".

### 4.4 Lo que se quita
- Las secciones escondidas duplicadas: Impuestos (`sec-impuestos`), Período de facturación
  salarial (`sec-facturacion`) y Horario de cierre de turno (`sec-corte`), y sus `id`
  repetidos. La zona horaria (que sólo estaba en `sec-corte`) pasa a El restaurante.
- La tarjeta "Datos del negocio (ticket de pago)". **Hoy dos formularios guardan el mismo dato**:
  "Datos del restaurante" (`guardarRestaurante`) y "Datos del negocio" (`guardarNegocio`) escriben
  los dos `neg_nombre` y el logo. Regla: **un dato, un campo**. Cómo queda, sin cambiar columnas:

  | Dato | Columna(s) | Dónde se edita |
  |---|---|---|
  | Nombre comercial, logo | `neg_nombre`, logo | El restaurante |
  | CVR | `legal_cuit` (el ticket danés ya lo toma de acá: `identidad.cabecera_ticket`) | Datos de la empresa. `neg_cuit` deja de mostrarse; con país ≠ DK el ticket usa `neg_cuit` primero → el formulario guarda el mismo valor en las dos columnas |
  | Dirección que sale en el ticket | `neg_direccion` | Se arma sola desde "Dirección del local" (calle, número, CP, ciudad) al guardar Datos de la empresa |
  | Teléfono del ticket | `neg_telefono` | El restaurante → Contacto |
  | Nombre del impuesto | `neg_impuesto_nombre` | Con DK se guarda "Moms" solo; con otro país, en Moms y moneda |

  Los "contactos" de la sección legal (número y correo) se revisan al construir: si son el mismo
  dato que el contacto del local, quedan uno; si son de la empresa (para Skat), quedan en Datos de
  la empresa con esa aclaración.

### 4.5 Enlaces que tienen que seguir llevando al lugar
Los avisos que hoy dicen "Configuración → …" (aviso fiscal de la caja, `oficial.py`,
`identidad.py`, la lista «¿Listo para oficial?», el sidebar) pasan a apuntar al ancla del grupo
(`configuracion.html#skat`). Buscar todas las menciones a "Configuración →" en la web y en la API.

## 5. Estadísticas

### 5.1 Forma
- **Una entrada** en el menú lateral: "📊 Estadísticas" (hoy "Facturación y Estadísticas" con 6
  hijos). Lleva a Facturación del mes.
- **Barra de pestañas** común (un componente en `js/`, como `sidebar.js`) arriba de cada página:
  Facturación del mes · Históricos · Ventas · Personal · Reservas. Cada pestaña sigue siendo su
  archivo HTML (no se juntan los scripts). Una pestaña sin permiso o sin módulo no aparece
  (Reservas sólo con el módulo de reservas).
- El dashboard de cadena (`cadena.html`) no cambia.

### 5.2 Facturación del mes = Resumen + Análisis de mes
- Base: `analisis-mes.html` (selector Mes/Año, métricas, gráficos, previsión, detalle).
- De `estadisticas.html` (Resumen) entra lo que no esté ya: si alguna tarjeta del balance o el
  "Progreso del mes" no está en Análisis, se agrega UNA vez. "Gastos vs Ventas" queda sólo en
  Históricos. Los "accesos directos" se van (los reemplazan las pestañas). Los widgets
  personalizables del Resumen se van: el lugar para personalizar es el Panel principal.
- `estadisticas.html` queda como redirección a la nueva página (los enlaces viejos y los
  marcadores siguen funcionando), o se renombra y se actualizan todos los enlaces; el que
  construye elige y lo anota.

### 5.3 Lo que se quita
- La página Resumen como pantalla propia y sus tarjetas repetidas.
- La segunda copia de "Gastos vs Ventas".

## 6. Términos daneses

### 6.1 Regla
Los conceptos legales, fiscales y laborales se dicen como en Dinamarca, también en la versión en
castellano de la web (la versión en danés ya usa varios). El vocabulario general en castellano
no se cambia (ver 6.3).

### 6.2 Tabla de cambios

| Hoy (argentino) | Pasa a | Dónde | Nota |
|---|---|---|---|
| CUIT / CIF / NIF · CUIT | **CVR** (CVR-nummer) | Datos de la empresa, proveedores (facturas), ticket | En proveedores: "CVR / nº de moms" (un proveedor extranjero tiene su número de IVA de la UE) |
| IVA | **Moms** | Configuración, estadísticas, facturas, importar, recibos de la web, términos (castellano) | "Ventas netas (sin moms)", "Moms (impuesto)" |
| Razón social | **Nombre de la empresa (como figura en el CVR)** | Datos de la empresa | |
| DNI | **CPR-nummer** | Usuarios, ficha de cadena, importar | ⚠ El CPR es dato confidencial (databeskyttelsesloven § 11): el que construye verifica quién lo ve hoy y que no aparezca en listados; si se ve de más, se avisa al dueño antes de cambiarlo |
| Cargas sociales | **Costos del empleador** (feriepenge, pensión, ATP, barsel…) | Configuración, Salarios, Facturación del mes | El % sigue siendo el mismo dato |
| Beneficiario del IVA reducido del Take Away | (no se muestra con país DK) | Configuración | En Dinamarca el moms es 25 % para todo |
| Planilla | **Hoja de cálculo** | Importar, Stock | Argentinismo; trivial |

La tabla final con cada cambio hecho (archivo y texto) va en el mensaje al dueño al terminar.

### 6.3 Lo que no se cambia (y por qué)
- **"Insumos"** (727 apariciones): es vocabulario, no un concepto legal; el danés de la web ya
  dice "råvarer".
- **Exe, comandera y Portal**: el exe no usa ninguno de estos términos; la comandera y el Portal
  tienen 4 apariciones. Quedan para una tanda aparte si el dueño la pide.
- Los **nombres internos** (columnas `legal_cuit`, variables `iva`) no cambian: sólo lo que se lee.

### 6.4 Traducciones
La clave de cada traducción es el texto en castellano (`js/i18n/*.js`): cambiar un texto obliga a
cambiar su clave en el diccionario, o la traducción se pierde y aparece en castellano. Revisar
con `tools/extraer-i18n.js`.

## 7. Restricciones

- Página nueva o cambiada: bloque de seguridad (`node tools/seguridad.js --escribir`), humo de
  todas las páginas (`node tools/humo-ci.js`), sin librerías de afuera (CLAUDE.md §37).
- Pruebas que hoy apuntan a estas páginas: `e2e/humo`, `facturacion`, `informes`, `metricas`,
  `ventas`, `arenero/configuracion`. Se actualizan en la misma tanda (las e2e corren contra la
  base real, sólo lectura salvo el arenero).
- Tema claro/oscuro con los tokens de `css/tema.css`; móvil con `css/movil.css`.
- `const`/`let` globales: no repetir los de `api.js` / `sidebar.js` (choque de nombres).

## 8. Orden

1. **Configuración** (incluye la zona horaria y los términos de Configuración) → probar, subir,
   mostrar al dueño.
2. **Estadísticas** (pestañas + Facturación del mes + términos de esas páginas) → probar, subir.
3. **Términos en el resto** (facturas, importar, usuarios, salarios, términos legales, textos de
   la API) → probar, subir, y la tabla final de cambios al dueño.

## 9. Decisiones del que construye (marcadas para revisar)
- Redirección vs. renombre de `estadisticas.html` (5.2).
- Palabras clave del buscador de Configuración.
- Ícono y orden exacto de las pestañas.
