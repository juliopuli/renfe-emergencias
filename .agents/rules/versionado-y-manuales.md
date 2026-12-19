---
trigger: always_on
description: Regla obligatoria de control de versiones (SemVer) y actualización automática de los 3 manuales PDF (Operador, Gestor y Admin).
---

# Control de versiones (SemVer) y Manuales PDF

## 1. Control de versiones (Semantic Versioning)
- La versión oficial de la aplicación se guarda en `config.js` (`export const APP_VERSION = 'X.Y.Z';`) y se muestra en la interfaz y en los 3 manuales PDF.
- Versión inicial: **`1.0.0`**.
- **Reglas de incremento obligatorio** en cada cambio publicado:
  - **Arreglo de errores (PATCH — 3er número, ej. `1.0.0` → `1.0.1`)**: correcciones de fallos, ajustes menores sin nueva funcionalidad.
  - **Nueva capacidad (MINOR — 2º número, ej. `1.0.1` → `1.1.0`)**: nuevas opciones, botones, campos, filtros o mejoras funcionales compatibles.
  - **Cambios grandes (MAJOR — 1er número, ej. `1.1.0` → `2.0.0`)**: rediseños completos, cambios de arquitectura o cambios incompatibles de flujo/datos.
- Actualizar siempre `APP_VERSION` en `config.js`, el caché de `sw.js` y el query string `?v=...` en `index.html` y `app.js`.

## 2. Actualización automática de los 3 Manuales PDF
Existen 3 manuales oficiales en la raíz del proyecto, siempre nombrados con la versión actual:
1. `Manual_Operador_v<X.Y.Z>.pdf`
2. `Manual_Gestor_v<X.Y.Z>.pdf`
3. `Manual_Admin_v<X.Y.Z>.pdf`

- **Cada vez que se realice un cambio en la app que afecte a pantallas, botones, flujos o funcionalidades descritas en cualquiera de los manuales**, se debe:
  1. Actualizar las capturas de pantalla afectadas (en `scripts/screenshots/`) si cambió la interfaz.
  2. Actualizar el contenido/flechas en `scripts/build_manuals.py`.
  3. Regenerar directamente los PDFs afectados con el nuevo número de versión (eliminando las copias PDF de la versión anterior si procede) **sin esperar a que el usuario lo pida**.
  4. Indicar en la respuesta final la nueva versión (`vX.Y.Z`) y los PDFs actualizados.
