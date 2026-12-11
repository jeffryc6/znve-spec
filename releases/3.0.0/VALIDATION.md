# ZNVE 3.0.0 — validación y evidencia

- **Fecha:** 2026-12-11
- **Objeto:** el árbol publicado como 3.0.0, y la evidencia de cada cambio desde la 2.7.0 Alpha (2026-12-09).
- **Método:** los arneses de verificación cargan el motor compilado (`integrations/mcp-server/dist/workflow.js`) en espacios de trabajo temporales y comparan el motor nuevo con una copia del anterior. Son internos y no forman parte del repositorio; aquí están sus resultados.
- **Antecedentes:** las mediciones que llevaron a la Beta y la Alpha están en [2.7.0-beta](../2.7.0-beta/README.md) y [2.7.0-alpha](../2.7.0-alpha/README.md).

## 0. Comprobaciones del árbol 3.0.0

| Comprobación | Resultado |
|---|---|
| `python znve-auto/builder.py --verify` | 59/59 artefactos sincronizados (v3.0.0): los 43 anteriores, 14 comandos de Claude Code, el manifiesto del plugin y el marketplace |
| `python znve-auto/test_sync.py` | 58 tests OK, paridad total. Avisos solo en archivos históricos (`releases/`) |
| `python znve-auto/test_workflow_sync.py` | 6 tests OK |
| `npm test` (MCP: `tsc` + 6 suites) | **286 tests: 284 pasan, 0 fallan, 2 omitidos** (enlaces simbólicos en Windows, los mismos desde 2.6) |
| `npm run check:openrouter` | Sin errores de tipos |
| `node integrations/cli/znve.mjs selftest` (MCP por stdio) | `accepted: true`, `znve: "3.0.0"`, con check de interfaz y `freeze_tests` |
| Búsqueda de `mutate`, `mutants`, `weak_tests`, `engine_mutation` y `stall_detect` fuera del historial y de los tests de retirada | 0 apariciones en código o instrucciones activas |
| Rótulos de versión (`test_version_label_in_docs`) | Pasa. Se comprobó que falla si un documento rotula 3.0.0 con una etapa («Beta») |

Evolución del número de tests:

| Etapa | Tests | Pasan | Fallan | Omitidos |
|---|---|---|---|---|
| 2.6.0 | 255 | 253 | 0 | 2 |
| 2.7.0 Beta | 266 | 264 | 0 | 2 |
| 2.7.0 Alpha | 279 | 277 | 0 | 2 |
| Alpha + correcciones de la auditoría y de B1–B4 | 286 | 284 | 0 | 2 |
| 3.0.0: −8 de mutación, +3 de migración y retirada | 281 | 279 | 0 | 2 |
| 3.0.0 final: +5 de comandos y títulos por MCP | 286 | 284 | 0 | 2 |

## 1. `run.json` fijado (auditoría estática, hallazgo 1)

**Problema.** El check de interfaz ejecutaba `run.json`, pero si `run.json` no estaba declarado en la spec quedaba fuera del snapshot:
- cambiarlo no invalidaba la evidencia;
- podía lanzar un programa no declarado que contestara los ejemplos con el producto roto.

**Cambio.**
- `spec_validate` exige `run.json` en `required_files` o `allowed_files`.
- La evidencia registra `run_json_sha256`.
- Los archivos que nombra `run.json` deben estar declarados o listados en `outputs` (los productos del build).

| Prueba | Antes | 3.0.0 |
|---|---|---|
| Spec con check de interfaz y `run.json` sin declarar | Aceptada | `BAD_ARGUMENT: … requiere run.json en required_files o allowed_files` |
| `verify` → gate, y después se cambia `run.json` | Gate sin cambio | El gate pasa de `accepted: true` a `false`: la evidencia caduca |
| Producto roto y `run.json` que lanza un stub no declarado | `passed` | `failed`, con `run_json_undeclared_file` |
| Build real con su producto en `outputs` | — | La segunda ejecución sigue pasando |

**Residual (abierto).** Con un stub listado en `outputs` de un build trivial, o con código en línea (`node -e "<código>"`), el check sigue pasando con el producto roto. El engaño queda escrito en `run.json`, que el operador ve al aprobar el hash.

## 2. Verificación de la auditoría estática

Un análisis estático externo de la Alpha propuso seis hallazgos. Se comprobaron contra el código con arneses reproducibles, antes y después de las correcciones.

| # | Hallazgo | Estado en 3.0.0 | Medición |
|---|---|---|---|
| 1 | El check de interfaz no fija `run.json` | **Resuelto**, con residual (§1) | Ver §1 |
| 2 | El estado local no tiene retención | **Abierto** | Mediana de `verify`: 141 ms vacío; unos 2,1 s con 2.000 registros previos; unos 2,6 s con 10.000 |
| 3 | La mutación es costosa | **Resuelto: mutación retirada** (§3) | Peor caso `(muestra + 1) × checks`: 18 de 18 ejecuciones con 3 checks |
| 4 | La guardia de tests es opcional | **Abierto, por diseño** | `ZNVE_TEST_GUARD=required` la exige |
| 5 | Checkpoints sin filtro de secretos | **Abierto** | En Windows, `.znve/` hereda la ACL del directorio |
| 6 | Deriva documental Alpha/Beta | **Resuelto** | Siete documentos decían «2.7.0 (Beta)». 3.0.0 los rotula sin etapa y `test_version_label_in_docs` lo comprueba |
| — | `.gitignore` sin `.env`, claves ni credenciales | **Resuelto** | Ahora excluye `.env*` (salvo `.example`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `credentials*.json`, `.znve/` y la configuración local del asistente |
| — | La copia de mutación incluía claves y credenciales del proyecto | **Resuelto: ya no hay copia** | En la Alpha, `*.pem`, `*.key`, `credentials.json`, `id_rsa` y `.npmrc` se copiaban; solo se excluía `.env*` |

## 3. Retirada de la mutación

**Pregunta.** La mutación copiaba el proyecto y repetía los checks. ¿Aportaba algo que no cubrieran otros controles?

### 3.1 Usos reales registrados

| Caso | Resultado de `mutate_auto` | ¿El gate ya rechazaba sin la mutación? | ¿Cambió la decisión? |
|---|---|---|---|
| Pruebas3, brazo Go (gate del operador 12/20) | 467‰ → `weak_tests` | Sí: falló el check de interfaz (códigos de salida) y faltaba el holdout | No |
| Pruebas3, brazo Python (15/20) | 267‰ → `weak_tests` | Sí: falló el check de interfaz (stdout) y faltaba el holdout | No |
| Pruebas3, clones corregidos (Go y Python) | No se pudo ejecutar (`CONFLICT`: un check fallaba) | Sí | No |
| Caso de campo (proyecto real) | Nunca se ejecutó | — | — |

**Coste medido en los dos brazos de Pruebas3:**
- Go: 145 s de 224 s (65 % de la verificación);
- Python: 598 s de 628 s (95 %).

### 3.2 Matriz de decisiones: motor nuevo frente al anterior

Nueve escenarios, con el mismo producto, los mismos checks y el mismo holdout en los dos motores. El anterior recibía `mutate_auto` sobre los dos checks del producto.

| Escenario | Motor 3.0.0 | Motor anterior | Tiempo (ms), nuevo / anterior |
|---|---|---|---|
| S1 Impacto bajo, tests fuertes, producto correcto | aceptado | aceptado | 554 / 546 |
| S2 Impacto medio sin holdout | `holdout_missing` | igual | 529 / 4.446 |
| S3 Impacto medio, holdout fuerte, producto correcto | aceptado | aceptado | 691 / 4.803 |
| S4 Impacto medio, tests débiles, producto roto, holdout fuerte | `criterion_not_passed:AC-holdout` | igual | 683 / 5.427 |
| S5 Impacto bajo, tests débiles, producto roto, sin holdout | aceptado ⚠ | aceptado ⚠ | 530 / 546 |
| S6 Impacto medio, tests débiles, producto roto, holdout débil | aceptado ⚠ | aceptado ⚠ | 666 / 5.475 |
| S7 Errores por stderr (canal) | `criterion_not_passed:AC-cli` | igual | 515 / 512 |
| S8 Código de salida enmascarado | `criterion_not_passed:AC-cli` | igual | 517 / 544 |
| S9 Test relajado tras congelarlo | `tests_changed_after_freeze` | igual | 530 / 540 |

**Lectura de la matriz:**
- **Las nueve decisiones son idénticas.**
- S4: el defecto lo detecta el holdout.
- S7 y S8: los defectos que motivaron el operador de canal los detecta el check de interfaz.
- S5 y S6 (⚠): los dos motores aceptan un producto roto. Es el límite real de ZNVE: tests débiles del agente y un holdout ausente o débil. La mutación no lo cerraba:
  - con impacto bajo no se exigía;
  - en S6 dio 500‰ o más, porque los mutantes de la capa de interfaz mueren con el check de interfaz y compensan a los de la lógica, que sobreviven.

**Tiempo hasta `accepted: true` con impacto medio** (flujo completo, 5 repeticiones):
- 3.0.0: mediana **673 ms** (656–686);
- motor anterior: **4.588 ms** (4.567–4.627).

**Falso bloqueo de la señal retirada.** Con `mutate_auto` sobre un solo check, el motor anterior bloqueó S3 con `weak_tests`, aunque el producto era correcto y los tests y el holdout eran fuertes. Los mutantes de la capa de interfaz sobrevivían a un check que no la ejecutaba. La puntuación dependía de qué checks eligiera el operador: no era una medida estable de la calidad de los tests.

### 3.3 Invariantes de la respuesta del gate (los 9 escenarios, motor 3.0.0)

- `accepted` es verdadero si y solo si `reasons` está vacía.
- Todo `blocked_by` aparece en `reasons`.
- No hay campos `mutants`, `engine_mutation` ni `criteria[].discriminating`.
- `.znve/` contiene solo `state/`. El motor anterior dejaba `.znve/mutants/` vacío, y lleno si el proceso moría durante la ejecución.

### 3.4 Entradas retiradas

| Entrada | Resultado en 3.0.0 |
|---|---|
| Spec con `mutants` | `BAD_ARGUMENT: $.mutants: campo desconocido` |
| Operación `mutate`, `mutate_auto` o `stall_detect` | El servidor MCP la rechaza en su enumeración; el motor, con `BAD_ARGUMENT: Operación desconocida` |
| Evidencia `mutation_auto` guardada por la Alpha (`state: "passed"`) | El gate la rechaza: no puede cerrar el criterio de su check |
| `ZNVE_MIN_MUTATION_SCORE` | Se ignora |

### 3.5 Lo que sigue controlando la calidad de los tests

| Riesgo | Control | Probado en |
|---|---|---|
| Tests que no recorren la interfaz real (canal, código de salida, serialización) | Check `kind: "interface"` con ejemplos del operador | S7, S8 |
| Tests débiles o a medida del agente | Holdout del operador, obligatorio con impacto medio o alto | S2, S4 |
| Tests relajados tras verlos fallar | `test_files`, `freeze_tests` y `test_changes` | S9 |
| Dar por cumplido lo que solo pasan los checks del agente | `reasons` completas y `requirements_status` | §3.3 |

## 4. Retirada de `stall_detect`

- Obsoleta desde la Alpha, con retirada anunciada para 3.0.
- Contaba eventos declarados por el modelo: bastaba variar el texto de `action` para no llegar nunca al umbral.
- La sustituye `repeated_failure`, que calcula `verify` a partir de la firma del fallo real (`failure_signature`), con el umbral `ZNVE_MAX_REPEATED_FAILURES`.

Tests:
- `stall_detect se retiró en 3.0 y el servidor la rechaza` (`server.test.mjs`);
- `stall_detect was removed in 3.0 …` (`workflow.test.mjs`).

## 5. Mecanismos generalizados (restos del caso de prueba en el producto)

Algunos mecanismos nacidos de Pruebas3 llevaban dentro la app de esa prueba. Se generalizaron:

| Punto | Antes | 3.0.0 |
|---|---|---|
| **B1.** Contrato de salida del check de interfaz | Todo caso exigía un único objeto JSON en stdout: texto, CSV o un array JSON fallaban | `stdout`: `json_object`, `json` o `any` (por defecto `any`) en el archivo de ejemplos. Texto, CSV y array JSON pasan si los ejemplos lo permiten |
| **B2.** `possible_conflicts` | Detectaba 1 de 4 contradicciones (solo el canal) | Detecta 4 de 4: canal, código de salida, formato y zona horaria, además de codificación. Cada una lleva `kind` |
| **B3.** Operador de canal de la mutación | Solo los lenguajes de la prueba | Generalizado en la Alpha y retirado con la mutación en 3.0.0 |
| **B4.** Alcance de la interfaz | Los protocolos decían «CLI, API, formato de archivo» | Solo CLI; una API HTTP se cubre con el holdout |

Ejemplos y texto normativo:
- los protocolos ya no usan el dominio de la app de prueba (`liga`, `equipo`, `ENTRADA_INVALIDA`) como ejemplo canónico;
- la narrativa de las pruebas pasó a `releases/`.

## 6. Limpieza del repositorio

Salen del árbol del producto. Se archivaron fuera del repositorio, no se borraron:
- `field-tests/`: estudios de octubre, transcripciones de sesiones y un clon de un proyecto de terceros, con un `.env`;
- `output/` (material de difusión) y `course-materials/`;
- `rfcs/LOCAL-*`: 9 informes de sesión no publicables;
- la configuración local del asistente.

Además:
- `ALPHA-NOTES.md` y `BETA-NOTES.md` pasan a `releases/2.7.0-alpha/` y `releases/2.7.0-beta/`, sin rutas locales;
- se añade `releases/2.6.0/`, que faltaba;
- la suite `workflow-alpha.test.mjs` pasa a llamarse `workflow30.test.mjs`;
- `integrations/cli/config.example.json` vuelve a ser JSON válido.

Las RFC 0002 y 0003 siguen citando `field-tests/` como registro histórico.

## 7. Comandos en el menú y MCP

| Comprobación | Resultado |
|---|---|
| `claude plugin validate ./integrations/claude` | Pasa. Aviso no bloqueante: el plugin no tiene icono |
| `claude plugin validate .` (marketplace) | Pasa |
| `test_sync.py`: plugin, marketplace y 14 comandos | Cada comando tiene frontmatter válido, `$ARGUMENTS`, su salida o sus fases y sus herramientas MCP |
| `test_sync.py`: prompts del servidor | Coinciden con los 14 comandos y en el mismo orden. Se comprobó que falla si se cambia un nombre |
| `server.test.mjs` (MCP real por stdio) | `tools/list` devuelve los 7 títulos; `prompts/list`, los 14 prompts con el argumento opcional `peticion`; `prompts/get` sustituye la petición o, si falta, pide el objetivo; un prompt desconocido es un error |

## 8. Límites de esta validación

- Los escenarios de §3.2 son sintéticos y pequeños: una CLI de Node con dos checks y un holdout. Prueban que la mutación no cambiaba decisiones en esos casos, no en todos.
- Los únicos usos reales de la mutación son los dos brazos de Pruebas3. No hay ningún caso registrado en que la mutación detectara lo que el holdout y el check de interfaz no detectaban.
- No hay medición conductual de 3.0.0 con agentes reales. La siguiente prueba preregistrada debe medir criterios ocultos, coste del agente y tiempo del operador.
