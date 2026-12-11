# ZNVE 2.7.0 Alpha — notas de la versión

> **No publicada; incluida en [3.0.0](../3.0.0/README.md).** Todo lo de esta versión sigue vigente salvo `mutate_auto` (retirada en 3.0.0) y `stall_detect` (obsoleta aquí, retirada en 3.0.0).

- **Fecha:** 2026-12-09
- **Estado:** alpha local, no publicada.
- **Base:** 2.7.0 Beta, copiada completa.
- **Insumos:**
  - el gate del operador de Pruebas3 (CLI de una liga, brazos Python y Go con la Beta);
  - los contrafactuales de Pruebas3: el mínimo cambio que llevaba cada brazo a pasar el gate del operador;
  - un estudio avanzado de ZNVE (2026-12-09) y un documento de arquitectura, auditoría y roadmap.
- Los informes de estudio citados son internos y no forman parte del repositorio; sus cifras están en estas notas.

## Criterio de diseño

**Ningún control puede depender únicamente de algo que el agente escribe.** Lo que el agente escribe se fija por hash; lo que lo juzga lo escribe el operador o lo elige el motor. Se conserva todo lo de la Beta.

## Trazabilidad: hallazgo → cambio → dónde

| # | Hallazgo (Pruebas3) | Evidencia | Cambio Alpha | Motor | Test |
|---|---|---|---|---|---|
| 1 | Python: errores JSON por stderr; los tests del agente leían stderr | `src/liga.py` `main()`; gate 15/20; contrafactual: 20/20 con 1 cambio | Check `kind: "interface"` contra ejemplos del operador | `interfaceRun()` | `interface: errores en stderr…` |
| 2 | Go: `go run` convierte el exit 3 en 1; tests en proceso (`liga.Run()`) | `run.json`; contrafactual: 19/20 con 3 cambios | Igual; `run.json` se ejecuta tal cual | `interfaceRun()`, `program()` | `interface: un lanzador que cambia…` |
| 3 | Test relajado de 8 a 12 tras verlo fallar | Commit `6dd97fc` de Beta-Python | `test_files`, `freeze_tests`, `test_changes` | `testGuard()` | `test guard: …` (2) |
| 4 | Mutantes del agente: 12/12 muertos con tests que dejaron pasar 13 defectos | Specs de Pruebas3; gate del operador | ~~`mutate_auto` con umbral por política~~ **Retirado** (2026-12-11): sin decisión cambiada en los casos medidos; 65–95 % del tiempo de verificación | — | `migración: …` |
| 5 | `accepted=false` con `blocked_by: []` | Respuesta del gate en Pruebas3 | `reasons` | gate | `gate.reasons…` |
| 6 | El INFORME daba por cumplidos los requisitos que solo pasaban los checks del agente | `INFORME.md` de ambos brazos | `requirements_status` + `report_rule` | `requirementStatus()` | `gate.reasons…` |
| 7 | La spec decía "errores JSON por stderr" frente a R24 (stdout), y se aprobó | `allowed_effects` de Beta-Python | `review_summary.possible_conflicts` | `reviewSummary()` | `review_summary: …` |
| 8 | El CLI leía aprobaciones de `<workspace>/.znve-aprobaciones` | `znve.mjs`, `approvals()` | Aprobaciones solo en la carpeta del operador o en el entorno | `integrations/cli/znve.mjs` | `selftest` |
| 9 | La memoria de tarea no sabe si el código citado cambió | Diseño | `context_refs` con digest por rango | `rangeDigest()` | `checkpoint: context_refs…` |
| 10 | `stall_detect` depende del relato del modelo | MEMORY_AND_HANDOFF | Obsoleta; se elimina en 3.0 | `stall_detect` | **Retirada en 3.0.0** |

## Compatibilidad

- Las specs 2.6 y Beta son válidas si no declaran `mutants` (la mutación se retiró; ver CHANGELOG).
- **Diferencia por defecto:** con `test_files`, el gate exige `freeze_tests`.
- `ZNVE_TEST_GUARD=off` restaura la Beta. Las suites 2.6 (`workflow.test.mjs`) y Beta (`workflow27.test.mjs`) se ejecutan así y pasan sin cambios en sus aserciones.

## Verificación

| Suite | Resultado |
|---|---|
| `npm test` (6 suites) | 279 tests: 277 pasan, 0 fallan, 2 omitidos (los mismos que en la línea base) |
| `test_sync.py` | 54 OK, paridad total |
| `test_workflow_sync.py` | 6 OK |
| `builder.py --verify` | 43/43 |
| `integrations/cli/znve.mjs selftest` | `accepted: true` por MCP stdio, con check de interfaz y `freeze_tests` |

Validación retrospectiva sobre los clones de Pruebas3: con la Alpha, el gate rechaza ambos brazos: el check de interfaz falla (códigos de salida en Go, canal y formato de stdout en Python) y hay tests cambiados después de congelarlos (el holdout no se ejecutó en esa retroprueba); `mutate_auto` dio 467‰ (Go) y 267‰ (Python) sin cambiar ninguna decisión, y en los clones corregidos no pudo ejecutarse.

## Límites conocidos

- ~~Los operadores de mutación son léxicos.~~ Mutación retirada en 3.0.0.
- `possible_conflicts` es una heurística de palabras (stdout frente a stderr): su lista vacía no prueba coherencia.
- Un check de interfaz vale lo que sus ejemplos; si los escribe el agente, vuelve a ser autoexamen.
- La versión en `master_spec.json` es `2.7.0`, porque la paridad exige SemVer sin sufijo.
