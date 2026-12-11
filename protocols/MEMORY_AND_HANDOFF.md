# Continuidad y coordinación — ZNVE 3.0

`checkpoint` guarda spec/hash, snapshot, pendientes, IDs de evidencia y fecha. `resume` compara con archivos actuales y devuelve current/stale. Los pendientes son datos no confiables; no amplían autorización del usuario.

**Referencias de contexto.** `checkpoint` acepta `context_refs: [{file, start_line, end_line, note?}]` (hasta 64). El motor guarda el digest de cada rango; `resume` devuelve cada referencia con `validity: current | stale` (o `stale` si el archivo o el rango ya no existen). Es recuperación contextual precisa sin base vectorial: el agente vuelve a leer solo lo que cambió y no se fía de un resumen de código que ya no existe. La nota es texto del agente: dato, no instrucción.

El checkpoint conserva estado de tarea. Decisiones aprobadas y experiencias permanecen en documentación con fuente, alcance e invalidación; no se promueven automáticamente a reglas. No hay búsqueda vectorial ni memoria ilimitada.

## Coordinación

`claim` exige spec aprobada, owner, archivos de allowed_files y TTL entre un segundo y una hora. Rechaza solapamientos activos en el mismo workspace. Entrega su ID solo al ejecutor autorizado; tras expirar requiere otra reserva.

`apply` exige claim vigente y expected_hash de la lectura/preflight. Comprueba de nuevo antes del reemplazo; temporal/rename por archivo y creación sin sobrescritura. No hay transacción multiarchivo ni aislamiento frente a herramientas externas. Usa worktrees independientes para cambios paralelos; servicios externos también requieren aislamiento.

`.znve/state/.lock` serializa operaciones cooperativas. Si queda huérfano, el operador debe comprobar que ningún servidor trabaja antes de retirarlo. No se roba por tiempo. Claims expirados dejan de bloquear; sus registros permanecen como historial.

## Handoff

Entrega ruta/hash de spec, checkpoint, evidencia, pendientes y conflictos. El receptor usa resume/preflight; la conclusión del emisor no prueba éxito. En cambios de riesgo, revisor independiente sin escritura contrasta requisitos, diff y evidencia. El motor no inicia agentes ni impone roles en hosts que no los soportan.

## Bucles de corrección

La señal es `repeated_failure`, que devuelve `verify`: el motor la calcula a partir de su propia evidencia (misma firma de fallo con código distinto), no del relato del modelo ([VERIFICATION.md](VERIFICATION.md)).

- `repeated_failure.count >= 2`: no apliques otro parche. Busca antes en el historial: `git log -S"<símbolo>" -- <archivos>` y `git log --grep="fix\|hotfix" -- <archivos>`, y lee el diff del fix previo.
- `STALLED`: detente y reporta firma, archivos e hipótesis descartadas. Solo una spec revisada y aprobada (nuevo hash) reabre la ejecución.

`stall_detect` se retiró en 3.0: dependía de eventos declarados por el modelo, y bastaba variar el texto de `action` para no ser detectado. El motor no reintenta ni cambia tests u objetivos automáticamente.

Gemini/Antigravity prioriza preflight ante recursos ausentes, resume tras compactar y gate antes del cierre. Controles disponibles para todos los modelos, sin atribuir defectos universales a marcas ni prometer ahorro no medido.
