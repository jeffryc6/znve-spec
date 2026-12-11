---
description: ZNVE /znve-harness — Arnés de caracterización (Golden Master): suite Golden Master de caja negra sobre código intacto. Modo 5.
argument-hint: --target=<archivo_legacy> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-harness` (ZNVE v3.0.0, modo 5) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-harness --target=<archivo_legacy>`.

- **Cuándo:** antes de modernizar código legacy sin tests.
- **Directiva:** El archivo de producción no se modifica. El arnés vive aislado (`tests/characterization/` o `sandbox/`).
- **Entrega, en este orden:**
  1. `CONFIGURACIÓN DE AISLAMIENTO` — invocación del módulo original intacto (CLI, importación o sandbox).
  2. `BATERÍA DE INYECCIÓN` — casos estándar, límites, strings vacíos y datos corruptos.
  3. `SNAPSHOTS GOLDEN MASTER` — salidas reales actuales, incluidos los comportamientos accidentales tolerados. Fija por entorno las fuentes de variación (semilla, `TZ`, locale y reloj) y enmascara los campos volátiles (timestamps, PIDs, IDs aleatorios) sin tocar el código bajo prueba. Volver a capturar un snapshot existente requiere aprobación humana.
  4. `COMANDO DE EJECUCIÓN` — orden de terminal que certifique 100 % de éxito contra el original. Verifica en dos pasos: primero solo el archivo del arnés, en silencio y deteniéndote en el primer fallo; después la suite completa, una sola vez. Cada fallo se reporta como `FALLO <archivo>:<línea> · esperado <x> · recibido <y>`, más el conteo de fallos.

**Herramientas MCP (servidor `znve`):** `znve_scaffold_harness` crea la suite bajo `tests/` o `sandbox/` sin sobrescribir nada. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
