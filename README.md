# Zero-Noise Vibe Engineering — ZNVE v3.0.0

**Spec-Driven Agent Engineering con verificación fuera del alcance del agente.** Gobernanza para reducir deriva agéntica mediante especificaciones, alcance explícito y evidencia vigente proporcional al riesgo. Compatible con los comandos de 2.4.2 y con las specs 2.5–2.7 que no declaran `mutants`; sin prometer determinismo del modelo ni eliminar todo el drift.

## Qué hace ZNVE 3.0

La IA propone; el operador (persona o host) aprueba el hash de la spec y escribe lo que el agente no debe elegir; el motor ejecuta los checks y calcula el gate. Cada control responde a un fallo medido:

| Riesgo | Control |
|---|---|
| El agente escribe los tests que lo aprueban | Holdout del operador: runner `holdout` fuera del workspace, obligatorio con impacto medio o alto |
| Errores por el canal equivocado, un lanzador que cambia el código de salida, tests que llaman a funciones en vez de lanzar la CLI | Check `kind: "interface"`: el motor ejecuta `run.json` (declarado en la spec, con sus `outputs` de build) como proceso real contra ejemplos del operador fijados por hash, con el contrato de salida declarado (`stdout`) |
| Un test relajado tras verlo fallar | `test_files` + `freeze_tests`; un cambio posterior bloquea el gate salvo `test_changes` vinculado por hash y reaprobado |
| Requisitos del usuario excluidos en silencio | `requirements` con cobertura obligatoria y `exclusions` visibles antes de aprobar |
| La spec contradice un requisito y se aprueba sin verlo | `review_summary` con `possible_conflicts` (canal, código de salida, formato, zona horaria, codificación) |
| Checks que solo leen texto o un único `npm test` para todo | `kind: static`, `static_only_criteria`, `assurance` por criterio y modo estricto opcional |
| Informes que dan por cumplido lo que solo pasa los checks del agente | `gate.reasons` completa y `requirements_status` (`accepted`, `checked_by_agent`, `not_verified`, `excluded`) |
| Bucles de parches sin progreso | `failure_signature`, `repeated_failure` y `STALLED`, calculados por el motor |
| Memoria de tarea que se fía de código que cambió | `context_refs` con digest por rango en `checkpoint`; `resume` dice cuáles están stale |
| Aprobaciones que el agente puede escribir | Aprobación por SHA-256 del host; la CLI ignora aprobaciones dentro del workspace |

La spec también registra el razonamiento de un programador (intención, resultados observables, invariantes, decisiones, efectos, reversibilidad y `risk_budget`) y el gate no acepta mientras un invariante carezca de evidencia vigente.

## Qué cambia en 3.0

3.0 es una versión mayor: retira mecanismos que no aportaban valor medido y consolida en una norma las entregas 2.7 Beta y 2.7 Alpha, que no se publicaron.

- **Sin mutación** (`mutate`, `mutate_auto`, `mutants`, `ZNVE_MIN_MUTATION_SCORE`). Copiaba el proyecto entero, ocupaba del 65 % al 95 % del tiempo de verificación y en ningún caso medido cambió la decisión del gate; lo que pretendía cubrir lo cubren el check de interfaz, el holdout y la guardia de tests.
- **Sin `stall_detect`**, obsoleta desde 2.7: dependía del relato del modelo. La sustituyen `repeated_failure` y `ZNVE_MAX_REPEATED_FAILURES`.
- **Repositorio solo con el producto**: sin transcripciones de pruebas, cursos ni borradores locales.
- **Comandos en el menú**: plugin de Claude Code con un comando por cada `/znve-*` y un prompt MCP por comando, generados desde `master_spec.json`.

Migración, evidencia y mediciones: [releases/3.0.0/README.md](releases/3.0.0/README.md) y [releases/3.0.0/VALIDATION.md](releases/3.0.0/VALIDATION.md). Guía del operador: [protocols/OPERATOR_GUIDE.md](protocols/OPERATOR_GUIDE.md).

## Inicio

Lee [la especificación](SPECIFICATION.md) y [el flujo spec-driven](protocols/SPEC_DRIVEN.md). Instala solo cuando decidas adoptar esta versión:

```text
cd integrations/mcp-server
npm ci
npm test
```

Desde esa carpeta registra el mismo MCP en el host elegido:

```text
node install-codex.mjs --workspace "<proyecto>"
node install-antigravity.mjs --workspace "<proyecto>"
```

Son alternativas de registro; no motores diferentes. Otros clientes usan el mismo `dist/znve-mcp-server.js` con `ZNVE_WORKSPACE`. Las skills y las instrucciones de instalación están en [integrations/README.md](integrations/README.md).

Los instaladores conservan su comportamiento de configuración; esta entrega local no los ejecuta contra tu configuración global. La autorización de nuevas operaciones se explica en [VERIFICATION.md](protocols/VERIFICATION.md). El runner no es sandbox y no debe ejecutar cargas hostiles.

## Comandos

**Claude Code:** instala el plugin y escribe `/znve` para ver los 14 comandos en el menú, cada uno con su descripción:

```text
/plugin install znve --marketplace jeffryc6/znve-spec
```

Sin plugin, copia `integrations/claude/commands/` a `~/.claude/commands/` y `integrations/claude/skills/znve/` a `~/.claude/skills/`. Cada comando lleva la directiva completa, el formato de salida y las herramientas MCP que debe usar. Con el motor registrado, los mismos comandos son prompts MCP (`/mcp__znve__audit`, `/mcp__znve__verify`…) en cualquier cliente que muestre prompts.

En hosts que reservan `/`, usa `znve spec`, `$znve spec` o la forma que admita su selector de skills. Son protocolos del agente, no promesas de comandos nativos de todas las aplicaciones.

<!-- >>> znve:generated (znve-auto/builder.py desde master_spec.json; no editar a mano) -->
| Command / Comando | Mode / Modo | Purpose | Propósito |
| :--- | :--- | :--- | :--- |
| `/znve-help` | — | Operating manual and command index. | Manual operativo e índice de comandos. |
| `/znve-contract [--platform=desktop|web|mobile|hybrid] [--delta]` | 1, 2, 4 | Immutable interfaces, DTOs and Anti-Bloat Fence. | Diseño de interfaces inmutables, DTOs y Anti-Bloat Fence. |
| `/znve-execute --target=<ruta/archivo>` | 1, 2, 4, 5 | Atomic implementation in TARGET_FILE with resource disposal. | Implementación atómica en TARGET_FILE con desecho de recursos. |
| `/znve-triage` | 3 | Root-cause diagnosis and blast-radius containment. | Diagnóstico y contención de radio de impacto ante caídas. |
| `/znve-hotfix --incident=<ID>` | 3 | Atomic patch with mandatory regression test. | Parche quirúrgico atómico con test de regresión obligatorio. |
| `/znve-upgrade --dependency=<librería>` | 4 | Dependency migration behind a decoupled Adapter. | Migración de dependencias mediante Adaptador desacoplado. |
| `/znve-forensic --target=<ruta/módulo>` | 2, 5, 6 | Read-only ingestion, I/O matrix and side effects. | Ingesta en solo lectura, matriz I/O y efectos secundarios. |
| `/znve-harness --target=<archivo_legacy>` | 5 | Black-box Golden Master suite on intact code. | Suite Golden Master de caja negra sobre código intacto. |
| `/znve-legacy-rescue` | 5 | End-to-end 5-phase legacy orchestration. | Orquestación integral en 5 fases para código legacy. |
| `/znve-audit --target=<módulo>` | 6 | Hardening of threads, memory, descriptors and security. | Hardening de hilos, memoria, descriptores y seguridad. |
| `/znve-spec --spec=<ruta>` | 1, 2, 3, 4, 5, 6 | Design a verifiable specification. | Diseña comportamiento, interfaces, límites, efectos, supuestos y criterios de aceptación. |
| `/znve-verify --spec=<ruta>` | 1, 2, 3, 4, 5, 6 | Run authorized checks and evaluate the gate. | Ejecuta checks autorizados y evalúa criterios con gate. |
| `/znve-checkpoint --spec=<ruta>` | 1, 2, 3, 4, 5, 6 | Persist task state and evidence references. | Persiste pendientes, hashes y referencias a evidencia. |
| `/znve-resume --spec=<ruta>` | 1, 2, 3, 4, 5, 6 | Resume against current spec and file hashes. | Contrasta checkpoint, spec y archivos actuales. |
<!-- <<< znve:generated -->

## Documentación

- [Spec-driven](protocols/SPEC_DRIVEN.md): estructura, aprobación y compatibilidad.
- [Verificación](protocols/VERIFICATION.md): runner, gate, errores y límites.
- [Memoria y handoff](protocols/MEMORY_AND_HANDOFF.md): checkpoints, vigencia y concurrencia.
- [Manual generado](protocols/COMMANDS.md): comandos, herramientas e integraciones.
- [Workflows](protocols/workflows/README.md): hotfix, upgrade, legacy y hardening.
- [Guía del operador](protocols/OPERATOR_GUIDE.md): qué escribe el operador, configuración, lectura del gate y plantilla de informe.

## Historial de versiones

| Versión | Estado | Notas y evidencia |
|---|---|---|
| 3.0.0 | Actual | [Notas](releases/3.0.0/README.md) · [Validación](releases/3.0.0/VALIDATION.md) |
| 2.7.0-alpha | No publicada; incluida en 3.0.0 | [Notas y mediciones](releases/2.7.0-alpha/README.md) |
| 2.7.0-beta | No publicada; incluida en 3.0.0 | [Notas y mediciones](releases/2.7.0-beta/README.md) |
| 2.6.0 | Publicada | [Notas](releases/2.6.0/README.md) |
| 2.5.0 | Publicada | [Notas](releases/2.5.0/README.md) · [Validación](releases/2.5.0/VALIDATION.md) |
| 2.4.2 y anteriores | Publicadas | [2.4.2](releases/2.4.2/README.md) y [CHANGELOG.md](CHANGELOG.md) |

`rfcs/` y `releases/` conservan la historia de diseño y de versiones; no se reescriben para aparentar una nueva evaluación.

## Fuente única y validación

`znve-auto/master_spec.json` genera directivas, schemas y paquetes reproducibles. No edites artefactos generados a mano.

```text
python znve-auto/builder.py --verify
python znve-auto/test_sync.py
python znve-auto/test_workflow_sync.py
```

Después, desde `integrations/mcp-server/`, ejecuta `npm test` y `npm run check:openrouter`. El CI ejecuta las mismas comprobaciones. Detalles en [znve-auto/README.md](znve-auto/README.md).

## English overview

ZNVE 3.0 governs AI coding agents with verifiable JSON specifications, host-approved spec hashes, engine-run checks and an acceptance gate computed from current evidence. Verification is moved out of the agent's reach: operator-written holdout tests, interface checks that run the real program against operator examples, frozen test files, and a gate that lists every reason for rejection and the acceptance status of each requirement. 3.0 is a major release: it removes mutation testing (`mutate`, `mutate_auto`), which never changed a gate decision in the measured cases while taking most of the verification time, and the deprecated `stall_detect`. All supported hosts consume one shared MCP implementation; the six legacy tools keep their contracts. Runtime isolation depends on the host. Passing checks do not prove specification completeness or universal agent reliability.

## Licencias

Consulta [LICENSE](LICENSE): documentación bajo CC BY 4.0; protocolos e integraciones con CC BY 4.0 y MIT; herramientas de generación y schemas bajo MIT. No se modifica el licenciamiento de datos externos archivados.
