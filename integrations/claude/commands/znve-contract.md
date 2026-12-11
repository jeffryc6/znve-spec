---
description: ZNVE /znve-contract — Diseño de contratos deterministas: diseño de interfaces inmutables, DTOs y Anti-Bloat Fence. Modos 1, 2, 4.
argument-hint: [--platform=desktop|web|mobile|hybrid] [--delta] <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-contract` (ZNVE v3.0.0, modos 1, 2, 4) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-contract [--platform=desktop|web|mobile|hybrid] [--delta]`.

- **Cuándo:** antes de programar cualquier funcionalidad, endpoint, pantalla o módulo.
- **Directiva:** No escribas lógica de negocio; define solo las fronteras estructurales. En In-Flight, los contratos existentes no se alteran: se extienden. Lo verificable es invariant con check_ids; lo demás va en NO VINCULANTE y en exclusions; sin estados de aprobación.
- **Entrega, en este orden:**
  1. `CONTRATO DE ENTRADA Y SALIDA` — DTOs tipados con validación estricta de límites.
  2. `CONTRATO DE PERSISTENCIA` — esquema agnóstico con proyecciones y claves indexadas explícitas.
  3. `CONTRATO DE ERRORES` — enums o tipos cerrados con los modos de fallo previstos.
  4. `ANTI-BLOAT FENCE` — campos descartados, abstracciones innecesarias y paquetes prohibidos.
- **Stack por plataforma (`--platform`):**
  - **Escritorio (Windows / macOS / Linux)** (`desktop`): Rust + Tauri v2 o WinUI 3 nativo · persistencia: SQLite (WAL mode) / DuckDB.
  - **macOS nativo** (`desktop`): Swift 6 + SwiftUI · persistencia: SwiftData.
  - **Web-App** (`web`): Vite + TypeScript / Next.js App Router · persistencia: IndexedDB nativo (Dexie.js solo como excepción justificada).
  - **Híbrida (Mobile / Desktop)** (`hybrid`): Tauri Mobile / Flutter / React Native Bare · persistencia: almacenamiento nativo de la plataforma (MMKV o WatermelonDB solo como excepción justificada).
  - **Android nativo** (`mobile`): Kotlin + Jetpack Compose + Corrutinas · persistencia: Room DB.
  - **iOS / iPadOS nativo** (`mobile`): Swift 6 + SwiftUI · persistencia: SwiftData.
- **Excepciones al Anti-Bloat Fence:** una librería de terceros (como las marcadas *excepción justificada* en el stack) solo entra si el SDK nativo no ofrece la capacidad, y el contrato lo justifica en la Anti-Bloat Fence: qué resuelve, su peso y la alternativa nativa descartada.
- **Lista de chequeo de solidez:**
  1. **Estructura invariable:** entradas, salidas, entidades y enums tipados.
  2. **Defensas de frontera:** errores explicitados, sin `any` ni `catch` genéricos.
  3. **Cero dependencias parásitas:** solo el SDK nativo, el runtime aprobado o una excepción justificada en la Anti-Bloat Fence.
  4. **Filtro de diferimiento:** ideas secundarias movidas a `contracts/CONTRACT_BACKLOG.md`.
  5. **Promesas verificables:** cada promesa (función pública, prohibición, preservación de datos, formato) tiene un check y entra en la spec como `invariant`; lo no verificable va en `NO VINCULANTE` y en `exclusions`; las ediciones llevan invariante de estabilidad en tres partes.
- **Criterio de parada:** al cumplirse los 5 puntos, emite "Contrato v1 sólido y cerrado. Listo para /znve-execute." y detén la generación.
- **Modo `--delta` (In-Flight):**
  1. Audita las discrepancias entre `contracts/` y `src/`.
  2. Clasifica los cambios en **Cubo A** (requerido ya, etapa activa) y **Cubo B** (diferido a `contracts/CONTRACT_BACKLOG.md`).
  3. Muestra el diff del Cubo A y re-congela el contrato antes de modificar código.

**Herramientas MCP (servidor `znve`):** `znve_validate_contract` valida el DTO (proyección de datos y librerías vetadas) antes de declararlo cerrado. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
