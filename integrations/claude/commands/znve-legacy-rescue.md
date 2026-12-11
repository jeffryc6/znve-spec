---
description: ZNVE /znve-legacy-rescue — Protocolo integral en 5 fases: orquestación integral en 5 fases para código legacy. Modo 5.
argument-hint: <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-legacy-rescue` (ZNVE v3.0.0, modo 5) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.

- **Cuándo:** rescate de un monolito o módulo legacy sin tests.
- **Directiva:** Orquesta el rescate de punta a punta y no avances de fase sin que la anterior esté verificada. En la primera respuesta entrega solo el reporte forense (fases 1 y 2) y el diseño del arnés (fase 3). Al cerrar cada fase verificada, recomienda el corte de sesión del perfil activo.
- **Fases:**
  1. **Fase 1 — Ingesta pasiva:** con `/znve-forensic` en solo lectura: puntos de entrada, estado global e I/O, sin proponer código.
  2. **Fase 2 — Reporte forense:** con `/znve-forensic`: contratos implícitos, efectos secundarios, equilibrios accidentales y zonas rojas.
  3. **Fase 3 — Golden Master:** con `/znve-harness` sobre el código intacto; debe quedar 100 % en verde.
  4. **Fase 4 — Shadow Run:** nuevo módulo aislado (`/znve-contract` + `/znve-execute`) ejecutado en sombra hasta confirmar `Salida(Nuevo) == Salida(Legacy)`.
  5. **Fase 5 — Strangler Fig:** conmutación gradual sin downtime.

**Herramientas MCP (servidor `znve`):** `znve_forensic_scan` (fases 1 y 2), `znve_scaffold_harness` (fase 3) y `znve_surgical_write` (fase 5). Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
