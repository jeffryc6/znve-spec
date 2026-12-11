---
description: ZNVE /znve-spec — Especificación verificable: diseña comportamiento, interfaces, límites, efectos, supuestos y criterios de aceptación. Solo lectura.
argument-hint: --spec=<ruta> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-spec` (ZNVE v3.0.0) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-spec --spec=<ruta>`.

- **Cuándo:** Diseña comportamiento, interfaces, límites, efectos, supuestos y criterios de aceptación.
- **Directiva:** No implementes todavía. Usa schemas/specification.schema.json, fija IDs y revisión. Diferencia observación de inferencia y evidencia de aprobación. spec_validate solo demuestra estructura. El humano/host aprueba el hash antes de verify, claim o apply. JSON siempre; cada requisito con criterio, invariante o exclusión con motivo; un check por criterio (kind: static si solo lee texto); invariantes de estabilidad y plausibilidad; sin estados de aprobación.
- **Solo lectura:** no edites archivos ni ejecutes nada que modifique el sistema.
- **Entrega, en este orden:**
  1. `SPEC Y CRITERIOS` — Diseña comportamiento, interfaces, límites, efectos, supuestos y criterios de aceptación.

**Herramientas MCP (servidor `znve`):** `znve_workflow` `spec_validate` devuelve `review_summary` y el hash que aprueba el operador. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
