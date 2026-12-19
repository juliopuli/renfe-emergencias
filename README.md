# Asistencia en Vía — App de Reparto en Emergencias

Aplicación web móvil (**PWA**) publicada en **GitHub Pages** y conectada directamente a **Supabase (PostgreSQL en la nube)**, sin necesidad de servidores propios.

## Características

- **Acceso de Operador**: pantalla inicial con teclado numérico para introducir el **PIN de 4 dígitos** de la intervención. Al validar el PIN se abre la pantalla visual de reparto:
  - **Persona atendida** (selección única): Hombre, Mujer, Niño, Niña.
  - **Productos entregados** (selección múltiple): Agua, Barrita energética, Manta, Toallitas refrescantes y Manta térmica.
  - Botón **GRABAR**: guarda al instante y deja la pantalla en blanco para la siguiente persona.
- **Cola offline automática**: si se pierde cobertura en la vía, los registros se almacenan en el teléfono y se sincronizan automáticamente con Supabase cuando vuelve la señal (sin duplicados).
- **Panel de Gestor / Administrador**: protegido con PIN de gestor validado dentro de Supabase (por defecto `123456`, modificable en la tabla `app_settings` de Supabase). Permite dar de alta intervenciones, obtener el PIN automático, ver el seguimiento en tiempo real y cerrar/reabrir intervenciones.

## Arquitectura

- **Frontend estático (GitHub Pages)**: `index.html`, `styles.css`, `app.js`, `icons.js`, `config.js`, `manifest.json`, `sw.js`, `icon.svg`.
- **Base de datos en la nube (Supabase)**: tablas `interventions`, `distributions` y `app_settings` con Row Level Security (RLS) activado y acceso únicamente mediante funciones RPC `SECURITY DEFINER` definidas en `supabase_schema.sql`.
