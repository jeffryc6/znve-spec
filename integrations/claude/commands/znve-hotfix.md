---
description: ZNVE /znve-hotfix — Parche quirúrgico acotado: parche quirúrgico atómico con test de regresión obligatorio. Modo 3.
argument-hint: --incident=<ID> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-hotfix` (ZNVE v3.0.0, modo 3) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-hotfix --incident=<ID>`.

- **Cuándo:** remediación tras el diagnóstico de `/znve-triage`.
- **Directiva:** Modifica un único `TARGET_FILE` en la frontera del adaptador, sin tocar el núcleo. No rompas firmas públicas ni silencies errores; propaga `X-Run-ID` para la trazabilidad.
- **Entrega, en este orden:**
  1. `TARGET_FILE` — ruta exacta del archivo defectuoso.
  2. `CÓDIGO QUIRÚRGICO` — parche atómico acotado. Entrégalo como diff o edición acotada; el archivo completo solo si es nuevo o si el host no admite ediciones acotadas.
  3. `TEST DE REGRESIÓN` — prueba que falla sin el parche y pasa al 100 % con él.
  4. `COMANDO DE VALIDACIÓN` — orden de terminal reproducible. Verifica en dos pasos: primero solo el test del `TARGET_FILE`, en silencio y deteniéndote en el primer fallo; después la suite completa, una sola vez. Cada fallo se reporta como `FALLO <archivo>:<línea> · esperado <x> · recibido <y>`, más el conteo de fallos.

**Herramientas MCP (servidor `znve`):** `znve_forensic_scan` relee el `TARGET_FILE` y `znve_surgical_write` aplica el parche. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
