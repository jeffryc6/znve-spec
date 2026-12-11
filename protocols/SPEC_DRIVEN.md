# ZNVE 3.0 — Spec-Driven Agent Engineering

La spec amplía los contratos de datos: objetivo, revisión, archivos permitidos, entradas requeridas, criterios, checks y supuestos materiales. Los axiomas existentes siguen vigentes como dirección de diseño, sin prometer determinismo del modelo.

## Flujo

1. Diseña `specs/<tarea>.json` según `schemas/specification.schema.json`. **Siempre en JSON, haya o no motor:** una spec en prosa no puede validarse ni pasar por gate después.
2. `znve_workflow` con `operation=spec_validate` devuelve el SHA-256 de los bytes de la spec, no aprobación semántica. Informa también:
   - `shared_checks`, `assurance` y `static_only_criteria`;
   - `holdout`, con la política y si es obligatorio y está presente;
   - `exclusions_for_review` y un aviso `review`;
   - `review_summary`: la hoja que el operador lee antes de aprobar, con `possible_conflicts` y `channel_statements`.
3. El operador revisa la spec y autoriza su hash al arrancar el MCP (`ZNVE_APPROVED_SPECS`, lista separada por comas). Modificar la spec requiere otro hash aprobado.
   - **Aprobar el hash acepta las exclusiones** que lista `exclusions_for_review`.
   - Con impacto medio o alto, añade aquí el check del holdout ([VERIFICATION.md](VERIFICATION.md)).
4. `preflight` comprueba entradas, runners, que el holdout viva fuera del workspace y el hash de los ejemplos de interfaz. Con los tests de los criterios escritos y antes del código, `freeze_tests` congela sus digests. `claim` reserva archivos. `apply` exige claim vigente y hash base (`missing` para archivo nuevo).
5. `verify` ejecuta checks autorizados (también los de interfaz, que el motor corre desde `run.json`). `gate` verifica evidencia, invariantes, supuestos, holdout y guardia de tests; un criterio obligatorio sin prueba vigente queda abierto. El informe copia `reasons` y `requirements_status`.
6. `checkpoint` / `resume` conservan continuidad sin copiar la conversación. `context_refs` (archivo y rango de líneas) apuntan al código del que depende la tarea; `resume` dice cuáles siguen vigentes.

Sin motor, sigue los pasos 1 y 2 en el formato del esquema y aplica la degradación declarada de [VERIFICATION.md](VERIFICATION.md).

`allowed_files` y `required_files` son listas disjuntas de rutas canónicas con `/`; la spec vive fuera de ambas. Declara todas las entradas que condicionan los checks: manifests, scripts y configuración. La vigencia cubre solo archivos declarados; cambios externos o transitivos exigen revisión aunque esos hashes coincidan.

**Estado de aprobación.** No escribas "aprobada", "propuesta" ni estados similares dentro de specs, contratos o informes. La aprobación existe solo como `host_approved` para un `spec_hash`. Cita ese par; un documento que afirme otra cosa es ruido.

## Perfil ligero

Para un cambio de **impacto bajo**, local y reversible (prototipo, demo, script de un solo uso) basta con:
- spec JSON mínima con un criterio y un check;
- sin contrato separado y sin holdout;
- con `requirements` solo si el usuario dio requisitos numerados.

El método no debe costar más que el riesgo que reduce. En una app pequeña, el flujo completo puede tardar varias veces más que una implementación directa sin mejorar el resultado. Sube de perfil cuando haya datos del usuario, persistencia, dinero, seguridad o mantenimiento previsto.

## Requisitos, cobertura y exclusiones

Copia cada requisito del usuario a `requirements` (`{id, text}`) con sus palabras. Cada uno queda cubierto por:
- un criterio (`criteria[].requirement_ids`);
- un invariante (`invariants[].requirement_ids`);
- o una exclusión (`exclusions[]`, con `statement`, `reason` y `requirement_ids`).

Si un requisito declarado queda sin cubrir, `spec_validate` rechaza la spec.

La sección `NO VINCULANTE` del contrato repite las `exclusions` de la spec. No es una salida de emergencia: excluir un requisito que el usuario pidió (por ejemplo "tiempos de espera realistas") exige motivo y queda a la vista del operador antes de aprobar. Prefiere convertir el requisito en un invariante comprobable (§ Plausibilidad) a excluirlo.

## Contrato vinculante

Toda promesa de un contrato (función pública, prohibición, preservación de datos, formato de salida) es un `invariant` con al menos un `check_id`. El gate ya bloquea los invariantes sin evidencia vigente (`unresolved_invariants`). Una promesa que no pueda verificarse con un check va en una sección `NO VINCULANTE` del contrato y en `exclusions`, y no se cita como garantía.

### Invariante de estabilidad en tres partes

Toda operación de edición lleva un invariante con tres comprobaciones independientes, cada una con su aserción en el test:

1. **Otras entidades:** editar una no altera las demás (otra línea, otro pedido, otro registro).
2. **Misma entidad, campos no editados:** lo que la edición no toca se conserva. Ejemplo: corregir la cantidad de una línea no recalcula ni reordena sus descuentos.
3. **Idempotencia:** guardar el mismo valor no cambia nada ni marca la entidad como modificada.

Lo habitual es que el agente redacte solo la parte 1 y el gate no detecte la falta de las otras dos. Si el agente propone solo la parte 1, el operador no aprueba el hash.

### Plausibilidad (simulaciones y salidas numéricas)

Si la salida pretende parecerse a algo real (estadísticas, precios, tiempos), declara un invariante con rangos y forma, comprobado sobre N ejecuciones deterministas. Ejemplos: espera media entre 2 y 8 minutos con cola larga; ningún importe negativo; los clientes prioritarios esperan menos; distribución no uniforme.

No es calibración con datos reales; es sentido común comprobable. Detecta valores imposibles, distribuciones uniformes donde no deberían serlo y errores que escalan una magnitud, que los tests de forma no ven.

## Un check por criterio

Cada criterio obligatorio tiene su propio check. Un único `npm test` para todos los criterios da `assurance: aggregate`: el gate no puede distinguir qué criterio está cubierto. Evita los filtros por nombre que puedan coincidir con cero tests; ver *Falso verde por filtro vacío* en [VERIFICATION.md](VERIFICATION.md).

- **Comportamiento frente a estático.** Un check que solo lee fuentes, CSS o documentos (por ejemplo `readFileSync` + `assert.match`) se declara `"kind": "static"`. El gate lo informa en `static_only_criteria` y en la cobertura del criterio. Un criterio de comportamiento (responsive, persistencia, descarga) cubierto solo por un check estático no está verificado; dilo así en el informe.
- **Tests antes que el código.** Para los criterios de dominio, los tests se escriben y se congelan (`test_files` + `freeze_tests`) antes de la implementación. Un test escrito después tiende a describir lo que el código ya hace; uno cambiado después de verlo fallar, a rendirse ante él. `freeze_tests` registra cuál de los dos ocurrió (`tests_first`).
- **Interfaz real.** Si el producto es una CLI (argumentos, salida, códigos de salida, archivos que produce), un criterio obligatorio usa un check `kind: "interface"` con ejemplos del operador. Los tests que llaman a una función del programa en vez de lanzarlo no recorren el lanzador, el canal ni la serialización real. El motor aún no tiene check de interfaz para APIs HTTP: cúbrelas con el holdout; ver *Check de interfaz* en [VERIFICATION.md](VERIFICATION.md).
- **Tests que discriminan.** El test de cada invariante crítico incluye el caso que lo rompería: invertir un criterio de orden, aceptar un valor fuera de rango, regenerar campos no editados. Que esos casos existan lo comprueba el operador al aprobar la spec; que el producto cumpla, el holdout.

## Ejemplo

```json
{
  "id":"feature-1", "revision":1,
  "objective":"Cambiar la cantidad de una línea recalcula el total del pedido sin alterar las demás líneas",
  "allowed_files":["src/order.js","tests/AC-total.test.mjs","tests/INV-stability.test.mjs"],
  "required_files":["package.json"],
  "requirements":[
    {"id":"R1","text":"Al cambiar la cantidad se actualiza el total"},
    {"id":"R2","text":"Las demás líneas no cambian"},
    {"id":"R3","text":"Exportar el pedido a PDF"}
  ],
  "criteria":[
    {"id":"AC-total","description":"El total refleja la cantidad modificada","required":true,"check_id":"CHK-total","requirement_ids":["R1"]}
  ],
  "checks":[
    {"id":"CHK-total","runner":"node","argv":["--test","tests/AC-total.test.mjs"],"timeout_ms":10000},
    {"id":"CHK-stability","runner":"node","argv":["--test","tests/INV-stability.test.mjs"],"timeout_ms":10000}
  ],
  "invariants":[
    {"id":"INV-stability","statement":"Cambiar una línea no altera las demás; no altera precio ni descuento de la propia línea; guardar la misma cantidad no marca el pedido como modificado","check_ids":["CHK-stability"],"requirement_ids":["R2"]}
  ],
  "exclusions":[
    {"id":"EX-pdf","statement":"La exportación a PDF no entra en esta tarea","reason":"Se entrega en la siguiente spec","requirement_ids":["R3"]}
  ],
  "assumptions":[]
}
```

MCP: `znve_workflow({operation:"spec_validate",payload:{spec_path:"specs/feature.json"}})`.

La allowlist puede contener código, tests nuevos y configuración. No autoriza cambiar tests existentes para obtener verde: revisa antes su intención y la spec. Cada escritura es atómica por archivo; no hay transacción de varios archivos.

## Lógica y compatibilidad

Origen: `observed/inferred/external`. Respaldo: `support/refute/both/none`. El gate requiere que cada supuesto material sea observado y respaldado; estas anotaciones son declaraciones revisadas por el humano, no pruebas semánticas automáticas.

Las seis herramientas y diez comandos legacy conservan su contrato. `contract` sigue diseñando datos; `spec` es el flujo nuevo y `execute --spec` usa su allowlist. Cuatro bloques y corte de sesión por fase pertenecen al modo legacy. Los nuevos comandos presentan artefacto, estado y pendientes. No se añaden derivadas, integrales, base vectorial ni servicio de memoria.

Las specs 2.5, 2.6 y 2.7 siguen siendo válidas en 3.0 si no declaran `mutants`: todos los campos añadidos desde 2.6 (razonamiento del programador, `requirements`, `exclusions`, `kind`, `test_files`, `test_changes`, `kind: "interface"`) son opcionales.

**Diferencias de comportamiento por defecto respecto de 2.6:**
- con `risk_budget.impact` medio o alto, el gate exige un criterio holdout (`blocked_by: ["holdout_missing"]`); `ZNVE_HOLDOUT_POLICY=off` restaura 2.6;
- si la spec declara `test_files`, el gate exige `freeze_tests` y bloquea los cambios no vinculados; `ZNVE_TEST_GUARD=off` lo desactiva;
- el resto (modo estricto, `STALLED`) solo bloquea si el host activa sus variables.

**Cambios incompatibles en 3.0:**
- **Sin mutación.** Se retiraron `mutate`, `mutate_auto`, el campo `mutants`, `ZNVE_MIN_MUTATION_SCORE` y las razones `mutants_not_killed`, `engine_mutation_missing` y `weak_tests`. Una spec con `mutants` se rechaza: quita el campo y vuelve a aprobar su hash. La evidencia de mutación guardada no se acepta en el gate.
- **Sin `stall_detect`.** Usa `repeated_failure` y `ZNVE_MAX_REPEATED_FAILURES`, calculados por el motor.
