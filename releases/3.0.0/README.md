# ZNVE 3.0.0 — verificación fuera del alcance del agente

- **Fecha:** 2026-12-11
- **Tipo:** mayor (SemVer, `SPECIFICATION.md` §9: cambios incompatibles de semántica).
- **MCP:** 3.0.0. Las seis herramientas legacy conservan su contrato; `znve_workflow` pierde operaciones.
- **Base:** 2.7.0 Alpha (no publicada), que a su vez incluye 2.7.0 Beta (no publicada) y 2.6.0.
- **Evidencia:** [VALIDATION.md](VALIDATION.md).

## Por qué 3.0 y no 2.8

Una versión menor añade capacidades compatibles. 3.0.0 retira operaciones del MCP (`mutate`, `mutate_auto`, `stall_detect`), rechaza specs que antes eran válidas (con `mutants`) y cambia lo que bloquea el gate (`mutants_not_killed`, `engine_mutation_missing` y `weak_tests` desaparecen). Además, 2.7 anunció que `stall_detect` «se elimina en 3.0».

## Qué contiene

### De 2.7.0 Beta (consolidado)

- Holdout del operador: runner `holdout` fuera del workspace, obligatorio con impacto medio o alto (`ZNVE_HOLDOUT_POLICY`).
- `requirements` con cobertura obligatoria y `exclusions` visibles para el operador antes de aprobar el hash.
- `checks[].kind: static`, `static_only_criteria`, `assurance` por criterio y modo estricto (`ZNVE_REQUIRE_PER_CRITERION_CHECKS`).
- `failure_signature`, `repeated_failure` y `STALLED` (`ZNVE_MAX_REPEATED_FAILURES`).
- `ZNVE_RUNNER_ENV` para variables de toolchain, y `timeout_ms` de hasta 10 minutos.
- Invariantes de estabilidad y plausibilidad, perfil ligero y patrones de robustez.

Notas y mediciones: [2.7.0-beta](../2.7.0-beta/README.md).

### De 2.7.0 Alpha (consolidado)

- Check `kind: "interface"`: el motor ejecuta `run.json` como proceso real contra ejemplos del operador fijados por hash.
- Guardia de tests: `test_files`, `freeze_tests` y `test_changes` (`ZNVE_TEST_GUARD`).
- `gate.reasons` completa y `requirements_status`.
- `review_summary` con `possible_conflicts` para el operador.
- `context_refs` en `checkpoint`.
- `ZNVE_APPROVALS_FILE` y la CLI `integrations/cli/znve.mjs`, con aprobaciones solo fuera del workspace.

Notas y mediciones: [2.7.0-alpha](../2.7.0-alpha/README.md).

### Nuevo en 3.0.0 (después de la Alpha)

| Cambio | Motivo medido | Detalle |
|---|---|---|
| **`run.json` fijado** en el check de interfaz | Con `run.json` sin declarar, un stub pasaba el check con el producto roto | `run.json` debe estar en la spec, su hash entra en la evidencia (`run_json_sha256`) y los archivos que nombra deben estar declarados o en `outputs` |
| **Contrato de salida declarado** (`stdout`: `json_object`, `json` o `any`) | El check exigía el contrato de la CLI de la prueba que lo motivó: una CLI de texto o CSV fallaba | Por defecto `any`; nueva expectativa `stdout_valid_json` |
| **`possible_conflicts` por tipo** | Solo detectaba stdout frente a stderr, el caso de la prueba | Canal, código de salida, formato, zona horaria y codificación, cada uno con `kind` |
| **Alcance del check de interfaz** | Los protocolos sugerían que cubría APIs | Solo CLIs; una API HTTP se cubre con el holdout |
| **Sin mutación** (`mutate`, `mutate_auto`, `mutants`) | No cambió ninguna decisión del gate en los casos medidos; ocupaba del 65 % al 95 % del tiempo de verificación; copiaba el proyecto entero con claves y credenciales | Ver [VALIDATION.md](VALIDATION.md) §3 |
| **Sin `stall_detect`** | Dependía del relato del modelo: bastaba variar el texto de `action` | `repeated_failure` y `ZNVE_MAX_REPEATED_FAILURES` |
| **Repositorio solo con el producto** | El árbol incluía transcripciones de pruebas, cursos, borradores locales y ejemplos con el dominio de la app de prueba | Fuera `field-tests/`, `output/`, `course-materials/` y `rfcs/LOCAL-*`; ejemplos neutros; `.gitignore` con secretos y estado local |
| **Rótulos de versión comprobados** | Siete documentos decían una versión o etapa distinta de la vigente | `test_sync.py` → `test_version_label_in_docs` |
| **Comandos `/znve-*` en el menú de Claude Code** | Solo se instalaba la skill `/znve`: los comandos por separado, con su descripción en el menú, había que escribirlos a mano en cada proyecto | Plugin de Claude Code (`/plugin install znve --marketplace jeffryc6/znve-spec`) con la skill y 14 comandos generados desde `master_spec.json` |
| **MCP más legible** | El servidor solo ofrecía herramientas con nombre técnico | Un prompt MCP por comando (`/mcp__znve__audit`…) y títulos legibles en las 7 herramientas |
| **`config.example.json` de la CLI** válido | Las rutas de Windows llevaban barras invertidas sin escapar | Ahora usan `\\` |

## Migración

**Desde 2.7 (Beta o Alpha):**
1. Quita `mutants` de las specs y reaprueba su hash. Una spec con `mutants` se rechaza con `BAD_ARGUMENT: $.mutants: campo desconocido`.
2. Quita `ZNVE_MIN_MUTATION_SCORE` de la configuración del MCP (se ignora) y `min_mutation_score` de la configuración de la CLI.
3. No pases al gate evidencia de mutación guardada (`mutation`, `mutation_auto`): se rechaza.
4. Sustituye las llamadas a `stall_detect` por `repeated_failure` (lo devuelve `verify`) y `ZNVE_MAX_REPEATED_FAILURES`.
5. En los checks de interfaz:
   - declara `run.json` en `required_files` o `allowed_files`;
   - lista en `outputs` lo que produce el build;
   - si los ejemplos daban por hecho un objeto JSON, añade `"stdout": "json_object"`. Esto cambia su hash: actualiza `examples_sha256` y reaprueba la spec.
6. Borra `.znve/mutants/` si quedó de una ejecución interrumpida.

**Desde 2.6:**
- Las specs siguen siendo válidas.
- Cambian dos comportamientos por defecto:
  - con impacto medio o alto, el gate exige un holdout (`ZNVE_HOLDOUT_POLICY=off` restaura 2.6);
  - con `test_files`, exige `freeze_tests` (`ZNVE_TEST_GUARD=off`).

## Límites conocidos (abiertos en 3.0.0)

Medidos en la verificación de la auditoría estática ([VALIDATION.md](VALIDATION.md) §2). No bloquean la versión, pero siguen abiertos:

- **El estado local no tiene retención.** `verify` pasa de unos 140 ms a unos 2,1 s con 2.000 registros previos, porque cada lectura comprueba el directorio de estado y no se borra nada.
- **`checkpoint` guarda texto libre sin filtro de secretos.** En Windows, `.znve/` hereda la ACL del directorio.
- **La guardia de tests es opcional.** Sin `test_files`, un test relajado pasa el gate. `ZNVE_TEST_GUARD=required` la exige.
- **`run.json` tiene un residual.** Un stub listado en `outputs`, o código en línea (`node -e`), sigue pasando. El engaño queda escrito en `run.json`, que el operador ve al aprobar, pero el motor no lo detecta.
- **Tests débiles más un holdout ausente o débil aceptan un producto roto.** Es el límite real de ZNVE: la defensa es la calidad del holdout del operador. La mutación tampoco lo cubría.
- **La evidencia local no está firmada.** El gate confía en el host y en su estado. El runner no es sandbox.
