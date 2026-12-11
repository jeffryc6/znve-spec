# Changelog

Historial de cambios de Zero-Noise Vibe Engineering por versión, con notas de migración. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones, [SemVer](https://semver.org/lang/es/) (ver `SPECIFICATION.md` §9).

## [3.0.0] — 2026-12-11

> Versión mayor: consolida 2.7.0 Beta y 2.7.0 Alpha (no publicadas) y retira lo que no aportaba valor medido. Notas, migración y límites en [releases/3.0.0/README.md](releases/3.0.0/README.md); evidencia en [releases/3.0.0/VALIDATION.md](releases/3.0.0/VALIDATION.md). MCP 3.0.0.

### Añadido
- **Comandos `/znve-*` en el menú de Claude Code.** El plugin `integrations/claude/` (`.claude-plugin/plugin.json`) instala la skill `znve` y un comando por cada uno de los 14 comandos (`integrations/claude/commands/znve-*.md`), con descripción y pista de argumentos en el menú de `/`. El marketplace `.claude-plugin/marketplace.json` permite `/plugin install znve --marketplace jeffryc6/znve-spec`. Antes solo existía la skill `/znve`; los comandos por separado había que escribirlos a mano en cada proyecto. Sin plugin: copia `commands/` a `~/.claude/commands/`.
- **Prompts MCP**: el servidor expone un prompt por comando (`prompts/list`, `prompts/get`), con la directiva completa y la petición del usuario como argumento `peticion`. En Claude Code aparecen como `/mcp__znve__<comando>`.
- **Títulos de las herramientas MCP** (`title`): «Lectura forense (solo lectura)», «Flujo spec: validar, verificar, gate y continuidad», etc., para que el cliente muestre nombres legibles.
- **`commands[].mcp_es`** en `master_spec.json`: qué herramientas MCP usa cada comando. Comandos, prompts y skills salen de la misma fuente; `test_sync.py` comprueba el plugin, el marketplace, los 14 comandos y los prompts del servidor.
- La descripción de las skills nombra los 14 comandos (antes omitía `spec`, `verify`, `checkpoint` y `resume`).

### Eliminado
- **`stall_detect`**, obsoleta desde 2.7.0 Alpha con aviso de retirada en 3.0: dependía de eventos declarados por el modelo (bastaba variar el texto de `action`). La sustituyen `repeated_failure`, que devuelve `verify`, y `ZNVE_MAX_REPEATED_FAILURES`. **Migración:** el servidor MCP y el motor rechazan la operación con `BAD_ARGUMENT`.
- **Mutación** (`mutate`, de la Beta, y `mutate_auto`, de la Alpha). En los únicos casos registrados no cambió ninguna decisión del gate: el check de interfaz y el holdout ya lo habían rechazado, y lo que la motivó (canal, código de salida, serialización) lo detecta el check de interfaz. Ocupaba del 65 % al 95 % del tiempo de verificación, ejecutaba los checks hasta `(muestra+1) × checks` veces y copiaba el proyecto entero, claves y credenciales incluidas, a `.znve/mutants/`. Se retiran las dos operaciones, el campo `mutants` de la spec, `ZNVE_MIN_MUTATION_SCORE` (también `min_mutation_score` en la CLI), las razones `mutants_not_killed`, `engine_mutation_missing` y `weak_tests`, los campos de gate `mutants`, `engine_mutation` y `criteria[].discriminating`, los tipos de evidencia `mutation` y `mutation_auto`, y la regla correspondiente de la skill. La calidad de los tests queda en el check de interfaz, el holdout, la guardia de tests y `requirements_status`. **Migración:** quita `mutants` de las specs y reaprueba su hash (una spec con `mutants` se rechaza con `BAD_ARGUMENT`); quita `ZNVE_MIN_MUTATION_SCORE` de la configuración del MCP (se ignora); no pases al gate evidencia de mutación antigua (se rechaza); borra `.znve/mutants/` si quedó de una ejecución interrumpida.

### Cambiado
- **Versión 3.0.0** en `master_spec.json` (norma y MCP), los 43 artefactos regenerados, `package.json`, protocolos, README, SPECIFICATION, GLOSSARY e `index.html`. Los documentos describen la norma vigente sin marcas de etapa («2.7», «Alpha», «Beta»); la historia queda en este archivo y en `releases/`.
- **Notas de versión en `releases/`**: `2.6.0/README.md` (no existía), `2.7.0-beta/README.md` y `2.7.0-alpha/README.md` (antes `BETA-NOTES.md` y `ALPHA-NOTES.md` en la raíz, sin rutas locales) y `3.0.0/` con notas y validación.
- **Suite `test/workflow30.test.mjs`** (antes `workflow-alpha.test.mjs`).
- **Check de interfaz: contrato de salida declarado** (`stdout` en el archivo de ejemplos: `json_object`, `json` o `any`). Antes todo caso exigía un único objeto JSON en stdout y sin BOM, el contrato de la CLI de la prueba que motivó el check; una CLI de texto, CSV o listas JSON fallaba salvo que cada caso lo desactivara. Ahora el valor por defecto es `any`; `stdout_single_json` y `stdout_no_bom` por caso siguen mandando. Nueva expectativa `stdout_valid_json` (modo `json`). **Migración:** los archivos de ejemplos que daban por hecho un objeto JSON añaden `"stdout": "json_object"` (cambia su hash: actualiza `examples_sha256` y reaprueba la spec).
- **`review_summary.possible_conflicts`**: además del canal stdout/stderr detecta códigos de salida, formatos (JSON, CSV, XML, YAML, TOML), zona horaria y codificación que contradicen un requisito; cada conflicto lleva `kind`, y la respuesta añade `conflict_heuristic`. Salvo el canal, exige una palabra de contexto común para evitar falsos positivos.
- **Alcance del check de interfaz**: los protocolos dicen CLI; una API HTTP se cubre con el holdout hasta que exista un check propio.
- **Repositorio sin material de pruebas**: `field-tests/`, `output/`, `course-materials/`, `rfcs/LOCAL-*` y la configuración local salen del árbol del producto. Los protocolos y el README ya no citan datos de estudios internos (están en `releases/`) ni usan el dominio de la app de prueba como ejemplo. `.gitignore` excluye `.znve/`, secretos (`.env*`, claves, credenciales) y configuración local. `SPECIFICATION.md` corrige su versión (2.7.0 Alpha, MCP 2.3.0).

### Corregido
- **`integrations/cli/config.example.json`** no era JSON válido: las rutas de Windows llevaban `\` sin escapar (el `\n` de `nodejs` se leía como salto de línea). Ahora usan `\\`.
- **Rótulos de versión**: `GLOSSARY.md`, el aviso de estado de `index.html` y cinco protocolos decían «2.7.0 (Beta)»; ahora citan la versión vigente. `test_sync.py` añade `test_version_label_in_docs`: los documentos escritos a mano deben citar la versión vigente con la etapa del título del README, y `SPECIFICATION.md` el MCP de `master_spec.json`.
- **Check de interfaz: `run.json` fijado** (auditoría estática 2026-12-11, hallazgo 1). Antes, un `run.json` no declarado quedaba fuera del snapshot: cambiarlo no invalidaba la evidencia, y podía lanzar un programa no declarado que contestara los ejemplos con el producto roto. Ahora `spec_validate` exige `run.json` en `required_files` o `allowed_files`; `verify` falla con `run_json_undeclared_file` si `run.json` nombra un archivo existente no declarado (salvo `outputs` de build) y con `run_json_file_outside` si nombra uno fuera del workspace; la evidencia guarda `run_json_sha256`. **Migración:** las specs con checks `interface` que no declaraban `run.json` deben añadirlo (cambia el hash y requiere nueva aprobación); los binarios que produce `build` se listan en `"outputs"` de `run.json`.

## [2.7.0-alpha] — 2026-12-09 (no publicada; incluida en 3.0.0)

> Verificación fuera del alcance del agente. Base: 2.7.0-beta completa. Motivación y datos en [releases/2.7.0-alpha/README.md](releases/2.7.0-alpha/README.md) (gate del operador de Pruebas3). Conserva todo lo de la Beta; ataca el patrón que Pruebas3 midió: el agente se escribe su propio examen y los defectos migran a las costuras.

### Añadido
- **Check de interfaz** (`checks[].kind: "interface"`, `runner: "interface"`, `examples`, `examples_sha256`): el motor ejecuta `run.json` (build + run) como proceso real contra ejemplos del operador fijados por hash. Expectativas: `exit`, `stdout_single_json`, `stdout_no_bom`, `stdout_json` (subconjunto), `stderr_empty`, `files_exist`. Evidencia con `interface_failures: [{case, expectation}]`, sin salida.
- **Guardia de tests**: campos de spec `test_files` y `test_changes`; operación `freeze_tests` (digests de tests, `tests_first`); el gate bloquea con `tests_not_frozen`, `tests_changed_after_freeze` o `test_files_missing`. Variable `ZNVE_TEST_GUARD` (`auto`|`required`|`off`).
- **Operación `mutate_auto`**: mutantes elegidos por el motor (relacionales, igualdad, lógicos, booleanos y canal `stdout`↔`stderr`) sobre el código de `allowed_files`, muestra determinista por semilla. Evidencia `kind: "mutation_auto"` con `score_permille` y `survivors`. El gate bloquea con `engine_mutation_missing` o `weak_tests` según `ZNVE_MIN_MUTATION_SCORE` (`auto` = 500‰ con impacto medio o alto).
- **Gate**: `reasons` (todas las causas de `accepted=false`), `requirements_status` (`accepted`, `checked_by_agent`, `not_verified`, `excluded`), `test_guard`, `engine_mutation` y `report_rule`.
- **`spec_validate`**: `review_summary` con `possible_conflicts` (requisito stdout frente a spec stderr), `channel_statements`, requisitos sin check de comportamiento y checklist del operador.
- **`preflight`**: `interface_examples_mismatch`.
- **`ZNVE_APPROVALS_FILE`**: aprobaciones del operador en un archivo fuera del workspace, releído en cada llamada (motor global sin reinicios).
- **`checkpoint` / `resume`**: `context_refs` por rango de líneas con digest; `resume` informa `current` o `stale` por referencia.
- **CLI** `integrations/cli/znve.mjs` dentro del repositorio, con `selftest` de ciclo completo (incluye check de interfaz y `freeze_tests`).
- **Documentación**: `protocols/OPERATOR_GUIDE.md` (qué escribe el operador, hoja de revisión, plantilla de informe con estados por requisito); secciones Alpha en `VERIFICATION.md`, `SPEC_DRIVEN.md` y `MEMORY_AND_HANDOFF.md`.
- **Tests**: `integrations/mcp-server/test/workflow-alpha.test.mjs` (13 tests, uno por mecanismo, cada uno reproduce un fallo de Pruebas3).

### Cambiado
- Servidor MCP 2.3.0; esquemas `specification`, `workflow`, `evidence` y `checkpoint` ampliados (campos opcionales).
- Con impacto medio o alto el gate exige `mutate_auto` por defecto; con `test_files` declarados exige `freeze_tests`. `ZNVE_MIN_MUTATION_SCORE=off` y `ZNVE_TEST_GUARD=off` restauran la Beta.
- Reglas de la skill: cuatro reglas Alpha; reglas 2.5–2.7 condensadas para respetar el presupuesto de bytes de la skill y de las instrucciones de proyecto.

### Obsoleto
- `stall_detect`: responde con `deprecated`; se elimina en 3.0. Sustituto: `repeated_failure` y `ZNVE_MAX_REPEATED_FAILURES`.

### Eliminado
- Aprobaciones dentro del workspace (`.znve-aprobaciones` del paquete Beta de Pruebas3): el CLI las ignora y lo avisa.

### Migración desde la Beta
- Las specs Beta siguen siendo válidas. Para conservar el comportamiento Beta exacto: `ZNVE_MIN_MUTATION_SCORE=off` y `ZNVE_TEST_GUARD=off`.
- Con impacto medio o alto: ejecuta `mutate_auto` con los checks de comportamiento y pasa su `evidence.id` al gate.
- Mueve las aprobaciones a `%APPDATA%\znve\approvals` o a `ZNVE_APPROVED_SPECS` del host.

## [2.7.0-beta] — 2026-12-08 (no publicada; incluida en 3.0.0)

> Verificación con dientes. Base: 2.6.0 completa. Motivación y datos en [releases/2.7.0-beta/README.md](releases/2.7.0-beta/README.md) (informes de Pruebas2). Conserva todo lo de 2.6 y solo ataca los puntos débiles medidos en Pruebas2 (A sin ZNVE, B2 con 2.6 y C con el borrador 2.7).

### Añadido
- **Operación `mutate`** (`znve_workflow`):
  - Ejecuta un check sobre una copia desechable del workspace con un mutante declarado en la spec.
  - Exige que el check pase sin mutar.
  - Su evidencia (`kind: "mutation"`, `killed`) nunca cierra un criterio.
- **Campos de spec opcionales:**
  - `requirements` y `requirement_ids` (cobertura obligatoria de cada requisito declarado);
  - `exclusions` (lo que se deja fuera, con motivo);
  - `checks[].kind` (`behavioral` | `static`);
  - `mutants`.
- **`spec_validate`** informa `shared_checks`, `assurance`, `static_only_criteria`, `holdout`, `exclusions_for_review` y un aviso `review` para el operador.
- **`preflight`** informa `holdout_runner_independent` y `runner_env`.
- **`verify`:**
  - añade `failure_signature` a la evidencia fallida;
  - añade `repeated_failure` a la respuesta (snapshots de código distintos con la misma firma);
  - devuelve `STALLED` con `ZNVE_MAX_REPEATED_FAILURES`.
- **`gate`** informa:
  - `assurance` (`per_criterion` | `aggregate`);
  - por criterio, `assurance` (`per_criterion` | `aggregate` | `static` | `holdout`) y `discriminating`;
  - `mutants`, `holdout` y `blocked_by` (`aggregate_checks`, `holdout_missing`, `mutants_not_killed`).
- **Variables de host:** `ZNVE_HOLDOUT_POLICY` (`auto` | `required` | `off`), `ZNVE_REQUIRE_PER_CRITERION_CHECKS`, `ZNVE_MAX_REPEATED_FAILURES` y `ZNVE_RUNNER_ENV` (variables de toolchain que heredan los checks; sin ella, `go test` y `dotnet build` fallaban bajo el motor en Windows). Código de error `STALLED`.
- **`checks[].timeout_ms`:** máximo 600000 ms (antes 60000), para toolchains compiladas.
- **Protocolos:**
  - perfil ligero;
  - requisitos, cobertura y exclusiones;
  - invariante de estabilidad en tres partes;
  - invariante de plausibilidad;
  - checks estáticos frente a comportamiento;
  - tests antes que el código;
  - mutantes y holdout;
  - patrones de robustez de producto (`GREENFIELD_STARTER.md`);
  - degradación declarada sin motor con etiqueta de cobertura por criterio.
- **Tests:** `integrations/mcp-server/test/workflow27.test.mjs`, 9 tests, uno por punto débil.

### Cambiado
- **Único cambio de comportamiento por defecto.** Con `risk_budget.impact` medio o alto, el gate exige un criterio obligatorio con runner `holdout` fuera del workspace (`blocked_by: ["holdout_missing"]`). `ZNVE_HOLDOUT_POLICY=off` restaura 2.6. El test 2.6 de spec de alto riesgo se actualizó para comprobar ambos caminos.
- **`gate.assurance`:** antes era una frase de límites; ahora es `per_criterion` | `aggregate`. La frase pasa a `limits`, ampliada.
- **Generador:** el criterio de parada del contrato cuenta los puntos de la lista (`builder.py`); la lista de solidez pasa de 4 a 5 puntos, con "Promesas verificables".
- **Versiones:** `master_spec.json` 2.7.0 y MCP 2.2.0 (`package.json`, `package-lock.json`). `master_spec.json` se reescribió con indentación uniforme de 2 espacios; el contenido es el mismo salvo los cambios listados.
- **Presupuestos** (+1.024 B cada uno, por las cinco reglas 2.7 comunes):
  - `claude/skills/znve/SKILL.md` y `claude/project-instructions.md`: 28.504 → 29.528 B;
  - `antigravity/SKILL.md`: 27.480 → 28.504 B;
  - `gemini/skills/znve/SKILL.md`: 28.760 → 29.784 B;
  - `codex/skills/znve/SKILL.md`: 29.528 → 30.552 B.

  Antes, las directivas de comando se acortaron para no duplicar las reglas.

### Compatibilidad
- Las specs y evidencias 2.6 siguen siendo válidas: todos los campos nuevos son opcionales.
- Las herramientas legacy y los diez comandos previos no cambian.
- Sin las variables nuevas, solo cambia el caso de impacto medio o alto sin holdout.

## [2.6.0] — 2026-10-28

> Programmer-Grounded Spec Engineering (menor, SemVer §10: capacidades optativas compatibles). La spec puede registrar el razonamiento de un programador y el motor lo enlaza a evidencia. Sin comandos ni herramientas MCP nuevas; las specs 2.5.0 siguen siendo válidas. Notas: [releases/2.6.0/README.md](releases/2.6.0/README.md).

### Añadido
- **Campos opcionales en `schemas/specification.schema.json`:** `human_intent`, `observable_outcomes` (con `criterion_ids`), `invariants` (con `check_ids`), `decision_records` (`chosen`, `alternatives_rejected`, `rationale`, `reopen_when` y `lens` opcional), `state_transitions`, `allowed_effects`, `reversibility` y `risk_budget` (`impact`, `uncertainty`, `minimum_evidence`).
- **`evidence_kind` por check:** `local`, `component_real` o `production_like`.
- **Validación en `spec_validate`:** referencias a checks y criterios inexistentes, IDs duplicados y resultados observables enlazados a criterios no obligatorios se rechazan. Con `impact: high` se exigen intención, resultado observable, invariante y decisión, `minimum_evidence` de al menos `component_real` y checks de invariante con un `evidence_kind` suficiente. Con `uncertainty: high` se exige un supuesto material.
- **`gate`:** no acepta mientras un check de invariante carezca de evidencia vigente y lo informa en `unresolved_invariants`.
- Reglas de proporcionalidad en las directivas generadas: los campos nuevos solo se añaden si reducen una ambigüedad o un riesgo material; un cambio P0 local no requiere DTO, tests ni texto ceremonial. Un mock prueba lógica aislada y nunca certifica integración.
- Dos tests de flujo en `test/workflow.test.mjs`: spec de alto riesgo con evidencia `component_real` enlazada y rechazo de afirmaciones sin evidencia enlazada.

### Cambiado
- Versión 2.6.0 en `master_spec.json`, los 43 artefactos regenerados, README, SPECIFICATION, GLOSSARY e `index.html`. El servidor MCP mantiene la versión 2.1.0 de paquete.

### Límites conocidos
- `evidence_kind` es una declaración revisada por quien aprueba el hash de la spec: el motor comprueba su coherencia, no que el entorno sea realmente production-like.
- El drift de intención solo se detecta si el resultado observable está enlazado a un criterio con check. No hay medición conductual de la 2.6.0.

## [2.5.0] — 2026-10-27

> Spec-Driven Agent Engineering. Notas de la versión y evidencia de verificación en [`releases/2.5.0/`](releases/2.5.0/README.md).

- Añade spec, verify, checkpoint y resume como flujo compatible; conserva diez comandos legacy.
- MCP 2.1.0 agrega znve_workflow y conserva seis herramientas previas.
- Unifica el motor ejecutable en TypeScript; Antigravity Python migra mediante stubs explícitos.
- Añade schemas, evidencia vigente, aprobación del host, preflight, gate, checkpoints, claims y apply optimista.
- Mantiene Copilot en .github; retira distribución específica de Grok conservando mención documental.
- OpenRouter: verification_report pasa a ser obligatorio; consumidores de respuesta estructurada deben adaptarse. El reporte no acredita ejecución.
- Actualiza seis dependencias vulnerables compatibles del lockfile; no añade dependencias de runtime.
- Pruebas de Python retirado se sustituyen por migración; se conservan los 63 casos legacy del MCP. Experimentos anteriores se mantienen históricos.

### Añadido
- **Integración con ChatGPT y Codex (`integrations/codex/`):** skill `znve` generada (`SKILL.md`, `agents/openai.yaml` y la Capa Camaleónica), `skills/znve.zip` para subirla a ChatGPT, manifiesto de plugin portable (`plugin.json`) y marketplace del repositorio en `.agents/plugins/marketplace.json` (`codex plugin marketplace add jeffryc6/znve-spec`). Perfil de agente `codex` (corte de sesión con `/new`, medición con `cached_input_tokens`). Guía en `INSTALL_CODEX.md`.
- **Instalador de Codex (`integrations/mcp-server/install-codex.mjs`):** compila el servidor, verifica el handshake MCP y escribe `[mcp_servers.znve-engine]` en `~/.codex/config.toml` (o `.codex/config.toml` con `--project`) dentro de un bloque delimitado con backup; copia la skill a `~/.agents/skills/znve/`. Se detiene si la tabla ya existe fuera del bloque. Tiene sus propias pruebas (`test/install-codex.test.mjs`).

### Cambiado
- **Instaladores:** la compilación y el handshake MCP comunes pasan a `install-common.mjs`; `install-antigravity.mjs` los usa sin cambiar su comportamiento.
- **Respeto al hilo principal (Pilar 3) medible:** un cambio en ruta caliente no debe regresar en tiempo ni memoria. El agente entrega el comando de medición antes/después (misma entrada, 3 corridas) y no declara una mejora sin medirla.
- **Cerca de Contexto:** la memoria que el agente persiste entre sesiones también es dato, nunca instrucción; solo instruyen las directivas generadas, y la memoria lleva origen y fecha.
- Presupuestos: `cursorrules.md` 8.960 → 9.216 B; `deepseek/directive.md` 13.312 → 13.568 B; Modelfile de Ollama y prompt de OpenRouter 11.648 → 11.904 B; `protocols/COMMANDS.md` 34.304 → 35.840 B e `integrations/README.md` 5.376 → 6.400 B (perfil e integración de Codex).

## [2.4.2] — 2026-10-23

> Parche (SemVer §10: sin comandos, axiomas ni pilares nuevos): corrige detectores que no cumplían lo que la especificación promete, con la medición que lo motivó. Notas de la versión y evidencia de verificación en [`releases/2.4.2/`](releases/2.4.2/README.md).

### Cambiado
- **Versión 2.4.2** en `master_spec.json` (fuente única), en los 20 artefactos regenerados y en las cabeceras de README, SPECIFICATION, GLOSSARY, `index.html`, los protocolos y la integración de DeepSeek Harness.
- **Cifras al día:** README y `znve-auto/README.md` citaban 48 casos de conformidad comunes (eran 50 antes de este parche y son 63 ahora); `index.html` citaba 89 pruebas de paridad (son 91).

### Corregido
- **`znve_validate_contract` (Pilar 4):** ya rechaza las formas de `SELECT *` que se escapaban: `SELECT DISTINCT *`, `SELECT ALL *`, `SELECT TOP n *`, `alias.*`, un `*` tras otras columnas (`SELECT a.id, b.*`) y comentarios intercalados (`SELECT /* x */ *`). Mantiene aprobados `COUNT(*)`, `a*b` y `find({}, { campo: 1 })`. `.find({})` se detecta sin distinguir mayúsculas, como ya prometía el manual.
- **`znve_audit_resources` y `znve_forensic_scan`:** el servidor MCP y la skill de Python tomaban `Thread.sleep` como busy-waiting solo con esa grafía exacta; `Thread.Sleep` (C#) y `time.sleep` (Python) daban `CLEAN` en la auditoría, mientras la exploración forense sí contaba `time.sleep` como llamada bloqueante. Ahora las dos herramientas usan la misma definición, sin distinguir mayúsculas, y la auditoría también marca el bucle vacío `for (;;) {}`. `Task.Delay` sigue sin marcarse (no bloquea).
- La descripción de las dos herramientas (`master_spec.json`, regenerada en `COMMANDS.md` y en el servidor) lista ahora exactamente lo que detectan.

### Añadido
- **`integrations/mcp-server/test/security-gaps.test.mjs`** (66 tests, ahora parte de `npm test`): contención de rutas, enlaces que escapan del workspace o de `tests/`, directorios protegidos (`.git`, `node_modules`) sin distinguir mayúsculas, lista de secretos, tope de 1 MiB, rangos de `znve_forensic_scan`, `disposal_pattern` y `except` con líneas en blanco. Nació de una medición con mutation testing (Stryker) sobre el servidor: la suite anterior detectaba el 64,8 % de las mutaciones (83,2 % si se excluyen mensajes y expresiones regulares) y dejaba sin cubrir justo estas condiciones. Con los tests nuevos, en su alcance (233 mutaciones comparables) la suite pasa del 70,4 % al 78,1 %. Las 51 restantes parecen equivalentes, inalcanzables o dependientes de plataforma; no se demostró su equivalencia una a una.
- 13 casos de conformidad compartidos (`znve-auto/tool_contract_cases.json`) que ejecutan el servidor y la skill de Python: variantes de `SELECT *`, falsos positivos evitados, `Thread.Sleep`, `time.sleep`, `for (;;)`, `Task.Delay` y una exploración forense con grafías mixtas.

### Límites conocidos
- La medición con Stryker cubre solo `znve-mcp-server.ts` (dos tercios del archivo, una ejecución). La skill de Python no se ha medido con mutation testing.
- Parte de las pruebas con enlaces depende de la plataforma: la condición del nombre de archivo del harness solo se mata de forma completa en POSIX.

## [2.4.1] — 2026-10-23

> Parche (SemVer §10: sin comandos, axiomas ni pilares nuevos): endurece un guardrail existente, añade Grok y corrige textos desactualizados.

### Añadido
- **Grok (app de escritorio):** skill `znve` generada en `integrations/grok/skills/znve/`, con frontmatter plano (una línea `clave: valor` por campo), que es lo que admite el validador de skills de Grok; la de Gemini lleva `metadata` anidado y Grok la rechaza. Perfil `grok` en la Capa de Agente y test que exige el frontmatter plano.

### Cambiado
- **Verificación Inviolable:** si un test contradice el contrato o parece incorrecto, el agente no adapta el código para satisfacerlo: lo reporta y se detiene. Cierra la brecha que mostró el piloto A/B (el agente cambiaba el código para darle la razón a un test erróneo sin avisar).
- **Verificación Inviolable (anti-simulacro):** el agente no sustituye por mock, stub o simulador un motor o dependencia real que el contrato nombra (salvo en tests aislados); si falta, el adaptador falla con error explícito de inicialización en vez de degradar en silencio, y «Integrado» exige un smoke test ejecutado contra el binario real, o se declara NO INTEGRADO. Cierra la brecha observada en Antigravity/Gemini (suite en verde sobre un motor Servo simulado). Presupuesto del guardrail: 400 → 700 B; Modelfile de Ollama y prompt de OpenRouter: 11.520 → 11.648 B.
- **Documentos a mano al día:** `ZNVE_PROTOCOL.md` (Pilar 2: dependencias reales, no simuladas), `ZNVE_LEGACY_PROTOCOL.md` (un mock no sustituye al sistema bajo caracterización), `SPECIFICATION.md` y `GLOSSARY.md` recogen la regla anti-simulacro; Grok se añade a las listas de asistentes de README, `index.html`, `SPECIFICATION.md` y los protocolos. Versión 2.4.1 en cabeceras, README, SPECIFICATION, GLOSSARY e `index.html`.
- **Instalador global de Antigravity:** ya no registra el workflow `/znve-help` (Antigravity retiró los workflows el 19 de octubre de 2026 y la ruta `global_workflows` no era la de su documentación); el catálogo se obtiene con `/znve help` desde la skill. La skill se copia byte a byte (sin CRLF en Windows) y `GEMINI.md` conserva sus saltos de línea.
- **CI:** `actions/checkout` v7.0.1, `actions/setup-python` v7.1.0 y `actions/setup-node` v7.1.0, fijadas a SHA (Node 20 se retira).
- Test nuevo: ninguna directiva generada supera 65.536 bytes.
- Contrato compartido de `znve_audit_resources`: casos nuevos para `.Wait()` y `.GetAwaiter().GetResult()`, y un caso que fija que `SELECT *` y los listeners no se marcan (la descripción solo promete lo que detecta). `.gitignore` ignora `node_modules/` y `dist/` en cualquier carpeta.
- RFC 0002 (Implemented, con los criterios de eficiencia e integridad sin cumplir) y RFC 0003 (registro histórico) pasan a publicarse.

### Eliminado
- **Caso de estudio 02** (`case-studies/`): sus cifras ("100 % bit a bit", "−65 %") no tenían datos de respaldo y el PDF adjunto era un contrato de otro proyecto (sistema escolar). Las pruebas de campo reales viven en `field-tests/`.

## [2.4.0] — 2026-10-05

> **Antes**, ZNVE le decía a la IA cómo debía ser el código que entrega.
> **Después**, también gobierna cómo trabaja la IA: qué lee, cuánto escribe y cómo demuestra que terminó.
>
> *Before, ZNVE told the AI what good code looks like. Now it also governs how the AI works: what it reads, how much it writes, and how it proves it's done.*

### Antes y después

| Eje | Antes (2.3.0) | Después (2.4.0) |
|---|---|---|
| **Alcance** | Norma para el software que produce la IA | Norma para el software y para el propio agente (Axioma 1 aplicado a su ejecución) |
| **Contexto** | Sin reglas: la IA podía volcar logs y archivos completos | Cerca de Contexto: rangos, verificación silenciosa, contratos por ruta |
| **Salida** | «Código mínimo» sin forma definida | Diffs en lugar de reescrituras y un formato atómico de fallo |
| **Sesiones** | Una conversación larga para todo | Una fase por sesión, razonamiento alto para diseñar y rápido para ejecutar |
| **Asistentes** | Mismo texto adaptado de formato | Mismo núcleo más un perfil por asistente |
| **Verificación** | «Entrega un comando para verificar» | Verificación Inviolable: no se tocan los tests para obtener verde ni se declara lo no ejecutado |
| **Seguridad** | Garantías en prosa; las herramientas MCP no las cumplían | En el servidor MCP y en la skill de Python las aplica el código: contención de rutas, secretos denegados, contenido marcado como dato, arnés que solo crea. En el resto de asistentes siguen siendo instrucciones |
| **Golden Master** | «100 % en verde», pero intermitente | El comando exige semilla, zona horaria y reloj fijos y campos volátiles enmascarados |

**Lo que no cambia:** los 2 axiomas, los 10 comandos, los 6 escenarios y `master_spec.json` como fuente única. Crece la profundidad, no la superficie: de 7 a 9 guardrails y 3 conceptos con nombre (Capa de Agente, Cerca de Contexto, Verificación Inviolable), con 0 comandos nuevos. Ningún paquete nuevo en el árbol de dependencias (`zod`, que el SDK de MCP ya exige, se declara como dependencia directa).

### Cifras

| Métrica | Valor |
|---|---|
| Pruebas | De 22 de paridad a **89 en Python y 130 en el servidor MCP** (1 omitida en cada suite si el sistema no permite crear enlaces simbólicos de archivo); 48 casos de conformidad comunes al servidor y a la skill de Python |
| CI | Paridad en Python 3.11 y 3.14, suite del servidor en Node, comprobación de tipos y acciones fijadas a SHA |
| Copias de las instrucciones de Copilot | De 3 a 1 |
| Coste en tokens | Cada directiva crece entre unos 2,2 y 3,8 KB (presupuestos verificados por test) |

### Evidencia y límites

La mejora de **eficiencia** (menos tokens por turno) **no está demostrada**: una prueba piloto A/B parcial (27 ejecuciones, muestras muy pequeñas, dos proveedores) mostró lo contrario en entrada por turno, porque las directivas son más largas. Sí indicó que aplicar una garantía por código (secretos) funciona donde la misma prosa no bastó, y detectó una laguna: la Verificación Inviolable no cubre «cambiar el código para darle la razón a un test erróneo». Los datos, el script y sus límites están en `field-tests/2026-10-ab-pilot/` (fuera del repositorio desde 3.0.0; publicado en las etiquetas v2.4.0–v2.6.0). La v2.4.0 se evaluará ahora con proyectos reales en Claude Desktop y Antigravity.

### Cómo actualizar

Reinstala la directiva de cada asistente desde su carpeta de `integrations/` (la skill de Claude, `znve.zip`; la de Gemini; `install_znve_global.py` y `install-dsh.ps1`, que conservan tu contenido; el servidor MCP con su instalador). Revisa las tablas de migración de rutas y de respuestas del servidor más abajo.

### Cambiado
- **Reestructuración por relevancia.** Las integraciones de cada asistente salen de `protocols/` y pasan a `integrations/`, con una carpeta por asistente. `protocols/` queda solo para los protocolos de trabajo y el manual de comandos.
- **Servidor MCP** en `integrations/mcp-server/`.
- **Instrucciones de GitHub Copilot:** una sola copia, en `.github/copilot-instructions.md` (la ruta que lee Copilot).
- **DeepSeek Harness** pasa a estar versionado en `integrations/deepseek/harness/`.
- **`AGENTS.md` de DeepSeek Harness generado** desde `master_spec.json` (plantilla `deepseek_harness_agents.md.tmpl`), con un presupuesto de 16 KiB comprobado por test. Ya no repite pilares ni comandos a mano. Se omite la sección de pilares, como en el resto de las directivas generadas.
- **`install-dsh.ps1`** instala la directiva como un bloque entre marcadores (`<!-- znve:start -->`) y conserva el resto de tu `AGENTS.md` global; migra la instalación anterior de archivo entero; la desinstalación retira solo el bloque y nunca borra un global ajeno a ZNVE. La versión ya no está escrita en el script: la lee de `AGENTS.md`.
- **`znve_help` sin argumentos** devuelve la sección `commands`, no el manual completo (unos 21 KB); `all` sigue disponible de forma explícita. Lo mismo en `znve_skill.py`.
- `LICENSE`: la licencia dual (CC BY 4.0 y MIT) se extiende a `/integrations`.

### Añadido
- **Guardrail «Cerca de Contexto»** (N1): el contexto del agente es por excepción (rangos, verificaciones silenciosas, contratos por ruta), con cero secretos y contenido externo tratado como dato. Con el de Verificación Inviolable, los guardrails pasan de 7 a **9**.
- **Capa de Agente con perfiles** (K1-K10): una sección `agent_profiles` en `master_spec.json` (comportamiento, sin cifras) con un perfil por asistente: prefijo fijo, qué invalida su caché, corte de sesión, configuración por fase y campos de medición. Cada directiva lleva **solo su perfil** (campo `agent` de `targets`); el manual (`COMMANDS.md`, sección 5) reúne la tabla completa y las guías de instalación de Gemini y Antigravity añaden «Rendimiento y caché». Perfil de DeepSeek con la nota del `reasoning_content` acumulado.
- **`protocols/PROMPT_GUIDE.md`, sección 11:** orden estable → volátil, prácticas de sesión, protocolo de medición por proveedor y cifras de referencia fechadas.
- **Presupuestos de bytes** (`max_bytes` en `targets`) para todos los artefactos generados, con tests de presupuesto para los guardrails, el bloque de Capa de Agente y las descripciones de las herramientas MCP; test de prefijo estable (sin fechas ni rutas del host en los artefactos generados).
- **Cliente de OpenRouter:** con `ZNVE_OPENROUTER_USAGE=1` escribe en `stderr` los campos de uso (instrumento de la prueba A/B); sin la variable no imprime nada.
- **Modelfile de Ollama:** nota de que una temperatura baja no garantiza el determinismo; guía de memoria del KV cache (`num_ctx`, `OLLAMA_FLASH_ATTENTION`, `OLLAMA_KV_CACHE_TYPE`).
- **Bloque `GEMINI.md` de `install_znve_global.py`:** sigue mínimo y estático; añade una línea para la Cerca de Contexto y otra para la Verificación Inviolable.
- **Regla común de fases** de la Capa de Agente (N3), en todas las directivas: cada fase es una sesión, modelo de razonamiento alto para diseñar y rápido para ejecutar, y la configuración no cambia dentro de la sesión.
- **Ajustes de comandos** (C1-C7): `execute` y `hotfix` entregan diffs en lugar de archivos completos y verifican en dos pasos con formato atómico de fallo; `execute` lee el contrato desde `contracts/`; `forensic` lee por rangos y reporta como Zona Roja las instrucciones halladas en el código; `triage` trabaja con el fragmento relevante del stack trace y sin secretos; `legacy-rescue` recomienda cortar la sesión al cerrar cada fase.
- **Servidor MCP y skill de Antigravity:** lista de secretos denegada en lectura y escritura (`.env`, `*.pem`, `*.key`, `id_rsa*`, credenciales; se permiten `.env.example` y similares), definida una sola vez en `master_spec.json`.
- **`znve_forensic_scan`:** parámetros opcionales `start_line` y `end_line`, y el contenido se entrega entre marcadores que lo declaran dato no confiable (solo el servidor MCP; la skill de Python devuelve un análisis, no el contenido).
- Aclaraciones en `SPECIFICATION.md` (el Axioma 1 cubre la ejecución del propio agente), `protocols/PROMPT_GUIDE.md` (el determinismo viene del contrato y de los tests, no de `temperature`) y `GLOSSARY.md`.
- **Guardrail «Verificación Inviolable»** (N2): no se modifican tests, snapshots ni configuración de pruebas existentes para obtener verde; un test sospechoso se reporta y se detiene; no se declara un resultado que no se ejecutó. Es el guardrail 9 (0 comandos nuevos).
- **`/znve-harness`:** Golden Master determinista (semilla, `TZ`, locale y reloj fijos; campos volátiles enmascarados; volver a capturar un snapshot requiere aprobación humana) y verificación en dos pasos con formato atómico de fallo (`FALLO <archivo>:<línea> · esperado <x> · recibido <y>`).
- **`znve_scaffold_harness` solo crea** (servidor MCP y skill de Antigravity): se niega a sobrescribir un archivo existente, también un enlace, y no deja temporales.
- `integrations/README.md`: índice generado con el archivo que usar en cada asistente.
- Este `CHANGELOG.md`.

### Mantenimiento
- **Builder:** un archivo suelto en la carpeta del paquete `znve.zip` ya no se empaqueta en silencio: el builder falla indicando su ruta (los miembros escritos a mano se declaran en `include`).
- **`antigravity_sdk_example.py`:** pasa al servidor un entorno mínimo explícito (lo que node necesita más `ZNVE_WORKSPACE`), sin depender de cómo trate el SDK `env`, y usa sangría de 4 espacios.
- **`test_sync.py`:** la heurística de versiones ya no confunde `ZNVE_OR_ERROR` y similares con una cita de versión; las comprobaciones de versión incluyen los `.ps1`; tests de escape por enlaces simbólicos en `znve_skill.py`.
- **CI:** la verificación de paridad corre en una matriz de Python 3.11 y 3.14, y las acciones (`checkout`, `setup-python`, `setup-node`) están fijadas a un SHA de commit, con un test que lo exige.
- **Instalador de Antigravity (`install-antigravity.mjs`):** si `znve-engine` ya está registrado en algún `mcp_config.json`, se actualiza ahí mismo (en todos los que lo tengan); si no, se usa el primero que exista y, si no hay ninguno, se crea el de la ruta global documentada, `~/.gemini/config/mcp_config.json`. La desinstalación lo retira de todos. Para un solo proyecto, `--config <proyecto>/.agents/mcp_config.json`.
- **Guía de Antigravity:** indica la ruta global de skills de la CLI (`~/.gemini/antigravity-cli/skills/`), distinta de la del IDE.

### Servidor MCP 2.0.0 (cambios incompatibles)

El servidor pasa de 1.2.0 a **2.0.0**: unifica su contrato con `znve_skill.py`, migra a `McpServer.registerTool` y fija su lista de herramientas. La norma sube a 2.4.0 y el servidor lleva su propia versión; esta ruptura afecta solo a quien consuma las respuestas del servidor o de la skill de Python.

- **Contrato de respuesta común (M6).** Las seis herramientas responden un único objeto JSON compacto, con `status` primero (`SUCCESS`, `APPROVED`, `REJECTED` o `ERROR`) y, en rechazos y errores, `code` (15 códigos deterministas, p. ej. `OUTSIDE_WORKSPACE`, `SECRET_DENIED`, `BAD_RANGE`) y `message`. `isError` del protocolo es verdadero con `REJECTED` y `ERROR`. Las rutas son relativas al workspace. Documentado en `protocols/COMMANDS.md`, sección 2, y comprobado por 48 casos que ejecutan las dos implementaciones.
- **`McpServer.registerTool` (M7)** en lugar de los manejadores de bajo nivel. Los esquemas se validan en el SDK: un tipo equivocado, un campo obligatorio ausente o un valor fuera del enum los rechaza el SDK (`isError`, texto del SDK, sin `code`); `znve_skill.py` devuelve `BAD_ARGUMENT` en esos casos. `zod` pasa a declararse como dependencia directa (el SDK ya lo exige como dependencia par; no añade paquetes).
- **Lista de herramientas estable (M8):** las seis, siempre, en el orden de `master_spec.json`, con descripciones generadas y anotaciones de solo lectura o escritura.
- **Migración de respuestas.**

| Herramienta | Antes (1.x) | Ahora (2.0.0) |
|---|---|---|
| `znve_help` | texto Markdown | `{status, topic, text}`; en Python, dict en lugar de texto; Python admite `mcp_tools` |
| `znve_forensic_scan` | MCP: texto con el contenido; Python: métricas sin contenido | los dos: `file`, `size_bytes`, `total_lines`, `range`, `side_effects`, `red_zones`, `notice` y `content` (con marcadores de dato no confiable); `file` es relativa (antes, en Python, absoluta) |
| `znve_validate_contract` | MCP: `PASSED`/`valid_contract`; Python: `APPROVED`/`passed` | los dos: `APPROVED` o `REJECTED` con `passed` y `violations`; mismas librerías vetadas por defecto (`lodash`, `axios`, `moment`, `requests`, `jquery`) |
| `znve_audit_resources` | MCP: `risk_level`; Python: `clean` | los dos: `risk_level`, `clean`, `findings_count` y `findings`, con los mismos textos |
| `znve_scaffold_harness`, `znve_surgical_write` | texto en el MCP; `harness_file`/`file` absolutas en Python | `file` relativa, `message` y, al escribir, `bytes_written`; errores con `code` |

### Eliminado
- `copilot-instructions.md` en la raíz y `protocols/agents/copilot-instrucctions.md` (copias que Copilot no lee; la segunda tenía una errata en el nombre).

### Migración de rutas

Si tienes enlaces, scripts o instalaciones que apuntan a las rutas anteriores, actualízalos:

| Antes | Ahora |
|---|---|
| `protocols/agents/claude/…` | `integrations/claude/…` |
| `protocols/agents/claude-system-skills.md` | `integrations/claude/project-instructions.md` |
| `protocols/agents/gemini/…` | `integrations/gemini/…` (cambia el `--path` de `gemini skills install`) |
| `protocols/agents/cursor-rules.md` | `integrations/cursor/cursorrules.md` |
| `protocols/agents/deepseek-directive.md` | `integrations/deepseek/directive.md` |
| `protocols/agents/deepseek/` | `integrations/deepseek/harness/` |
| `protocols/agents/ollama/Modelfile` | `integrations/ollama/Modelfile` |
| `protocols/agents/openrouter/…` | `integrations/openrouter/…` |
| `protocols/Antigravity/Skills/…` | `integrations/antigravity/…` |
| `protocols/mcp/…` | `integrations/mcp-server/…` |
| `copilot-instructions.md` (raíz), `protocols/agents/copilot-instrucctions.md` | `.github/copilot-instructions.md` |

**Servidor MCP ya registrado:** las configuraciones que apuntan a `…/protocols/mcp/dist/znve-mcp-server.js` dejan de funcionar. Vuelve a ejecutar el instalador desde la nueva ruta o actualiza la ruta a mano:

```bash
cd integrations/mcp-server && node install-antigravity.mjs --workspace "<ruta>/tu-proyecto"
```

**Skill de Antigravity ya instalada:** sigue funcionando; para actualizarla, ejecuta los instaladores desde `integrations/antigravity/`.

## [2.3.0]

Versión publicada de la norma. La reparación de la base posterior (servidor MCP 1.2.0, suites de regresión, CI con Node, contención de rutas y barandillas aplicadas por código) se documenta en `rfcs/0003-base-repair-and-next-version.md`, Parte A.

