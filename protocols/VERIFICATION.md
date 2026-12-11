# Verificación ejecutable — ZNVE 3.0

Un único MCP sirve a todos los hosts. `znve_workflow` agrupa operaciones; sus payloads están en `$defs` de `schemas/workflow.schema.json`. Las herramientas legacy mantienen respuestas como `APPROVED` y `CLEAN`: sus filtros léxicos no encontraron patrones conocidos; no son aprobación humana ni ausencia de defectos.

## Autorización

Por defecto no hay specs ni runners autorizados. Configura el proceso MCP desde un ámbito controlado por el operador:

```json
{
  "ZNVE_WORKSPACE":"<ruta absoluta del proyecto>",
  "ZNVE_APPROVED_SPECS":"<sha256 revisado de la spec>",
  "ZNVE_RUNNERS":"{\"node\":\"<ruta absoluta a node>\",\"holdout\":\"<ruta absoluta fuera del workspace>\"}",
  "ZNVE_HOLDOUT_POLICY":"auto",
  "ZNVE_REQUIRE_PER_CRITERION_CHECKS":"1",
  "ZNVE_MAX_REPEATED_FAILURES":"3",
  "ZNVE_RUNNER_ENV":"LOCALAPPDATA,USERPROFILE,APPDATA,ProgramFiles,ProgramData",
  "ZNVE_TEST_GUARD":"auto"
}
```

Variables de política del gate y del runner:

| Variable | Valores | Defecto | Efecto |
|---|---|---|---|
| `ZNVE_HOLDOUT_POLICY` | `auto`, `required`, `off` | `auto` | `auto` exige holdout con impacto medio o alto; `required`, siempre; `off`, nunca (comportamiento 2.6) |
| `ZNVE_REQUIRE_PER_CRITERION_CHECKS` | `1` | sin valor | Con `1`, un check compartido entre criterios obligatorios bloquea el gate |
| `ZNVE_MAX_REPEATED_FAILURES` | entero de 1 a 100 | sin valor | Corta el bucle con `STALLED` al alcanzar el umbral (3 recomendado) |
| `ZNVE_RUNNER_ENV` | nombres separados por comas | sin valor | Variables que heredan los checks además de `PATH`, `SystemRoot`, `WINDIR`, `TEMP`, `TMP`, `TMPDIR`, `LANG` y `TZ`. Se rechazan los nombres que parecen secretos (`KEY`, `TOKEN`, `SECRET`, `PASS`, `CREDENTIAL`, `AUTH`, `COOKIE`). En Windows, Go necesita `LOCALAPPDATA` y .NET necesita `USERPROFILE`, `APPDATA` y `ProgramFiles`; sin ellas, sus tests fallan por el entorno y no por el código. `preflight` informa la lista efectiva en `runner_env` |

Variables de la guardia de tests y de las aprobaciones:

| Variable | Valores | Defecto | Efecto |
|---|---|---|---|
| `ZNVE_TEST_GUARD` | `auto`, `required`, `off` | `auto` | `auto` activa la guardia si la spec declara `test_files`; `required` la exige siempre (`test_files_missing`); `off` la apaga |
| `ZNVE_APPROVALS_FILE` | ruta absoluta | sin valor | Archivo de aprobaciones del operador (un SHA-256 por línea, `#` comenta), **releído en cada llamada**: un motor global aprueba specs de cualquier proyecto sin reiniciar. Se suma a `ZNVE_APPROVED_SPECS`. Si está dentro del workspace se ignora |

`timeout_ms` admite hasta 600000 (10 minutos) por check; en 2.6 el máximo era 60000, poco para compilar en frío con `dotnet test` o `go test`.

Escapa barras invertidas dentro de JSON en Windows. Revisa el contenido y argumentos exactos de los checks antes de aprobar su hash. Obtén el hash con `spec_validate` o `Get-FileHash -Algorithm SHA256`. Reinicia el MCP al cambiar la configuración. El agente no debe poder reescribir esa configuración de confianza.

## Runner

`verify` usa spawn sin shell, cwd del proyecto, timeout de hasta 60 segundos y salida de hasta 64 KiB. Solo hereda PATH, variables de sistema/temporales, locale y TZ; no claves API. Registra estado, exit code, límites, tamaño/digest de salida y hashes. No imprime ni persiste stdout/stderr crudos. Para diagnóstico detallado, el operador ejecuta el comando aprobado y comparte un fragmento sin secretos.

**Firma de fallo.** Si el check falla, la evidencia añade `failure_signature`: el SHA-256 del código de salida y de la salida normalizada.
- La normalización convierte las rutas del workspace en `<root>`, las barras invertidas en `/`, los dígitos en `#` y colapsa los espacios.
- Tiempos, números de línea y PIDs no cambian la firma; el texto del error sí.
- La salida cruda solo vive en memoria durante el cálculo.
- Una evidencia `passed` no lleva firma. Las evidencias 2.6 sin firma siguen siendo válidas.

El proceso usa permisos del usuario. **No es sandbox**: programa e hijos pueden acceder a red/disco o sobrevivir al padre. El host debe controlar efectos y aislar procesos de riesgo. No se garantiza terminar árboles de procesos; no ejecutes cargas no confiables.

## Gate y vigencia

`gate` carga IDs generados por el motor desde `.znve/state/`, contrasta check, hash de spec y snapshot actual. Evidencia fallida, ausente u obsoleta no cierra criterios obligatorios. Se capturan archivos antes/después: si cambian durante el check, la evidencia nace stale.

Exit code cero solo demuestra terminación correcta de ese comando; no demuestra existencia ni calidad de tests o completitud de la spec. Revisa los checks. Los registros locales no son firmas ni protección frente al dueño del host.

Respuesta del gate:

| Campo | Significado |
|---|---|
| `accepted` | Todo lo de 2.6 y además `blocked_by` vacío |
| `reasons` | Todas las causas de `accepted=false`: `spec_not_approved`, `criterion_not_passed:<id>`, `invariant_without_evidence:<id>`, `assumption_unresolved:<id>` y las de `blocked_by`. Vacía si y solo si `accepted` |
| `requirements_status` | Por requisito: `accepted`, `checked_by_agent` (sus criterios pasan pero el gate no acepta), `not_verified` o `excluded` |
| `test_guard` | `{active, frozen, tests_first, changed, justified, unjustified}` |
| `assurance` | `per_criterion` si ningún check (salvo el holdout) se comparte entre criterios obligatorios; si no, `aggregate` |
| `criteria[].assurance` | `per_criterion`, `aggregate`, `static` u `holdout` |
| `static_only_criteria` | Criterios obligatorios cubiertos solo por checks `kind: static` |
| `holdout` | `{policy, required, present}` |
| `blocked_by` | `aggregate_checks` (modo estricto), `holdout_missing`, `tests_not_frozen`, `tests_changed_after_freeze`, `test_files_missing` |
| `limits` | Lo que el gate no demuestra |

### Granularidad

Si dos o más criterios obligatorios apuntan al mismo check, una suite verde los cierra todos aunque ningún test cubra alguno de ellos. `spec_validate` y `gate` lo informan en `shared_checks` y `assurance: aggregate`. Con `ZNVE_REQUIRE_PER_CRITERION_CHECKS=1`, el gate queda en `accepted=false` con `blocked_by: ["aggregate_checks"]`.

**Checks estáticos.** Un check que solo lee fuentes o documentos se declara `kind: static`. Sigue pudiendo cerrar su criterio, porque hay criterios legítimamente estáticos (que exista el README), pero se informa como `static`. El informe no lo llama "cubierto": dice "verificado estáticamente". Un riesgo habitual: criterios de comportamiento (responsive, persistencia) declarados "cubiertos" por un grep del CSS o del código.

`kind` es una declaración que revisa el operador; el motor no inspecciona el contenido del test. El control independiente es el holdout.

**Falso verde por filtro vacío.** El motor no lee la salida y no puede contar tests. Un filtro que no coincide con ningún test puede terminar con código 0; por ejemplo, `node --test --test-name-pattern=X` (comprobado con node v24.18.0). Usa un archivo de test por criterio (`node --test tests/AC-07.test.mjs`: si falta, sale con 1) o runners que fallan sin tests (pytest sale con 5; jest falla sin `--passWithNoTests`). Con `python -m unittest`, un filtro `-k` sin coincidencias sale con 5 y un nombre inexistente da error. En Go, `go test -run` sin coincidencias y un paquete sin tests salen con 0 (comprobado con go1.27.3): evita `-run` como filtro, pon el test de cada criterio en `test_files` (la guardia detecta si cambia o desaparece) y deja la aceptación al holdout del operador.

### Aceptación oculta (holdout)

Los tests que el agente puede leer son un objetivo que puede optimizar. Un holdout del operador es el control que mide si los tests visibles detectan los defectos o solo describen el código. Con impacto medio o alto es obligatorio; en cualquier otro caso se recomienda cuando importa el resultado.

1. Una persona, o una sesión distinta de la que construye, escribe los tests **antes de ver el código**, fuera de `ZNVE_WORKSPACE`, en una carpeta sin permiso de lectura para el agente. Ese permiso lo impone el host; el motor no es sandbox.
2. El host lo registra como runner `holdout`: `ZNVE_RUNNERS={"node":"…","holdout":"<ruta absoluta>/holdout.exe"}`.
   - El motor exige que la ruta configurada y su destino real estén fuera del workspace. Si no, `preflight` da `holdout_runner_independent: false` y `verify` rechaza el check.
   - El motor ejecuta sin shell: un `.cmd` o `.ps1` necesita un lanzador ejecutable.
3. Antes de aprobar el hash, el operador añade a la spec un check `{"id":"CHK-holdout","runner":"holdout","argv":[],"timeout_ms":60000}` y un criterio obligatorio que lo referencia. Un check holdout no puede ser `static`.
4. El agente solo recibe estado y digest; la salida cruda nunca entra en evidencia ni contexto.

Un holdout que falla no da pistas al agente. Combínalo con `ZNVE_MAX_REPEATED_FAILURES` para que la repetición escale al humano, que decide si revela el criterio o lo convierte en invariante visible.

Qué incluir en un holdout:
- estabilidad de edición en tres partes;
- criterios de orden con casos que distinguen las reglas;
- límites de entrada (fuera de rango, vacío, notación exponencial);
- plausibilidad de la salida;
- carga de datos corruptos pero parseables.

### Fallos repetidos

`verify` busca los registros del mismo `check_id` y del mismo hash de spec (como máximo los 500 más recientes). La respuesta a un fallo añade `repeated_failure: {count, signature}`, donde `count` es el número de **snapshots de código distintos** que fallaron con esa firma, contando el actual.
- Repetir el check sin cambiar el código no incrementa `count`.
- Cambiar el código y obtener el mismo error, sí.

Con `ZNVE_MAX_REPEATED_FAILURES=<n>`:
- la respuesta que alcanza `count >= n` incluye `stalled: true`;
- el siguiente `verify` de ese check responde `STALLED` sin ejecutarlo hasta que cambie el hash de spec, lo que exige una nueva aprobación;
- un `passed` posterior cierra el bucle.

Sustituye a `stall_detect`, retirada en 3.0, que dependía de eventos declarados por el modelo.

La normalización puede unir fallos que solo difieren en números ("esperado 3, recibido 4" frente a "…5"). Se acepta: para cortar un bucle es preferible un falso "mismo fallo" a uno no detectado. Un umbral de 3 absorbe ese ruido.

`status=SUCCESS` significa que la herramienta respondió; puede acompañar `accepted=false`, `ready=false`, o un check `failed`. Los errores workflow incluyen BAD_ARGUMENT, BUSY, EXECUTION_DISABLED, SPEC_NOT_APPROVED, OUT_OF_SCOPE, CONFLICT y STALLED; filesystem se informa como IO_ERROR.

## Verificación fuera del alcance del agente

Si el agente escribe los tests que luego lo aprueban, sus checks pueden estar en verde mientras fallan las costuras que los tests en proceso no recorren: canal de salida (errores en stderr), lanzador (un `go run` que cambia el código de salida) y serialización (`null` en lugar de `[]`). ZNVE añade tres controles que el agente no elige. La medición que lo motivó está en [releases/2.7.0-alpha](../releases/2.7.0-alpha/README.md).

### Check de interfaz (`kind: "interface"`)

```json
{"id":"CHK-cli","kind":"interface","runner":"interface","argv":[],"timeout_ms":120000,
 "examples":"contracts/examples.json","examples_sha256":"<sha256 del archivo>"}
```

- `examples` está en `required_files` y lo escribe el operador (o el usuario) a partir de los requisitos, no el agente. `examples_sha256` lo fija: si cambia, `preflight` lo informa en `interface_examples_mismatch` y `verify` falla con `examples_sha256`.
- El motor lee `run.json` del workspace (`{"build":[[...]], "run":[...]}`), ejecuta cada paso de `build` y después `run` + `args` de cada caso, **como proceso real**, sin shell y con el mismo entorno mínimo que los demás checks.
- El programa de cada comando es un nombre de `ZNVE_RUNNERS` (salvo `holdout` e `interface`) o una ruta relativa a un archivo dentro del workspace, como el binario que produce `build`. Rutas absolutas, `..` y enlaces que salen del workspace fallan con `program_authorized`.
- `run.json` decide qué programa responde a los ejemplos, así que va en `required_files` o `allowed_files` (`spec_validate` lo exige): entra en el snapshot y, si cambia, la evidencia queda `stale`. La evidencia guarda `run_json_sha256`.
- Antes de `build`, todo archivo existente que nombre `run.json` (como programa o argumento, también tras `--opcion=`) debe estar declarado en la spec; si no, falla con `run_json_undeclared_file`. Un archivo fuera del workspace como argumento falla con `run_json_file_outside`. Los productos de `build` (p. ej. `bin/app`) se listan en `"outputs"` de `run.json`, que exige `build` no vacío. No se cubren directorios (`go run ./cmd/app`) ni código en línea (`node -e`): revisa `run.json` al aprobar.
- Formato de `examples` (el contrato es el de tu producto; este es solo un ejemplo):

```json
{"format":1,"stdout":"json_object","cases":[
  {"id":"sin-nombre","args":["--datos","{tmp}/datos.db","cliente","crear"],
   "expect":{"exit":2,"stdout_json":{"ok":false,"error":"nombre requerido"},"stderr_empty":true}}
]}
```

- `stdout` declara una vez el contrato de salida de todos los casos: `json_object` (un único objeto JSON), `json` (un único valor JSON: objeto, lista, número…) o `any` (no se comprueba el formato; **por defecto**). Un valor distinto falla con `examples_shape`. Una CLI de texto, CSV o `--version` usa `any` y comprueba lo que necesite con `exit`, `stderr_empty` o `files_exist`.

| Expectativa | Por defecto | Comprueba |
|---|---|---|
| `exit` | sin comprobar | Código de salida exacto |
| `stdout_single_json` | según `stdout` (`true` con `json_object`) | stdout es exactamente un objeto JSON; `true`/`false` en un caso manda sobre el archivo |
| (con `stdout: "json"`) | — | stdout es un único valor JSON; si no, falla con `stdout_valid_json` |
| `stdout_no_bom` | `true` con `json*`, `false` con `any` | stdout no empieza con BOM |
| `stdout_json` | sin comprobar | Subconjunto profundo: cada clave esperada existe con ese valor; las listas, con la misma longitud |
| `stderr_empty` | `false` | stderr vacío |
| `files_exist` | `[]` | Archivos creados (admite `{tmp}`) |

`{tmp}` es un directorio temporal nuevo por ejecución (con espacio y `ñ` en el nombre, para cazar rutas mal citadas); `{root}` es el workspace. Los casos comparten `{tmp}` y se ejecutan en orden, así que pueden encadenarse (alta y después consulta).

La evidencia lleva `interface_failures: [{case, expectation}]` y nunca la salida: el agente sabe qué caso y qué expectativa fallaron, no el texto esperado más allá de lo que ya ve en `examples`. Los ejemplos son públicos por diseño; lo que se oculta sigue siendo el holdout.

### Guardia de tests (`test_files`, `freeze_tests`, `test_changes`)

1. La spec declara `test_files` (subconjunto de `allowed_files` ∪ `required_files`).
2. Con la spec aprobada y los tests escritos, el agente llama `freeze_tests`. El motor guarda el digest de cada test y qué archivos de código existían: `tests_first: true` si no había ninguno.
3. El gate compara los digests actuales con la última congelación de esa spec (de cualquier revisión). Un test cambiado bloquea con `tests_changed_after_freeze`, salvo que la spec aprobada tenga `test_changes: [{file, from_sha256, to_sha256, reason}]` con esos dos hashes exactos.

Corregir un test es legítimo; hacerlo en silencio, no. Relajar un umbral tras ver fallar el test es el caso típico: con la guardia, ese cambio exige una nueva spec cuyo `review_summary.test_changes` muestra el motivo al operador antes de aprobarla.

### Revisión de la spec (`review_summary`)

`spec_validate` añade `review_summary`: requisitos sin check de comportamiento, exclusiones, holdout, checks de interfaz, `test_changes`, frases que hablan de canal, formato o códigos (`channel_statements`) y `possible_conflicts`: un requisito frente a un campo de la spec escrito por el agente (`allowed_effects`, supuestos, invariantes, exclusiones, resultados, decisiones) que lo contradice. Cada conflicto lleva `kind`:

| `kind` | Ejemplo de requisito | Ejemplo de spec que se señala |
|---|---|---|
| `channel` | "los errores salen por stdout" | "errores JSON por stderr" |
| `exit_code` | "código de salida 3 ante entrada inválida" | "sale con código 1 ante entrada inválida" |
| `format` | "exporta en CSV" | "exporta en JSON" |
| `timezone` | "fechas en UTC" | "fechas en hora local" |
| `encoding` | "archivo en UTF-8" | "archivo en latin-1" |

Salvo `channel`, el motor solo señala si requisito y frase comparten una palabra de contexto (p. ej. "inválida", "exporta") y no comparten ninguna alternativa, para que la lista no se llene de falsos positivos.

`possible_conflicts` es una heurística de palabras (`conflict_heuristic` lo dice en la respuesta): su lista vacía no prueba coherencia. Es una lista de lectura para el operador, no un validador.

## Sin motor: degradación declarada

Si `znve_workflow` no está disponible, no hay verificación ZNVE, aunque el resto del método se haya seguido. El agente:

1. Escribe igualmente la spec en JSON conforme al esquema ([SPEC_DRIVEN.md](SPEC_DRIVEN.md)); no la sustituye por prosa.
2. Abre el informe con `GATE: NO EJECUTADO — motor ausente`.
3. Entrega las llamadas exactas (`spec_validate`, `preflight`, `freeze_tests`, un `verify` por check y `gate`) para que el host las ejecute después.
4. Puede ejecutar los checks localmente y citar su salida real, pero no las llama evidencia ni declara criterios cerrados.
5. Etiqueta cada criterio en el informe: `comportamiento`, `estático`, `holdout (pendiente del operador)` o `no verificado`. "Cubierto" solo vale para el primero.

## Límites

El MCP reutiliza protección de rutas y secretos. Las APIs públicas no acceden a `.znve`; el estado interno rechaza enlaces y usa lock entre procesos cooperativos. Un proceso hostil con los mismos permisos puede manipular estado o competir durante comprobaciones: usa sandbox/ACL del host. No se promete protección TOCTOU frente a ese adversario.

La invalidación se calcula al consultar evidencia; no necesita daemon. Solo cubre archivos declarados. Un hash no acredita la corrección semántica ni la independencia del evaluador.

Las garantías nuevas tienen sus propios límites:
- `assurance: per_criterion` dice que cada criterio tiene su check, no que el check sea bueno.
- Un holdout es tan independiente como lo sea quien lo escribe.
- `kind` lo declara el autor de la spec.
- Un check de interfaz es tan bueno como sus ejemplos; si los escribe el agente, vuelve a ser su propio examen.
- La guardia de tests detecta cambios en `test_files`, no tests nuevos fuera de esa lista ni tests débiles desde el principio: esos los mide el holdout del operador.
- `review_summary` señala, no decide.
