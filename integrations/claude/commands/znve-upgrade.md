---
description: ZNVE /znve-upgrade — Migración con capa anti-corrupción: migración de dependencias mediante Adaptador desacoplado. Modo 4.
argument-hint: --dependency=<librería> <petición>
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-upgrade` (ZNVE v3.0.0, modo 4) a: $ARGUMENTS

Si la petición está vacía, pregunta el objetivo antes de empezar y no hagas nada más.
Sintaxis: `/znve-upgrade --dependency=<librería>`.

- **Cuándo:** actualización de SDKs, APIs de terceros o librerías con breaking changes.
- **Directiva:** Las incompatibilidades externas no se propagan al dominio; quedan encapsuladas tras un `Port` y un `Adapter`.
- **Entrega, en este orden:**
  1. `MATRIZ DE BREAKING CHANGES` — versión previa vs. versión objetivo.
  2. `DISEÑO DE ADAPTADOR ANTI-CORRUPCIÓN` — interfaz interna (`Port`) y adaptador (`Adapter`).
  3. `CÓDIGO DEL ADAPTADOR` — implementación aislada sin tocar el dominio.
  4. `VERIFICACIÓN DUAL DE PARIDAD` — tests de paridad funcional y comprobación de huella de memoria.

**Herramientas MCP (servidor `znve`):** `znve_forensic_scan` lee el punto de integración y `znve_validate_contract` valida la interfaz de la capa anti-corrupción. Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
