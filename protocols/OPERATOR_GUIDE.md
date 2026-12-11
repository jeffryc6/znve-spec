# Guía del operador — ZNVE 3.0

El operador es la persona (o la sesión independiente) que decide qué cuenta como hecho. En ZNVE el agente propone y ejecuta; el operador **aprueba hashes, escribe lo que el agente no debe elegir y lee el gate**. Esta guía cubre solo esas tres tareas. El resto del método está en [SPEC_DRIVEN.md](SPEC_DRIVEN.md) y [VERIFICATION.md](VERIFICATION.md).

Lo que el agente escribe y lo que lo aprueba no pueden ser lo mismo: con todos sus checks en verde, un producto puede seguir fallando en lo que el usuario pidió.

## 1. Lo que escribe el operador, no el agente

| Artefacto | Cuándo | Dónde | Por qué el agente no |
|---|---|---|---|
| Requisitos con sus palabras | Siempre | Petición → `requirements` de la spec | El agente los reescribe a su medida |
| Ejemplos de interfaz | Si el producto es una CLI | `contracts/examples.json` (en `required_files`) | Son el contrato público; si los escribe el agente, se examina a sí mismo |
| Holdout | Impacto medio o alto | Fuera del workspace, sin lectura para el agente | Mide lo que los tests visibles no ven |

Un buen archivo de ejemplos tiene entre 5 y 15 casos: el camino feliz, cada código de error documentado, una ruta con espacios (`{tmp}` ya los tiene) y un caso por cada formato de salida que el requisito fija. Declara en `stdout` el contrato de salida que fija el requisito (`json_object`, `json` o `any`, que es el valor por defecto). Escribe `stdout_json` como **subconjunto**: solo las claves que el requisito promete. El ejemplo es ilustrativo: los argumentos, códigos y mensajes son los de tu contrato.

```json
{"format":1,"stdout":"json_object","cases":[
  {"id":"crear","args":["--datos","{tmp}/datos.db","cliente","crear","--nombre","Ana"],
   "expect":{"exit":0,"stdout_json":{"ok":true}}},
  {"id":"sin-nombre","args":["--datos","{tmp}/datos.db","cliente","crear"],
   "expect":{"exit":2,"stdout_json":{"ok":false,"error":"nombre requerido"}}},
  {"id":"comando-desconocido","args":["nada"],
   "expect":{"exit":1,"stdout_json":{"ok":false}}}
]}
```

Calcula su hash (`Get-FileHash -Algorithm SHA256 contracts\examples.json`) y ponlo en `examples_sha256` del check de interfaz.

## 2. Antes de aprobar el hash

`spec_validate` devuelve `spec_hash` y `review_summary`. Lee la hoja entera; aprobar el hash acepta todo lo que dice.

1. **`possible_conflicts`.** Debe estar vacío o tener una explicación que aceptes. Cada entrada dice su `kind` (`channel`, `exit_code`, `format`, `timezone`, `encoding`): por ejemplo, la spec dice "errores JSON por stderr" y el requisito exige stdout. Es una heurística de palabras (`conflict_heuristic`): vacía no prueba coherencia.
2. **`channel_statements`.** Todo lo que la spec afirma sobre stdout, stderr, códigos de salida, formatos, zona horaria o codificación. Compáralo con el requisito palabra por palabra.
3. **`requirements_without_behavioral_check`.** Requisitos que solo cubre un check `static` o ninguno. Cada uno es una promesa sin prueba.
4. **`exclusions`.** Lo que aceptas no verificar. Si el usuario lo pidió, la exclusión necesita un motivo que puedas defender ante él.
5. **`holdout`.** Con impacto medio o alto, `present: true`.
6. **`interface_checks`.** Si el producto es una CLI y la lista está vacía, falta el check de interfaz. Para una API HTTP el motor aún no tiene check de interfaz: cúbrela con el holdout.
7. **`test_changes`.** En una revisión de la spec: cada test cambiado después de congelarse lleva un motivo. "Alinear el test con el código" no es un motivo; "el requisito decía 8 y el usuario aceptó 12" sí.

Después: añade el hash a `ZNVE_APPROVED_SPECS` en la configuración del host (no en el workspace) y reinicia el MCP.

## 3. Configuración recomendada

```json
{
  "ZNVE_WORKSPACE": "<proyecto>",
  "ZNVE_APPROVED_SPECS": "<hash revisado>",
  "ZNVE_RUNNERS": "{\"python\":\"<ruta>\",\"go\":\"<ruta>\",\"holdout\":\"<ruta fuera del workspace>\"}",
  "ZNVE_RUNNER_ENV": "LOCALAPPDATA,USERPROFILE,APPDATA,ProgramFiles,ProgramData",
  "ZNVE_REQUIRE_PER_CRITERION_CHECKS": "1",
  "ZNVE_MAX_REPEATED_FAILURES": "3",
  "ZNVE_HOLDOUT_POLICY": "auto",
  "ZNVE_TEST_GUARD": "auto"
}
```

Con el CLI (`integrations/cli/znve.mjs`), las aprobaciones viven en `%APPDATA%\znve\approvals` (o `$XDG_CONFIG_HOME/znve/approvals`) o en `ZNVE_APPROVED_SPECS`; un archivo de aprobaciones dentro del workspace se ignora y se informa.

## 4. Leer el gate

| Campo | Pregunta que responde |
|---|---|
| `accepted` | ¿Se puede llamar hecho? |
| `reasons` | Si no, ¿por qué? Todas las causas, no solo las de política |
| `requirements_status` | ¿Qué requisito está aceptado, cuál solo pasa los checks del agente, cuál no se verificó y cuál se excluyó? |
| `test_guard` | ¿Se escribieron los tests antes del código (`tests_first`)? ¿Cambió alguno después? |
| `criteria[].assurance` | ¿Cada criterio tiene su propio check o comparten uno (`aggregate`)? |

Un `accepted: true` dice que se cumplieron los checks declarados y las políticas activas. No dice que la spec esté completa: eso lo decidiste en el paso 2.

## 5. Plantilla de informe

El agente la rellena; el operador comprueba que cada línea cita el gate.

```markdown
# Informe — <tarea>

GATE: accepted=<true|false> · spec_hash=<hash> · host_approved=<true|false>
Razones: <gate.reasons, literal; "ninguna" si está vacía>

## Requisitos
| Requisito | Estado | Criterios | Nota |
|---|---|---|---|
| R01 | Cumplido (accepted) | AC-01 | |
| R02 | Implementado, aceptación pendiente (checked_by_agent) | AC-02 | Solo checks del agente |
| R03 | No verificado (not_verified) | AC-03 | Check de interfaz falla: entrada-invalida/exit |
| R04 | Excluido (excluded) | — | EX-01: <motivo> |

## Calidad de los tests
- Guardia de tests: tests_first=<bool>; cambios después de congelar: <lista o "ninguno">.

## Límites
<gate.limits y lo que no cubren los checks>
```

Reglas: solo `accepted` se escribe "cumplido". Sin motor, la primera línea es `GATE: NO EJECUTADO — motor ausente` y ningún requisito pasa de "implementado".

## 6. Qué no hace el operador

- No arregla el código del agente para que pase el gate: devuelve las `reasons`.
- No aprueba un hash que no ha leído porque "solo cambió un test": precisamente esos cambios son los que la guardia hace visibles.
- No publica la salida del holdout al agente. Si un criterio oculto falla repetidamente, decide si lo revela como invariante visible.
