---
description: ZNVE /znve-audit — Auditoría forense de recursos y seguridad: hardening de hilos, memoria, descriptores y seguridad. Modo 6. Solo lectura.
argument-hint: --target=<módulo> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-audit` (ZNVE v3.0.0, modo 6) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-audit --target=<módulo>`.

- **Cuándo:** fugas de memoria, cuellos de botella, bloqueos de UI, logs ruidosos o puertos expuestos.
- **Directiva:** Nada de parches cosméticos ni retardos arbitrarios; ataca la causa raíz y entrega la hoja de remediación para aprobación.
- **Solo lectura:** no edites archivos ni ejecutes nada que modifique el sistema.
- **Entrega, en este orden:**
  1. `CONCURRENCIA E HILOS` — contención, bloqueos del UI Thread o procesos zombis.
  2. `SUPERFICIE DE RED Y SEGURIDAD` — timeouts, puertos expuestos y manejo de desconexión.
  3. `CICLO DE VIDA Y RECURSOS` — handles no liberados, listeners huérfanos o buffers saturados.
  4. `HOJA DE REMEDIACIÓN` — acciones atómicas priorizadas por severidad.

**Herramientas MCP (servidor `znve`):** `znve_audit_resources` evalúa los fragmentos sospechosos y `znve_forensic_scan` los lee. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
