# vendor/ — librerías de terceros, copiadas acá (hardening caso 5, 2026-11-27)

La web ya **no carga código de servidores ajenos** (jsdelivr, cdnjs, quilljs). Antes, si uno de
esos servidores era hackeado, su código corría con la sesión del usuario (el token vive en
`localStorage`). Copiadas acá, se publican con el resto del sitio y no cambian solas. Además deja
la web lista para una Content-Security-Policy sin dominios de terceros (caso 6).

| Librería | Versión | Dónde se usa | Licencia |
|---|---|---|---|
| Chart.js (`chart.umd.js`) | 4.4.3 | analisis-mes, cadena, estadisticas-personal, reservas-estadisticas, ventas-estadisticas | MIT |
| pdf.js (legacy build) | 6.5.438 | facturas (visor con recuadros) | Apache-2.0 |
| pdf-lib | 1.17.1 | facturas (unir PDFs) | MIT |
| Quill | 2.0.2 | productos (editor de recetas) | BSD-3-Clause |
| qrcodejs | 1.0.0 | configuracion (QR del TPV virtual) | MIT |
| Fuentes Poppins + Figtree (`@fontsource/*`, en `fuentes-5.3.0/`) | 5.3.0 | reserva, takeaway, dividir (páginas públicas de clientes) | OFL-1.1 |

**Fuentes (hardening caso 13, 2026-11-28):** antes salían de Google Fonts y la IP de cada cliente
que abría reservas, take away o dividir la cuenta iba a Google. Ahora se sirven desde el sitio y
la CSP ya no permite `fonts.googleapis.com` ni `fonts.gstatic.com`. Sólo los subconjuntos
`latin` y `latin-ext` (cubren castellano, inglés y danés) y sólo `woff2`. `fuentes.css` lo arma
un script a partir del CSS del paquete, con los mismos `unicode-range`; los `.woff2` son los del
paquete sin tocar.

**Cambios de versión al traerlas (2026-11-27):**
- pdf.js 3.11.174 → **6.5.438**: la 3.x ejecutaba código de un PDF armado (CVE-2024-4367), y
  facturas abre PDFs de proveedores. Desde la 4 es un módulo ES: se carga con
  `<script type="module">` y deja `window.pdfjsLib`. Los `.mjs` se renombraron a `.js` (mismo
  contenido) para que cualquier servidor los sirva como JavaScript. Además `getDocument` va con
  `isEvalSupported: false`.
- Quill 1.3.7 → **2.0.2** (no 2.0.3): la 1.3.7 armaba el HTML pegado con `innerHTML`
  (GHSA-4943-9vgg-gr5r); la 2.0.3 tiene un aviso propio sin arreglo (GHSA-v3m3-f69x-jf25). Se
  guarda con `getSemanticHTML()` (la 2 guarda las viñetas como `<ol data-list="bullet">` en
  `root.innerHTML`). La receta se MUESTRA en un iframe `sandbox` sin scripts.
- Chart.js, pdf-lib y qrcodejs: misma versión que antes; verificadas byte a byte contra npm Y
  contra el CDN que se usaba.

**Integridad:** los archivos son los del paquete de npm **sin tocar** (npm verifica el sha512 del
paquete al bajarlo). Huellas sha256 (primeros 16):

| Archivo | sha256 |
|---|---|
| `chartjs-4.4.3/chart.umd.js` | `6e708cb2c2b41604…` |
| `pdf-lib-1.17.1/pdf-lib.min.js` | `0f9a5cad07941f08…` |
| `pdfjs-6.5.438/pdf.min.js` | `522ad2c83bc8a001…` |
| `pdfjs-6.5.438/pdf.worker.min.js` | `b4c8353ded0d88d2…` |
| `qrcodejs-1.0.0/qrcode.min.js` | `c541ef06327885a8…` |
| `quill-2.0.2/quill.js` | `e6aeee50e3a5afcf…` |
| `quill-2.0.2/quill.snow.css` | `6005ac521f488a6a…` |
| `fuentes-5.3.0/files/figtree-latin-400-normal.woff2` | `8f98dd642986f1fa…` |
| `fuentes-5.3.0/files/figtree-latin-500-normal.woff2` | `953a6a4294b1205a…` |
| `fuentes-5.3.0/files/figtree-latin-600-normal.woff2` | `367d713287918784…` |
| `fuentes-5.3.0/files/figtree-latin-ext-400-normal.woff2` | `3f58126100ed4da0…` |
| `fuentes-5.3.0/files/figtree-latin-ext-500-normal.woff2` | `65f0ca6dc939a76e…` |
| `fuentes-5.3.0/files/figtree-latin-ext-600-normal.woff2` | `066f04a662a3b3f7…` |
| `fuentes-5.3.0/files/poppins-latin-500-normal.woff2` | `cd36de204aca2d5f…` |
| `fuentes-5.3.0/files/poppins-latin-600-normal.woff2` | `f4e80d9dfd374d02…` |
| `fuentes-5.3.0/files/poppins-latin-ext-500-normal.woff2` | `af5fda16a19169e0…` |
| `fuentes-5.3.0/files/poppins-latin-ext-600-normal.woff2` | `bb1f2d582e7fba58…` |

**Para actualizar una:** `npm pack <paquete>@<versión>` en una carpeta temporal, copiar el archivo
de `package/dist` a una carpeta nueva `vendor/<nombre>-<versión>/` (con su LICENSE), cambiar las
páginas que la usan, **`paquetes.json`** (lo lee `restaurante-api/tools/auditar-dependencias.ps1`)
y esta tabla. Probar las pantallas que la usan. No editar los archivos de acá a mano.
