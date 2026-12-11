---
description: ZNVE /znve-execute — Implementación quirúrgica atómica: implementación atómica en TARGET_FILE con desecho de recursos. Modos 1, 2, 4, 5.
argument-hint: --target=<ruta/archivo> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-execute` (ZNVE v3.0.0, modos 1, 2, 4, 5) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-execute --target=<ruta/archivo>`.

- **Cuándo:** tras la aprobación de un contrato de `/znve-contract`. Lee el contrato aprobado desde `contracts/` por su ruta; no lo reconstruyas del historial. Si no hay contrato aprobado, pídelo antes de escribir código.
- **Directiva:** Cero dependencias nuevas, cero `catch` vacíos, cero campos o parámetros fuera del contrato. Solo se modifica el `TARGET_FILE`. Con --spec=<ruta>, usa el flujo spec: allowed_files es la lista explícita de cambios, claim y expected_hash son obligatorios; el modo sin --spec conserva TARGET_FILE único. La evidencia anterior queda inválida si cambian sus archivos. Tests de cada criterio antes del código; con repeated_failure.count >= 2 busca el fix previo en git.
- **Entrega, en este orden:**
  1. `TARGET_FILE` — ruta exacta del archivo objetivo.
  2. `CÓDIGO QUIRÚRGICO` — implementación modular, mínima y de huella casi nula. Entrégalo como diff o edición acotada; el archivo completo solo si es nuevo o si el host no admite ediciones acotadas.
  3. `LIBERACIÓN DE RECURSOS` — desecho explícito (`close`, `dispose`, `finally`, desuscripción de listeners).
  4. `VERIFICACIÓN ATÓMICA` — comando de terminal o test exacto para validar de inmediato. Verifica en dos pasos: primero solo el test del `TARGET_FILE`, en silencio y deteniéndote en el primer fallo; después la suite completa, una sola vez. Cada fallo se reporta como `FALLO <archivo>:<línea> · esperado <x> · recibido <y>`, más el conteo de fallos.

**Herramientas MCP (servidor `znve`):** `znve_surgical_write` escribe el único `TARGET_FILE` y rechaza `catch` silenciosos; con `--spec`, `znve_workflow` `claim` y `apply`. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
