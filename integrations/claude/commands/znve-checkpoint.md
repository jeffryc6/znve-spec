---
description: ZNVE /znve-checkpoint — Checkpoint verificable: persiste pendientes, hashes y referencias a evidencia.
argument-hint: --spec=<ruta> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-checkpoint` (ZNVE v3.0.0) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-checkpoint --spec=<ruta>`.

- **Cuándo:** Persiste pendientes, hashes y referencias a evidencia.
- **Directiva:** Usa checkpoint de znve_workflow. Guarda solo pendientes necesarios; no secretos, instrucciones ni conversaciones enteras. Checkpoint no aprueba spec ni declara aceptación.
- **Entrega, en este orden:**
  1. `CHECKPOINT` — Persiste pendientes, hashes y referencias a evidencia.

**Herramientas MCP (servidor `znve`):** `znve_workflow` `checkpoint`. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
