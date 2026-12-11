# ZNVE 2.7.0 Beta — notas de la versión

> **No publicada; incluida en [3.0.0](../3.0.0/README.md).** La mutación que introdujo esta versión (`mutants`, `mutate`, `discriminating`, `mutants_not_killed`) se retiró en 3.0.0 por falta de valor medido; el holdout, `kind: static`, `requirements`/`exclusions`, la granularidad y los fallos repetidos siguen vigentes.

- **Fecha:** 2026-12-08
- **Estado:** beta local, no publicada.
- **Base:** 2.6.0, copiada completa y sin modificar.
- **Insumos:**
  - un borrador de protocolos 2.7;
  - un RFC local, «verificación con dientes»;
  - los informes de Pruebas2 (v2 y v3): el mismo encargo sin ZNVE (A), con 2.6 (B2) y con el borrador 2.7 (C).
- Los informes de estudio citados son internos y no forman parte del repositorio; sus cifras están en estas notas.

## Criterio de diseño

**Conservar lo que funcionó y atacar solo lo que falló.**

Se conserva todo lo de 2.6:
- aprobación por hash;
- evidencia vigente;
- gate calculado por código;
- claims;
- herramientas legacy;
- comandos.

Se conserva también lo que funcionó en C:
- spec JSON;
- un check por criterio;
- "GATE: NO EJECUTADO";
- contrato sin estados de aprobación;
- informe honesto.

Lo nuevo se dirige solo a las debilidades medidas.

## Trazabilidad: hallazgo → cambio → dónde

| # | Hallazgo (Pruebas2) | Evidencia | Cambio Beta | Motor | Protocolo |
|---|---|---|---|---|---|
| 1 | El gate de C aceptó un producto con 2 defectos altos; los tests del agente mataban 5/11 mutantes | v3 §7–8 | `mutants` + `mutate`; `blocked_by: mutants_not_killed`; `discriminating` por criterio | `workflow.ts` (mutate, gate) | VERIFICATION §Mutantes, SPEC_DRIVEN §Un check |
| 2 | Solo el holdout del operador mordió (5/11 → 8/11) | v3 §7 | Holdout obligatorio con impacto medio o alto; runner fuera del workspace por ruta y realpath | `analyze`, `independentRunner`, preflight, gate | VERIFICATION §Holdout |
| 3 | 5/16 checks de C eran grep de CSS, README o INFORME y figuraban como "cubiertos" | v3 §5.3 C-10, §8 | `checks[].kind: static`; `static_only_criteria`; cobertura por criterio | spec, gate | VERIFICATION §Granularidad, SPEC_DRIVEN |
| 4 | El realismo (requisito 5) se excluyó en NO VINCULANTE sin que el operador lo viera | v3 §6 | `requirements` con cobertura obligatoria; `exclusions` en `exclusions_for_review` | `spec()`, spec_validate | SPEC_DRIVEN §Requisitos |
| 5 | La invariante de estabilidad de C era la versión débil; editar regeneraba los goleadores (B2 y C) | v3 §5.3 C-1, §9 | Plantilla en tres partes (otras entidades, campos no editados, idempotencia) | — (lo comprueban los tests y mutantes) | SPEC_DRIVEN §Estabilidad, GREENFIELD |
| 6 | Simulación inverosímil (B2: porteros goleadores; C: 4 goles por partido uniformes) | v3 §6 | Invariante de plausibilidad con rangos | — | SPEC_DRIVEN §Plausibilidad |
| 7 | Bucles de parche sin progreso solo detectables por eventos del modelo | RFC H5 | `failure_signature`, `repeated_failure`, `STALLED` | verify, `history`, `repeatCount` | VERIFICATION §Fallos repetidos, MEMORY_AND_HANDOFF |
| 8 | Un `npm test` para todos los criterios no distingue qué está cubierto | RFC H3 | `shared_checks`, `assurance: aggregate`, modo estricto | `analyze`, gate | VERIFICATION §Granularidad |
| 9 | Robustez irregular entre brazos: pérdida silenciosa (A al guardar, C al reiniciar), carga sin rangos (C), sin confirmación (C), CSV mixto (A, C) | v2 §5, v3 §5.3 | Patrones de robustez de producto | — | GREENFIELD_STARTER §Patrones |
| 10 | Tests escritos después del código | v3 §9 | Tests de cada criterio antes del código | — | SPEC_DRIVEN, directiva execute |
| 11 | Coste ×2,7 frente a sin ZNVE en un prototipo | v2 §9 | Perfil ligero para impacto bajo | — | SPEC_DRIVEN §Perfil ligero |
| 12 | "Cubierto" usado para lo verificado por grep | v3 §10 | Etiqueta de cobertura por criterio en el informe | — | VERIFICATION §Sin motor (5) |
| 13 | Al preparar Pruebas3: con el entorno mínimo del motor, `go test` falla (sin `GOCACHE` ni `LOCALAPPDATA`) y `dotnet build` también (NuGet sin `USERPROFILE` ni `ProgramFiles`) | Reproducido con `spawn` y el mismo entorno que `execute` | `ZNVE_RUNNER_ENV`: el host nombra variables de toolchain; se rechazan las que parecen secretos; `preflight` informa `runner_env` | `runnerEnv`, `execute`, preflight | VERIFICATION §Configuración |
| 14 | Al preparar Pruebas3: `timeout_ms` máximo de 60 s, poco para compilar en frío C# o Go | Esquema 2.6 | Máximo 600000 ms | esquema `specification` | VERIFICATION §Configuración |

## Verificación realizada

| Prueba | Resultado |
|---|---|
| `python znve-auto/builder.py --verify` | 43/43 artefactos sincronizados (v2.7.0) |
| `python znve-auto/test_sync.py` | 54 tests OK. Avisos solo en archivos históricos (`releases/`, `rfcs/`), igual que en 2.6 |
| `python znve-auto/test_workflow_sync.py` | 6 tests OK |
| `npm test` (MCP) | 266 tests: 264 pasan, 0 fallan, 2 omitidos (los mismos 2 omitidos que en 2.6). Incluye los 11 tests nuevos de `workflow27.test.mjs` |
| `npm run check:openrouter` | Sin errores de tipos |
| Línea base 2.6 en la copia antes de cambiar nada | 43/43 · test_sync OK · 6 OK · 253 pasan, 2 omitidos |

### Retroprueba sobre C

Se ejecutó sobre una copia de C con el holdout de v3. El original de C sigue con sus hashes intactos (25/25).

| Escenario | `accepted` | Qué informa el gate Beta |
|---|---|---|
| **A.** La spec original de C, tal cual | **true** | Nada nuevo: no declara requisitos, `kind` ni mutantes, y su impacto es bajo |
| **B.** La misma spec escrita con las reglas Beta: 18 requisitos, 2 exclusiones, 4 checks `static` y 11 mutantes con el holdout como segundo detector | **false**, `blocked_by: ["mutants_not_killed"]` | Sobreviven `history-final`, `load-anything` y `goals-x3`. Los 4 criterios estáticos y la exclusión del realismo aparecen para revisión antes de aprobar. Los criterios `AC-stats`, `AC-chart`, `AC-persist` y `AC-metrics` no son `discriminating`. |

Las muertes por check coinciden exactamente con la medición independiente de v3:
- la suite de C mata 5/11;
- con el holdout, 8/11.

**Lectura honesta.** El motor Beta no detecta nada por sí solo si la spec no usa sus campos (escenario A). Sus dientes dependen de que el operador o el protocolo obliguen a declarar requisitos, mutantes y holdout. Con esas declaraciones, el mismo producto que 2.6 aceptó queda bloqueado por razones concretas y corregibles. Además, C declaró impacto `low` pese a persistir datos del usuario: con `medium`, el holdout habría sido obligatorio. La clasificación del riesgo es responsabilidad del operador al aprobar.

## Límites conocidos

- `kind`, `requirements` y `mutants` son declaraciones del autor de la spec. El motor no inspecciona el contenido de los tests ni comprueba que los requisitos copiados sean todos los del usuario. El control independiente sigue siendo el operador (revisión del hash y holdout).
- Un mutante muerto prueba que el check detecta ese fallo, no todos. Los mutantes triviales (en comentarios) sobreviven y bloquean; los demasiado obvios mueren sin probar mucho.
- `mutate` copia el workspace (máximo 20 000 archivos o 128 MiB) y ejecuta el check dos veces. Omite `node_modules` de primer nivel, porque la resolución llega al del proyecto, y no copia `.env*` ni enlaces. Proyectos con dependencias fuera de esa estructura pueden necesitar ajustes.
- La firma de fallo une errores que solo difieren en números. Es intencionado para cortar bucles y puede dar falsos "mismo fallo".
- Sigue sin ser sandbox. Sin cambios en la frontera de confianza.

## Antes de publicar

1. **Prueba preregistrada:** repetir la petición de Pruebas2 con n ≥ 3 por brazo (sin ZNVE, 2.6 y 2.7 Beta con motor y operador), con un holdout escrito antes de ver el código. Medir:
   - criterios ocultos C01–C20 y E1 (estabilidad);
   - realismo;
   - mutación;
   - tiempo de agente y de operador.
   La Beta solo se publica si mejora calidad sin coste mayor que 2.6.
2. **Decidir:**
   - el umbral recomendado de `ZNVE_MAX_REPEATED_FAILURES`;
   - si `ZNVE_REQUIRE_PER_CRITERION_CHECKS=1` pasa a ser el valor por defecto en 3.0;
   - si un criterio de comportamiento cubierto solo por checks `static` debe bloquear en impacto medio o alto.
3. **Pendiente:** entrada en `releases/`, `index.html` (contenido, no solo versión) y una guía breve del operador para escribir holdout y mutantes.

**Resolución (3.0.0):** la Beta no se publicó. Pruebas3 (brazos Python y Go, gate del operador 15/20 y 12/20, ambos `accepted=false`) llevó a la 2.7.0 Alpha; las notas, `index.html` y la guía del operador (`protocols/OPERATOR_GUIDE.md`) se publican con 3.0.0.
