---
description: ZNVE /znve-help — Manual operativo y ayuda rápida: manual operativo e índice de comandos. Solo lectura.
---

<!-- Archivo generado por znve-auto/builder.py desde znve-auto/master_spec.json. No lo edites a mano. -->

Aplica el comando ZNVE `/znve-help` (ZNVE v3.0.0) a: $ARGUMENTS

Imprime exactamente este bloque, sin texto adicional:

```text
🛠️ CATÁLOGO DE COMANDOS ZNVE v3.0.0:
• /znve-help         : Manual operativo e índice de comandos.
• /znve-contract     : Diseño de interfaces inmutables, DTOs y Anti-Bloat Fence.
• /znve-execute      : Implementación atómica en TARGET_FILE con desecho de recursos.
• /znve-triage       : Diagnóstico y contención de radio de impacto ante caídas.
• /znve-hotfix       : Parche quirúrgico atómico con test de regresión obligatorio.
• /znve-upgrade      : Migración de dependencias mediante Adaptador desacoplado.
• /znve-forensic     : Ingesta en solo lectura, matriz I/O y efectos secundarios.
• /znve-harness      : Suite Golden Master de caja negra sobre código intacto.
• /znve-legacy-rescue: Orquestación integral en 5 fases para código legacy.
• /znve-audit        : Hardening de hilos, memoria, descriptores y seguridad.
• /znve-spec         : Diseña comportamiento, interfaces, límites, efectos, supuestos y criterios de aceptación.
• /znve-verify       : Ejecuta checks autorizados y evalúa criterios con gate.
• /znve-checkpoint   : Persiste pendientes, hashes y referencias a evidencia.
• /znve-resume       : Contrasta checkpoint, spec y archivos actuales.

📋 REGLA POR DEFECTO (SIN COMANDO):
Toda respuesta técnica se estructura en 4 bloques:
[1] Blueprint y Contrato -> [2] Racional -> [3] Tarea Atómica -> [4] Verificación.

💡 USO: /znve <comando> <petición>   (ej.: /znve contract Diseña el DTO de usuario)
```

**Herramientas MCP (servidor `znve`):** `znve_help` devuelve el catálogo (`commands`), las herramientas (`mcp_tools`), los modos (`modes`) o el manual completo (`all`). Si el servidor no está conectado, aplica la directiva a mano y dilo: nunca inventes una aprobación, una ejecución ni un gate.

El resto de la norma (axiomas, guardrails y formato) está en la skill `znve` y en `protocols/COMMANDS.md`.
