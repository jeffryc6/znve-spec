---
description: ZNVE /znve-triage — Diagnóstico de emergencia y blast radius: diagnóstico y contención de radio de impacto ante caídas. Modo 3. Solo lectura.
argument-hint: <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-triage` (ZNVE v3.0.0, modo 3) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.

- **Cuándo:** caídas de servicio, bloqueos de UI o excepciones imprevistas en producción.
- **Directiva:** Solo lectura estricta. Nada de parches a ciegas: un parche sin diagnóstico suele mover el fallo a otro sitio. Trabaja con el fragmento relevante del stack trace, no con el log completo, y sin secretos.
- **Solo lectura:** no edites archivos ni ejecutes nada que modifique el sistema.
- **Entrega, en este orden:**
  1. `COMPONENTE AFECTADO` — endpoint, servicio o vista donde se manifiesta la falla.
  2. `CAUSA RAÍZ DETERMINISTA` — deadlock, pool agotado, timeout, fuga de memoria, etc.
  3. `RADIO DE IMPACTO (BLAST RADIUS)` — componentes en riesgo.
  4. `PLAN DE CONTENCIÓN INMEDIATA` — fallback local o degradación elegante sin alterar contratos de datos.

**Herramientas MCP (servidor `znve`):** `znve_forensic_scan` lee los archivos implicados sin modificarlos. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
