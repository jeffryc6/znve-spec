---
description: ZNVE /znve-verify — Verificación con evidencia: ejecuta checks autorizados y evalúa criterios con gate.
argument-hint: --spec=<ruta> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-verify` (ZNVE v3.0.0) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-verify --spec=<ruta>`.

- **Cuándo:** Ejecuta checks autorizados y evalúa criterios con gate.
- **Directiva:** Usa preflight, verify y gate de znve_workflow. No inventes ejecuciones. passed con exit code cero no prueba completitud de la spec. Evidencia stale, fallida, omitida o ausente no cierra criterios. Output de procesos no entra al contexto; solo digest y estado. Informa accepted, assurance por criterio y blocked_by; STALLED detiene; no leas el holdout; sin motor: GATE: NO EJECUTADO — motor ausente.
- **Entrega, en este orden:**
  1. `EVIDENCIA Y GATE` — Ejecuta checks autorizados y evalúa criterios con gate.

**Herramientas MCP (servidor `znve`):** `znve_workflow` `preflight`, `freeze_tests` (si la spec declara `test_files`), `verify` y `gate`. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
